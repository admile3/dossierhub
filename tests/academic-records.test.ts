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
    exists: state.store.has(path),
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
        doc: ref,
        getAll: async (...refs: { path: string }[]) =>
          refs.map((r) => snapshot(r.path)),
        collection: (path: string) => {
          state.paths.push(path);
          const filters: [string, string, unknown][] = [];
          const ordering: [string, string][] = [];
          let limit = 0;
          let cursor: string[] | null = null;
          const compare = (left: string[], right: string[]) => {
            for (let i = 0; i < ordering.length; i++) {
              const result = Buffer.compare(
                Buffer.from(left[i]),
                Buffer.from(right[i]),
              );
              if (result) return ordering[i][1] === "desc" ? -result : result;
            }
            return 0;
          };
          const values = ([key, record]: [string, Record<string, unknown>]) =>
            ordering.map(([field]) =>
              field === "__name__"
                ? key.split("/").at(-1)!
                : String(record[field]),
            );
          const query = {
            doc: (id?: string) =>
              ref(
                `${path}/${id ?? "R" + (++state.sequence).toString().padStart(19, "0")}`,
              ),
            where: (...args: [string, string, unknown]) => {
              state.queries.push(args);
              filters.push([args[0], args[1], args[2]]);
              return query;
            },
            orderBy: (field: string, direction = "asc") => {
              state.queries.push(["orderBy", field, direction]);
              ordering.push([field, direction]);
              return query;
            },
            limit: (count: number) => {
              limit = count;
              state.queries.push(["limit", count]);
              return query;
            },
            startAfter: (...args: string[]) => {
              cursor = args;
              state.queries.push(["startAfter", ...args]);
              return query;
            },
            get: async () => ({
              docs: [...state.store.entries()]
                .filter(
                  (entry) =>
                    entry[0].startsWith(path + "/") &&
                    !entry[0].slice(path.length + 1).includes("/") &&
                    filters.every(([field, operator, value]) =>
                      operator === "array-contains"
                        ? Array.isArray(entry[1][field]) &&
                          (entry[1][field] as unknown[]).includes(value)
                        : operator === "array-contains-any"
                          ? Array.isArray(entry[1][field]) &&
                            (value as string[]).some((day) =>
                              (entry[1][field] as string[]).includes(day),
                            )
                          : operator === ">="
                            ? typeof entry[1][field] === "string" &&
                              entry[1][field] >= String(value)
                            : operator === "<="
                              ? typeof entry[1][field] === "string" &&
                                entry[1][field] <= String(value)
                              : entry[1][field] === value,
                    ) &&
                    (!cursor || compare(values(entry), cursor) > 0),
                )
                .sort((left, right) => compare(values(left), values(right)))
                .slice(0, limit)
                .map(([key]) => snapshot(key)),
            }),
          };
          return {
            ...query,
            where: (...args: [string, string, unknown]) => {
              // Firestore Collections can start independent query chains.
              filters.length = 0;
              ordering.length = 0;
              cursor = null;
              limit = 0;
              return query.where(...args);
            },
          };
        },
        runTransaction: async (fn: (transaction: unknown) => unknown) =>
          fn({
            get: async (r: { path: string }) => snapshot(r.path),
            getAll: async (...refs: { path: string }[]) =>
              refs.map((r) => snapshot(r.path)),
            delete: (r: { path: string }) => state.store.delete(r.path),
            create: (r: { path: string }, data: Record<string, unknown>) =>
              state.store.set(r.path, data),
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
import { encodeRecordCursor } from "@/lib/data/record-cursor";
import { recordListSchema } from "@/schemas/record";
import { AccountUnavailableError } from "@/lib/data/user-profile";
const input = {
  title: "Article",
  category: "publication",
  accomplishmentDate: "2026-10-19",
};
const uid = "owner";
const wid = "W".repeat(20);
const recordId = "A".repeat(20);
const base = "http://localhost:3000/api/academic-records";
const stamp = { toDate: () => new Date("2026-10-19T12:00:00Z") };
const seed = (id = recordId, owner = uid, overrides = {}) =>
  state.store.set(`users/${owner}/academicRecords/${id}`, {
    ...input,
    id,
    ownerUid: owner,
    workspaceIds: [wid],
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
  state.store.set(`users/${uid}/preferences/academicWorkspace`, {
    workspaceId: wid,
  });
  state.store.set(`users/${uid}/academicWorkspaces/${wid}`, {
    id: wid,
    ownerUid: uid,
    schemaVersion: 1,
    status: "active",
  });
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
    expect(
      [...state.store.keys()].filter((k) => k.includes("/academicRecords/")),
    ).toHaveLength(1);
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
    expect(state.paths.every((path) => path.startsWith("users/owner/"))).toBe(
      true,
    );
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
      expect(
        state.paths.filter((path) =>
          path.startsWith("users/owner/academicRecords/"),
        ),
      ).toEqual([]);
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
    expect(first.nextCursor).not.toBeNull();
    const second = await listAcademicRecords({ cursor: first.nextCursor });
    expect(second.records).toHaveLength(3);
    expect(second.nextCursor).toBeNull();
    expect(
      new Set([...first.records, ...second.records].map((record) => record.id))
        .size,
    ).toBe(28);
    expect(state.queries).toContainEqual([
      "workspaceIds",
      "array-contains",
      wid,
    ]);
    expect(state.queries).toContainEqual(["limit", 201]);
  });
  it("handles empty, exact-page-size, and exhausted cursor boundaries", async () => {
    expect(await listAcademicRecords({})).toEqual({
      records: [],
      nextCursor: null,
      scanned: 0,
    });
    for (let i = 0; i < 25; i++) seed("P" + String(i).padStart(19, "0"));
    expect((await listAcademicRecords({})).nextCursor).toBeNull();
    expect(
      (
        await listAcademicRecords({
          cursor: encodeRecordCursor(
            `${uid}:${wid}`,
            recordListSchema.parse({}),
            "2026-10-19",
            "z".repeat(20),
          ),
        })
      ).records,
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

describe("library-wide querying and continuation", () => {
  const id = (n: number) => "P" + String(n).padStart(19, "0");
  async function all(query: Record<string, string>) {
    const records = [];
    let cursor: string | null = null;
    do {
      const result = await listAcademicRecords({
        ...query,
        ...(cursor ? { cursor } : {}),
      });
      records.push(...result.records);
      cursor = result.nextCursor;
    } while (cursor);
    return records;
  }
  it("filters and globally sorts the complete bounded workspace before pagination", async () => {
    for (let i = 0; i < 90; i++)
      seed(id(i), uid, { category: i < 55 ? "teaching" : "publication" });
    const records = await all({ category: "publication" });
    expect(records).toHaveLength(35);
    expect(records.every((record) => record.category === "publication")).toBe(
      true,
    );
    expect(state.queries).toContainEqual([
      "workspaceIds",
      "array-contains",
      wid,
    ]);
  });
  it.each(["date-desc", "date-asc", "title"] as const)(
    "globally orders %s with stable ID ties across multiple pages",
    async (sort) => {
      for (let i = 0; i < 70; i++)
        seed(id(i), uid, {
          title: i % 2 ? "Zebra" : "Apple",
          accomplishmentDate: i % 2 ? "2026-10-19" : "2024-01-01",
        });
      const records = await all({ sort });
      const expected = [...records].sort((a, b) => {
        const left = sort === "title" ? a.title : a.accomplishmentDate;
        const right = sort === "title" ? b.title : b.accomplishmentDate;
        const primary =
          Buffer.compare(Buffer.from(left), Buffer.from(right)) *
          (sort === "date-desc" ? -1 : 1);
        return primary || a.id.localeCompare(b.id);
      });
      expect(records).toEqual(expected);
      expect(new Set(records.map((record) => record.id)).size).toBe(70);
    },
  );
  it("refuses oversized workspace search rather than returning misleading partial matches", async () => {
    for (let i = 0; i < 201; i++) seed(id(i));
    await expect(
      listAcademicRecords({ keyword: "needle" }),
    ).rejects.toMatchObject({ status: 409 });
    expect(state.queries).toContainEqual([
      "workspaceIds",
      "array-contains",
      wid,
    ]);
    expect(state.queries).toContainEqual(["limit", 201]);
  });
  it("paginates dense search results in globally sorted order without losing prefetched records", async () => {
    for (let i = 0; i < 90; i++)
      seed(id(i), uid, { title: `Needle ${String(89 - i).padStart(3, "0")}` });
    const first = await listAcademicRecords({
      keyword: "needle",
      sort: "title",
    });
    expect(first.records).toHaveLength(25);
    const records = await all({ keyword: "needle", sort: "title" });
    expect(records).toHaveLength(90);
    expect(new Set(records.map((record) => record.id)).size).toBe(90);
    expect(records[0].title).toBe("Needle 000");
    expect(records[89].title).toBe("Needle 089");
  });
  it("combines keyword, category, status and sort while excluding other users", async () => {
    seed(id(0), uid, {
      category: "research",
      tags: ["needle"],
      status: "archived",
    });
    seed(id(1), uid, {
      category: "publication",
      tags: ["needle"],
      status: "archived",
    });
    seed(id(2), uid, {
      category: "research",
      tags: ["needle"],
      status: "active",
    });
    seed(id(3), "victim", {
      category: "research",
      tags: ["needle"],
      status: "archived",
    });
    const records = await all({
      keyword: "needle",
      category: "research",
      status: "archived",
      sort: "date-asc",
    });
    expect(records.map((record) => record.id)).toEqual([id(0)]);
    expect(state.paths.every((path) => path.startsWith("users/owner/"))).toBe(
      true,
    );
  });
  it.each(["title", "description", "organization", "collaborators", "tags"])(
    "searches %s server-side",
    async (field) => {
      seed(recordId, uid, {
        [field]: ["collaborators", "tags"].includes(field)
          ? ["Needle"]
          : "Needle",
      });
      expect(
        (await listAcademicRecords({ keyword: "needle" })).records,
      ).toHaveLength(1);
    },
  );
  it("rejects changed-filter, changed-user, malformed, and expired cursors", async () => {
    for (let i = 0; i < 30; i++) seed(id(i));
    const first = await listAcademicRecords({});
    for (const change of [
      { sort: "title" },
      { status: "archived" },
      { category: "publication" },
      { keyword: "needle" },
    ])
      await expect(
        listAcademicRecords({ ...change, cursor: first.nextCursor }),
      ).rejects.toMatchObject({ status: 400 });
    for (const cursor of [
      "not-base64",
      Buffer.from("{}").toString("base64url"),
      "A".repeat(2049),
    ])
      await expect(listAcademicRecords({ cursor })).rejects.toThrow();
    state.verify.mockResolvedValue({
      uid: "victim",
      email_verified: true,
      firebase: { sign_in_provider: "google.com" },
    });
    await expect(
      listAcademicRecords({ cursor: first.nextCursor }),
    ).rejects.toMatchObject({ status: 400 });
    state.verify.mockResolvedValue({
      uid,
      email_verified: true,
      firebase: { sign_in_provider: "google.com" },
    });
    const clock = vi.spyOn(Date, "now").mockReturnValue(Date.now() + 3600001);
    try {
      await expect(
        listAcademicRecords({ cursor: first.nextCursor }),
      ).rejects.toMatchObject({ status: 400 });
    } finally {
      clock.mockRestore();
    }
  });
  it("allows continuation when the boundary document was deleted", async () => {
    for (let i = 0; i < 30; i++) seed(id(i));
    const first = await listAcademicRecords({});
    state.store.delete(`users/owner/academicRecords/${first.records[24].id}`);
    const next = await listAcademicRecords({ cursor: first.nextCursor });
    expect(next.records).toHaveLength(5);
  });
  it("rejects oversized search terms and invalid category/sort at the HTTP boundary", async () => {
    for (const query of [
      "keyword=" + "x".repeat(301),
      "category=invalid",
      "sort=arbitrary",
      "cursor=broken",
    ]) {
      expect((await LIST(new Request(base + "?" + query))).status).toBe(400);
    }
  });
  it("returns exhausted empty results honestly", async () => {
    seed();
    const result = await listAcademicRecords({ keyword: "not present" });
    expect(result).toEqual({ records: [], nextCursor: null, scanned: 1 });
  });
  it("uses only a membership query without requiring new composite indexes", async () => {
    seed();
    for (const sort of ["date-desc", "date-asc", "title"]) {
      state.queries = [];
      await listAcademicRecords({ sort, category: "publication" });
      expect(state.queries.filter((q) => q[0] !== "limit")).toEqual([
        ["workspaceIds", "array-contains", wid],
      ]);
    }
  });
});

describe("calendar projection", () => {
  async function allPages(input: Record<string, unknown>) {
    const { listCalendarEntries } = await import("@/lib/data/calendar");
    const pages = [];
    let cursor: string | null = null;
    do {
      const page = await listCalendarEntries({
        ...input,
        ...(cursor ? { cursor } : {}),
      });
      pages.push(page);
      cursor = page.nextCursor;
    } while (cursor);
    return pages;
  }
  it("projects the selected workspace dates without exposing other owners", async () => {
    seed(recordId, uid, {
      accomplishmentDate: "2025-01-01",
      startDate: "2026-10-01",
      endDate: "2026-10-31",
    });
    seed("B".repeat(20), uid, { category: "research" });
    seed("C".repeat(20), "other", { title: "Private other account" });
    const pages = await allPages({
      month: "2026-10",
      status: "active",
      category: "publication",
    });
    expect(
      pages.flatMap((page) => page.entries).map((entry) => entry.dateField),
    ).toEqual(["startDate", "endDate"]);
    expect(state.paths.every((path) => path.startsWith(`users/${uid}/`))).toBe(
      true,
    );
    expect(state.queries).toContainEqual([
      "workspaceIds",
      "array-contains",
      wid,
    ]);
    expect(
      state.queries.some(
        (query) => query[0] === "status" || query[0] === "category",
      ),
    ).toBe(false);
  });
  it("refuses oversized Calendar projection instead of reporting an incomplete month", async () => {
    for (let i = 0; i < 201; i++) seed(`R${String(i).padStart(19, "0")}`);
    await expect(
      allPages({ month: "2026-10", status: "active" }),
    ).rejects.toMatchObject({ status: 409 });
  });
  it("paginates more than 100 identical date values per field with stable identities, archived results and no skipped rows", async () => {
    for (let i = 0; i < 105; i++)
      seed(`R${String(i).padStart(19, "0")}`, uid, {
        accomplishmentDate: "2026-10-19",
        startDate: "2026-10-19",
        endDate: "2026-10-19",
      });
    seed("Z".repeat(20), uid, {
      status: "archived",
      startDate: "",
      endDate: "",
    });
    const pages = await allPages({ month: "2026-10" }),
      entries = pages.flatMap((page) => page.entries);
    expect(entries).toHaveLength(316);
    expect(new Set(entries.map((entry) => entry.id)).size).toBe(316);
    expect(entries.filter((entry) => entry.status === "archived")).toHaveLength(
      1,
    );
    expect(pages.every((page) => page.scanned <= 200)).toBe(true);
  });
  it("respects visible-grid boundaries, missing optional dates, individual date types and corrupt ownership", async () => {
    seed(recordId, uid, {
      accomplishmentDate: "2026-09-26",
      startDate: "2026-09-27",
      endDate: "2026-10-31",
    });
    seed("B".repeat(20), uid, {
      accomplishmentDate: "2026-11-01",
      startDate: "",
      endDate: "",
    });
    const entries = (await allPages({ month: "2026-10" })).flatMap(
      (page) => page.entries,
    );
    expect(entries.map((entry) => entry.date)).toEqual([
      "2026-09-27",
      "2026-10-31",
    ]);
    const end = (
      await allPages({ month: "2026-10", dateType: "endDate" })
    ).flatMap((page) => page.entries);
    expect(end).toHaveLength(1);
    state.store.get(`users/${uid}/academicRecords/${recordId}`)!.ownerUid =
      "other";
    await expect(
      allPages({ month: "2026-10", dateType: "startDate" }),
    ).rejects.toMatchObject({ status: 404 });
  });
  it("reauthorizes requests, blocks inactive accounts and scopes/ages continuations", async () => {
    const { listCalendarEntries } = await import("@/lib/data/calendar");
    for (let i = 0; i < 101; i++) seed(`R${String(i).padStart(19, "0")}`);
    const first = await listCalendarEntries({ month: "2026-10" });
    expect(first.nextCursor).toBeTruthy();
    for (const changes of [
      { month: "2026-11" },
      { category: "research" },
      { status: "active" },
      { dateType: "endDate" },
    ])
      await expect(
        listCalendarEntries({
          month: "2026-10",
          cursor: first.nextCursor,
          ...changes,
        }),
      ).rejects.toMatchObject({ status: 400 });
    await expect(
      listCalendarEntries({ month: "2026-10", cursor: "bad" }),
    ).rejects.toMatchObject({ status: 400 });
    const expired = JSON.parse(
      Buffer.from(first.nextCursor!, "base64url").toString(),
    );
    expired.issuedAt -= 3600001;
    await expect(
      listCalendarEntries({
        month: "2026-10",
        cursor: Buffer.from(JSON.stringify(expired)).toString("base64url"),
      }),
    ).rejects.toMatchObject({ status: 400 });
    state.verify.mockResolvedValue({
      uid: "other",
      email_verified: true,
      firebase: { sign_in_provider: "google.com" },
    });
    await expect(
      listCalendarEntries({ month: "2026-10", cursor: first.nextCursor }),
    ).rejects.toMatchObject({ status: 400 });
    state.profile.mockRejectedValue(new AccountUnavailableError());
    state.paths = [];
    await expect(
      listCalendarEntries({ month: "2026-10" }),
    ).rejects.toBeInstanceOf(AccountUnavailableError);
    expect(state.paths).toEqual([]);
    state.cookie.mockReturnValue(undefined);
    await expect(
      listCalendarEntries({ month: "2026-10" }),
    ).rejects.toMatchObject({ status: 401 });
  });
  it("returns protected no-store responses and rejects repeated, foreign-scope and invalid query inputs", async () => {
    const { GET } = await import("@/app/api/calendar/route");
    for (const query of [
      "month=2026-13",
      "month=2026-10&month=2026-11",
      "month=2026-10&uid=other",
      "month=2026-10&status=complete",
    ])
      expect(
        (await GET(new Request(`http://localhost:3000/api/calendar?${query}`)))
          .status,
      ).toBe(400);
    const result = await GET(
      new Request("http://localhost:3000/api/calendar?month=2026-10"),
    );
    expect(result.status).toBe(200);
    expect(result.headers.get("cache-control")).toBe("no-store");
    state.cookie.mockReturnValue(undefined);
    expect(
      (
        await GET(
          new Request("http://localhost:3000/api/calendar?month=2026-10"),
        )
      ).status,
    ).toBe(401);
  });
});

describe("native calendar events", () => {
  const fields = { title: "Committee meeting", startDate: "2026-10-21" };
  const workspaceId = "W".repeat(20),
    tagId = "T".repeat(20);
  function associations() {
    seed();
    state.store.set(`users/${uid}/academicWorkspaces/${workspaceId}`, {
      id: workspaceId,
      ownerUid: uid,
      schemaVersion: 1,
      name: "Defense",
      status: "active",
    });
    state.store.set(`users/${uid}/tags/${tagId}`, {
      id: tagId,
      ownerUid: uid,
      schemaVersion: 1,
      name: "Committee",
      normalizedName: "committee",
      status: "active",
      createdAt: stamp,
      updatedAt: stamp,
    });
  }
  it("creates, reads, edits and deletes owned native events without altering referenced records", async () => {
    const api = await import("@/lib/data/calendar-events");
    associations();
    const result = await api.createCalendarEvent({
      ...fields,
      workspaceId,
      tags: [tagId],
      relatedRecords: [{ type: "academicRecord", id: recordId }],
    });
    const event = await api.readCalendarEvent(result.id);
    expect(event.workspace?.name).toBe("Defense");
    expect(event.resolvedTags?.[0].name).toBe("Committee");
    expect(event.resolvedRecords?.[0].availability).toBe("available");
    expect(
      state.store.get(`users/${uid}/calendarEvents/${result.id}`)?.calendarDays,
    ).toEqual(["2026-10-21"]);
    await api.updateCalendarEvent(result.id, {
      ...fields,
      title: "Renamed meeting",
    });
    expect((await api.readCalendarEvent(result.id)).title).toBe(
      "Renamed meeting",
    );
    await api.deleteCalendarEvent(result.id);
    await expect(api.readCalendarEvent(result.id)).rejects.toMatchObject({
      status: 404,
    });
    expect(state.store.has(`users/${uid}/academicRecords/${recordId}`)).toBe(
      true,
    );
  });
  it("validates associations transactionally and retains archived tags/workspaces only when already assigned", async () => {
    const api = await import("@/lib/data/calendar-events");
    associations();
    const selected = {
      ...fields,
      workspaceId,
      tags: [tagId],
      relatedRecords: [{ type: "academicRecord", id: recordId }],
    };
    const { id } = await api.createCalendarEvent(selected);
    state.store.get(`users/${uid}/tags/${tagId}`)!.status = "archived";
    state.store.get(`users/${uid}/academicWorkspaces/${workspaceId}`)!.status =
      "archived";
    await expect(api.updateCalendarEvent(id, selected)).rejects.toMatchObject({
      status: 409,
    });
    state.store.get(`users/${uid}/academicWorkspaces/${workspaceId}`)!.status =
      "active";
    await expect(api.updateCalendarEvent(id, selected)).resolves.toEqual({
      id,
    });
    await expect(api.createCalendarEvent(selected)).rejects.toThrow();
    await expect(
      api.createCalendarEvent({ ...fields, workspaceId: "X".repeat(20) }),
    ).rejects.toMatchObject({ status: 404 });
    await expect(
      api.createCalendarEvent({
        ...fields,
        relatedRecords: [{ type: "academicRecord", id: "X".repeat(20) }],
      }),
    ).rejects.toMatchObject({ status: 404 });
    state.store.get(`users/${uid}/academicRecords/${recordId}`)!.status =
      "archived";
    expect((await api.readCalendarEvent(id)).resolvedRecords?.[0].status).toBe(
      "archived",
    );
    state.store.delete(`users/${uid}/academicRecords/${recordId}`);
    expect(
      (await api.readCalendarEvent(id)).resolvedRecords?.[0].availability,
    ).toBe("unavailable");
  });
  it("rejects anonymous/inactive access, foreign IDs, ownership corruption and client-supplied owner fields", async () => {
    const api = await import("@/lib/data/calendar-events");
    const { id } = await api.createCalendarEvent(fields);
    state.verify.mockResolvedValue({
      uid: "other",
      email_verified: true,
      firebase: { sign_in_provider: "google.com" },
    });
    state.store.set("users/other/preferences/academicWorkspace", {
      workspaceId: wid,
    });
    state.store.set(`users/other/academicWorkspaces/${wid}`, {
      id: wid,
      ownerUid: "other",
      schemaVersion: 1,
      status: "active",
    });
    for (const operation of [
      () => api.readCalendarEvent(id),
      () => api.updateCalendarEvent(id, fields),
      () => api.deleteCalendarEvent(id),
    ])
      await expect(operation()).rejects.toMatchObject({ status: 404 });
    expect(
      (await api.listNativeCalendarEvents({ month: "2026-10" })).events,
    ).toEqual([]);
    state.profile.mockRejectedValue(new AccountUnavailableError());
    await expect(api.createCalendarEvent(fields)).rejects.toBeInstanceOf(
      AccountUnavailableError,
    );
    state.cookie.mockReturnValue(undefined);
    await expect(
      api.listNativeCalendarEvents({ month: "2026-10" }),
    ).rejects.toMatchObject({ status: 401 });
  });
  it("queries only visible native date memberships, merges duplicate hits and paginates independently of academic records", async () => {
    const api = await import("@/lib/data/calendar-events");
    for (let i = 0; i < 53; i++)
      await api.createCalendarEvent({ ...fields, endDate: "2026-10-30" });
    await api.createCalendarEvent({ ...fields, startDate: "2025-01-01" });
    for (let i = 0; i < 205; i++) seed(`R${String(i).padStart(19, "0")}`);
    state.queries = [];
    state.paths = [];
    const first = await api.listNativeCalendarEvents({ month: "2026-10" });
    expect(first.events).toHaveLength(50);
    expect(first.inspected).toBe(54);
    expect(first.nextCursor).toBeTruthy();
    const second = await api.listNativeCalendarEvents({
      month: "2026-10",
      cursor: first.nextCursor,
    });
    expect(second.events).toHaveLength(3);
    expect(second.nextCursor).toBeNull();
    expect(
      new Set([...first.events, ...second.events].map((event) => event.id))
        .size,
    ).toBe(53);
    expect(state.paths.some((path) => path.includes("academicRecords"))).toBe(
      false,
    );
    expect(
      state.queries
        .filter((query) => query[1] === "array-contains-any")
        .every((query) => (query[2] as string[]).length <= 21),
    ).toBe(true);
    expect(
      state.queries
        .filter((query) => query[0] === "limit")
        .every((query) => query[1] === 201),
    ).toBe(true);
    await expect(
      api.listNativeCalendarEvents({
        month: "2026-11",
        cursor: first.nextCursor,
      }),
    ).rejects.toMatchObject({ status: 400 });
    await expect(
      api.listNativeCalendarEvents({
        month: "2026-10",
        workspace: "none",
        cursor: first.nextCursor,
      }),
    ).rejects.toMatchObject({ status: 400 });
    state.verify.mockResolvedValue({
      uid: "other",
      email_verified: true,
      firebase: { sign_in_provider: "google.com" },
    });
    await expect(
      api.listNativeCalendarEvents({
        month: "2026-10",
        cursor: first.nextCursor,
      }),
    ).rejects.toMatchObject({ status: 400 });
  });
  it("filters native workspace and tags without changing source record scope; guards mutation origins and strict inputs", async () => {
    const api = await import("@/lib/data/calendar-events");
    associations();
    await api.createCalendarEvent({ ...fields, workspaceId, tags: [tagId] });
    await api.createCalendarEvent(fields);
    expect(
      (
        await api.listNativeCalendarEvents({
          month: "2026-10",
          workspace: workspaceId,
          tag: tagId,
        })
      ).events,
    ).toHaveLength(1);
    expect(
      (
        await api.listNativeCalendarEvents({
          month: "2026-10",
          workspace: "none",
        })
      ).events,
    ).toHaveLength(0);
    const { POST, GET } = await import("@/app/api/calendar/events/route");
    const { DELETE, PUT } =
      await import("@/app/api/calendar/events/[eventId]/route");
    const bad = new Request("http://localhost:3000/api/calendar/events", {
      method: "POST",
      headers: {
        origin: "https://evil.example",
        "content-type": "application/json",
      },
      body: JSON.stringify(fields),
    });
    expect((await POST(bad)).status).toBe(403);
    expect(
      (await POST(request("POST", { ...fields, ownerUid: "other" }))).status,
    ).toBe(400);
    expect(
      (
        await GET(
          new Request(
            "http://localhost:3000/api/calendar/events?month=2026-10&month=2026-11",
          ),
        )
      ).status,
    ).toBe(400);
    expect(
      (
        await DELETE(
          new Request("http://localhost:3000/api/calendar/events/x", {
            method: "DELETE",
            headers: { origin: "https://evil.example" },
          }),
          { params: Promise.resolve({ eventId: recordId }) },
        )
      ).status,
    ).toBe(403);
    expect(
      (
        await PUT(request("PUT", fields), {
          params: Promise.resolve({ eventId: "bad" }),
        })
      ).status,
    ).toBe(400);
  });
});

describe("native calendar failure handling", () => {
  it("rejects stored ownership corruption and reports invalid stored data without claiming successful results", async () => {
    const api = await import("@/lib/data/calendar-events");
    const { id } = await api.createCalendarEvent({
      title: "Meeting",
      startDate: "2026-10-21",
    });
    const stored = state.store.get(`users/${uid}/calendarEvents/${id}`)!;
    stored.ownerUid = "other";
    await expect(api.readCalendarEvent(id)).rejects.toMatchObject({
      status: 404,
    });
    await expect(api.deleteCalendarEvent(id)).rejects.toMatchObject({
      status: 404,
    });
    expect(state.store.has(`users/${uid}/calendarEvents/${id}`)).toBe(true);
    stored.ownerUid = uid;
    stored.title = "";
    const { GET } = await import("@/app/api/calendar/events/[eventId]/route");
    const result = await GET(
      new Request(`http://localhost:3000/api/calendar/events/${id}`),
      { params: Promise.resolve({ eventId: id }) },
    );
    expect(result.status).toBe(503);
  });
  it("expires native continuations without leaking or bypassing their filter scope", async () => {
    const api = await import("@/lib/data/calendar-events");
    for (let i = 0; i < 51; i++)
      await api.createCalendarEvent({
        title: "Meeting",
        startDate: "2026-10-21",
      });
    const page = await api.listNativeCalendarEvents({ month: "2026-10" });
    const cursor = JSON.parse(
      Buffer.from(page.nextCursor!, "base64url").toString(),
    );
    cursor.issuedAt -= 3600001;
    await expect(
      api.listNativeCalendarEvents({
        month: "2026-10",
        cursor: Buffer.from(JSON.stringify(cursor)).toString("base64url"),
      }),
    ).rejects.toMatchObject({ status: 400 });
    await expect(
      api.listNativeCalendarEvents({ month: "2026-10", cursor: "bad" }),
    ).rejects.toMatchObject({ status: 400 });
  });
});

describe("workspace membership and explicit legacy assignment", () => {
  it("isolates lists, direct records, Calendar and canonical search when selection changes", async () => {
    const second = "B".repeat(20),
      legacy = "L".repeat(20),
      elsewhere = "E".repeat(20);
    state.store.set(`users/${uid}/academicWorkspaces/${second}`, {
      id: second,
      ownerUid: uid,
      schemaVersion: 1,
      status: "active",
    });
    seed(recordId, uid, { workspaceIds: [wid, second] });
    seed(elsewhere, uid, { workspaceIds: [second] });
    seed(legacy, uid, { workspaceIds: undefined });
    const first = await listAcademicRecords({ keyword: "Article" });
    expect(first.records.map((r) => r.id)).toEqual([recordId]);
    await expect(readAcademicRecord(elsewhere)).rejects.toMatchObject({
      status: 404,
    });
    await expect(updateAcademicRecord(elsewhere, input)).rejects.toMatchObject({
      status: 404,
    });
    await expect(readAcademicRecord(legacy)).rejects.toMatchObject({
      status: 404,
    });
    state.store.set(`users/${uid}/preferences/academicWorkspace`, {
      workspaceId: second,
    });
    expect((await listAcademicRecords({})).records.map((r) => r.id)).toEqual([
      recordId,
      elsewhere,
    ]);
    const { listCalendarEntries } = await import("@/lib/data/calendar");
    expect(
      (await listCalendarEntries({ month: "2026-10" })).entries
        .map((e) => e.sourceId)
        .sort(),
    ).toEqual([recordId, elsewhere].sort());
  });
  it("explicitly assigns and shares a canonical legacy record without copying contents or attachments", async () => {
    const { changeRecordAssociation, listAssociationCatalog } =
      await import("@/lib/data/record-associations");
    const second = "B".repeat(20);
    state.store.set(`users/${uid}/academicWorkspaces/${second}`, {
      id: second,
      ownerUid: uid,
      schemaVersion: 1,
      status: "active",
    });
    seed(recordId, uid, {
      workspaceIds: undefined,
      customMetadata: "preserved",
    });
    const path = `users/${uid}/academicRecords/${recordId}`,
      attachment = `${path}/attachments/${"D".repeat(20)}`;
    state.store.set(attachment, {
      recordId,
      state: "ready",
      storagePath: "unchanged",
    });
    expect((await listAcademicRecords({})).records).toEqual([]);
    expect((await listAssociationCatalog({})).records[0]).toMatchObject({
      id: recordId,
      workspaceIds: [],
      revision: 0,
    });
    await changeRecordAssociation(recordId, {
      workspaceId: wid,
      action: "add",
      revision: 0,
    });
    await changeRecordAssociation(recordId, {
      workspaceId: second,
      action: "add",
      revision: 1,
    });
    await updateAcademicRecord(recordId, {
      ...input,
      title: "One canonical update",
    });
    await changeRecordAssociation(recordId, {
      workspaceId: wid,
      action: "remove",
      revision: 2,
    });
    expect((await listAcademicRecords({})).records).toEqual([]);
    expect(state.store.get(path)).toMatchObject({
      title: "One canonical update",
      workspaceIds: [second],
      workspaceAssociationRevision: 3,
      customMetadata: "preserved",
    });
    expect(state.store.get(attachment)).toEqual({
      recordId,
      state: "ready",
      storagePath: "unchanged",
    });
    state.store.set(`users/${uid}/preferences/academicWorkspace`, {
      workspaceId: second,
    });
    expect((await readAcademicRecord(recordId)).title).toBe(
      "One canonical update",
    );
    expect(
      [...state.store.keys()].filter(
        (p) => p.includes("/academicRecords/") && !p.includes("/attachments/"),
      ),
    ).toHaveLength(1);
  });
  it("rejects invalid, foreign, archived and stale membership mutations and permits idempotent retries", async () => {
    const { changeRecordAssociation } =
      await import("@/lib/data/record-associations");
    seed(recordId, uid, { workspaceIds: [] });
    const change = { workspaceId: wid, action: "add", revision: 0 };
    await changeRecordAssociation(recordId, change);
    await expect(
      changeRecordAssociation(recordId, change),
    ).resolves.toMatchObject({ revision: 1 });
    await expect(
      changeRecordAssociation(recordId, { ...change, action: "remove" }),
    ).rejects.toMatchObject({ status: 409 });
    await expect(
      changeRecordAssociation(recordId, {
        ...change,
        workspaceId: "X".repeat(20),
      }),
    ).rejects.toMatchObject({ status: 404 });
    state.store.get(`users/${uid}/academicWorkspaces/${wid}`)!.status =
      "archived";
    await expect(
      changeRecordAssociation(recordId, { ...change, revision: 1 }),
    ).rejects.toMatchObject({ status: 404 });
    expect(
      state.store.get(`users/${uid}/academicRecords/${recordId}`)?.workspaceIds,
    ).toEqual([wid]);
  });
});

it("protects membership HTTP mutations and catalog queries with existing origin/session conventions", async () => {
  const { PATCH } =
    await import("@/app/api/academic-records/[recordId]/workspaces/route");
  const { GET } = await import("@/app/api/academic-records/associations/route");
  seed(recordId, uid, { workspaceIds: [] });
  const fields = { workspaceId: wid, action: "add", revision: 0 };
  expect(
    (
      await PATCH(
        request("PATCH", fields, { origin: "https://evil.invalid" }),
        context(),
      )
    ).status,
  ).toBe(403);
  expect(
    (
      await GET(
        new Request(
          base + "/associations?cursor=" + recordId + "&cursor=" + recordId,
        ),
      )
    ).status,
  ).toBe(400);
  const result = await PATCH(request("PATCH", fields), context());
  expect(result.status).toBe(200);
  expect(result.headers.get("cache-control")).toBe("no-store");
  expect(
    state.store.get(`users/${uid}/academicRecords/${recordId}`)?.workspaceIds,
  ).toEqual([wid]);
  state.cookie.mockReturnValue(undefined);
  expect((await GET(new Request(base + "/associations"))).status).toBe(401);
});
it("bounds canonical workspace membership without overwriting existing associations", async () => {
  const { changeRecordAssociation } =
    await import("@/lib/data/record-associations");
  const ids = Array.from({ length: 100 }, (_, i) =>
    String(i).padStart(20, "0"),
  );
  seed(recordId, uid, { workspaceIds: ids, workspaceAssociationRevision: 5 });
  await expect(
    changeRecordAssociation(recordId, {
      workspaceId: wid,
      action: "add",
      revision: 5,
    }),
  ).rejects.toMatchObject({ status: 409 });
  expect(
    state.store.get(`users/${uid}/academicRecords/${recordId}`)?.workspaceIds,
  ).toEqual(ids);
});
