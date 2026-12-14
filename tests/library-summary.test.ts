import { Timestamp } from "firebase-admin/firestore";
import { beforeEach, expect, it, vi } from "vitest";
import { AccountUnavailableError } from "@/lib/data/user-profile";
import { readLibrarySummary } from "@/lib/data/academic-records";
import { GET } from "@/app/api/academic-records/summary/route";

const first = "A".repeat(20);
const second = "B".repeat(20);
const collection = "users/owner/academicRecords";

function record(index: number, workspaceIds = [first], ownerUid = "owner") {
  const id = String(index).padStart(20, "0");
  const timestamp = Timestamp.fromMillis(1700000000000);
  return {
    id,
    data: () => ({
      id,
      ownerUid,
      workspaceIds,
      schemaVersion: 1,
      workspaceAssociationRevision: 1,
      category: "publication",
      title: "Private publication",
      accomplishmentDate: "2023-11-14",
      tags: [],
      tagEncoding: "registry-v1",
      status: index < 82 ? "active" : "archived",
      createdAt: timestamp,
      updatedAt: timestamp,
    }),
  };
}

const state = vi.hoisted(() => ({
  session: vi.fn(),
  profile: vi.fn(),
  doc: vi.fn(),
  collection: vi.fn(),
  where: vi.fn(),
  limit: vi.fn(),
  get: vi.fn(),
}));
vi.mock("server-only", () => ({}));
vi.mock("@/lib/auth/session", () => ({ currentSession: state.session }));
vi.mock("@/lib/data/user-profile", () => ({
  ownProfile: state.profile,
  AccountUnavailableError: class extends Error {},
}));
vi.mock("@/lib/firebase/admin", () => ({
  adminServices: () => ({
    db: { doc: state.doc, collection: state.collection },
  }),
}));

let selected: string | null;
let rows: ReturnType<typeof record>[];
beforeEach(() => {
  vi.resetAllMocks();
  selected = first;
  rows = Array.from({ length: 103 }, (_, i) => record(i));
  state.session.mockResolvedValue({ uid: "owner" });
  state.profile.mockResolvedValue({ displayName: "Owner" });
  const workspaces = new Map<string, object>(
    [first, second].map(
      (id) =>
        [
          `users/owner/academicWorkspaces/${id}`,
          { id, ownerUid: "owner", schemaVersion: 1, status: "active" },
        ] as const,
    ),
  );
  state.doc.mockImplementation((path: string) => ({
    async get() {
      const data =
        path === "users/owner/preferences/academicWorkspace"
          ? { workspaceId: selected }
          : workspaces.get(path);
      return { exists: Boolean(data), data: () => data };
    },
  }));
  state.collection.mockImplementation((path: string) => ({
    where(field: string, op: string, id: string) {
      state.where(field, op, id);
      if (field !== "workspaceIds" || op !== "array-contains")
        throw Error("Unexpected query");
      return {
        limit(size: number) {
          state.limit(size);
          return {
            async get() {
              await state.get();
              const collections: Record<string, typeof rows> = {
                [collection]: rows,
                "users/other/academicRecords": [record(1, [first], "other")],
              };
              const docs = (collections[path] ?? []).filter((doc) =>
                doc.data().workspaceIds.includes(id),
              );
              return { docs: docs.slice(0, size) };
            },
          };
        },
      };
    },
  }));
});
it("counts all 103 owned workspace records beyond pagination and isolates users", async () => {
  rows.push(record(103, [second]));
  expect(await readLibrarySummary()).toEqual({ total: 103, active: 82 });
  expect(state.collection.mock.calls).toEqual([[collection]]);
  expect(state.profile).toHaveBeenCalledWith({ uid: "owner" });
  expect(state.doc.mock.calls).toEqual([
    ["users/owner/preferences/academicWorkspace"],
    [`users/owner/academicWorkspaces/${first}`],
  ]);
  expect(state.where).toHaveBeenCalledWith(
    "workspaceIds",
    "array-contains",
    first,
  );
  expect(state.limit).toHaveBeenCalledWith(201);
});
it("counts a shared canonical record once in each selected workspace", async () => {
  rows = [record(0, [first, second]), record(82, [first]), record(2, [second])];
  expect(await readLibrarySummary()).toEqual({ total: 2, active: 1 });
  selected = second;
  expect(await readLibrarySummary()).toEqual({ total: 2, active: 2 });
});
it("rejects a foreign owner inside the user's collection", async () => {
  rows.push(record(103, [first], "other"));
  expect((await GET()).status).toBe(404);
});
it("returns accurate zero for an empty workspace", async () => {
  selected = second;
  expect(await readLibrarySummary()).toEqual({ total: 0, active: 0 });
  expect(state.get).toHaveBeenCalledOnce();
});
it("never falls back to account-wide reads without a selection", async () => {
  selected = null;
  expect(await readLibrarySummary()).toEqual({ total: 0, active: 0 });
  expect(state.get).not.toHaveBeenCalled();
});
it("returns unknown counts on a Firestore query outage", async () => {
  state.get.mockRejectedValueOnce(Error("Firestore unavailable"));
  expect(await readLibrarySummary()).toEqual({ total: null, active: null });
  expect(state.get).toHaveBeenCalledOnce();
});
it("accepts 200 records and rejects overflow without partial counts", async () => {
  rows = Array.from({ length: 200 }, (_, i) => record(i));
  expect(await readLibrarySummary()).toEqual({ total: 200, active: 82 });
  rows.push(record(200), record(201));
  const result = await GET();
  expect(result.status).toBe(409);
  expect(result.headers.get("Cache-Control")).toBe("no-store");
  expect(await result.json()).toEqual({
    error: expect.stringContaining("bounded read limit"),
  });
});
it("authenticates the summary API and does not resolve collections for unauthenticated callers", async () => {
  state.session.mockResolvedValue(null);
  const result = await GET();
  expect(result.status).toBe(401);
  expect(state.collection).not.toHaveBeenCalled();
});
it("preserves active-account enforcement before workspace reads", async () => {
  state.profile.mockRejectedValue(new AccountUnavailableError("Inactive"));
  await expect(readLibrarySummary()).rejects.toThrow("Inactive");
  expect(state.collection).not.toHaveBeenCalled();
  const response = await GET();
  expect(response.status).toBe(403);
  expect(state.collection).not.toHaveBeenCalled();
  expect(state.doc).not.toHaveBeenCalled();
  expect(response.headers.get("Cache-Control")).toBe("no-store");
});
it("returns only counts and no-store headers", async () => {
  const result = await GET();
  expect(result.status).toBe(200);
  expect(result.headers.get("Cache-Control")).toBe("no-store");
  expect(await result.json()).toEqual({ total: 103, active: 82 });
});
