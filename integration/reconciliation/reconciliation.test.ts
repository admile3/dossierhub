import { createHash } from "node:crypto";
import { deleteApp } from "firebase-admin/app";
import { Timestamp } from "firebase-admin/firestore";
import {
  afterAll,
  afterEach,
  beforeEach,
  describe,
  expect,
  it,
  vi,
} from "vitest";
import { adminApp, adminServices } from "./admin";
import { emulatorTarget } from "./isolation";
import { attachmentBucket, attachmentPaths } from "@/lib/files/storage";
import { reconcileAttachment } from "@/lib/files/lifecycle";
import {
  MAINTENANCE_PATH,
  runAttachmentReconciliation,
  type ReconciliationOptions,
} from "@/lib/files/reconciliation";

const db = adminServices().db;
const bucket = attachmentBucket();
const recordId = "R".repeat(20);
const bytes = Buffer.from("%PDF-1.7\nDisposable emulator fixture\n%%EOF");
let serial = 0;
async function journal(
  state = "pending",
  options: {
    due?: boolean;
    uid?: string;
    archived?: boolean;
    lease?: number;
  } = {},
) {
  const id = (++serial).toString(16).padStart(32, "0");
  const uid = options.uid ?? "emulator-owner";
  const parent = db.doc(`users/${uid}/academicRecords/${recordId}`);
  await parent.set({
    ownerUid: uid,
    status: options.archived ? "archived" : "active",
  });
  const ref = parent.collection("attachments").doc(id);
  await ref.set({
    schemaVersion: 1,
    id,
    ownerUid: uid,
    recordId,
    state,
    filename: "fixture.pdf",
    displayName: "fixture.pdf",
    size: bytes.length,
    mime: "application/pdf",
    operation: "fixture-operation",
    sha256: createHash("sha256").update(bytes).digest("hex"),
    cleanupAfter: Timestamp.fromMillis(
      options.due === false ? Date.now() + 3600000 : 1000,
    ),
    leaseUntil: Timestamp.fromMillis(options.lease ?? 0),
  });
  return { id, uid, recordId, ref, paths: attachmentPaths(uid, recordId, id) };
}
async function objects(j: Awaited<ReturnType<typeof journal>>, final = false) {
  await bucket.file(j.paths.staging).save(bytes, { resumable: false });
  if (final) {
    await bucket.file(j.paths.final).save(bytes, { resumable: false });
    const [metadata] = await bucket.file(j.paths.final).getMetadata();
    await j.ref.update({ generation: String(metadata.generation) });
  }
}
const run = (options: Partial<ReconciliationOptions> = {}) =>
  runAttachmentReconciliation({ db, apply: true, log: () => {}, ...options });
async function snapshot() {
  const rows = await db.collectionGroup("attachments").get();
  const maintenance = await db.doc(MAINTENANCE_PATH).get();
  const quarantine = await db
    .doc(MAINTENANCE_PATH)
    .collection("quarantine")
    .get();
  const [files] = await bucket.getFiles();
  return {
    rows: rows.docs
      .map((d) => ({ path: d.ref.path, data: d.data(), update: d.updateTime }))
      .sort((a, b) => a.path.localeCompare(b.path)),
    maintenance: maintenance.data(),
    quarantine: quarantine.docs.map((d) => d.data()),
    files: await Promise.all(
      files.map(async (file) => {
        const [data] = await file.download();
        const [metadata] = await file.getMetadata();
        return { name: file.name, generation: metadata.generation, data };
      }),
    ),
  };
}
beforeEach(async () => {
  vi.restoreAllMocks();
  const response = await fetch(
    `http://${emulatorTarget.firestore}/emulator/v1/projects/${emulatorTarget.project}/databases/(default)/documents`,
    { method: "DELETE" },
  );
  expect(response.ok).toBe(true);
  await bucket.deleteFiles({ force: true });
  serial = 0;
});
afterEach(() => vi.restoreAllMocks());
afterAll(async () => {
  await db.terminate();
  await deleteApp(adminApp());
});

describe("real emulator SDK reconciliation", () => {
  it("performs a nonempty dry-run without journal, object, coordination or quarantine writes", async () => {
    const pending = await journal();
    await objects(pending);
    const ready = await journal("ready");
    await objects(ready, true);
    await journal("deleting", { lease: Date.now() + 600000 });
    await journal("pending", { due: false });
    const before = await snapshot();
    expect(await run({ apply: false })).toMatchObject({
      status: "succeeded",
      inspected: 3,
      processed: 0,
      deferred: 1,
      retryScheduled: 0,
    });
    expect(await snapshot()).toEqual(before);
  });
  it("cleans abandoned uploads and tolerates already missing objects while retaining tombstones", async () => {
    const pending = await journal();
    await objects(pending);
    const missing = await journal();
    expect(await run()).toMatchObject({ status: "succeeded", processed: 2 });
    expect((await pending.ref.get()).data()?.state).toBe("deleted");
    expect((await missing.ref.get()).data()?.state).toBe("deleted");
    expect((await bucket.getFiles())[0]).toHaveLength(0);
  });
  it("preserves final bytes, generations, ready metadata and archived records across users", async () => {
    const active = await journal("ready");
    const archived = await journal("ready", {
      uid: "second-owner",
      archived: true,
    });
    for (const j of [active, archived]) await objects(j, true);
    const before = await Promise.all(
      [active, archived].map((j) => j.ref.get()),
    );
    const archivedParent = await archived.ref.parent.parent!.get();
    expect(await run()).toMatchObject({ processed: 2, status: "succeeded" });
    for (const [i, j] of [active, archived].entries()) {
      expect((await bucket.file(j.paths.staging).exists())[0]).toBe(false);
      expect((await bucket.file(j.paths.final).download())[0]).toEqual(bytes);
      const { cleanupAfter: ignored, ...expected } = before[i].data()!;
      expect(ignored).toBeInstanceOf(Timestamp);
      expect((await j.ref.get()).data()).toEqual(expected);
      expect(
        String((await bucket.file(j.paths.final).getMetadata())[0].generation),
      ).toBe(expected.generation);
    }
    expect((await archived.ref.parent.parent!.get()).data()).toEqual(
      archivedParent.data(),
    );
  });
  it("cleans a deleted tombstone's late objects and journals another cleanup pass", async () => {
    const j = await journal("deleted");
    await objects(j, true);
    expect(await run()).toMatchObject({ status: "succeeded", processed: 1 });
    expect((await bucket.getFiles())[0]).toHaveLength(0);
    const data = (await j.ref.get()).data()!;
    expect(data.state).toBe("deleted");
    expect(data.cleanupAfter.toMillis()).toBeGreaterThan(
      Date.now() + 23 * 3600000,
    );
    expect(await run()).toMatchObject({ inspected: 0, processed: 0 });
  });
  it("processes 105 journals with identical due values across actual snapshot cursor pages", async () => {
    const rows = [];
    for (let i = 0; i < 105; i++) rows.push(await journal());
    expect(await run()).toMatchObject({
      status: "succeeded",
      inspected: 105,
      processed: 105,
    });
    expect(
      (await db.getAll(...rows.map((j) => j.ref))).every(
        (d) => d.data()?.state === "deleted",
      ),
    ).toBe(true);
  });
  it("defers active attachment leases and processes expired ones without touching the active object", async () => {
    const live = await journal("finalizing", { lease: Date.now() + 600000 });
    await objects(live);
    const expired = await journal("deleting", { lease: 0 });
    await objects(expired);
    const before = await live.ref.get();
    expect(await run()).toMatchObject({
      status: "succeeded",
      deferred: 1,
      processed: 1,
    });
    expect((await live.ref.get()).updateTime).toEqual(before.updateTime);
    expect((await bucket.file(live.paths.staging).exists())[0]).toBe(true);
    expect((await expired.ref.get()).data()?.state).toBe("deleted");
  });
  it("coordinates competing apply attempts through real Firestore transactions", async () => {
    await journal();
    let release!: () => void;
    let entered!: () => void;
    const gate = new Promise<void>((resolve) => {
      release = resolve;
    });
    const started = new Promise<void>((resolve) => {
      entered = resolve;
    });
    const reconcile = vi.fn(
      async (context: Parameters<typeof reconcileAttachment>[0]) => {
        entered();
        await gate;
        return reconcileAttachment(context);
      },
    );
    const first = run({ reconcile });
    try {
      await Promise.race([
        started,
        first.then(() => {
          throw new Error("Owner never entered cleanup");
        }),
      ]);
      expect(await run()).toMatchObject({ status: "locked", processed: 0 });
    } finally {
      release();
    }
    expect(await first).toMatchObject({ status: "succeeded", processed: 1 });
    expect(reconcile).toHaveBeenCalledTimes(1);
  });
  it("recovers from an expired global lease but never takes a live crashed owner's lock", async () => {
    const j = await journal();
    await objects(j);
    await db.doc(MAINTENANCE_PATH).set({
      runId: "crashed-owner",
      leaseUntil: Timestamp.fromMillis(Date.now() + 600000),
    });
    expect(await run()).toMatchObject({ status: "locked", processed: 0 });
    expect((await j.ref.get()).data()?.state).toBe("pending");
    // Simulate time passing only in the disposable emulator coordination fixture.
    await db
      .doc(MAINTENANCE_PATH)
      .update({ leaseUntil: Timestamp.fromMillis(0) });
    expect(await run()).toMatchObject({ status: "succeeded", processed: 1 });
    expect((await j.ref.get()).data()?.state).toBe("deleted");
  });
  it("retains malformed journals/objects, writes quarantine, and continues to valid work", async () => {
    const bad = await journal();
    await objects(bad);
    await bad.ref.update({ ownerUid: "wrong-owner" });
    const valid = await journal();
    const before = await bad.ref.get();
    expect(await run()).toMatchObject({
      status: "failed",
      malformed: 1,
      failures: 1,
      processed: 1,
    });
    expect((await bad.ref.get()).updateTime).toEqual(before.updateTime);
    expect((await bucket.file(bad.paths.staging).exists())[0]).toBe(true);
    expect((await valid.ref.get()).data()?.state).toBe("deleted");
    const reports = await db
      .doc(MAINTENANCE_PATH)
      .collection("quarantine")
      .get();
    expect(reports.docs[0].data()).toMatchObject({
      path: bad.ref.path,
      reason: "invalid_journal",
    });
  });
  it("persists a failed deletion journal then recovers through real SDK calls", async () => {
    const j = await journal();
    await objects(j);
    // The emulator cannot inject real IAM failures; only this one SDK call fails.
    vi.spyOn(Object.getPrototypeOf(bucket), "getFiles").mockRejectedValueOnce(
      new Error("injected storage outage"),
    );
    expect(await run()).toMatchObject({
      status: "failed",
      failures: 1,
      retryUnchanged: 1,
    });
    const failed = (await j.ref.get()).data()!;
    expect(failed.state).toBe("deleting");
    expect(failed.cleanupAfter.toMillis()).toBeGreaterThan(
      Date.now() + 50 * 60000,
    );
    expect((await bucket.file(j.paths.staging).exists())[0]).toBe(true);
    vi.restoreAllMocks();
    // Advance only disposable emulator fixture eligibility instead of waiting an hour.
    await j.ref.update({ cleanupAfter: Timestamp.fromMillis(0) });
    expect(await run()).toMatchObject({ status: "succeeded", processed: 1 });
    expect((await j.ref.get()).data()?.state).toBe("deleted");
    expect((await bucket.getFiles())[0]).toHaveLength(0);
  });
  it("schedules an unchanged failure, does not mistake an immediate empty scan for recovery, then retries", async () => {
    const j = await journal();
    await objects(j);
    expect(
      await run({
        reconcile: async () => {
          throw new Error("injected pre-lifecycle failure");
        },
      }),
    ).toMatchObject({ status: "failed", retryScheduled: 1 });
    const data = (await j.ref.get()).data()!;
    expect(data.state).toBe("pending");
    expect(data.cleanupAfter.toMillis()).toBeGreaterThan(
      Date.now() + 14 * 60000,
    );
    expect(await run()).toMatchObject({
      status: "succeeded",
      inspected: 0,
      processed: 0,
    });
    await j.ref.update({ cleanupAfter: Timestamp.fromMillis(0) });
    expect(await run()).toMatchObject({ status: "succeeded", processed: 1 });
  });
  it("reports a retry-write failure without losing the due journal, allowing later recovery", async () => {
    const j = await journal();
    const original = db.runTransaction.bind(db);
    let failNext = false;
    vi.spyOn(db, "runTransaction").mockImplementation(((
      ...args: Parameters<typeof db.runTransaction>
    ) => {
      if (failNext) {
        failNext = false;
        return Promise.reject(new Error("injected retry write failure"));
      }
      return original(...args);
    }) as typeof db.runTransaction);
    expect(
      await run({
        reconcile: async () => {
          failNext = true;
          throw new Error("injected cleanup failure");
        },
      }),
    ).toMatchObject({
      status: "failed",
      retryScheduled: 0,
      retryWriteFailures: 1,
    });
    expect((await j.ref.get()).data()?.cleanupAfter.toMillis()).toBe(1000);
    vi.restoreAllMocks();
    expect(await run()).toMatchObject({ status: "succeeded", processed: 1 });
  });
});
