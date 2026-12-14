import { afterEach, describe, expect, it, vi } from "vitest";
import { Timestamp, type Firestore } from "firebase-admin/firestore";
vi.mock("server-only", () => ({}));
vi.mock("@/lib/files/lifecycle", () => ({ reconcileAttachment: vi.fn() }));
import {
  MAINTENANCE_PATH,
  runAttachmentReconciliation,
  type ReconciliationOptions,
} from "@/lib/files/reconciliation";

type Data = Record<string, unknown>;
/** Transaction-serialized in-memory Firestore fixture; snapshots retain original sort/update values. */
function fixture(count = 1) {
  let clock = 2_000_000;
  let revision = 1;
  const rows = new Map<string, { data: Data; version: number }>();
  let failWrite: ((path: string, data: Data) => boolean) | undefined;
  let failQuery = false;
  let stuckCursor = false;
  const set = (path: string, data: Data) =>
    rows.set(path, { data: { ...data }, version: revision++ });
  const ref = (path: string) => ({
    path,
    collection: (name: string) => ({
      doc: (id: string) => ref(`${path}/${name}/${id}`),
    }),
  });
  const snapshot = (path: string) => {
    const row = rows.get(path);
    const data = row ? { ...row.data } : undefined;
    return {
      ref: ref(path),
      exists: !!row,
      updateTime: row ? Timestamp.fromMillis(row.version) : undefined,
      data: () => data,
    };
  };
  let queue = Promise.resolve();
  const db = {
    doc: ref,
    runTransaction: <T>(
      fn: (tx: {
        get: (r: { path: string }) => Promise<ReturnType<typeof snapshot>>;
        set: (
          r: { path: string },
          data: Data,
          options?: { merge: boolean },
        ) => void;
        update: (r: { path: string }, data: Data) => void;
      }) => Promise<T>,
    ) => {
      const result = queue.then(async () => {
        const writes: { path: string; data: Data; merge: boolean }[] = [];
        const value = await fn({
          get: async (r) => snapshot(r.path),
          set: (r, data, options) => {
            writes.push({ path: r.path, data, merge: !!options?.merge });
          },
          update: (r, data) => {
            writes.push({ path: r.path, data, merge: true });
          },
        });
        if (writes.some((w) => failWrite?.(w.path, w.data)))
          throw new Error("injected write failure");
        for (const w of writes)
          set(w.path, {
            ...(w.merge ? rows.get(w.path)?.data : {}),
            ...w.data,
          });
        return value;
      });
      queue = result.then(
        () => undefined,
        () => undefined,
      );
      return result;
    },
    collectionGroup: () => {
      let cutoff = Infinity;
      let cursor: ReturnType<typeof snapshot> | undefined;
      let max = 100;
      const query = {
        where: (_field: string, _op: string, value: Timestamp) => {
          cutoff = value.toMillis();
          return query;
        },
        orderBy: () => query,
        startAfter: (value: ReturnType<typeof snapshot>) => {
          cursor = value;
          return query;
        },
        limit: (value: number) => {
          max = value;
          return query;
        },
        get: async () => {
          if (failQuery) throw new Error("private error containing secrets");
          const docs = [...rows.keys()]
            .filter((p) => p.split("/").at(-2) === "attachments")
            .map(snapshot)
            .filter(
              (d) =>
                d.data()?.cleanupAfter instanceof Timestamp &&
                (d.data()!.cleanupAfter as Timestamp).toMillis() <= cutoff,
            )
            .sort(
              (a, b) =>
                (a.data()!.cleanupAfter as Timestamp).toMillis() -
                  (b.data()!.cleanupAfter as Timestamp).toMillis() ||
                a.ref.path.localeCompare(b.ref.path),
            )
            .filter(
              (d) =>
                !cursor ||
                stuckCursor ||
                (d.data()!.cleanupAfter as Timestamp).toMillis() >
                  (cursor.data()!.cleanupAfter as Timestamp).toMillis() ||
                ((d.data()!.cleanupAfter as Timestamp).toMillis() ===
                  (cursor.data()!.cleanupAfter as Timestamp).toMillis() &&
                  d.ref.path.localeCompare(cursor.ref.path) > 0),
            )
            .slice(0, max);
          return { docs, empty: docs.length === 0, size: docs.length };
        },
      };
      return query;
    },
  };
  const paths = Array.from({ length: count }, (_, i) => {
    const id = i.toString(16).padStart(32, "0");
    const recordId = "R".repeat(20);
    const path = `users/alice/academicRecords/${recordId}/attachments/${id}`;
    set(path, {
      id,
      recordId,
      ownerUid: "alice",
      schemaVersion: 1,
      state: "pending",
      cleanupAfter: Timestamp.fromMillis(1000),
    });
    return path;
  });
  const log = vi.fn();
  const reconcile = vi.fn(async (context: { ref: { path: string } }) => {
    const data = { ...rows.get(context.ref.path)!.data };
    delete data.cleanupAfter;
    set(context.ref.path, data);
    return "processed";
  });
  const run = (options: Partial<ReconciliationOptions> = {}) =>
    runAttachmentReconciliation({
      db: db as unknown as Firestore,
      apply: true,
      now: () => clock,
      reconcile,
      log,
      ...options,
    });
  return {
    rows,
    set,
    paths,
    run,
    reconcile,
    log,
    db,
    advance: (ms: number) => {
      clock += ms;
    },
    now: () => clock,
    failWrites: (predicate: typeof failWrite) => {
      failWrite = predicate;
    },
    failQueries: () => {
      failQuery = true;
    },
    stuck: () => {
      stuckCursor = true;
    },
  };
}

afterEach(() => vi.useRealTimers());
describe("bounded attachment maintenance", () => {
  it("processes 251 journals in stable batches despite identical sort values and mutated documents", async () => {
    const f = fixture(251);
    const result = await f.run();
    expect(result).toMatchObject({
      status: "succeeded",
      inspected: 251,
      processed: 251,
      oldestDueAt: null,
    });
    expect(new Set(f.reconcile.mock.calls.map(([c]) => c.ref.path)).size).toBe(
      251,
    );
    expect(f.rows.get(MAINTENANCE_PATH)?.data).toMatchObject({
      status: "succeeded",
      lastResult: result,
    });
  });
  it("skips live leases and scans past a full page of unchanged journals", async () => {
    const f = fixture(105);
    for (const p of f.paths.slice(0, 100))
      f.set(p, {
        ...f.rows.get(p)!.data,
        state: "finalizing",
        leaseUntil: Timestamp.fromMillis(f.now() + 1000),
      });
    const result = await f.run();
    expect(result).toMatchObject({
      status: "succeeded",
      inspected: 105,
      deferred: 100,
      processed: 5,
      oldestDueAt: 1000,
    });
    expect(f.reconcile).toHaveBeenCalledTimes(5);
  });
  it("permits expired attachment leases without changing the lifecycle implementation", async () => {
    const f = fixture();
    f.set(f.paths[0], {
      ...f.rows.get(f.paths[0])!.data,
      state: "deleting",
      leaseUntil: Timestamp.fromMillis(0),
    });
    expect(await f.run()).toMatchObject({ processed: 1, deferred: 0 });
  });
  it("does not modify journals, coordination, or quarantine during dry-run", async () => {
    const f = fixture(110);
    f.set("other/x/attachments/bad", {
      cleanupAfter: Timestamp.fromMillis(1000),
    });
    const before = [...f.rows.entries()];
    expect(await f.run({ apply: false })).toMatchObject({
      inspected: 111,
      malformed: 1,
      processed: 0,
    });
    expect([...f.rows.entries()]).toEqual(before);
    expect(f.reconcile).not.toHaveBeenCalled();
  });
  it("retains malformed journals and objects, records quarantine, and continues beyond them", async () => {
    const f = fixture(102);
    f.set(f.paths[0], { ...f.rows.get(f.paths[0])!.data, ownerUid: "mallory" });
    const result = await f.run();
    expect(result).toMatchObject({
      status: "failed",
      malformed: 1,
      failures: 1,
      processed: 101,
    });
    const quarantined = [...f.rows.entries()].find(([p]) =>
      p.includes("/quarantine/"),
    );
    expect(quarantined?.[1].data).toMatchObject({
      path: f.paths[0],
      reason: "invalid_journal",
    });
    expect(f.rows.get(f.paths[0])?.data.ownerUid).toBe("mallory");
  });
  it("reports quarantine write failure and leaves the journal available for recovery", async () => {
    const f = fixture();
    f.set(f.paths[0], { ...f.rows.get(f.paths[0])!.data, state: "unexpected" });
    f.failWrites((path) => path.includes("/quarantine/"));
    expect(await f.run()).toMatchObject({
      status: "failed",
      reason: "worker_error",
      malformed: 1,
    });
    expect(f.rows.get(f.paths[0])?.data.cleanupAfter).toBeInstanceOf(Timestamp);
  });
  it("schedules a failed unchanged journal for retry without reporting success", async () => {
    const f = fixture();
    const result = await f.run({
      reconcile: async () => {
        throw new Error("storage failure");
      },
    });
    expect(result).toMatchObject({
      status: "failed",
      failures: 1,
      retryScheduled: 1,
      retryWriteFailures: 0,
    });
    expect(
      (f.rows.get(f.paths[0])!.data.cleanupAfter as Timestamp).toMillis(),
    ).toBe(f.now() + 15 * 60_000);
  });
  it("reports a retry-write failure accurately and preserves recoverable due work", async () => {
    const f = fixture();
    f.failWrites((p) => p === f.paths[0]);
    const result = await f.run({
      reconcile: async () => {
        throw new Error("storage failure");
      },
    });
    expect(result).toMatchObject({
      status: "failed",
      retryScheduled: 0,
      retryWriteFailures: 1,
    });
    expect(
      (f.rows.get(f.paths[0])!.data.cleanupAfter as Timestamp).toMillis(),
    ).toBe(1000);
    expect(f.log).toHaveBeenCalledWith({
      event: "attachment_retry_write_failed",
      code: "unknown",
    });
  });
  it("does not overwrite cleanup scheduling changed by a concurrent lifecycle operation", async () => {
    const f = fixture();
    const next = Timestamp.fromMillis(f.now() + 60_000);
    const result = await f.run({
      reconcile: async () => {
        f.set(f.paths[0], {
          ...f.rows.get(f.paths[0])!.data,
          state: "deleting",
          cleanupAfter: next,
        });
        throw new Error("failed after state transition");
      },
    });
    expect(result).toMatchObject({ retryScheduled: 0, retryUnchanged: 1 });
    expect(f.rows.get(f.paths[0])!.data.cleanupAfter).toEqual(next);
  });
  it("treats a raced lifecycle claim as deferred without rescheduling it", async () => {
    const f = fixture();
    expect(
      await f.run({
        reconcile: async () => {
          throw { status: 409 };
        },
      }),
    ).toMatchObject({ deferred: 1, failures: 0, retryScheduled: 0 });
  });
  it("bounds work and reports backlog when the journal limit is reached", async () => {
    const f = fixture(105);
    expect(await f.run({ maxJournals: 100 })).toMatchObject({
      status: "incomplete",
      reason: "journal_limit",
      processed: 100,
      oldestDueAt: 1000,
    });
    expect(await f.run()).toMatchObject({ status: "succeeded", processed: 5 });
  });
  it("does not report incomplete work when the exact limit drains the scan", async () => {
    const f = fixture(100);
    expect(await f.run({ maxJournals: 100 })).toMatchObject({
      status: "succeeded",
      processed: 100,
    });
  });
  it("stops starting operations at the time budget and recovers on the next run", async () => {
    const f = fixture(3);
    expect(
      await f.run({
        budgetMs: 10,
        reconcile: async (context) => {
          await f.reconcile(context);
          f.advance(10);
        },
      }),
    ).toMatchObject({
      status: "incomplete",
      reason: "time_budget",
      processed: 1,
    });
    expect(await f.run()).toMatchObject({ processed: 2, status: "succeeded" });
  });
  it("handles an empty collection", async () => {
    expect(await fixture(0).run()).toMatchObject({
      status: "succeeded",
      inspected: 0,
      oldestDueAt: null,
    });
  });
  it("detects a non-advancing query cursor rather than looping forever", async () => {
    const f = fixture(100);
    f.stuck();
    expect(await f.run({ reconcile: async () => "leased" })).toMatchObject({
      status: "failed",
      reason: "worker_error",
      inspected: 100,
    });
  });
  it("records query errors without exposing raw credential/error contents", async () => {
    const f = fixture();
    f.failQueries();
    expect(await f.run()).toMatchObject({
      status: "failed",
      reason: "worker_error",
    });
    expect(JSON.stringify(f.log.mock.calls)).not.toContain("secrets");
    expect(f.rows.get(MAINTENANCE_PATH)?.data.status).toBe("failed");
  });
});

describe("maintenance coordination and crash recovery", () => {
  it("allows only one of two concurrent apply runs to process attachments", async () => {
    const f = fixture();
    let release!: () => void;
    const gate = new Promise<void>((resolve) => {
      release = resolve;
    });
    const first = f.run({
      reconcile: async (context) => {
        await gate;
        return f.reconcile(context);
      },
    });
    await vi.waitFor(() => expect(f.rows.has(MAINTENANCE_PATH)).toBe(true));
    expect(await f.run()).toMatchObject({ status: "locked", processed: 0 });
    release();
    expect(await first).toMatchObject({ status: "succeeded", processed: 1 });
  });
  it("blocks an unexpired crashed run, then recovers automatically after lease expiry", async () => {
    const f = fixture();
    f.set(MAINTENANCE_PATH, {
      runId: "crashed",
      status: "running",
      leaseUntil: Timestamp.fromMillis(f.now() + 100),
    });
    expect(await f.run()).toMatchObject({ status: "locked" });
    f.advance(101);
    const result = await f.run();
    expect(result).toMatchObject({ status: "succeeded", processed: 1 });
    expect(result.runId).not.toBe("crashed");
  });
  it("does not renew or overwrite another owner's lease after ownership is lost", async () => {
    const f = fixture(2);
    const result = await f.run({
      reconcile: async () => {
        f.set(MAINTENANCE_PATH, {
          runId: "replacement",
          status: "running",
          leaseUntil: Timestamp.fromMillis(f.now() + 1000),
        });
      },
    });
    expect(result.status).toBe("failed");
    expect(result.processed).toBe(1);
    expect(f.rows.get(MAINTENANCE_PATH)?.data.runId).toBe("replacement");
    expect(f.rows.get(MAINTENANCE_PATH)?.data.status).toBe("running");
  });
  it("renews the lease while an attachment operation is awaiting storage", async () => {
    vi.useFakeTimers();
    const f = fixture();
    let release!: () => void;
    const gate = new Promise<void>((resolve) => {
      release = resolve;
    });
    const run = f.run({
      heartbeatMs: 10,
      reconcile: async (context) => {
        await gate;
        return f.reconcile(context);
      },
    });
    await vi.advanceTimersByTimeAsync(1);
    const before = (
      f.rows.get(MAINTENANCE_PATH)!.data.leaseUntil as Timestamp
    ).toMillis();
    f.advance(25);
    await vi.advanceTimersByTimeAsync(20);
    expect(
      (f.rows.get(MAINTENANCE_PATH)!.data.leaseUntil as Timestamp).toMillis(),
    ).toBeGreaterThan(before);
    release();
    expect(await run).toMatchObject({ status: "succeeded" });
  });
  it("fails closed on heartbeat failure and starts no further attachments", async () => {
    vi.useFakeTimers();
    const f = fixture(2);
    let release!: () => void;
    const gate = new Promise<void>((resolve) => {
      release = resolve;
    });
    const run = f.run({
      heartbeatMs: 10,
      reconcile: async (context) => {
        await gate;
        return f.reconcile(context);
      },
    });
    await vi.advanceTimersByTimeAsync(1);
    f.failWrites((p, data) => p === MAINTENANCE_PATH && "heartbeatAt" in data);
    await vi.advanceTimersByTimeAsync(20);
    release();
    expect(await run).toMatchObject({ status: "failed", processed: 1 });
    expect(f.reconcile).toHaveBeenCalledTimes(1);
  });
  it("reports final status-write failure and leaves the lease to expire", async () => {
    const f = fixture();
    f.failWrites(
      (p, data) => p === MAINTENANCE_PATH && "lastCompletedAt" in data,
    );
    expect(await f.run()).toMatchObject({
      status: "failed",
      reason: "status_write_or_lease_failure",
    });
    expect(f.rows.get(MAINTENANCE_PATH)?.data.status).toBe("running");
  });
  it("handles SIGTERM-style cancellation without starting another operation", async () => {
    const f = fixture(2);
    const controller = new AbortController();
    expect(
      await f.run({
        signal: controller.signal,
        reconcile: async (context) => {
          await f.reconcile(context);
          controller.abort();
        },
      }),
    ).toMatchObject({ status: "interrupted", processed: 1 });
    expect(await f.run()).toMatchObject({ status: "succeeded", processed: 1 });
  });
  it("cannot renew its own expired lease and a later invocation recovers", async () => {
    const f = fixture(2);
    expect(
      await f.run({
        reconcile: async (context) => {
          await f.reconcile(context);
          f.advance(21 * 60_000);
        },
      }),
    ).toMatchObject({ status: "failed", processed: 1 });
    expect(await f.run()).toMatchObject({ status: "succeeded", processed: 1 });
  });
  it("fails closed on a malformed coordination document", async () => {
    const f = fixture();
    f.set(MAINTENANCE_PATH, { runId: "unknown", leaseUntil: "invalid" });
    expect(await f.run()).toMatchObject({ status: "failed", processed: 0 });
    expect(f.reconcile).not.toHaveBeenCalled();
    expect(f.rows.get(MAINTENANCE_PATH)?.data.leaseUntil).toBe("invalid");
  });
  it("does not process attachments when acquiring the lease fails", async () => {
    const f = fixture();
    f.failWrites((path) => path === MAINTENANCE_PATH);
    expect(await f.run()).toMatchObject({ status: "failed", processed: 0 });
    expect(f.reconcile).not.toHaveBeenCalled();
  });
  it("reports safe SDK codes without raw error messages", async () => {
    const f = fixture();
    await f.run({
      reconcile: async () => {
        throw Object.assign(new Error("private URL"), { code: 7 });
      },
    });
    expect(f.log).toHaveBeenCalledWith({
      event: "attachment_cleanup_failed",
      code: "7",
      retry: "scheduled",
    });
    expect(JSON.stringify(f.log.mock.calls)).not.toContain("private URL");
  });
  it("records interruption even if termination arrives during the last attachment", async () => {
    const f = fixture();
    const controller = new AbortController();
    expect(
      await f.run({
        signal: controller.signal,
        reconcile: async (context) => {
          await f.reconcile(context);
          controller.abort();
        },
      }),
    ).toMatchObject({ status: "interrupted", processed: 1 });
  });
  it("rejects invalid limits before acquiring a lease", async () => {
    const f = fixture();
    await expect(f.run({ leaseMs: 10 })).rejects.toThrow(
      "Invalid reconciliation limits",
    );
    expect(f.rows.has(MAINTENANCE_PATH)).toBe(false);
  });
});
