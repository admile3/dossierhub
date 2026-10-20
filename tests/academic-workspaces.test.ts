import { beforeEach, describe, expect, it, vi } from "vitest";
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
          let status = "active",
            cursor = "",
            limit = 0;
          const query = {
            doc: (id?: string) =>
              ref(
                `${path}/${id ?? "W" + (++state.sequence).toString().padStart(19, "0")}`,
              ),
            where: (_field: string, _op: string, value: string) => {
              status = value;
              return query;
            },
            orderBy: () => query,
            startAfter: (value: string) => {
              cursor = value;
              return query;
            },
            limit: (value: number) => {
              limit = value;
              return query;
            },
            get: async () => ({
              docs: [...state.store.entries()]
                .filter(
                  ([key, value]) =>
                    key.startsWith(path + "/") &&
                    !key.slice(path.length + 1).includes("/") &&
                    value.status === status &&
                    key.split("/").at(-1)! > cursor,
                )
                .sort(([a], [b]) => a.localeCompare(b))
                .slice(0, limit)
                .map(([key]) => snapshot(key)),
            }),
          };
          return query;
        },
        runTransaction: async (fn: (tx: unknown) => Promise<void>) => {
          const writes: (() => void)[] = [];
          await fn({
            get: async (r: { path: string }) => snapshot(r.path),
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
        },
      },
    }),
  };
});
import {
  createAcademicWorkspace,
  changeAcademicWorkspace,
  selectAcademicWorkspace,
  listAcademicWorkspaces,
} from "@/lib/data/academic-workspaces";
import { GET, POST } from "@/app/api/academic-workspaces/route";
import { PATCH } from "@/app/api/academic-workspaces/[workspaceId]/route";
import { PATCH as SELECT } from "@/app/api/academic-workspaces/selection/route";
import { AccountUnavailableError } from "@/lib/data/user-profile";
const preference = "users/owner/preferences/academicWorkspace";
const path = (id: string, uid = "owner") =>
  `users/${uid}/academicWorkspaces/${id}`;
const input = { name: "Biology defense", type: "phd_defense" };
const mutation = (body: unknown, origin = "https://dossierhub.test") =>
  new Request("https://dossierhub.test/api/academic-workspaces", {
    method: "POST",
    headers: { origin, "content-type": "application/json" },
    body: JSON.stringify(body),
  });
beforeEach(() => {
  vi.clearAllMocks();
  state.store.clear();
  state.paths.length = 0;
  state.sequence = 0;
  state.failWrite = false;
  state.session.mockResolvedValue({ uid: "owner" });
  state.profile.mockResolvedValue({ displayName: "Scholar" });
});
describe("academic workspace persistence", () => {
  it("creates immutable server-owned identities and permits multiple workspaces of either type", async () => {
    const first = await createAcademicWorkspace({
      ...input,
      name: "  Biology defense  ",
    });
    const second = await createAcademicWorkspace(input);
    await createAcademicWorkspace({ name: "Promotion", type: "tenure" });
    expect(first.id).not.toBe(second.id);
    const page = await listAcademicWorkspaces({});
    expect(page.workspaces).toHaveLength(3);
    expect(page.workspaces[0]).toMatchObject({
      name: input.name,
      ownerUid: "owner",
      schemaVersion: 1,
      status: "active",
    });
    expect(page.workspaces[0].createdAt).toBe("2026-10-20T12:00:00.000Z");
    expect(page.selectedWorkspace).toBeNull();
  });
  it.each([
    { name: "", type: "tenure" },
    { name: "x".repeat(151), type: "tenure" },
    { ...input, type: "other" },
    { ...input, ownerUid: "victim" },
    { ...input, id: "A".repeat(20) },
  ])("rejects invalid creation %j", async (body) => {
    await expect(createAcademicWorkspace(body)).rejects.toThrow();
    expect(state.store.size).toBe(0);
  });
  it("persists selection, renames without changing identity/type, and clears only the archived selected workspace", async () => {
    const { id } = await createAcademicWorkspace(input);
    const other = await createAcademicWorkspace(input);
    await selectAcademicWorkspace({ workspaceId: id });
    expect((await listAcademicWorkspaces({})).selectedWorkspace?.id).toBe(id);
    await changeAcademicWorkspace(id, { name: "Renamed" });
    expect((await listAcademicWorkspaces({})).selectedWorkspace?.name).toBe(
      "Renamed",
    );
    await changeAcademicWorkspace(other.id, { status: "archived" });
    expect(state.store.get(preference)?.workspaceId).toBe(id);
    await changeAcademicWorkspace(id, { status: "archived" });
    expect(state.store.get(preference)?.workspaceId).toBeNull();
    expect((await listAcademicWorkspaces({})).workspaces).toHaveLength(0);
    expect(
      (await listAcademicWorkspaces({ status: "archived" })).workspaces,
    ).toHaveLength(2);
    await expect(selectAcademicWorkspace({ workspaceId: id })).rejects.toThrow(
      "Restore",
    );
    await changeAcademicWorkspace(id, { status: "active" });
    expect((await listAcademicWorkspaces({})).selectedWorkspace).toBeNull();
    expect(state.store.get(path(id))).toMatchObject({
      id,
      type: input.type,
      name: "Renamed",
      status: "active",
    });
    await selectAcademicWorkspace({ workspaceId: id });
    await selectAcademicWorkspace({ workspaceId: null });
    expect((await listAcademicWorkspaces({})).selectedWorkspace).toBeNull();
  });
  it("does not leave a selected archived workspace if the archive transaction fails", async () => {
    const { id } = await createAcademicWorkspace(input);
    await selectAcademicWorkspace({ workspaceId: id });
    state.failWrite = true;
    await expect(
      changeAcademicWorkspace(id, { status: "archived" }),
    ).rejects.toThrow();
    expect(state.store.get(path(id))?.status).toBe("active");
    expect(state.store.get(preference)?.workspaceId).toBe(id);
  });
  it("never returns stale archived or missing selection as an active context", async () => {
    const { id } = await createAcademicWorkspace(input);
    await changeAcademicWorkspace(id, { status: "archived" });
    state.store.set(preference, { workspaceId: id });
    expect((await listAcademicWorkspaces({})).selectedWorkspace).toBeNull();
    state.store.set(preference, { workspaceId: "Z".repeat(20) });
    expect((await listAcademicWorkspaces({})).selectedWorkspace).toBeNull();
  });
  it("isolates foreign IDs for selection and mutation without looking up another owner's path", async () => {
    const { id } = await createAcademicWorkspace(input);
    state.store.set(path(id, "victim"), state.store.get(path(id))!);
    state.store.delete(path(id));
    state.paths.length = 0;
    await expect(selectAcademicWorkspace({ workspaceId: id })).rejects.toThrow(
      "not found",
    );
    await expect(
      changeAcademicWorkspace(id, { name: "stolen" }),
    ).rejects.toThrow("not found");
    expect(state.paths.some((p) => p.includes("victim"))).toBe(false);
    expect(state.store.has(preference)).toBe(false);
  });
  it("rejects forged stored ownership and unsupported schema versions", async () => {
    const { id } = await createAcademicWorkspace(input);
    const data = state.store.get(path(id))!;
    state.store.set(path(id), { ...data, ownerUid: "victim" });
    await expect(changeAcademicWorkspace(id, { name: "x" })).rejects.toThrow(
      "not found",
    );
    state.store.set(path(id), { ...data, schemaVersion: 2 });
    await expect(selectAcademicWorkspace({ workspaceId: id })).rejects.toThrow(
      "newer version",
    );
  });
  it("paginates active and archived workspaces independently and resolves a selected item beyond the first page", async () => {
    for (let i = 0; i < 27; i++)
      await createAcademicWorkspace({ ...input, name: `Workspace ${i}` });
    const id = "W" + "27".padStart(19, "0");
    await selectAcademicWorkspace({ workspaceId: id });
    const first = await listAcademicWorkspaces({});
    expect(first.workspaces).toHaveLength(25);
    expect(first.selectedWorkspace?.id).toBe(id);
    const second = await listAcademicWorkspaces({ cursor: first.nextCursor });
    expect(second.workspaces).toHaveLength(2);
    expect(second.nextCursor).toBeNull();
    expect(
      new Set(
        [...first.workspaces, ...second.workspaces].map((item) => item.id),
      ).size,
    ).toBe(27);
  });
  it.each(["../victim", "", "short"])("rejects invalid IDs %s", async (id) => {
    await expect(changeAcademicWorkspace(id, { name: "x" })).rejects.toThrow();
    await expect(
      selectAcademicWorkspace({ workspaceId: id }),
    ).rejects.toThrow();
  });
  it("rejects immutable or unknown update fields", async () => {
    const { id } = await createAcademicWorkspace(input);
    await expect(
      changeAcademicWorkspace(id, { type: "tenure" }),
    ).rejects.toThrow();
    await expect(
      changeAcademicWorkspace(id, { name: "x", ownerUid: "victim" }),
    ).rejects.toThrow();
  });
  it("never touches records, attachments, Storage or future association documents", async () => {
    const { id } = await createAcademicWorkspace(input);
    await changeAcademicWorkspace(id, { status: "archived" });
    await changeAcademicWorkspace(id, { status: "active" });
    expect(
      state.paths.every(
        (p) =>
          p.startsWith("users/owner/academicWorkspaces") || p === preference,
      ),
    ).toBe(true);
  });
});
describe("workspace HTTP security", () => {
  it("requires an active session for every operation", async () => {
    state.session.mockResolvedValue(null);
    expect(
      (
        await GET(
          new Request("https://dossierhub.test/api/academic-workspaces"),
        )
      ).status,
    ).toBe(401);
    expect((await POST(mutation(input))).status).toBe(401);
    expect((await SELECT(mutation({ workspaceId: null }))).status).toBe(401);
    expect(
      (
        await PATCH(mutation({ name: "x" }), {
          params: Promise.resolve({ workspaceId: "A".repeat(20) }),
        })
      ).status,
    ).toBe(401);
    expect(state.paths).toHaveLength(0);
    state.session.mockResolvedValue({ uid: "owner" });
    state.profile.mockRejectedValue(new AccountUnavailableError());
    expect((await POST(mutation(input))).status).toBe(403);
  });
  it("preserves Origin, JSON and bounded input checks", async () => {
    expect((await POST(mutation(input, "https://evil.test"))).status).toBe(403);
    expect(
      (
        await POST(
          new Request("https://dossierhub.test/api/academic-workspaces", {
            method: "POST",
            headers: { origin: "https://dossierhub.test" },
            body: "text",
          }),
        )
      ).status,
    ).toBe(415);
    expect(
      (await POST(mutation({ ...input, name: "x".repeat(128001) }))).status,
    ).toBe(413);
    expect(
      (await SELECT(mutation({ workspaceId: null, ownerUid: "victim" })))
        .status,
    ).toBe(400);
  });
  it("rejects unexpected/repeated filters and malformed cursors", async () => {
    for (const query of [
      "uid=victim",
      "status=active&status=archived",
      "cursor=../victim",
    ])
      expect(
        (
          await GET(
            new Request(
              `https://dossierhub.test/api/academic-workspaces?${query}`,
            ),
          )
        ).status,
      ).toBe(400);
  });
  it("returns private no-store responses and generic operational errors", async () => {
    const success = await POST(mutation(input));
    expect(success.status).toBe(201);
    expect(success.headers.get("cache-control")).toBe("no-store");
    state.failWrite = true;
    const response = await POST(mutation(input));
    expect(response.status).toBe(503);
    expect(JSON.stringify(await response.json())).not.toContain("SDK");
  });
});
