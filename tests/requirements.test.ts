import { beforeEach, expect, it, vi } from "vitest";
vi.mock("server-only", () => ({}));
const state = vi.hoisted(() => ({
  session: vi.fn(),
  profile: vi.fn(),
  paths: [] as string[],
  store: new Map<string, Record<string, unknown>>(),
  sequence: 0,
  failWrite: false,
}));
vi.mock("@/lib/auth/session", () => ({ currentSession: state.session }));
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
    exists: state.store.has(path),
    data: () => state.store.get(path),
  });
  const ref = (path: string) => {
    state.paths.push(path);
    return {
      path,
      id: path.split("/").at(-1),
      get: async () => snapshot(path),
      collection: (name: string) => ({
        doc: (id: string) => ref(`${path}/${name}/${id}`),
      }),
      create: async (fields: Record<string, unknown>) => {
        if (state.failWrite) throw Error("private SDK failure");
        state.store.set(path, fields);
      },
    };
  };
  return {
    adminServices: () => ({
      db: {
        doc: ref,
        collection: (path: string) => {
          state.paths.push(path);
          const build = (status?: string, cursor = "", limit = Infinity) => {
            const query = {
              doc: (id?: string) =>
                ref(
                  `${path}/${id ?? "W" + (++state.sequence).toString().padStart(19, "0")}`,
                ),
              where: (_field: string, _op: string, value: string) =>
                build(value, cursor, limit),
              orderBy: () => query,
              startAfter: (value: string) => build(status, value, limit),
              limit: (value: number) => build(status, cursor, value),
              get: async () => ({
                docs: [...state.store.entries()]
                  .filter(
                    ([key, value]) =>
                      key.startsWith(path + "/") &&
                      !key.slice(path.length + 1).includes("/") &&
                      (!status || value.status === status) &&
                      key.split("/").at(-1)! > cursor,
                  )
                  .sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0))
                  .slice(0, limit)
                  .map(([key]) => snapshot(key)),
              }),
            };
            return query;
          };
          return build();
        },
        runTransaction: async (fn: (tx: unknown) => Promise<void>) => {
          const writes: (() => void)[] = [];
          const result = await fn({
            get: async (r: { get: () => Promise<unknown> }) => {
              if (writes.length) throw Error("Transaction read after write");
              return r.get();
            },
            getAll: async (...refs: { get: () => Promise<unknown> }[]) =>
              Promise.all(refs.map((r) => r.get())),
            create: (r: { path: string }, fields: Record<string, unknown>) =>
              writes.push(() => {
                if (state.store.has(r.path)) throw Error("Already exists");
                state.store.set(r.path, fields);
              }),
            update: (r: { path: string }, fields: Record<string, unknown>) =>
              writes.push(() => {
                state.store.set(r.path, {
                  ...state.store.get(r.path),
                  ...fields,
                });
              }),
            set: (r: { path: string }, fields: Record<string, unknown>) =>
              writes.push(() => {
                state.store.set(r.path, fields);
              }),
          });
          if (state.failWrite) throw Error("private SDK failure");
          writes.forEach((write) => write());
          return result;
        },
      },
    }),
  };
});

vi.mock("@/lib/data/tags", () => ({
  validateTagAssignments: async (_tx: unknown, uid: string, ids: string[]) => {
    if (uid !== "owner" || ids.includes("X".repeat(20)))
      throw Error("Unavailable tag");
  },
  resolveRecordTags: async (_uid: string, records: unknown[]) => records,
  TagAccessError: class extends Error {},
}));
vi.mock("@/lib/data/references", () => ({
  resolveItemReference: async (ref: unknown) => ({
    availability: "unavailable",
    ref,
  }),
}));
import {
  createRequirement,
  readRequirementSummary,
  changeRequirement,
  listRequirements,
  readRequirement,
} from "@/lib/data/requirements";
import {
  requirementInputSchema,
  taskInputSchema,
  taskProgress,
} from "@/schemas/requirement";
import {
  GET,
  POST,
} from "@/app/api/academic-workspaces/[workspaceId]/requirements/route";
import { PATCH } from "@/app/api/academic-workspaces/[workspaceId]/requirements/[requirementId]/route";
const wid = "A".repeat(20),
  rid = "R".repeat(20);
const workspacePath = `users/owner/academicWorkspaces/${wid}`;
const path = (id: string) => `${workspacePath}/requirements/${id}`;
const input = requirementInputSchema.parse({
  title: "Publish research",
  area: "Research",
  targetDate: "2026-12-31",
});
const task = taskInputSchema.parse({ title: "Submit manuscript" });
const context = { params: Promise.resolve({ workspaceId: wid }) };
const request = (body: unknown, origin = "https://dossierhub.test") =>
  new Request(
    `https://dossierhub.test/api/academic-workspaces/${wid}/requirements`,
    {
      method: "POST",
      headers: { origin, "content-type": "application/json" },
      body: JSON.stringify(body),
    },
  );
beforeEach(() => {
  vi.clearAllMocks();
  state.store.clear();
  state.paths.length = 0;
  state.sequence = 0;
  state.failWrite = false;
  state.session.mockResolvedValue({ uid: "owner" });
  state.profile.mockResolvedValue({});
  state.store.set(workspacePath, {
    id: wid,
    ownerUid: "owner",
    status: "active",
    schemaVersion: 1,
  });
});
it("creates owner-scoped requirements and immutable history with server-owned identity", async () => {
  const { id } = await createRequirement(wid, input);
  expect(await readRequirement(wid, id)).toMatchObject({
    ...input,
    id,
    workspaceId: wid,
    ownerUid: "owner",
    revision: 1,
    tasks: [],
    archived: false,
  });
  expect(state.store.get(`${path(id)}/history/1`)).toMatchObject({
    action: "create",
    actorUid: "owner",
  });
});
it("keeps task completion distinct from fulfillment; supports edit, reopen, deletion and history", async () => {
  const { id } = await createRequirement(wid, input);
  await changeRequirement(wid, id, {
    action: "task-save",
    revision: 1,
    fields: { ...task, status: "complete" },
  });
  let item = await readRequirement(wid, id);
  const taskId = item.tasks[0].id;
  expect(taskProgress(item.tasks)).toEqual({
    complete: 1,
    total: 1,
    percent: 100,
  });
  expect(item.status).toBe("not_started");
  await changeRequirement(wid, id, {
    action: "edit",
    revision: 2,
    fields: { ...input, status: "fulfilled" },
  });
  await changeRequirement(wid, id, {
    action: "task-save",
    revision: 3,
    taskId,
    fields: {
      ...task,
      status: "in_progress",
      description: "Revisions requested",
      priority: "high",
      dueDate: "2027-01-03",
    },
  });
  item = await readRequirement(wid, id);
  expect(item.status).toBe("fulfilled");
  expect(item.tasks[0].status).toBe("in_progress");
  await changeRequirement(wid, id, {
    action: "task-delete",
    revision: 4,
    taskId,
  });
  expect((await readRequirement(wid, id)).tasks).toEqual([]);
  expect(state.store.get(`${path(id)}/history/4`)).toMatchObject({
    tasks: [
      expect.objectContaining({
        id: taskId,
        description: "Revisions requested",
      }),
    ],
  });
  expect(state.store.get(`${path(id)}/history/5`)).toMatchObject({
    action: "task-delete",
    tasks: [],
  });
});
it("rejects stale concurrent revisions without losing the winning edit", async () => {
  const { id } = await createRequirement(wid, input);
  await changeRequirement(wid, id, {
    action: "edit",
    revision: 1,
    fields: { ...input, title: "First editor" },
  });
  await expect(
    changeRequirement(wid, id, {
      action: "edit",
      revision: 1,
      fields: { ...input, title: "Stale editor" },
    }),
  ).rejects.toMatchObject({ status: 409 });
  expect((await readRequirement(wid, id)).title).toBe("First editor");
  expect(state.store.has(`${path(id)}/history/3`)).toBe(false);
});
it("archives and restores without losing tasks, records or fulfillment; archived workspaces are read only", async () => {
  const { id } = await createRequirement(wid, input);
  await changeRequirement(wid, id, {
    action: "task-save",
    revision: 1,
    fields: task,
  });
  await changeRequirement(wid, id, {
    action: "archive",
    revision: 2,
    archived: true,
  });
  await expect(
    changeRequirement(wid, id, { action: "edit", revision: 3, fields: input }),
  ).rejects.toMatchObject({ status: 409 });
  await changeRequirement(wid, id, {
    action: "archive",
    revision: 3,
    archived: false,
  });
  expect((await readRequirement(wid, id)).tasks).toHaveLength(1);
  state.store.get(workspacePath)!.status = "archived";
  expect((await listRequirements(wid, {})).requirements).toHaveLength(1);
  await expect(
    changeRequirement(wid, id, {
      action: "archive",
      revision: 4,
      archived: true,
    }),
  ).rejects.toMatchObject({ status: 409 });
  await expect(createRequirement(wid, input)).rejects.toMatchObject({
    status: 409,
  });
});
it("authorizes stable record IDs in the owner path and rejects foreign, malformed or missing records", async () => {
  const ref = { type: "academicRecord", id: rid };
  state.store.set(`users/victim/academicRecords/${rid}`, {
    id: rid,
    ownerUid: "victim",
    schemaVersion: 1,
    status: "active",
  });
  await expect(
    createRequirement(wid, { ...input, relatedRecords: [ref] }),
  ).rejects.toMatchObject({ status: 404 });
  state.store.set(`users/owner/academicRecords/${rid}`, {
    id: rid,
    ownerUid: "victim",
    schemaVersion: 1,
    status: "active",
  });
  await expect(
    createRequirement(wid, { ...input, relatedRecords: [ref] }),
  ).rejects.toMatchObject({ status: 404 });
  state.store.get(`users/owner/academicRecords/${rid}`)!.ownerUid = "owner";
  state.store.get(`users/owner/academicRecords/${rid}`)!.workspaceIds = [wid];
  const { id } = await createRequirement(wid, {
    ...input,
    relatedRecords: [ref],
  });
  expect((await readRequirement(wid, id)).relatedRecords).toEqual([ref]);
  expect(state.paths.every((path) => path.startsWith("users/owner/"))).toBe(
    true,
  );
});
it("rejects signed-out, inactive accounts, foreign workspaces and foreign requirements", async () => {
  state.session.mockResolvedValue(null);
  await expect(createRequirement(wid, input)).rejects.toMatchObject({
    status: 401,
  });
  state.session.mockResolvedValue({ uid: "owner" });
  state.profile.mockRejectedValueOnce(Error("inactive"));
  await expect(listRequirements(wid, {})).rejects.toThrow("inactive");
  state.store.get(workspacePath)!.ownerUid = "victim";
  await expect(createRequirement(wid, input)).rejects.toMatchObject({
    status: 404,
  });
  state.store.get(workspacePath)!.ownerUid = "owner";
  const { id } = await createRequirement(wid, input);
  state.store.get(path(id))!.ownerUid = "victim";
  await expect(
    changeRequirement(wid, id, {
      action: "archive",
      revision: 1,
      archived: true,
    }),
  ).rejects.toMatchObject({ status: 404 });
});
it("paginates with bounded stable document-ID ordering and preserves distinct workspaces", async () => {
  for (let i = 0; i < 27; i++)
    await createRequirement(wid, { ...input, title: `Requirement ${i}` });
  const page = await listRequirements(wid, {});
  expect(page.requirements).toHaveLength(25);
  expect(page.nextCursor).toBeTruthy();
  const next = await listRequirements(wid, { cursor: page.nextCursor });
  expect(next.requirements).toHaveLength(2);
  expect(next.nextCursor).toBeNull();
  const other = "B".repeat(20);
  state.store.set(`users/owner/academicWorkspaces/${other}`, {
    id: other,
    ownerUid: "owner",
    schemaVersion: 1,
    status: "active",
  });
  expect((await listRequirements(other, {})).requirements).toEqual([]);
  await expect(
    readRequirement(other, page.requirements[0].id),
  ).rejects.toMatchObject({ status: 404 });
  await expect(listRequirements(wid, { cursor: "../bad" })).rejects.toThrow();
});
it("does not commit metadata or history after transaction failures", async () => {
  const { id } = await createRequirement(wid, input);
  state.failWrite = true;
  await expect(
    changeRequirement(wid, id, {
      action: "edit",
      revision: 1,
      fields: { ...input, title: "Lost" },
    }),
  ).rejects.toThrow();
  expect(state.store.get(path(id))!.title).toBe(input.title);
  expect(state.store.has(`${path(id)}/history/2`)).toBe(false);
});
it("bounds task arrays and rejects missing task identities", async () => {
  const { id } = await createRequirement(wid, input);
  state.store.get(path(id))!.tasks = Array.from({ length: 100 }, (_, i) => ({
    ...task,
    id: String(i).padStart(20, "0"),
  }));
  await expect(
    changeRequirement(wid, id, {
      action: "task-save",
      revision: 1,
      fields: task,
    }),
  ).rejects.toMatchObject({ status: 409 });
  await expect(
    changeRequirement(wid, id, {
      action: "task-delete",
      revision: 1,
      taskId: rid,
    }),
  ).rejects.toMatchObject({ status: 404 });
});
it.each([
  { ...input, ownerUid: "victim" },
  { ...input, area: "" },
  { ...input, targetDate: "2026-02-30" },
  { ...input, relatedRecords: [{ type: "academicRecord", id: "../bad" }] },
  {
    ...input,
    relatedRecords: Array.from({ length: 21 }, () => ({
      type: "academicRecord",
      id: rid,
    })),
  },
  { ...input, status: "complete" },
])("rejects invalid inputs %j", async (body) => {
  await expect(createRequirement(wid, body)).rejects.toThrow();
});
it("validates request origins, strict queries and responses without private error leakage", async () => {
  expect(
    (await POST(request(input, "https://evil.test"), context)).status,
  ).toBe(403);
  expect(
    (await POST(request({ ...input, uid: "victim" }), context)).status,
  ).toBe(400);
  expect(
    (
      await GET(
        new Request("https://dossierhub.test?cursor=x&cursor=y"),
        context,
      )
    ).status,
  ).toBe(400);
  const response = await POST(request(input), context);
  expect(response.status).toBe(201);
  const { id } = await response.json();
  const result = await PATCH(
    request({ action: "archive", revision: 1, archived: true }),
    { params: Promise.resolve({ workspaceId: wid, requirementId: id }) },
  );
  expect(result.status).toBe(200);
  state.failWrite = true;
  const failed = await POST(request(input), context);
  expect(failed.status).toBe(503);
  expect(JSON.stringify(await failed.json())).not.toContain("private SDK");
});
it("zero tasks never fabricates progress", () => {
  expect(taskProgress([])).toEqual({ total: 0, complete: 0, percent: 0 });
});

it.each([
  () => createRequirement(wid, input),
  () => listRequirements(wid, {}),
  () => readRequirement(wid, rid),
  () =>
    changeRequirement(wid, rid, {
      action: "archive",
      revision: 1,
      archived: true,
    }),
])(
  "rejects unauthenticated access before touching Firestore",
  async (operation) => {
    state.session.mockResolvedValue(null);
    await expect(operation()).rejects.toMatchObject({ status: 401 });
    expect(state.paths).toHaveLength(0);
  },
);
it("retains tag assignment authorization and maps inactive accounts to forbidden", async () => {
  await expect(
    createRequirement(wid, { ...input, tags: ["X".repeat(20)] }),
  ).rejects.toThrow("Unavailable tag");
  const { AccountUnavailableError } = await import("@/lib/data/user-profile");
  state.profile.mockRejectedValueOnce(new AccountUnavailableError());
  const result = await POST(request(input), context);
  expect(result.status).toBe(403);
});

it("atomically creates initial tasks and history and replays an identical creation without duplicates", async () => {
  const creationId = "C".repeat(20);
  const complete = {
    ...input,
    creationId,
    initialTasks: [
      {
        title: "Draft article",
        status: "complete",
        priority: "high",
        description: "First manuscript",
        dueDate: "2026-12-01",
      },
    ],
  };
  const first = await createRequirement(wid, complete);
  const second = await createRequirement(wid, complete);
  expect(first).toEqual({ id: creationId });
  expect(second).toEqual(first);
  const item = await readRequirement(wid, creationId);
  expect(item.tasks).toHaveLength(1);
  expect(item.tasks[0]).toMatchObject(complete.initialTasks[0]);
  expect(item.status).toBe("not_started");
  const path = `users/owner/academicWorkspaces/${wid}/requirements/${creationId}`;
  expect(state.store.get(`${path}/history/1`)).toMatchObject({
    tasks: item.tasks,
    action: "create",
  });
  await expect(
    createRequirement(wid, { ...complete, title: "Changed intent" }),
  ).rejects.toMatchObject({ status: 409 });
});
it("rolls back the entire initial requirement save and safely retries the same creation ID", async () => {
  const creationId = "C".repeat(20),
    complete = {
      ...input,
      creationId,
      initialTasks: [{ title: "Prepared task" }],
    };
  state.failWrite = true;
  await expect(createRequirement(wid, complete)).rejects.toThrow();
  expect(
    [...state.store.keys()].some((key) =>
      key.includes(`/requirements/${creationId}`),
    ),
  ).toBe(false);
  state.failWrite = false;
  await createRequirement(wid, complete);
  expect((await readRequirement(wid, creationId)).tasks).toHaveLength(1);
  await expect(
    createRequirement(wid, { ...complete, initialTasks: [{ title: "" }] }),
  ).rejects.toThrow();
});

it("provides authorized track-link summaries without exposing requirement descriptions or associations", async () => {
  const { id } = await createRequirement(wid, {
    ...input,
    initialTasks: [task],
  });
  const summary = await readRequirementSummary(wid, id);
  expect(summary).toMatchObject({
    id,
    title: input.title,
    status: "not_started",
    archived: false,
  });
  expect(summary.tasks[0]).toMatchObject({
    title: task.title,
    status: task.status,
  });
  expect(summary).not.toHaveProperty("description");
  expect(summary).not.toHaveProperty("resolvedRecords");
  state.store.get(path(id))!.ownerUid = "foreign";
  await expect(readRequirementSummary(wid, id)).rejects.toMatchObject({
    status: 404,
  });
});
