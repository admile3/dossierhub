import { beforeEach, expect, it, vi } from "vitest";
vi.mock("server-only", () => ({}));
const state = vi.hoisted(() => ({
  session: vi.fn(),
  profile: vi.fn(),
  rows: [] as Record<string, unknown>[],
  calls: [] as unknown[][],
  fail: false,
  failureCode: 9,
}));
vi.mock("@/lib/auth/session", () => ({ currentSession: state.session }));
vi.mock("@/lib/data/user-profile", () => ({ ownProfile: state.profile }));
vi.mock("@/lib/data/workspace-scope", async (original) => ({
  ...(await original<object>()),
  selectedWorkspaceId: async () => "W".repeat(20),
}));
vi.mock("@/lib/firebase/admin", () => ({
  adminServices: () => ({
    db: {
      collection(path: string) {
        function query(
          filters: unknown[][] = [],
          orders: unknown[][] = [],
          cap = Infinity,
        ): unknown {
          return {
            where: (...args: unknown[]) =>
              query([...filters, args], orders, cap),
            orderBy: (field: unknown, direction: string) =>
              query(
                filters,
                [
                  ...orders,
                  [typeof field === "string" ? field : "__name__", direction],
                ],
                cap,
              ),
            limit: (limit: number) => query(filters, orders, limit),
            count: () => ({
              get: async () => {
                state.calls.push([path, filters, "count"]);
                if (state.fail)
                  throw Object.assign(Error("private provider details"), {
                    code: state.failureCode,
                  });
                return { data: () => ({ count: matching().length }) };
              },
            }),
            get: async () => {
              state.calls.push([path, filters, orders, cap]);
              if (state.fail)
                throw Object.assign(Error("private provider details"), {
                  code: state.failureCode,
                });
              return {
                docs: matching()
                  .sort((a, b) => {
                    for (const [field, direction] of orders) {
                      const key =
                        field === "__name__" ? "id" : (field as string);
                      const value = String(a[key]).localeCompare(
                        String(b[key]),
                      );
                      if (value) return direction === "desc" ? -value : value;
                    }
                    return 0;
                  })
                  .slice(0, cap)
                  .map((row) => ({ id: row.id, data: () => row })),
              };
            },
          };
          function matching() {
            return state.rows.filter(
              (row) =>
                row.path === path &&
                filters.every(([field, op, value]) =>
                  op === "array-contains"
                    ? Array.isArray(row[field as string]) &&
                      (row[field as string] as unknown[]).includes(value)
                    : op === "=="
                      ? row[field as string] === value
                      : op === ">="
                        ? row[field as string]! >= value!
                        : row[field as string]! < value!,
                ),
            );
          }
        }
        return query();
      },
    },
  }),
}));
import { countUpcomingEvents } from "@/lib/data/calendar-events";
import { readRecentAcademicRecords } from "@/lib/data/academic-records";
import {
  eventCountWindow,
  taskTargetFromURL,
  taskTargetHref,
  taskUrgency,
} from "@/schemas/dashboard";
import { GET } from "@/app/api/calendar/summary/route";
const now = new Date("2026-10-30T16:00:00.000Z");
beforeEach(() => {
  state.session.mockResolvedValue({ uid: "owner" });
  state.profile.mockResolvedValue({});
  state.rows = [];
  state.calls = [];
  state.fail = false;
  state.failureCode = 9;
});
it("counts native starting events once using exclusive window boundaries and selected workspace isolation", async () => {
  const window = eventCountWindow("America/New_York", now),
    path = "users/owner/calendarEvents";
  const stamp = { toDate: () => now };
  const timed = (
    id: string,
    day: string,
    startTime: string,
    workspaceId = "W".repeat(20),
  ) => ({
    id: id.repeat(20),
    path,
    ownerUid: "owner",
    schemaVersion: 1,
    title: "Meeting",
    allDay: false,
    startDate: day,
    endDate: "",
    startTime,
    endTime: "23:59",
    timeZone: "UTC",
    workspaceId,
    createdAt: stamp,
    updatedAt: stamp,
  });
  const allDay = (id: string, startDate: string) => ({
    id: id.repeat(20),
    path,
    ownerUid: "owner",
    schemaVersion: 1,
    title: "All day",
    allDay: true,
    startDate,
    workspaceId: "W".repeat(20),
    createdAt: stamp,
    updatedAt: stamp,
  });
  state.rows = [
    timed("A", "2026-10-30", "16:00"),
    timed("B", "2026-11-29", "05:00"),
    timed("C", "2026-10-30", "15:59"),
    allDay("D", window.today),
    allDay("E", window.endDate),
    timed("F", "2026-10-30", "17:00", "X".repeat(20)),
  ];
  expect((await countUpcomingEvents("America/New_York", now)).count).toBe(2);
  expect(state.calls).toHaveLength(1);
  expect(state.calls.every((call) => call[0] === path)).toBe(true);
  state.fail = true;
  expect((await countUpcomingEvents("America/New_York", now)).count).toBeNull();
});
it("uses calendar-day end boundaries through DST and validates the zone", () => {
  const w = eventCountWindow("America/New_York", now);
  expect(w.endDate).toBe("2026-11-29");
  expect(w.end).toBe("2026-11-29T05:00:00.000Z");
  expect(() => eventCountWindow("Invalid/Zone", now)).toThrow();
});
it("queries only the active owner's latest five, with deterministic descending ID ties", async () => {
  const stamp = { toDate: () => now };
  const path = "users/owner/academicRecords";
  state.rows = Array.from({ length: 7 }, (_, i) => ({
    path,
    id: String.fromCharCode(65 + i).repeat(20),
    ownerUid: "owner",
    workspaceIds: ["W".repeat(20)],
    schemaVersion: 1,
    title: "Record " + i,
    category: "publication",
    status: "active",
    accomplishmentDate: "2026-01-01",
    startDate: "",
    endDate: "",
    organization: "",
    description: "",
    collaborators: [],
    tags: [],
    externalUrl: "",
    createdAt: stamp,
    updatedAt: stamp,
  }));
  state.rows.push({ ...state.rows[0], id: "Z".repeat(20), status: "archived" });
  const records = await readRecentAcademicRecords();
  expect(records.map((r) => r.id)).toEqual(
    ["G", "F", "E", "D", "C"].map((x) => x.repeat(20)),
  );
  expect(state.calls[0]).toEqual([
    path,
    [["workspaceIds", "array-contains", "W".repeat(20)]],
    [],
    201,
  ]);
  state.rows[6].ownerUid = "other";
  await expect(readRecentAcademicRecords()).rejects.toThrow("Record not found");
});
it("rejects unauthenticated/inactive owners before queries; no counts bypass session checks", async () => {
  state.session.mockResolvedValue(null);
  await expect(countUpcomingEvents("UTC", now)).rejects.toThrow("sign in");
  await expect(readRecentAcademicRecords()).rejects.toThrow("sign in");
  expect(state.calls).toHaveLength(0);
  state.session.mockResolvedValue({ uid: "owner" });
  state.profile.mockRejectedValueOnce(Error("inactive"));
  await expect(countUpcomingEvents("UTC", now)).rejects.toThrow("inactive");
});
it("exposes a strict no-store read contract and rejects unexpected/repeated timezone parameters", async () => {
  expect(
    (
      await GET(
        new Request(
          "https://local/api/calendar/summary?timeZone=UTC&timeZone=UTC",
        ),
      )
    ).status,
  ).toBe(400);
  expect(
    (
      await GET(
        new Request(
          "https://local/api/calendar/summary?timeZone=UTC&uid=other",
        ),
      )
    ).status,
  ).toBe(400);
  const response = await GET(
    new Request("https://local/api/calendar/summary?timeZone=UTC"),
  );
  expect(response.status).toBe(200);
  expect(response.headers.get("cache-control")).toBe("no-store");
});
it("validates task targets and computes urgency separately from priority with calendar dates", () => {
  const id = "A".repeat(20);
  expect(taskTargetFromURL(taskTargetHref(id, id, id))).toEqual({
    workspace: id,
    requirement: id,
    task: id,
  });
  expect(() => taskTargetFromURL("/requirements?task=bad")).toThrow();
  expect(() =>
    taskTargetFromURL(
      `/requirements?workspace=${id}&workspace=${id}&requirement=${id}&task=${id}`,
    ),
  ).toThrow();
  expect(taskUrgency("2026-10-29", "2026-10-30").label).toBe("Overdue");
  expect(taskUrgency("2026-10-30", "2026-10-30").label).toBe("Due today");
  expect(taskUrgency("2026-11-06", "2026-10-30").label).toBe("Due soon");
  expect(taskUrgency("2026-11-07", "2026-10-30").label).toBe("Later");
  expect(taskUrgency("", "2026-10-30").label).toBe("No due date");
});

it("declares the exact collection-scope recent and event aggregate indexes without duplicates", async () => {
  const fs = await import("node:fs/promises");
  const configuration = JSON.parse(
    await fs.readFile("firebase/firestore.indexes.json", "utf8"),
  );
  for (const [group, fields] of [
    [
      "academicRecords",
      [
        ["status", "ASCENDING"],
        ["updatedAt", "DESCENDING"],
        ["__name__", "DESCENDING"],
      ],
    ],
    [
      "calendarEvents",
      [
        ["ownerUid", "ASCENDING"],
        ["allDay", "ASCENDING"],
        ["startsAt", "ASCENDING"],
      ],
    ],
    [
      "calendarEvents",
      [
        ["ownerUid", "ASCENDING"],
        ["allDay", "ASCENDING"],
        ["startDate", "ASCENDING"],
      ],
    ],
  ] as const) {
    expect(
      configuration.indexes.filter(
        (index: {
          collectionGroup: string;
          queryScope: string;
          fields: { fieldPath: string; order: string }[];
        }) =>
          index.collectionGroup === group &&
          index.queryScope === "COLLECTION" &&
          JSON.stringify(
            index.fields.map((field) => [field.fieldPath, field.order]),
          ) === JSON.stringify(fields),
      ),
    ).toHaveLength(1);
  }
});

it("distinguishes unavailable indexes, permission failures and other aggregate errors without leaking provider details", async () => {
  state.fail = true;
  for (const [code, failure] of [
    [9, "index"],
    [7, "permission"],
    [13, "retrieval"],
  ] as const) {
    state.failureCode = code;
    const result = await countUpcomingEvents("UTC", now);
    expect(result).toMatchObject({ count: null, failure });
    expect(JSON.stringify(result)).not.toContain("private provider details");
  }
});
it("formats concise calendar dates without timezone shifts", async () => {
  const { taskDueDate } = await import("@/schemas/dashboard");
  expect(taskDueDate("2026-10-23")).toBe("Oct 23, 2026");
  expect(taskDueDate("invalid")).toBe("Due date unavailable");
});
