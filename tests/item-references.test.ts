import { beforeEach, describe, expect, it, vi } from "vitest";
vi.mock("server-only", () => ({}));
vi.mock("@/lib/data/workspace-scope", () => ({
  selectedWorkspaceId: async () => "W".repeat(20),
}));
const state = vi.hoisted(() => ({
  session: vi.fn(),
  profile: vi.fn(),
  store: new Map<string, Record<string, unknown>>(),
  paths: [] as string[],
  storage: vi.fn(),
}));
vi.mock("@/lib/auth/session", () => ({ currentSession: state.session }));
vi.mock("@/lib/data/user-profile", () => ({
  ownProfile: state.profile,
  AccountUnavailableError: class extends Error {},
}));
vi.mock("firebase-admin/firestore", () => ({
  FieldPath: { documentId: () => "__name__" },
  FieldValue: {},
  Timestamp: {},
}));
vi.mock("@/lib/files/storage", () => ({
  attachmentPaths: state.storage,
  privateAttachmentBucket: state.storage,
  removeAttachmentObjects: state.storage,
}));
vi.mock("@/lib/firebase/admin", () => ({
  adminServices: () => ({
    db: {
      collection: (path: string) => {
        state.paths.push(path);
        return {
          doc: (id: string) => {
            const full = `${path}/${id}`;
            state.paths.push(full);
            return {
              id,
              path: full,
              get: async () => ({ id, data: () => state.store.get(full) }),
            };
          },
        };
      },
    },
  }),
}));
import { itemReferenceSchema, referenceHref } from "@/schemas/reference";
import {
  resolveItemReference,
  resolveLibraryReference,
} from "@/lib/data/references";
import { readAttachmentReference } from "@/lib/data/attachments";
import { POST } from "@/app/api/references/resolve/route";
import { GET } from "@/app/api/academic-records/[recordId]/attachments/[attachmentId]/route";
import { AccountUnavailableError } from "@/lib/data/user-profile";
const recordId = "A".repeat(20),
  attachmentId = "b".repeat(32);
const recordRef = { type: "academicRecord" as const, id: recordId };
const documentRef = {
  type: "supportingDocument" as const,
  recordId,
  id: attachmentId,
};
const recordPath = `users/owner/academicRecords/${recordId}`,
  attachmentPath = `${recordPath}/attachments/${attachmentId}`;
const stamp = { toDate: () => new Date("2026-10-20T12:00:00Z") };
function request(body: unknown, origin = "https://app.test") {
  return new Request("https://app.test/api/references/resolve", {
    method: "POST",
    headers: { origin, "content-type": "application/json" },
    body: JSON.stringify(body),
  });
}
const context = { params: Promise.resolve({ recordId, attachmentId }) };
beforeEach(() => {
  vi.clearAllMocks();
  state.store.clear();
  state.paths.length = 0;
  state.session.mockResolvedValue({ uid: "owner" });
  state.profile.mockResolvedValue({ displayName: "Scholar" });
  state.storage.mockImplementation(() => {
    throw Error("Reference resolution must not access Storage");
  });
  state.store.set(recordPath, {
    id: recordId,
    ownerUid: "owner",
    workspaceIds: ["W".repeat(20)],
    schemaVersion: 1,
    status: "active",
    title: "Research paper",
    category: "publication",
    description: "Study",
    accomplishmentDate: "2026-10-20",
    startDate: "",
    endDate: "",
    organization: "University",
    collaborators: [],
    tags: [],
    externalUrl: "",
    createdAt: stamp,
    updatedAt: stamp,
  });
  state.store.set(attachmentPath, {
    id: attachmentId,
    recordId,
    ownerUid: "owner",
    schemaVersion: 1,
    version: 1,
    state: "ready",
    displayName: "Evidence",
    filename: "evidence.pdf",
    size: 100,
    mime: "application/pdf",
    createdAt: stamp,
    updatedAt: stamp,
    generation: "42",
    sha256: "private-checksum",
    cleanupAfter: stamp,
    leaseUntil: stamp,
    operation: "private-operation",
    lastError: "internal error must not be exposed",
    storagePath: "private/path",
    url: "https://private.invalid/token",
  });
});
describe("validated item references", () => {
  it("keeps existing identifiers and emits only stable internal query links", () => {
    expect(itemReferenceSchema.parse(recordRef)).toEqual(recordRef);
    expect(itemReferenceSchema.parse(documentRef)).toEqual(documentRef);
    expect(referenceHref(recordRef)).toBe(`/library?record=${recordId}`);
    expect(referenceHref(documentRef)).toBe(
      `/library?record=${recordId}&attachment=${attachmentId}`,
    );
  });
  it.each([
    { type: "task", id: recordId },
    { type: "academicRecord", id: "../user" },
    { ...recordRef, ownerUid: "victim" },
    { ...recordRef, path: recordPath },
    { ...recordRef, href: "https://evil.test" },
    { ...documentRef, id: "B".repeat(32) },
    { type: "supportingDocument", id: attachmentId },
    { ...documentRef, storagePath: "bucket/file" },
    { ...documentRef, url: "https://signed.invalid" },
  ])("rejects invalid or augmented references %j", async (ref) => {
    expect(itemReferenceSchema.safeParse(ref).success).toBe(false);
    await expect(resolveItemReference(ref)).rejects.toThrow();
    expect(state.paths).toHaveLength(0);
  });
});
describe("authorized resolution", () => {
  it("returns a minimal record summary and preserves archived access", async () => {
    expect(await resolveItemReference(recordRef)).toEqual({
      availability: "available",
      ref: recordRef,
      type: "academicRecord",
      title: "Research paper",
      status: "active",
      category: "publication",
      href: referenceHref(recordRef),
    });
    expect(state.paths).toEqual(["users/owner/academicRecords", recordPath]);
    state.store.get(recordPath)!.status = "archived";
    state.store.get(recordPath)!.category = "service";
    expect(await resolveItemReference(recordRef)).toMatchObject({
      status: "archived",
      category: "service",
      title: "Research paper",
    });
    expect((await resolveLibraryReference(documentRef)).record?.status).toBe(
      "archived",
    );
  });
  it("resolves individual document metadata without signing, downloading, or exposing journals", async () => {
    const result = await resolveItemReference(documentRef);
    expect(result).toEqual({
      availability: "available",
      ref: documentRef,
      type: "supportingDocument",
      title: "Evidence",
      status: "active",
      href: referenceHref(documentRef),
    });
    const serialized = JSON.stringify(result);
    for (const value of [
      "ownerUid",
      "storagePath",
      "generation",
      "sha256",
      "leaseUntil",
      "cleanupAfter",
      "operation",
      "internal error",
      "private/path",
      "private.invalid",
    ])
      expect(serialized).not.toContain(value);
    expect(state.storage).not.toHaveBeenCalled();
  });
  it("resolves updated titles after record and attachment renames while keeping identical destinations", async () => {
    const record = await resolveItemReference(recordRef),
      doc = await resolveItemReference(documentRef);
    state.store.get(recordPath)!.title = "Renamed record";
    state.store.get(attachmentPath)!.displayName = "Renamed evidence";
    expect(await resolveItemReference(recordRef)).toMatchObject({
      title: "Renamed record",
      href: record.href,
    });
    expect(await resolveItemReference(documentRef)).toMatchObject({
      title: "Renamed evidence",
      href: doc.href,
    });
  });
  it.each(["pending", "finalizing", "failed", "deleting", "deleted"])(
    "makes %s documents unavailable without using stale labels",
    async (stateValue) => {
      state.store.set(attachmentPath, {
        ...state.store.get(attachmentPath),
        state: stateValue,
        displayName: undefined,
        filename: undefined,
      });
      const result = await resolveItemReference(documentRef);
      expect(result).toMatchObject({
        availability: "unavailable",
        status: "unavailable",
        href: null,
        title: "Unavailable supporting document",
      });
      expect(state.storage).not.toHaveBeenCalled();
    },
  );
  it("returns an owned parent for an unavailable attachment but never an unrelated document", async () => {
    state.store.delete(attachmentPath);
    state.store.set(`${recordPath}/attachments/${"c".repeat(32)}`, {
      displayName: "Unrelated evidence",
    });
    const result = await resolveLibraryReference(documentRef);
    expect(result.record?.id).toBe(recordId);
    expect(result.attachment).toBeNull();
    expect(result.resolution.title).toBe("Unavailable supporting document");
  });
  it("isolates both record and attachment lookups to the authenticated owner", async () => {
    state.session.mockResolvedValue({ uid: "other" });
    for (const ref of [recordRef, documentRef]) {
      const result = await resolveItemReference(ref);
      expect(result).not.toHaveProperty("category");
      expect(result).toMatchObject({
        availability: "unavailable",
        href: null,
      });
    }
    expect(
      state.paths.every((path) =>
        path.startsWith("users/other/academicRecords"),
      ),
    ).toBe(true);
    expect(state.paths.some((path) => path.startsWith("users/owner"))).toBe(
      false,
    );
    expect(state.storage).not.toHaveBeenCalled();
  });
  it.each([
    { ownerUid: "victim" },
    { recordId: "Z".repeat(20) },
    { id: "f".repeat(32) },
    { schemaVersion: 2 },
  ])("rejects forged attachment metadata %j", async (change) => {
    Object.assign(state.store.get(attachmentPath)!, change);
    expect(await resolveItemReference(documentRef)).toMatchObject({
      availability: "unavailable",
      href: null,
    });
  });
  it("does not treat revoked sessions, inactive accounts or outages as missing items", async () => {
    state.session.mockResolvedValue(null);
    expect((await POST(request(documentRef))).status).toBe(401);
    expect(state.paths).toHaveLength(0);
    state.session.mockResolvedValue({ uid: "owner" });
    state.profile.mockRejectedValue(new AccountUnavailableError());
    expect((await POST(request(recordRef))).status).toBe(403);
    expect(state.paths).toHaveLength(0);
    state.profile.mockRejectedValue(new Error("private SDK detail"));
    const response = await POST(request(recordRef));
    expect(response.status).toBe(503);
    expect(JSON.stringify(await response.json())).not.toContain("SDK");
  });
  it("fails closed on unsupported record versions or corrupt ready metadata", async () => {
    state.store.get(recordPath)!.schemaVersion = 2;
    expect((await POST(request(recordRef))).status).toBe(409);
    state.store.get(recordPath)!.schemaVersion = 1;
    state.store.get(attachmentPath)!.mime = "text/html";
    expect((await POST(request(documentRef))).status).toBe(503);
  });
});
describe("reference HTTP boundaries", () => {
  it("preserves request protections, strict input validation and private caching", async () => {
    const response = await POST(request(documentRef));
    expect(response.status).toBe(200);
    expect(response.headers.get("cache-control")).toBe("no-store");
    expect((await POST(request(documentRef, "https://evil.test"))).status).toBe(
      403,
    );
    expect(
      (await POST(request({ ...documentRef, uid: "victim" }))).status,
    ).toBe(400);
    expect(
      (await POST(request({ type: "academicRecord", id: "X".repeat(128001) })))
        .status,
    ).toBe(413);
    expect(
      (
        await POST(
          new Request("https://app.test/api/references/resolve", {
            method: "POST",
            headers: { origin: "https://app.test" },
            body: "text",
          }),
        )
      ).status,
    ).toBe(415);
  });
  it("provides only safe ready metadata to the targeted attachment UI and returns 404 after deletion", async () => {
    const response = await GET(new Request("https://app.test"), context);
    expect(response.status).toBe(200);
    expect(response.headers.get("cache-control")).toBe("no-store");
    expect(await response.json()).toEqual({
      id: attachmentId,
      recordId,
      displayName: "Evidence",
      filename: "evidence.pdf",
      size: 100,
      mime: "application/pdf",
      state: "ready",
      createdAt: "2026-10-20T12:00:00.000Z",
      error: null,
    });
    state.store.get(attachmentPath)!.state = "deleted";
    expect((await GET(new Request("https://app.test"), context)).status).toBe(
      404,
    );
    expect(state.storage).not.toHaveBeenCalled();
  });
  it("rechecks authorization even for a metadata link previously resolved by its owner", async () => {
    await readAttachmentReference(recordId, attachmentId);
    state.session.mockResolvedValue(null);
    expect((await GET(new Request("https://app.test"), context)).status).toBe(
      401,
    );
  });
});
