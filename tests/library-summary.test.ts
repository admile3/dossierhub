import { beforeEach, expect, it, vi } from "vitest";
vi.mock("server-only", () => ({}));
const state = vi.hoisted(() => ({
  session: vi.fn(),
  profile: vi.fn(),
  rows: [] as { path: string; ownerUid: string; status: string }[],
  paths: [] as string[],
  outage: false,
}));
vi.mock("@/lib/auth/session", () => ({ currentSession: state.session }));
vi.mock("@/lib/data/user-profile", () => ({
  ownProfile: state.profile,
  AccountUnavailableError: class extends Error {},
}));
vi.mock("@/lib/firebase/admin", () => ({
  adminServices: () => ({
    db: {
      collection(path: string) {
        state.paths.push(path);
        function query(filters: [string, unknown][] = []) {
          return {
            where(field: string, _operation: string, value: unknown) {
              return query([...filters, [field, value]]);
            },
            count() {
              return {
                async get() {
                  if (state.outage) throw Error("Index unavailable");
                  return {
                    data: () => ({
                      count: state.rows.filter(
                        (row) =>
                          row.path.startsWith(path + "/") &&
                          filters.every(
                            ([key, value]) =>
                              row[key as "ownerUid" | "status"] === value,
                          ),
                      ).length,
                    }),
                  };
                },
              };
            },
          };
        }
        return query();
      },
    },
  }),
}));
import { AccountUnavailableError } from "@/lib/data/user-profile";
import { readLibrarySummary } from "@/lib/data/academic-records";
import { GET } from "@/app/api/academic-records/summary/route";
beforeEach(() => {
  vi.clearAllMocks();
  state.paths = [];
  state.outage = false;
  state.session.mockResolvedValue({ uid: "owner" });
  state.profile.mockResolvedValue({ status: "active" });
  state.rows = Array.from({ length: 103 }, (_, i) => ({
    path: `users/owner/academicRecords/${i}`,
    ownerUid: "owner",
    status: i < 82 ? "active" : "archived",
  }));
  state.rows.push(
    {
      path: "users/other/academicRecords/foreign",
      ownerUid: "other",
      status: "active",
    },
    {
      path: "users/owner/academicRecords/forged",
      ownerUid: "other",
      status: "active",
    },
  );
});
it("counts the complete owned collection beyond 25/100, never another user's metadata", async () => {
  expect(await readLibrarySummary()).toEqual({ total: 103, active: 82 });
  expect(state.paths).toEqual(["users/owner/academicRecords"]);
  expect(state.profile).toHaveBeenCalledWith({ uid: "owner" });
});
it("returns accurate zero for an empty account and unknown rather than zero on aggregate failures", async () => {
  state.rows = [];
  expect(await readLibrarySummary()).toEqual({ total: 0, active: 0 });
  state.outage = true;
  expect(await readLibrarySummary()).toEqual({ total: null, active: null });
});
it("authenticates the summary API and does not resolve collections for unauthenticated callers", async () => {
  state.session.mockResolvedValue(null);
  const result = await GET();
  expect(result.status).toBe(401);
  expect(state.paths).toEqual([]);
});
it("preserves active-account enforcement before aggregates", async () => {
  state.profile.mockRejectedValue(new AccountUnavailableError("Inactive"));
  await expect(readLibrarySummary()).rejects.toThrow("Inactive");
  expect(state.paths).toEqual([]);
  const response = await GET();
  expect(response.status).toBe(403);
});
it("returns only counts and no-store headers", async () => {
  const result = await GET();
  expect(result.status).toBe(200);
  expect(result.headers.get("Cache-Control")).toBe("no-store");
  expect(await result.json()).toEqual({ total: 103, active: 82 });
});
