import "server-only";
import { createHash, randomUUID } from "node:crypto";
import {
  Timestamp,
  type Firestore,
  type QueryDocumentSnapshot,
} from "firebase-admin/firestore";
import { recordIdSchema } from "@/schemas/record";
import { attachmentIdSchema } from "@/schemas/attachment";
import { reconcileAttachment, type AttachmentContext } from "./lifecycle";

export const MAINTENANCE_PATH = "_maintenance/attachmentReconciliation";
const STATES = [
  "pending",
  "finalizing",
  "ready",
  "failed",
  "deleting",
  "deleted",
];
export type RunSummary = {
  runId: string;
  status:
    | "running"
    | "succeeded"
    | "failed"
    | "incomplete"
    | "interrupted"
    | "locked";
  inspected: number;
  processed: number;
  deferred: number;
  malformed: number;
  failures: number;
  retryScheduled: number;
  retryUnchanged: number;
  retryWriteFailures: number;
  oldestDueAt: number | null;
  reason: string | null;
};
export type ReconciliationOptions = {
  db: Firestore;
  apply: boolean;
  signal?: AbortSignal;
  now?: () => number;
  reconcile?: (context: AttachmentContext) => Promise<unknown>;
  log?: (event: Record<string, unknown>) => void;
  budgetMs?: number;
  maxJournals?: number;
  leaseMs?: number;
  heartbeatMs?: number;
};

// Never log arbitrary SDK messages: they can contain URLs, object names, or credentials.
function errorCode(error: unknown): string {
  if (typeof error !== "object" || error === null || !("code" in error))
    return "unknown";
  const code = String(error.code).replace(/_/g, "-");
  const allowed = [
    "permission-denied",
    "unauthenticated",
    "unavailable",
    "deadline-exceeded",
    "resource-exhausted",
    "failed-precondition",
    "not-found",
    "aborted",
    "4",
    "5",
    "7",
    "8",
    "9",
    "10",
    "14",
    "16",
  ];
  return allowed.includes(code) ? code : "unknown";
}

function journalContext(doc: QueryDocumentSnapshot): AttachmentContext | null {
  const parts = doc.ref.path.split("/");
  const data = doc.data();
  if (
    parts.length !== 6 ||
    parts[0] !== "users" ||
    !parts[1] ||
    parts[2] !== "academicRecords" ||
    parts[4] !== "attachments" ||
    !recordIdSchema.safeParse(parts[3]).success ||
    !attachmentIdSchema.safeParse(parts[5]).success ||
    data.ownerUid !== parts[1] ||
    data.recordId !== parts[3] ||
    data.id !== parts[5] ||
    data.schemaVersion !== 1 ||
    !STATES.includes(data.state) ||
    !(data.cleanupAfter instanceof Timestamp) ||
    (["finalizing", "deleting"].includes(data.state) &&
      !(data.leaseUntil instanceof Timestamp))
  )
    return null;
  return { uid: parts[1], recordId: parts[3], id: parts[5], ref: doc.ref };
}

/** Bounded operator-only scan. Snapshot cursors advance past unchanged/leased/poison rows. */
export async function runAttachmentReconciliation(
  options: ReconciliationOptions,
): Promise<RunSummary> {
  const {
    db,
    apply,
    signal,
    now = Date.now,
    reconcile = reconcileAttachment,
    log = (event) => console.log(JSON.stringify(event)),
    budgetMs = 10 * 60_000,
    maxJournals = 5_000,
    leaseMs = 20 * 60_000,
    heartbeatMs = 30_000,
  } = options;
  if (
    !Number.isSafeInteger(maxJournals) ||
    maxJournals < 1 ||
    maxJournals > 100_000 ||
    !Number.isSafeInteger(budgetMs) ||
    budgetMs < 1 ||
    budgetMs > 10 * 60_000 ||
    !Number.isSafeInteger(leaseMs) ||
    leaseMs <= budgetMs ||
    !Number.isSafeInteger(heartbeatMs) ||
    heartbeatMs < 1 ||
    heartbeatMs >= leaseMs / 2
  )
    throw new Error("Invalid reconciliation limits");
  const started = now();
  const cutoff = Timestamp.fromMillis(started);
  const ref = db.doc(MAINTENANCE_PATH);
  const summary: RunSummary = {
    runId: randomUUID(),
    status: "running",
    inspected: 0,
    processed: 0,
    deferred: 0,
    malformed: 0,
    failures: 0,
    retryScheduled: 0,
    retryUnchanged: 0,
    retryWriteFailures: 0,
    oldestDueAt: null,
    reason: null,
  };
  const due = (at = cutoff) =>
    db
      .collectionGroup("attachments")
      .where("cleanupAfter", "<=", at)
      .orderBy("cleanupAfter");
  let owned = false;
  let lost = false;
  let heartbeat: Promise<void> | undefined;
  let timer: ReturnType<typeof setInterval> | undefined;
  const assertOwner = (data: FirebaseFirestore.DocumentData | undefined) => {
    if (
      !data ||
      data.runId !== summary.runId ||
      !(data.leaseUntil instanceof Timestamp) ||
      data.leaseUntil.toMillis() <= now()
    )
      throw new Error("Maintenance lease lost");
  };
  const renew = async () => {
    await db.runTransaction(async (tx) => {
      const current = (await tx.get(ref)).data();
      assertOwner(current);
      tx.update(ref, {
        heartbeatAt: Timestamp.fromMillis(now()),
        leaseUntil: Timestamp.fromMillis(now() + leaseMs),
        progress: { ...summary },
      });
    });
  };
  const check = async () => {
    if (lost) throw new Error("Maintenance lease lost");
    if (apply)
      await db.runTransaction(async (tx) => {
        assertOwner((await tx.get(ref)).data());
      });
    if (lost) throw new Error("Maintenance lease lost");
    if (signal?.aborted) {
      summary.status = "interrupted";
      summary.reason = "signal";
      return false;
    }
    if (now() - started >= budgetMs) {
      summary.status = "incomplete";
      summary.reason = "time_budget";
      return false;
    }
    return true;
  };
  try {
    if (apply) {
      owned = await db.runTransaction(async (tx) => {
        const data = (await tx.get(ref)).data();
        if (
          data &&
          (typeof data.runId !== "string" ||
            !(data.leaseUntil instanceof Timestamp))
        )
          throw new Error("Invalid maintenance coordination document");
        if (
          data?.leaseUntil instanceof Timestamp &&
          data.leaseUntil.toMillis() > now()
        )
          return false;
        tx.set(
          ref,
          {
            runId: summary.runId,
            status: "running",
            startedAt: cutoff,
            heartbeatAt: cutoff,
            leaseUntil: Timestamp.fromMillis(now() + leaseMs),
            progress: { ...summary },
          },
          { merge: true },
        );
        return true;
      });
      if (!owned) {
        summary.status = "locked";
        log({ event: "reconciliation_locked", ...summary });
        return summary;
      }
      timer = setInterval(() => {
        if (heartbeat || lost) return;
        heartbeat = renew()
          .catch((error) => {
            lost = true;
            log({
              event: "maintenance_heartbeat_failed",
              code: errorCode(error),
            });
          })
          .finally(() => {
            heartbeat = undefined;
          });
      }, heartbeatMs);
      timer.unref();
    }
    let cursor: QueryDocumentSnapshot | undefined;
    let previousPath: string | undefined;
    while (await check()) {
      const limit = Math.min(100, maxJournals - summary.inspected);
      if (limit === 0) {
        const more = await (cursor ? due().startAfter(cursor) : due())
          .limit(1)
          .get();
        if (!more.empty) {
          summary.status = "incomplete";
          summary.reason = "journal_limit";
        }
        break;
      }
      const page = await (cursor ? due().startAfter(cursor) : due())
        .limit(limit)
        .get();
      if (page.empty) break;
      const last = page.docs.at(-1)!;
      if (last.ref.path === previousPath)
        throw new Error("Reconciliation cursor made no progress");
      previousPath = last.ref.path;
      for (const doc of page.docs) {
        if (!(await check())) break;
        summary.inspected++;
        const context = journalContext(doc);
        if (!context) {
          summary.malformed++;
          summary.failures++;
          const id = createHash("sha256").update(doc.ref.path).digest("hex");
          log({ event: "malformed_journal", journal: id });
          if (apply) {
            // Retain the original journal and objects for explicit operator repair.
            await db.runTransaction(async (tx) => {
              assertOwner((await tx.get(ref)).data());
              tx.set(
                ref.collection("quarantine").doc(id),
                {
                  path: doc.ref.path,
                  reason: "invalid_journal",
                  lastSeenAt: Timestamp.fromMillis(now()),
                  runId: summary.runId,
                },
                { merge: true },
              );
            });
          }
          continue;
        }
        const data = doc.data();
        if (
          ["finalizing", "deleting"].includes(data.state) &&
          data.leaseUntil.toMillis() > now()
        ) {
          summary.deferred++;
          continue;
        }
        if (!apply) continue;
        try {
          const result = await reconcile(context);
          if (result === "leased" || result === "not_due") summary.deferred++;
          else summary.processed++;
        } catch (error) {
          if (lost) throw new Error("Maintenance lease lost");
          // A user may have claimed an operation between our read and its transaction.
          if (
            typeof error === "object" &&
            error !== null &&
            "status" in error &&
            error.status === 409
          ) {
            summary.deferred++;
            continue;
          }
          summary.failures++;
          try {
            const scheduled = await db.runTransaction(async (tx) => {
              assertOwner((await tx.get(ref)).data());
              const current = await tx.get(doc.ref);
              // Never overwrite a concurrent lifecycle transition (including our own failed delete).
              if (
                !current.exists ||
                !current.updateTime?.isEqual(doc.updateTime)
              )
                return false;
              tx.update(doc.ref, {
                cleanupAfter: Timestamp.fromMillis(now() + 15 * 60_000),
              });
              return true;
            });
            if (scheduled) summary.retryScheduled++;
            else summary.retryUnchanged++;
            log({
              event: "attachment_cleanup_failed",
              code: errorCode(error),
              retry: scheduled ? "scheduled" : "journal_changed",
            });
          } catch (retryError) {
            summary.retryWriteFailures++;
            log({
              event: "attachment_retry_write_failed",
              code: errorCode(retryError),
            });
          }
        }
      }
      cursor = last;
      if (summary.status !== "running" || page.size < limit) break;
    }
    const remaining = await due(Timestamp.fromMillis(now())).limit(1).get();
    const oldest = remaining.docs[0]?.data().cleanupAfter;
    summary.oldestDueAt =
      oldest instanceof Timestamp ? oldest.toMillis() : null;
    if (signal?.aborted && summary.status === "running") {
      summary.status = "interrupted";
      summary.reason = "signal";
    }
    if (summary.status === "running")
      summary.status = summary.failures ? "failed" : "succeeded";
  } catch (error) {
    summary.status = "failed";
    summary.failures++;
    summary.reason = lost ? "lease_lost" : "worker_error";
    log({
      event: "reconciliation_error",
      reason: summary.reason,
      code: errorCode(error),
    });
  } finally {
    if (timer) clearInterval(timer);
    await heartbeat;
    if (lost) {
      summary.status = "failed";
      summary.reason = "heartbeat_or_lease_failure";
      summary.failures++;
    }
    if (apply && owned) {
      try {
        await db.runTransaction(async (tx) => {
          assertOwner((await tx.get(ref)).data());
          tx.update(ref, {
            status: summary.status,
            progress: { ...summary },
            leaseUntil: Timestamp.fromMillis(0),
            lastCompletedAt: Timestamp.fromMillis(now()),
            lastResult: { ...summary },
            ...(summary.status === "succeeded"
              ? { lastSuccessfulAt: Timestamp.fromMillis(now()) }
              : {}),
          });
        });
      } catch {
        summary.status = "failed";
        summary.failures++;
        summary.reason = "status_write_or_lease_failure";
        log({ event: "maintenance_status_write_failed" });
      }
    }
  }
  log({ event: "reconciliation_finished", apply, ...summary });
  return summary;
}
