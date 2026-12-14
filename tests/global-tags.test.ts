import { beforeEach, afterEach, expect, it, vi } from "vitest";
vi.mock("server-only", () => ({}));
const state = vi.hoisted(() => ({
  store: new Map<string, Record<string, unknown>>(),
  uid: "owner" as string | null,
  inactive: false,
  sequence: 0,
  getAll: 0,
  evidenceReads: 0,
  queries: [] as unknown[][],
  paths: [] as string[],
}));
vi.mock("@/lib/auth/session", () => ({
  currentSession: async () => (state.uid ? { uid: state.uid } : null),
}));
vi.mock("@/lib/data/user-profile", () => {
  class AccountUnavailableError extends Error {}
  return {
    AccountUnavailableError,
    ownProfile: async () => {
      if (state.inactive) throw new AccountUnavailableError();
    },
  };
});
vi.mock("firebase-admin/firestore", () => ({
  FieldValue: {
    serverTimestamp: () => ({ toDate: () => new Date("2026-10-21T12:00:00Z") }),
  },
  FieldPath: { documentId: () => "__name__" },
}));
vi.mock("@/lib/firebase/admin", () => {
  const snap = (path: string) => ({
    id: path.split("/").at(-1)!,
    exists: state.store.has(path),
    data: () => state.store.get(path),
    ref: ref(path),
  });
  function ref(path: string) {
    state.paths.push(path);
    return { id: path.split("/").at(-1)!, path, get: async () => snap(path) };
  }
  let tail: Promise<unknown> = Promise.resolve();
  const db = {
    doc: ref,
    getAll: async (...refs: { path: string }[]) => {
      state.getAll++;
      return refs.map((r) => snap(r.path));
    },
    collectionGroup: () => {
      state.evidenceReads++;
      const q = {
        where: () => q,
        limit: () => q,
        get: async () => ({ docs: [] }),
      };
      return q;
    },
    collection(path: string) {
      const filters: [string, string, unknown][] = [],
        order: [string, string][] = [];
      let limit = 0,
        cursor: unknown[] | null = null;
      const compare = (a: unknown[], b: unknown[]) => {
        for (let i = 0; i < order.length; i++) {
          const c = String(a[i]).localeCompare(String(b[i]), "en");
          if (c) return order[i][1] === "desc" ? -c : c;
        }
        return 0;
      };
      const values = (data: Record<string, unknown>, id: string) =>
        order.map(([field]) => (field === "__name__" ? id : data[field]));
      const q = {
        doc: (id = `T${String(++state.sequence).padStart(19, "0")}`) =>
          ref(`${path}/${id}`),
        where: (field: string, op: string, value: unknown) => {
          filters.push([field, op, value]);
          state.queries.push([field, op, value]);
          return q;
        },
        orderBy: (field: string, direction = "asc") => {
          order.push([field, direction]);
          return q;
        },
        limit: (n: number) => {
          limit = n;
          state.queries.push(["limit", n]);
          return q;
        },
        startAfter: (...args: unknown[]) => {
          cursor = args;
          return q;
        },
        async get() {
          return {
            docs: [...state.store.entries()]
              .filter(
                ([key, data]) =>
                  key.startsWith(path + "/") &&
                  !key.slice(path.length + 1).includes("/") &&
                  filters.every(([field, op, value]) =>
                    op === "array-contains"
                      ? (data[field] as unknown[])?.includes(value)
                      : op === "=="
                        ? data[field] === value
                        : op === ">="
                          ? String(data[field]) >= String(value)
                          : String(data[field]) <= String(value),
                  ),
              )
              .map(([key, data]) => ({ key, data, id: key.split("/").at(-1)! }))
              .filter(
                (item) =>
                  !cursor || compare(values(item.data, item.id), cursor) > 0,
              )
              .sort((a, b) =>
                compare(values(a.data, a.id), values(b.data, b.id)),
              )
              .slice(0, limit)
              .map((item) => snap(item.key)),
          };
        },
      };
      return q;
    },
    runTransaction<T>(fn: (tx: unknown) => Promise<T>): Promise<T> {
      const result = tail.then(async () => {
        const writes: (() => void)[] = [];
        const tx = {
          get: async (r: { path: string }) => snap(r.path),
          getAll: async (...refs: { path: string }[]) =>
            refs.map((r) => snap(r.path)),
          create: (r: { path: string }, data: Record<string, unknown>) => {
            if (state.store.has(r.path)) throw Error("exists");
            writes.push(() => state.store.set(r.path, data));
          },
          update: (r: { path: string }, data: Record<string, unknown>) =>
            writes.push(() =>
              state.store.set(r.path, { ...state.store.get(r.path), ...data }),
            ),
          delete: (r: { path: string }) =>
            writes.push(() => state.store.delete(r.path)),
        };
        const value = await fn(tx);
        writes.forEach((write) => write());
        return value;
      });
      tail = result.catch(() => undefined);
      return result;
    },
  };
  return { adminServices: () => ({ db }) };
});
import { createTag, changeTag, listTags } from "@/lib/data/tags";
import {
  createAcademicRecord,
  updateAcademicRecord,
  readAcademicRecord,
  listAcademicRecords,
} from "@/lib/data/academic-records";
import { tagNameSchema, normalizeTagName } from "@/schemas/tag";
import { POST } from "@/app/api/tags/route";
const input = {
  title: "Research",
  category: "research",
  accomplishmentDate: "2026-10-21",
};
beforeEach(() => {
  state.store.clear();
  for (const owner of ["owner", "other"]) {
    const id = "W".repeat(20);
    state.store.set(`users/${owner}/preferences/academicWorkspace`, {
      workspaceId: id,
    });
    state.store.set(`users/${owner}/academicWorkspaces/${id}`, {
      id,
      ownerUid: owner,
      schemaVersion: 1,
      status: "active",
    });
  }
  state.uid = "owner";
  state.inactive = false;
  state.sequence = 0;
  state.getAll = 0;
  state.evidenceReads = 0;
  state.queries = [];
  state.paths = [];
});
afterEach(() => vi.restoreAllMocks());
it("normalizes whitespace, compatibility characters and case without accent folding", () => {
  expect(normalizeTagName(tagNameSchema.parse("  Ａcademic   Work  "))).toBe(
    "academic work",
  );
  expect(normalizeTagName(tagNameSchema.parse("École"))).toBe("école");
});
it.each(["", " ", "bad\nname", "bad\u200bname", "x".repeat(65)])(
  "rejects invalid name %j",
  (name) => expect(tagNameSchema.safeParse(name).success).toBe(false),
);
it("concurrent creates reuse one stable identity and one claim", async () => {
  const [a, b] = await Promise.all([
    createTag({ name: " Science " }),
    createTag({ name: "SCIENCE" }),
  ]);
  expect(a.id).toBe(b.id);
  expect(
    [...state.store.keys()].filter((key) => key.includes("/tags/")),
  ).toHaveLength(1);
  expect(
    [...state.store.keys()].filter((key) => key.includes("/tagNames/")),
  ).toHaveLength(1);
});
it("rename preserves IDs, prevents collisions, and releases only the previous name", async () => {
  const a = await createTag({ name: "Alpha" }),
    b = await createTag({ name: "Beta" });
  const result = await changeTag(a.id, { name: "ALPHA renamed" });
  expect(result.id).toBe(a.id);
  await expect(changeTag(a.id, { name: " beta " })).rejects.toMatchObject({
    status: 409,
  });
  expect((await createTag({ name: "Alpha" })).id).not.toBe(a.id);
  expect((await createTag({ name: "Beta" })).id).toBe(b.id);
});
it("concurrent renames cannot claim the same name", async () => {
  const a = await createTag({ name: "One" }),
    b = await createTag({ name: "Two" });
  const results = await Promise.allSettled([
    changeTag(a.id, { name: "Shared" }),
    changeTag(b.id, { name: "Shared" }),
  ]);
  expect(
    results.filter((result) => result.status === "fulfilled"),
  ).toHaveLength(1);
});
it("archive retains name reservation and references, restore preserves identity", async () => {
  const tag = await createTag({ name: "Evidence" });
  const record = await createAcademicRecord({ ...input, tags: [tag.id] });
  await changeTag(tag.id, { status: "archived" });
  expect((await listTags({})).tags).toEqual([]);
  await expect(createTag({ name: "EVIDENCE" })).rejects.toMatchObject({
    status: 409,
  });
  expect((await readAcademicRecord(record.id)).resolvedTags).toEqual([
    { id: tag.id, name: "Evidence", status: "archived" },
  ]);
  await updateAcademicRecord(record.id, {
    ...input,
    title: "Updated",
    tags: [tag.id],
  });
  await expect(
    createAcademicRecord({ ...input, tags: [tag.id] }),
  ).rejects.toMatchObject({ status: 409 });
  expect((await changeTag(tag.id, { status: "active" })).id).toBe(tag.id);
});
it("rejects unauthenticated/inactive owners and foreign or nonexistent assignments", async () => {
  const tag = await createTag({ name: "Private" });
  state.uid = "other";
  await expect(changeTag(tag.id, { name: "Stolen" })).rejects.toMatchObject({
    status: 404,
  });
  await expect(
    createAcademicRecord({ ...input, tags: [tag.id] }),
  ).rejects.toMatchObject({ status: 404 });
  expect((await listTags({})).tags).toEqual([]);
  await expect(
    createAcademicRecord({ ...input, tags: ["Z".repeat(20)] }),
  ).rejects.toMatchObject({ status: 404 });
  state.uid = null;
  await expect(listTags({})).rejects.toMatchObject({ status: 401 });
  state.uid = "owner";
  state.inactive = true;
  await expect(createTag({ name: "Denied" })).rejects.toThrow();
});
it("uses bounded scoped prefix pagination and rejects altered-query/owner cursors", async () => {
  for (let i = 0; i < 28; i++)
    await createTag({ name: `Topic ${String(i).padStart(2, "0")}` });
  const page = await listTags({ q: "TOPIC" });
  expect(page.tags).toHaveLength(25);
  expect(page.nextCursor).toBeTruthy();
  const next = await listTags({ q: "topic", cursor: page.nextCursor });
  expect(next.tags).toHaveLength(3);
  expect(new Set([...page.tags, ...next.tags].map((tag) => tag.id)).size).toBe(
    28,
  );
  expect(state.queries).toContainEqual(["limit", 26]);
  await expect(
    listTags({ q: "else", cursor: page.nextCursor }),
  ).rejects.toMatchObject({ status: 400 });
  state.uid = "other";
  await expect(
    listTags({ q: "topic", cursor: page.nextCursor }),
  ).rejects.toMatchObject({ status: 400 });
});
it("does not reinterpret legacy labels even when they look like valid IDs; retains them after editing", async () => {
  const tag = await createTag({ name: "Science" }),
    record = await createAcademicRecord(input);
  const path = `users/owner/academicRecords/${record.id}`,
    data = state.store.get(path)!;
  delete data.tagEncoding;
  data.tags = ["Science", tag.id];
  const legacy = await readAcademicRecord(record.id);
  expect(legacy.tags).toEqual([]);
  expect(legacy.legacyTags).toEqual(["Science", tag.id]);
  await updateAcademicRecord(record.id, {
    ...input,
    title: "Edited",
    tags: [tag.id],
  });
  const saved = await readAcademicRecord(record.id);
  expect(saved.tags).toEqual([tag.id]);
  expect(saved.legacyTags).toEqual(legacy.legacyTags);
});
it("filters before pagination, resolves names in batches, searches renamed labels and scopes cursors by tag", async () => {
  const a = await createTag({ name: "Alpha" }),
    b = await createTag({ name: "Beta" });
  for (let i = 0; i < 30; i++)
    await createAcademicRecord({
      ...input,
      title: `Record ${i}`,
      tags: [a.id],
    });
  await createAcademicRecord({ ...input, tags: [b.id] });
  const first = await listAcademicRecords({ tag: a.id });
  expect(first.records).toHaveLength(25);
  expect(state.getAll).toBe(1);
  expect(state.queries).toContainEqual([
    "workspaceIds",
    "array-contains",
    "W".repeat(20),
  ]);
  expect(
    (await listAcademicRecords({ tag: a.id, cursor: first.nextCursor }))
      .records,
  ).toHaveLength(5);
  await expect(
    listAcademicRecords({ tag: b.id, cursor: first.nextCursor }),
  ).rejects.toMatchObject({ status: 400 });
  await changeTag(a.id, { name: "Renamed" });
  const result = await listAcademicRecords({
    keyword: "renamed",
    tag: a.id,
    category: "research",
    sort: "title",
  });
  expect(result.records).toHaveLength(25);
  expect(result.records[0].resolvedTags?.[0].name).toBe("Renamed");
});
it("returns unavailable labels without leaking raw IDs and rejects invalid IDs/duplicate assignments", async () => {
  const tag = await createTag({ name: "Gone" }),
    record = await createAcademicRecord({ ...input, tags: [tag.id] });
  state.store.delete(`users/owner/tags/${tag.id}`);
  expect((await readAcademicRecord(record.id)).resolvedTags?.[0]).toEqual({
    id: tag.id,
    name: "Unavailable tag",
    status: "unavailable",
  });
  await expect(
    createAcademicRecord({ ...input, tags: ["legacy text"] }),
  ).rejects.toThrow();
  await expect(
    createAcademicRecord({ ...input, tags: [tag.id, tag.id] }),
  ).rejects.toThrow();
});
it("tag API preserves same-origin input checks and no-store responses", async () => {
  const request = (origin: string) =>
    new Request("http://localhost:3000/api/tags", {
      method: "POST",
      headers: { origin, "content-type": "application/json" },
      body: JSON.stringify({ name: "API tag" }),
    });
  const denied = await POST(request("https://foreign.example"));
  expect(denied.status).toBe(403);
  const allowed = await POST(request("http://localhost:3000"));
  expect(allowed.status).toBe(201);
  expect(allowed.headers.get("cache-control")).toBe("no-store");
});
it("keeps forged owner metadata inaccessible even under an owned path", async () => {
  const tag = await createTag({ name: "Protected" });
  const data = state.store.get(`users/owner/tags/${tag.id}`)!;
  data.ownerUid = "foreign";
  await expect(changeTag(tag.id, { status: "archived" })).rejects.toMatchObject(
    { status: 404 },
  );
  await expect(
    createAcademicRecord({ ...input, tags: [tag.id] }),
  ).rejects.toMatchObject({ status: 404 });
});
it("declares every tag/category/sort composite index without duplicates", async () => {
  const { default: config } =
    await import("../firebase/firestore.indexes.json");
  const signatures = config.indexes.map((index) => JSON.stringify(index));
  expect(new Set(signatures).size).toBe(signatures.length);
  for (const category of [false, true])
    for (const [field, order] of [
      ["accomplishmentDate", "DESCENDING"],
      ["accomplishmentDate", "ASCENDING"],
      ["title", "ASCENDING"],
    ]) {
      const fields = [
        { fieldPath: "status", order: "ASCENDING" },
        ...(category ? [{ fieldPath: "category", order: "ASCENDING" }] : []),
        { fieldPath: "tagEncoding", order: "ASCENDING" },
        { fieldPath: "tags", arrayConfig: "CONTAINS" },
        { fieldPath: field, order },
        { fieldPath: "__name__", order: "ASCENDING" },
      ];
      expect(config.indexes).toContainEqual({
        collectionGroup: "academicRecords",
        queryScope: "COLLECTION",
        fields,
      });
    }
  expect(config.indexes).toContainEqual({
    collectionGroup: "tags",
    queryScope: "COLLECTION",
    fields: [
      { fieldPath: "status", order: "ASCENDING" },
      { fieldPath: "normalizedName", order: "ASCENDING" },
      { fieldPath: "__name__", order: "ASCENDING" },
    ],
  });
});
it("Universal Search resolves stable renamed/archived tags with AND semantics and existing deep links", async () => {
  const { universalSearch } = await import("@/lib/data/universal-search");
  const a = await createTag({ name: "Psych102" }),
    b = await createTag({ name: "Public Engagement" });
  const record = await createAcademicRecord({
    ...input,
    category: "publication",
    tags: [a.id, b.id],
  });
  await createAcademicRecord({
    ...input,
    category: "publication",
    tags: [a.id],
  });
  await changeTag(b.id, { status: "archived" });
  const result = await universalSearch({
    q: '#Psych102 #"Public Engagement" publications',
  });
  expect(result.results.map((item) => item.id)).toEqual([record.id]);
  expect(result.results[0].href).toBe(`/library?record=${record.id}`);
  expect(result.results[0].tags.some((tag) => tag.status === "archived")).toBe(
    true,
  );
  await changeTag(a.id, { name: "Renamed" });
  expect((await universalSearch({ q: "#Psych102" })).unresolvedTags).toEqual([
    "Psych102",
  ]);
  expect((await universalSearch({ q: "#Renamed" })).results).toHaveLength(2);
});
it("Universal Search scans active before archived, binds workspace continuations and refuses partial oversized searches", async () => {
  const { universalSearch } = await import("@/lib/data/universal-search");
  for (let i = 0; i < 100; i++)
    await createAcademicRecord({
      ...input,
      title: i === 99 ? "Rare match" : "Other",
    });
  const archive = await createAcademicRecord({
    ...input,
    title: "Rare archived",
  });
  state.store.get(`users/owner/academicRecords/${archive.id}`)!.status =
    "archived";
  const first = await universalSearch({ q: "Rare", status: "all" });
  expect(first.results).toHaveLength(1);
  expect(first.phase).toBe("active");
  expect(first.nextCursor).toBeTruthy();
  const second = await universalSearch({
    q: "Rare",
    status: "all",
    cursor: first.nextCursor,
  });
  expect(second.phase).toBe("archived");
  expect(second.results[0].id).toBe(archive.id);
  expect(second.nextCursor).toBeNull();
  await expect(
    universalSearch({ q: "Changed", status: "all", cursor: first.nextCursor }),
  ).rejects.toMatchObject({ status: 400 });
  const otherWorkspace = "B".repeat(20);
  state.store.set(`users/owner/academicWorkspaces/${otherWorkspace}`, {
    id: otherWorkspace,
    ownerUid: "owner",
    schemaVersion: 1,
    status: "active",
  });
  state.store.set("users/owner/preferences/academicWorkspace", {
    workspaceId: otherWorkspace,
  });
  await expect(
    universalSearch({ q: "Rare", status: "all", cursor: first.nextCursor }),
  ).rejects.toMatchObject({ status: 400 });
  expect((await universalSearch({ q: "Rare", status: "all" })).results).toEqual(
    [],
  );
  state.store.set("users/owner/preferences/academicWorkspace", {
    workspaceId: "W".repeat(20),
  });
  for (let i = 0; i < 100; i++) await createAcademicRecord(input);
  await expect(universalSearch({ q: "Rare" })).rejects.toMatchObject({
    status: 409,
  });
  state.uid = null;
  await expect(universalSearch({ q: "#Unknown" })).rejects.toMatchObject({
    status: 401,
  });
});

it("Universal Search does not resolve legacy labels as tags, ranks titles deterministically and never depends on attachment lookup", async () => {
  const { universalSearch } = await import("@/lib/data/universal-search");
  await createAcademicRecord({
    ...input,
    title: "Other",
    description: "needle",
  });
  const exact = await createAcademicRecord({ ...input, title: "needle" });
  const prefix = await createAcademicRecord({
    ...input,
    title: "Needle prefix",
  });
  const legacy = await createAcademicRecord({ ...input });
  const data = state.store.get(`users/owner/academicRecords/${legacy.id}`)!;
  delete data.tagEncoding;
  data.tags = ["Old Label"];
  const page = await universalSearch({ q: "needle" });
  expect(state.evidenceReads).toBe(0);
  expect(page.results[0].id).toBe(exact.id);
  expect(page.results[1].id).toBe(prefix.id);
  expect((await universalSearch({ q: '#"Old Label"' })).unresolvedTags).toEqual(
    ["Old Label"],
  );
  await expect(
    universalSearch({ q: "needle", cursor: "invalid" }),
  ).rejects.toMatchObject({ status: 400 });
});
it("Universal Search API uses authenticated no-store responses and rejects repeated query parameters", async () => {
  const { GET } = await import("@/app/api/search/route");
  const response = await GET(
    new Request("http://localhost:3000/api/search?q=term"),
  );
  expect(response.status).toBe(200);
  expect(response.headers.get("cache-control")).toBe("no-store");
  expect(
    (await GET(new Request("http://localhost:3000/api/search?q=a&q=b"))).status,
  ).toBe(400);
  state.inactive = true;
  expect(
    (await GET(new Request("http://localhost:3000/api/search?q=term"))).status,
  ).toBe(403);
});

it("Universal Search continuation keeps all equal-date matches without duplicates and rejects expired cursors", async () => {
  const { universalSearch } = await import("@/lib/data/universal-search");
  for (let i = 0; i < 30; i++)
    await createAcademicRecord({ ...input, title: "Matching title" });
  const first = await universalSearch({ q: "matching" });
  expect(first.results).toHaveLength(25);
  const second = await universalSearch({
    q: "matching",
    cursor: first.nextCursor,
  });
  expect(second.results).toHaveLength(5);
  expect(
    new Set([...first.results, ...second.results].map((row) => row.id)).size,
  ).toBe(30);
  const expired = JSON.parse(
    Buffer.from(first.nextCursor!, "base64url").toString("utf8"),
  );
  expired.issuedAt = Date.now() - 3600001;
  await expect(
    universalSearch({
      q: "matching",
      cursor: Buffer.from(JSON.stringify(expired)).toString("base64url"),
    }),
  ).rejects.toMatchObject({ status: 400 });
});
