import { beforeEach, afterEach, describe, expect, it, vi } from "vitest";
vi.mock("server-only", () => ({}));
const state = vi.hoisted(() => ({
  store: new Map<string, Record<string, unknown>>(),
  objects: new Map<string, { bytes: Buffer; generation: string }>(),
  record: vi.fn(),
  fileCalls: [] as string[],
  policy: vi.fn(),
  signed: vi.fn(),
  copyFailure: false,
  deleteFailure: false,
  commitFailure: false,
  privateFailure: false,
  now: 0,
}));
vi.mock("@/lib/data/academic-records", () => ({
  readAcademicRecord: state.record,
  RecordAccessError: class extends Error {
    constructor(
      public status: number,
      message: string,
    ) {
      super(message);
    }
  },
}));
vi.mock("firebase-admin/firestore", () => ({
  FieldPath: { documentId: () => "__name__" },
  FieldValue: {
    serverTimestamp: () => ({ toDate: () => new Date() }),
    delete: () => undefined,
  },
  Timestamp: {
    fromMillis: (value: number) => ({
      toMillis: () => value,
      toDate: () => new Date(value),
    }),
    now: () => ({ toMillis: () => Date.now() }),
  },
}));
vi.mock("@/lib/firebase/admin", () => {
  const ref = (path: string) => ({
    path,
    id: path.split("/").at(-1),
    get: async () => ({ data: () => state.store.get(path) }),
    create: async (data: Record<string, unknown>) => {
      state.store.set(path, data);
    },
    update: async (data: Record<string, unknown>) => {
      state.store.set(path, { ...state.store.get(path), ...data });
    },
  });
  return {
    adminServices: () => ({
      db: {
        collection: (path: string) => ({
          doc: (id: string) => ref(path + "/" + id),
          orderBy: () => ({
            limit: () => ({
              get: async () => ({
                docs: [...state.store]
                  .filter(([key]) => key.startsWith(path + "/"))
                  .slice(0, 26)
                  .map(([key, data]) => ({
                    id: key.split("/").at(-1),
                    ref: ref(key),
                    data: () => data,
                  })),
              }),
            }),
          }),
        }),
        runTransaction: async (fn: (tx: unknown) => unknown) =>
          fn({
            get: async (r: { path: string }) => ({
              data: () => state.store.get(r.path),
            }),
            update: (r: { path: string }, fields: Record<string, unknown>) => {
              if (state.commitFailure && fields.state === "ready")
                throw Error("commit failed");
              state.store.set(r.path, {
                ...state.store.get(r.path),
                ...fields,
              });
            },
          }),
      },
    }),
  };
});
vi.mock("@/lib/files/storage", () => {
  const paths = (uid: string, recordId: string, id: string) => {
    const base = `users/${uid}/academicRecords/${recordId}/attachments/${id}`;
    return {
      base,
      final: base + "/versions/1",
      staging: "attachment-staging/" + base + "/upload",
    };
  };
  const file = (name: string, options?: { generation?: string }) => {
    state.fileCalls.push(name);
    return {
      name,
      exists: async () => [state.objects.has(name)],
      getMetadata: async () => {
        const object = state.objects.get(name);
        if (!object) throw Error("not found");
        return [{ size: object.bytes.length, generation: object.generation }];
      },
      download: async () => {
        const object = state.objects.get(name);
        if (!object || options?.generation !== object.generation)
          throw Error("generation changed");
        return [object.bytes];
      },
      copy: async (destination: { name: string }, copyOptions: unknown) => {
        if (state.copyFailure) throw Error("copy failed");
        const object = state.objects.get(name)!;
        if (state.objects.has(destination.name))
          throw Error("precondition failed");
        state.objects.set(destination.name, { ...object, generation: "2" });
        state.policy.mock.calls.push(["copyOptions", copyOptions]);
      },
      generateSignedPostPolicyV4: state.policy,
      getSignedUrl: state.signed,
    };
  };
  return {
    attachmentPaths: paths,
    privateAttachmentBucket: async () => {
      if (state.privateFailure) throw Error("not private");
      return { file };
    },
    removeAttachmentObjects: async (prefix: string) => {
      if (state.deleteFailure) throw Error("delete failed");
      for (const key of state.objects.keys())
        if (key.startsWith(prefix)) state.objects.delete(key);
    },
  };
});
import {
  reserveAttachment,
  finalizeAttachment,
  listAttachments,
  renameAttachment,
  removeAttachment,
  attachmentDownload,
} from "@/lib/data/attachments";
import { reconcileAttachment } from "@/lib/files/lifecycle";
import { attachmentPaths } from "@/lib/files/storage";
import { adminServices } from "@/lib/firebase/admin";
import { RecordAccessError } from "@/lib/data/academic-records";
import {
  GET,
  POST,
} from "@/app/api/academic-records/[recordId]/attachments/route";
import {
  DELETE,
  PATCH,
} from "@/app/api/academic-records/[recordId]/attachments/[attachmentId]/route";
import { POST as COMPLETE } from "@/app/api/academic-records/[recordId]/attachments/[attachmentId]/complete/route";
import { GET as CONTENT } from "@/app/api/academic-records/[recordId]/attachments/[attachmentId]/content/route";
const recordId = "A".repeat(20);
const pdf = Buffer.from(
  "%PDF-1.7\n1 0 obj\n<< /Type /Catalog >>\nendobj\n%%EOF\n",
);
const path = (id: string, uid = "owner") =>
  `users/${uid}/academicRecords/${recordId}/attachments/${id}`;
const context = (id = "a".repeat(32)) => ({
  params: Promise.resolve({ recordId, attachmentId: id }),
});
const request = (
  method = "POST",
  body: unknown = {},
  origin = "http://localhost:3000",
) =>
  new Request("http://localhost:3000/api", {
    method,
    headers: { origin, "content-type": "application/json" },
    ...(method !== "GET" ? { body: JSON.stringify(body) } : {}),
  });
async function staged() {
  const result = await reserveAttachment(recordId, {
    filename: "paper.pdf",
    size: pdf.length,
  });
  state.objects.set(attachmentPaths("owner", recordId, result.id).staging, {
    bytes: pdf,
    generation: "1",
  });
  return result.id;
}
beforeEach(() => {
  vi.resetAllMocks();
  state.store.clear();
  state.objects.clear();
  state.fileCalls = [];
  state.copyFailure = false;
  state.deleteFailure = false;
  state.commitFailure = false;
  state.privateFailure = false;
  state.record.mockResolvedValue({
    id: recordId,
    ownerUid: "owner",
    status: "active",
  });
  state.policy.mockResolvedValue([
    {
      url: "https://storage.googleapis.com/private",
      fields: { key: "staging" },
    },
  ]);
  state.signed.mockResolvedValue([
    "https://storage.googleapis.com/private?signed=temporary",
  ]);
  vi.stubEnv("AUTH_ORIGIN", "http://localhost:3000");
});
afterEach(() => vi.unstubAllEnvs());
describe("private attachment lifecycle", () => {
  it("journals before issuing a size-restricted staging-only grant", async () => {
    state.policy.mockImplementation(async (options) => {
      expect(state.store.size).toBe(1);
      expect(options.conditions).toEqual([
        ["content-length-range", 1, 25 * 1024 * 1024],
      ]);
      expect(options.fields["x-goog-meta-firebaseStorageDownloadTokens"]).toBe(
        "",
      );
      return [{ url: "https://storage.googleapis.com/private", fields: {} }];
    });
    const id = await staged();
    expect(state.store.get(path(id))).toMatchObject({
      ownerUid: "owner",
      recordId,
      state: "pending",
    });
    expect(state.fileCalls[0]).toContain("attachment-staging/users/owner/");
  });
  it("validates bytes, copies to an immutable version, and only then marks ready", async () => {
    const id = await staged();
    await finalizeAttachment(recordId, id);
    expect(state.store.get(path(id))).toMatchObject({
      state: "ready",
      generation: "2",
      mime: "application/pdf",
      version: 1,
    });
    expect(state.store.get(path(id))?.sha256).toMatch(/^[a-f0-9]{64}$/);
    expect(
      state.objects.has(attachmentPaths("owner", recordId, id).final),
    ).toBe(true);
    const copied = state.policy.mock.calls.find(
      (call) => call[0] === "copyOptions",
    )?.[1];
    expect(copied).toMatchObject({
      preconditionOpts: { ifGenerationMatch: 0 },
      metadata: { dossierhubAttachmentId: id },
      cacheControl: "private, no-store",
    });
  });
  it("never lets a replayed staging upload replace verified content", async () => {
    const id = await staged();
    await finalizeAttachment(recordId, id);
    state.objects.set(attachmentPaths("owner", recordId, id).staging, {
      bytes: Buffer.from("malicious"),
      generation: "3",
    });
    await finalizeAttachment(recordId, id);
    expect(
      state.objects.get(attachmentPaths("owner", recordId, id).final)?.bytes,
    ).toEqual(pdf);
  });
  it("keeps rejected bytes unavailable and tracked for deletion", async () => {
    const id = await staged();
    state.objects.set(attachmentPaths("owner", recordId, id).staging, {
      bytes: Buffer.alloc(pdf.length),
      generation: "1",
    });
    await expect(finalizeAttachment(recordId, id)).rejects.toMatchObject({
      status: 400,
    });
    expect(state.store.get(path(id))?.state).toBe("failed");
    await expect(
      attachmentDownload(recordId, id, "view"),
    ).rejects.toMatchObject({ status: 409 });
  });
  it("fails closed when bucket privacy requirements are unmet", async () => {
    state.privateFailure = true;
    await expect(
      reserveAttachment(recordId, { filename: "paper.pdf", size: pdf.length }),
    ).rejects.toThrow();
    expect(state.store.size).toBe(0);
  });
  it("can retry a failed copy without losing the journal", async () => {
    const id = await staged();
    state.copyFailure = true;
    await expect(finalizeAttachment(recordId, id)).rejects.toMatchObject({
      status: 503,
    });
    expect(state.store.get(path(id))?.state).toBe("pending");
    state.copyFailure = false;
    await finalizeAttachment(recordId, id);
    expect(state.store.get(path(id))?.state).toBe("ready");
  });
  it("recovers when copy succeeded but the ready metadata commit failed", async () => {
    const id = await staged();
    state.commitFailure = true;
    await expect(finalizeAttachment(recordId, id)).rejects.toMatchObject({
      status: 503,
    });
    expect(
      state.objects.has(attachmentPaths("owner", recordId, id).final),
    ).toBe(true);
    expect(state.store.get(path(id))?.state).toBe("pending");
    state.commitFailure = false;
    await finalizeAttachment(recordId, id);
    expect(state.store.get(path(id))?.state).toBe("ready");
  });
  it("signs generation-specific short-lived private downloads and renames only metadata", async () => {
    const id = await staged();
    await finalizeAttachment(recordId, id);
    await renameAttachment(recordId, id, { displayName: "New name" });
    await attachmentDownload(recordId, id, "download");
    expect(state.signed).toHaveBeenCalledWith(
      expect.objectContaining({
        action: "read",
        queryParams: { generation: "2" },
        responseDisposition: expect.stringContaining("New%20name.pdf"),
      }),
    );
    expect(state.store.get(path(id))?.filename).toBe("paper.pdf");
    expect(state.objects.size).toBe(2);
  });
  it("preserves attachments on archived records", async () => {
    const id = await staged();
    await finalizeAttachment(recordId, id);
    state.record.mockResolvedValue({
      id: recordId,
      ownerUid: "owner",
      status: "archived",
    });
    expect((await listAttachments(recordId)).attachments).toHaveLength(1);
    await attachmentDownload(recordId, id, "view");
  });
  it("makes deletion retryable, blocks downloads while deleting, and keeps a tombstone for replay cleanup", async () => {
    const id = await staged();
    await finalizeAttachment(recordId, id);
    state.deleteFailure = true;
    await expect(removeAttachment(recordId, id)).rejects.toMatchObject({
      status: 503,
    });
    expect(state.store.get(path(id))?.state).toBe("deleting");
    await expect(
      attachmentDownload(recordId, id, "view"),
    ).rejects.toMatchObject({ status: 409 });
    state.deleteFailure = false;
    await removeAttachment(recordId, id);
    expect(state.objects.size).toBe(0);
    expect(state.store.get(path(id))?.state).toBe("deleted");
    expect((await listAttachments(recordId)).attachments).toEqual([]);
  });
  it("cleans late staging replays from an expired tombstone", async () => {
    const id = await staged();
    await removeAttachment(recordId, id);
    const row = state.store.get(path(id))!;
    row.cleanupAfter = { toMillis: () => 0 };
    state.objects.set(attachmentPaths("owner", recordId, id).staging, {
      bytes: pdf,
      generation: "3",
    });
    await reconcileAttachment({
      uid: "owner",
      recordId,
      id,
      ref: adminServices()
        .db.collection(`users/owner/academicRecords/${recordId}/attachments`)
        .doc(id),
    });
    expect(state.objects.size).toBe(0);
  });
  it("reconciles an abandoned expired upload without leaving its object untracked", async () => {
    const id = await staged();
    state.store.get(path(id))!.cleanupAfter = { toMillis: () => 0 };
    await reconcileAttachment({
      uid: "owner",
      recordId,
      id,
      ref: adminServices()
        .db.collection(`users/owner/academicRecords/${recordId}/attachments`)
        .doc(id),
    });
    expect(state.objects.size).toBe(0);
    expect(state.store.get(path(id))?.state).toBe("deleted");
  });
  it("cleans ready-file staging while preserving verified evidence and its generation", async () => {
    const id = await staged();
    await finalizeAttachment(recordId, id);
    state.store.get(path(id))!.cleanupAfter = { toMillis: () => 0 };
    const context = {
      uid: "owner",
      recordId,
      id,
      ref: adminServices()
        .db.collection(`users/owner/academicRecords/${recordId}/attachments`)
        .doc(id),
    };
    await reconcileAttachment(context);
    await reconcileAttachment(context);
    expect(
      state.objects.has(attachmentPaths("owner", recordId, id).staging),
    ).toBe(false);
    expect(
      state.objects.has(attachmentPaths("owner", recordId, id).final),
    ).toBe(true);
    expect(state.store.get(path(id))).toMatchObject({
      state: "ready",
      generation: "2",
    });
    await attachmentDownload(recordId, id, "download");
  });
  it("blocks concurrent operations under an active verification lease", async () => {
    const id = await staged();
    Object.assign(state.store.get(path(id))!, {
      state: "finalizing",
      leaseUntil: { toMillis: () => Date.now() + 60000 },
    });
    await expect(removeAttachment(recordId, id)).rejects.toMatchObject({
      status: 409,
    });
    await expect(finalizeAttachment(recordId, id)).rejects.toMatchObject({
      status: 409,
    });
  });
  it("returns a tracked failed row if policy signing fails", async () => {
    state.policy.mockRejectedValue(Error("signing failed"));
    await expect(
      reserveAttachment(recordId, { filename: "paper.pdf", size: pdf.length }),
    ).rejects.toMatchObject({ status: 503 });
    expect([...state.store.values()][0]).toMatchObject({ state: "failed" });
  });
  it("derives every path from the verified parent, not another user's attachment IDs", async () => {
    const id = await staged();
    state.record.mockResolvedValue({ id: recordId, ownerUid: "other" });
    for (const operation of [
      () => finalizeAttachment(recordId, id),
      () => removeAttachment(recordId, id),
      () => renameAttachment(recordId, id, { displayName: "Hijack" }),
      () => attachmentDownload(recordId, id, "download"),
    ])
      await expect(operation()).rejects.toMatchObject({ status: 404 });
    expect((await listAttachments(recordId)).attachments).toEqual([]);
    expect(state.store.get(path(id))?.state).toBe("pending");
  });
  it("rejects malformed IDs and forged immutable or storage fields", async () => {
    await expect(finalizeAttachment(recordId, "../other")).rejects.toThrow();
    await expect(
      reserveAttachment(recordId, {
        filename: "paper.pdf",
        size: 10,
        storagePath: "arbitrary",
      }),
    ).rejects.toThrow();
    const id = await staged();
    await expect(
      renameAttachment(recordId, id, {
        displayName: "Name",
        ownerUid: "victim",
      }),
    ).rejects.toThrow();
  });
});
describe("attachment HTTP authorization and errors", () => {
  it("denies all operations when parent/session authorization fails", async () => {
    state.record.mockRejectedValue(new RecordAccessError(401, "Sign in"));
    for (const call of [
      () => GET(request("GET"), context()),
      () =>
        POST(
          request("POST", { filename: "paper.pdf", size: pdf.length }),
          context(),
        ),
      () => COMPLETE(request(), context()),
      () => PATCH(request("PATCH", { displayName: "New" }), context()),
      () => DELETE(request("DELETE"), context()),
      () => CONTENT(request("GET"), context()),
    ])
      expect((await call()).status).toBe(401);
    expect(state.store.size).toBe(0);
    expect(state.fileCalls).toEqual([]);
  });
  it("rejects cross-origin mutations before accessing parent/storage", async () => {
    for (const call of [
      () => POST(request("POST", {}, "https://evil.example"), context()),
      () => COMPLETE(request("POST", {}, "https://evil.example"), context()),
      () => PATCH(request("PATCH", {}, "https://evil.example"), context()),
      () => DELETE(request("DELETE", {}, "https://evil.example"), context()),
    ])
      expect((await call()).status).toBe(403);
    expect(state.record).not.toHaveBeenCalled();
  });
  it("returns no-store signed redirects only after verification", async () => {
    const id = await staged();
    expect((await CONTENT(request("GET"), context(id))).status).toBe(409);
    await finalizeAttachment(recordId, id);
    const response = await CONTENT(request("GET"), context(id));
    expect(response.status).toBe(303);
    expect(response.headers.get("location")).toContain("signed=temporary");
    expect(response.headers.get("cache-control")).toBe("no-store");
    expect(response.headers.get("referrer-policy")).toBe("no-referrer");
  });
  it("returns 400 for invalid type and oversized reservations, without creating a grant", async () => {
    for (const input of [
      { filename: "bad.exe", size: 10 },
      { filename: "big.pdf", size: 26 * 1024 * 1024 },
    ])
      expect((await POST(request("POST", input), context())).status).toBe(400);
    expect(state.policy).not.toHaveBeenCalled();
  });
  it("does not delete evidence finalized between the cleanup read and deletion claim", async () => {
    const id = await staged();
    const key = path(id);
    state.store.get(key)!.cleanupAfter = { toMillis: () => 0 };
    const final = attachmentPaths("owner", recordId, id).final;
    state.objects.set(final, { bytes: pdf, generation: "2" });
    const read = state.store.get.bind(state.store);
    let reads = 0;
    const spy = vi.spyOn(state.store, "get").mockImplementation((key) => {
      const data = read(key);
      if (key === path(id) && ++reads === 2) {
        const ready = {
          ...data,
          state: "ready",
          operation: "completed-after-scan",
        };
        state.store.set(key, ready);
        return ready;
      }
      return data;
    });
    try {
      await expect(
        reconcileAttachment({
          uid: "owner",
          recordId,
          id,
          ref: adminServices()
            .db.collection(
              `users/owner/academicRecords/${recordId}/attachments`,
            )
            .doc(id),
        }),
      ).rejects.toMatchObject({ status: 409 });
      expect(state.objects.has(final)).toBe(true);
      expect(read(key)?.state).toBe("ready");
    } finally {
      spy.mockRestore();
    }
  });
});
