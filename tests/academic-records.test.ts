import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
vi.mock("server-only", () => ({}));
const state = vi.hoisted(() => ({
  cookie: vi.fn(),
  verify: vi.fn(),
  profile: vi.fn(),
  paths: [] as string[],
  queries: [] as unknown[][],
  store: new Map<string, Record<string, unknown>>(),
  sequence: 0,
}));
vi.mock("next/headers", () => ({
  cookies: async () => ({ get: state.cookie }),
}));
vi.mock("@/lib/data/user-profile", () => ({
  ownProfile: state.profile,
  AccountUnavailableError: class extends Error {},
}));
vi.mock("firebase-admin/firestore", () => ({
  FieldPath: { documentId: () => "__name__" },
  FieldValue: {
    serverTimestamp: () => ({ toDate: () => new Date("2026-10-20T12:00:00Z") }),
  },
}));
vi.mock("@/lib/firebase/admin", () => {
  const snapshot = (path: string) => ({
    id: path.split("/").at(-1),
    data: () => state.store.get(path),
  });
  const ref = (path: string) => {
    state.paths.push(path);
    return {
      path,
      id: path.split("/").at(-1),
      get: async () => snapshot(path),
      create: async (data: Record<string, unknown>) => {
        if (state.store.has(path)) throw Error("duplicate");
        state.store.set(path, data);
      },
    };
  };
  return {
    adminServices: () => ({
      auth: { verifySessionCookie: state.verify },
      db: {
        collection: (path: string) => {
          state.paths.push(path);
          let status: string;
          let limit = 0;
          let cursor = "";
          const query = {
            doc: (id?: string) =>
              ref(
                `${path}/${id ?? "R" + (++state.sequence).toString().padStart(19, "0")}`,
              ),
            where: (...args: string[]) => {
              state.queries.push(args);
              status = args[2];
              return query;
            },
            orderBy: (field: string) => {
              state.queries.push(["orderBy", field]);
              return query;
            },
            limit: (count: number) => {
              limit = count;
              state.queries.push(["limit", count]);
              return query;
            },
            startAfter: (id: string) => {
              cursor = id;
              state.queries.push(["startAfter", id]);
              return query;
            },
            get: async () => ({
              docs: [...state.store.entries()]
                .filter(
                  ([key, value]) =>
                    key.startsWith(path + "/") &&
                    key.slice(path.length + 1).indexOf("/") === -1 &&
                    value.status === status &&
                    key.split("/").at(-1)! > cursor,
                )
                .sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0))
                .slice(0, limit)
                .map(([key]) => snapshot(key)),
            }),
          };
          return query;
        },
        runTransaction: async (fn: (transaction: unknown) => unknown) =>
          fn({
            get: async (r: { path: string }) => snapshot(r.path),
            update: (r: { path: string }, fields: Record<string, unknown>) =>
              state.store.set(r.path, {
                ...state.store.get(r.path),
                ...fields,
              }),
          }),
      },
    }),
  };
});
import {
  createAcademicRecord,
  readAcademicRecord,
  updateAcademicRecord,
  setAcademicRecordStatus,
  listAcademicRecords,
} from "@/lib/data/academic-records";
import { GET as LIST, POST } from "@/app/api/academic-records/route";
import { GET, PUT, PATCH } from "@/app/api/academic-records/[recordId]/route";
import { AccountUnavailableError } from "@/lib/data/user-profile";
const input = {
  title: "Article",
  category: "publication",
  accomplishmentDate: "2026-10-19",
};
const uid = "owner";
const recordId = "A".repeat(20);
const base = "http://localhost:3000/api/academic-records";
const stamp = { toDate: () => new Date("2026-10-19T12:00:00Z") };
const seed = (id = recordId, owner = uid, overrides = {}) =>
  state.store.set(`users/${owner}/academicRecords/${id}`, {
    ...input,
    id,
    ownerUid: owner,
    schemaVersion: 1,
    status: "active",
    createdAt: stamp,
    updatedAt: stamp,
    ...overrides,
  });
function request(method: string, body: unknown, headers = {}) {
  return new Request(base, {
    method,
    body: JSON.stringify(body),
    headers: {
      origin: "http://localhost:3000",
      "content-type": "application/json",
      ...headers,
    },
  });
}
const context = (id = recordId) => ({
  params: Promise.resolve({ recordId: id }),
});
beforeEach(() => {
  vi.resetAllMocks();
  state.paths = [];
  state.queries = [];
  state.store.clear();
  state.sequence = 0;
  vi.stubEnv("AUTH_ORIGIN", "http://localhost:3000");
  state.cookie.mockReturnValue({ value: "verified-cookie" });
  state.verify.mockResolvedValue({
    uid,
    email_verified: true,
    firebase: { sign_in_provider: "google.com" },
  });
});
afterEach(() => vi.unstubAllEnvs());
describe("owned academic records", () => {
  it("creates canonical records using only the server-verified UID and server timestamps", async () => {
    const { id } = await createAcademicRecord(input);
    const stored = state.store.get(`users/owner/academicRecords/${id}`)!;
    expect(stored).toMatchObject({
      ...input,
      id,
      ownerUid: uid,
      schemaVersion: 1,
      status: "active",
    });
    expect(stored.createdAt).toHaveProperty("toDate");
    expect(state.verify).toHaveBeenCalledWith("verified-cookie", true);
    expect(state.profile).toHaveBeenCalledWith(
      expect.objectContaining({ uid }),
    );
  });
  it("retrieves a single owner record and serializes timestamps without exposing extra fields", async () => {
    seed(recordId, uid, { internalOnly: "not public" });
    const record = await readAcademicRecord(recordId);
    expect(record).toMatchObject({
      id: recordId,
      ownerUid: uid,
      createdAt: "2026-10-19T12:00:00.000Z",
    });
    expect(record).not.toHaveProperty("internalOnly");
  });
  it("updates editable fields while preserving immutable metadata, status, and future fields", async () => {
    seed(recordId, uid, { status: "archived", futureField: "keep" });
    await updateAcademicRecord(recordId, { ...input, title: "Revised" });
    const stored = state.store.get(`users/owner/academicRecords/${recordId}`)!;
    expect(stored).toMatchObject({
      title: "Revised",
      id: recordId,
      ownerUid: uid,
      schemaVersion: 1,
      status: "archived",
      futureField: "keep",
    });
    expect(stored.createdAt).toBe(stamp);
    expect(stored.updatedAt).not.toBe(stamp);
  });
  it("archives and restores without deleting the document", async () => {
    seed();
    await setAcademicRecordStatus(recordId, { status: "archived" });
    expect((await listAcademicRecords({})).records).toHaveLength(0);
    expect(
      (await listAcademicRecords({ status: "archived" })).records,
    ).toHaveLength(1);
    await setAcademicRecordStatus(recordId, { status: "active" });
    expect((await listAcademicRecords({})).records).toHaveLength(1);
    expect(state.store.size).toBe(1);
  });
  it.each([
    "id",
    "ownerUid",
    "createdAt",
    "updatedAt",
    "schemaVersion",
    "status",
  ])("rejects immutable or non-editable field %s", async (key) => {
    seed();
    const changed = { ...input, [key]: "forged" };
    await expect(createAcademicRecord(changed)).rejects.toThrow();
    await expect(updateAcademicRecord(recordId, changed)).rejects.toThrow();
    expect(
      state.store.get(`users/owner/academicRecords/${recordId}`)?.title,
    ).toBe("Article");
  });
  it("prevents cross-user reads, updates, archives, and list leakage", async () => {
    seed(recordId, "victim");
    await expect(readAcademicRecord(recordId)).rejects.toMatchObject({
      status: 404,
    });
    await expect(
      updateAcademicRecord(recordId, { ...input, title: "Hacked" }),
    ).rejects.toMatchObject({ status: 404 });
    await expect(
      setAcademicRecordStatus(recordId, { status: "archived" }),
    ).rejects.toMatchObject({ status: 404 });
    expect((await listAcademicRecords({})).records).toEqual([]);
    expect(
      state.paths.every((path) =>
        path.startsWith("users/owner/academicRecords"),
      ),
    ).toBe(true);
    expect(
      state.store.get(`users/victim/academicRecords/${recordId}`),
    ).toMatchObject({ title: "Article", status: "active" });
  });
  it("rejects a mismatched stored owner even inside the caller's collection", async () => {
    seed(recordId, uid, { ownerUid: "victim" });
    await expect(readAcademicRecord(recordId)).rejects.toMatchObject({
      status: 404,
    });
    await expect(updateAcademicRecord(recordId, input)).rejects.toMatchObject({
      status: 404,
    });
  });
  it("refuses unsupported future schema versions instead of rewriting them", async () => {
    seed(recordId, uid, { schemaVersion: 2 });
    await expect(updateAcademicRecord(recordId, input)).rejects.toMatchObject({
      status: 409,
    });
  });
  it.each(["../victim", "a/b", "", "short", "A".repeat(21)])(
    "rejects malformed record ID %s",
    async (id) => {
      await expect(readAcademicRecord(id)).rejects.toThrow();
      await expect(updateAcademicRecord(id, input)).rejects.toThrow();
      await expect(
        setAcademicRecordStatus(id, { status: "archived" }),
      ).rejects.toThrow();
      expect(state.paths.filter((path) => path.split("/").length > 3)).toEqual(
        [],
      );
    },
  );
  it("denies all operations without a session before opening a collection", async () => {
    state.cookie.mockReturnValue(undefined);
    for (const operation of [
      () => createAcademicRecord(input),
      () => readAcademicRecord(recordId),
      () => updateAcademicRecord(recordId, input),
      () => setAcademicRecordStatus(recordId, { status: "archived" }),
      () => listAcademicRecords({}),
    ])
      await expect(operation()).rejects.toMatchObject({ status: 401 });
    expect(state.paths).toEqual([]);
  });
  it.each([
    "auth/invalid-session-cookie",
    "auth/session-cookie-expired",
    "auth/session-cookie-revoked",
  ])("denies invalid session %s", async (code) => {
    state.verify.mockRejectedValue({ code });
    await expect(createAcademicRecord(input)).rejects.toMatchObject({
      status: 401,
    });
    expect(state.paths).toEqual([]);
  });
  it("blocks inactive accounts and does not access records", async () => {
    state.profile.mockRejectedValue(new AccountUnavailableError());
    await expect(listAcademicRecords({})).rejects.toThrow();
    expect(state.paths).toEqual([]);
  });
  it("bounds retrieval and advances a validated owner-local cursor without overlap", async () => {
    for (let i = 0; i < 28; i++) seed("P" + String(i).padStart(19, "0"));
    const first = await listAcademicRecords({});
    expect(first.records).toHaveLength(25);
    expect(first.nextCursor).toBe(first.records[24].id);
    const second = await listAcademicRecords({ cursor: first.nextCursor });
    expect(second.records).toHaveLength(3);
    expect(second.nextCursor).toBeNull();
    expect(
      new Set([...first.records, ...second.records].map((record) => record.id))
        .size,
    ).toBe(28);
    expect(state.queries).toContainEqual(["status", "==", "active"]);
    expect(state.queries).toContainEqual(["orderBy", "__name__"]);
    expect(state.queries).toContainEqual(["limit", 26]);
  });
  it("handles empty, exact-page-size, and exhausted cursor boundaries", async () => {
    expect(await listAcademicRecords({})).toEqual({
      records: [],
      nextCursor: null,
    });
    for (let i = 0; i < 25; i++) seed("P" + String(i).padStart(19, "0"));
    expect((await listAcademicRecords({})).nextCursor).toBeNull();
    expect(
      (await listAcademicRecords({ cursor: "z".repeat(20) })).records,
    ).toEqual([]);
  });
  it("rejects owner selectors, invalid status, and malformed cursors", async () => {
    for (const query of [
      { uid: "victim" },
      { status: "deleted" },
      { cursor: "../other" },
    ])
      await expect(listAcademicRecords(query)).rejects.toThrow();
  });
});
describe("record HTTP boundaries", () => {
  it("returns created records, owner reads, updates, and status changes with no-store headers", async () => {
    const created = await POST(request("POST", input));
    expect(created.status).toBe(201);
    expect(created.headers.get("cache-control")).toBe("no-store");
    const { id } = await created.json();
    expect((await GET(new Request(base), context(id))).status).toBe(200);
    expect(
      (await PUT(request("PUT", { ...input, title: "Changed" }), context(id)))
        .status,
    ).toBe(200);
    expect(
      (await PATCH(request("PATCH", { status: "archived" }), context(id)))
        .status,
    ).toBe(200);
  });
  it("returns 401 for a missing session", async () => {
    state.cookie.mockReturnValue(undefined);
    expect((await POST(request("POST", input))).status).toBe(401);
    expect((await LIST(new Request(base))).status).toBe(401);
    expect((await GET(new Request(base), context())).status).toBe(401);
  });
  it("returns indistinguishable 404s for absent and other-user records", async () => {
    seed(recordId, "victim");
    const other = await GET(new Request(base), context());
    const missing = await GET(new Request(base), context("B".repeat(20)));
    expect(other.status).toBe(404);
    expect(await other.json()).toEqual(await missing.json());
  });
  it("rejects mutations from another origin without opening any record collection", async () => {
    for (const handler of [
      () => POST(request("POST", input, { origin: "https://evil.example" })),
      () => PUT(request("PUT", input, { origin: "" }), context()),
      () =>
        PATCH(
          request(
            "PATCH",
            { status: "archived" },
            { "sec-fetch-site": "same-site" },
          ),
          context(),
        ),
    ])
      expect((await handler()).status).toBe(403);
    expect(state.paths).toEqual([]);
  });
  it("returns field validation errors without accepting immutable properties", async () => {
    const response = await POST(request("POST", { ...input, title: "" }));
    expect(response.status).toBe(400);
    expect((await response.json()).fields.title).toBeDefined();
    expect(
      (await POST(request("POST", { ...input, ownerUid: "victim" }))).status,
    ).toBe(400);
    seed();
    expect(
      (
        await PATCH(
          request("PATCH", { status: "archived", ownerUid: "victim" }),
          context(),
        )
      ).status,
    ).toBe(400);
  });
  it("rejects malformed JSON, content types, oversized input, and repeated/unknown queries", async () => {
    expect(
      (
        await POST(
          new Request(base, {
            method: "POST",
            headers: {
              origin: "http://localhost:3000",
              "content-type": "application/json",
            },
            body: "{",
          }),
        )
      ).status,
    ).toBe(400);
    expect(
      (await POST(request("POST", input, { "content-type": "text/plain" })))
        .status,
    ).toBe(415);
    expect(
      (await POST(request("POST", { description: "x".repeat(128001) }))).status,
    ).toBe(413);
    expect(
      (await LIST(new Request(`${base}?status=active&status=archived`))).status,
    ).toBe(400);
    expect((await LIST(new Request(`${base}?uid=victim`))).status).toBe(400);
  });
  it("returns generic service errors, not secrets or private SDK details", async () => {
    state.verify.mockRejectedValue(new Error("PRIVATE credentials"));
    const response = await LIST(new Request(base));
    expect(response.status).toBe(503);
    expect(await response.text()).not.toContain("PRIVATE");
  });
});
