import { afterEach, beforeEach, expect, it, vi } from "vitest";
vi.mock("server-only", () => ({}));
const state = vi.hoisted(() => ({
  rows: [] as {
    id: string;
    ref: { path: string };
    data: () => Record<string, unknown>;
  }[],
  calls: [] as unknown[][],
  fail: false,
  pages: [] as ({ docs: unknown[] } | Error)[],
}));
vi.mock("@/lib/firebase/admin", () => ({
  adminServices: () => ({
    db: {
      collectionGroup(name: string) {
        state.calls.push(["group", name]);
        const query = {
          where(...args: unknown[]) {
            state.calls.push(args);
            return query;
          },
          limit(n: number) {
            state.calls.push(["limit", n]);
            return query;
          },
          async get() {
            if (state.fail)
              throw Object.assign(Error("Sensitive SDK details"), { code: 9 });
            const page = state.pages.shift();
            if (page instanceof Error) throw page;
            if (page) return page;
            return { docs: state.rows };
          },
        };
        return query;
      },
    },
  }),
}));
import { recordEvidencePresence } from "@/lib/data/record-evidence";
import type { AcademicRecord } from "@/schemas/record";
const ids = ["A".repeat(20), "B".repeat(20)];
const records = ids.map((id) => ({
  id,
  ownerUid: "owner",
})) as AcademicRecord[];
function row(
  recordId = ids[0],
  values: Record<string, unknown> = {},
  path?: string,
) {
  const id = "a".repeat(32);
  const data = {
    id,
    recordId,
    ownerUid: "owner",
    schemaVersion: 1,
    version: 1,
    state: "ready",
    filename: "evidence.pdf",
    displayName: "Evidence",
    size: 100,
    mime: "application/pdf",
    createdAt: { toDate: () => new Date("2026-10-20T12:00:00Z") },
    ...values,
  };
  return {
    id,
    ref: {
      path: path ?? `users/owner/academicRecords/${recordId}/attachments/${id}`,
    },
    data: () => data,
  };
}
beforeEach(() => {
  state.rows = [];
  state.calls = [];
  state.fail = false;
  state.pages = [];
  vi.spyOn(console, "warn").mockImplementation(() => {});
});
afterEach(() => vi.restoreAllMocks());
it("uses one bounded current-page owner query, reports verified ready presence and does not invent counts", async () => {
  state.rows = [row()];
  expect(await recordEvidencePresence("owner", records)).toEqual({
    [ids[0]]: true,
    [ids[1]]: false,
  });
  expect(state.calls).toEqual([
    ["group", "attachments"],
    ["ownerUid", "==", "owner"],
    ["recordId", "in", ids],
    ["state", "==", "ready"],
    ["limit", 101],
  ]);
});
it.each(["deleted", "deleting", "pending", "finalizing", "failed", "archived"])(
  "does not report %s metadata as available even with unexpected query data",
  async (stateName) => {
    state.rows = [row(ids[0], { state: stateName })];
    expect((await recordEvidencePresence("owner", records))[ids[0]]).not.toBe(
      true,
    );
  },
);
it.each([
  { ownerUid: "foreign" },
  { id: "b".repeat(32) },
  { schemaVersion: 2 },
  { version: 2 },
  { filename: "bad/path.pdf" },
  { createdAt: null },
])("rejects malformed or mismatched metadata: %j", async (values) => {
  state.rows = [row(ids[0], values)];
  expect((await recordEvidencePresence("owner", records))[ids[0]]).toBeNull();
});
it("rejects foreign paths and out-of-page parents even when stored ownership claims match", async () => {
  state.rows = [
    row(
      ids[0],
      {},
      `users/other/academicRecords/${ids[0]}/attachments/${"a".repeat(32)}`,
    ),
    row("C".repeat(20)),
  ];
  expect(await recordEvidencePresence("owner", records)).toEqual({
    [ids[0]]: null,
    [ids[1]]: false,
  });
  await expect(
    recordEvidencePresence("owner", [{ ...records[0], ownerUid: "other" }]),
  ).rejects.toThrow("scope");
  await expect(
    recordEvidencePresence("owner", Array(26).fill(records[0])),
  ).rejects.toThrow("scope");
});
it("keeps nonobserved records unknown when the bounded result may be truncated and on missing indexes", async () => {
  state.rows = Array.from({ length: 101 }, () => row());
  expect(await recordEvidencePresence("owner", records)).toEqual({
    [ids[0]]: true,
    [ids[1]]: null,
  });
  state.fail = true;
  expect(await recordEvidencePresence("owner", records)).toEqual({
    [ids[0]]: null,
    [ids[1]]: null,
  });
});
it("performs no query for an empty page", async () => {
  expect(await recordEvidencePresence("owner", [])).toEqual({});
  expect(state.calls).toEqual([]);
});

it("finds evidence hidden behind 101 rows for another parent without per-row requests", async () => {
  state.pages = [
    { docs: Array.from({ length: 101 }, () => row()) },
    { docs: [row(ids[1])] },
  ];
  expect(await recordEvidencePresence("owner", records)).toEqual({
    [ids[0]]: true,
    [ids[1]]: true,
  });
  expect(state.calls.filter((call) => call[0] === "recordId")).toEqual([
    ["recordId", "in", ids],
    ["recordId", "in", [ids[1]]],
  ]);
  expect(state.calls.filter((call) => call[0] === "limit")).toEqual([
    ["limit", 101],
    ["limit", 101],
  ]);
});
it("preserves confirmed presence when the follow-up fails, and logs no sensitive error details", async () => {
  state.pages = [
    { docs: Array.from({ length: 101 }, () => row()) },
    Object.assign(Error("private owner/path/index URL"), { code: 9 }),
  ];
  expect(await recordEvidencePresence("owner", records)).toEqual({
    [ids[0]]: true,
    [ids[1]]: null,
  });
  expect(console.warn).toHaveBeenCalledWith(
    "Record evidence lookup unavailable.",
    {
      reason: "index-or-query-precondition",
    },
  );
  expect(JSON.stringify(vi.mocked(console.warn).mock.calls)).not.toContain(
    "private",
  );
});
it("keeps remaining records unknown at the second cap and stops at two queries", async () => {
  const third = { ...records[0], id: "C".repeat(20) };
  state.pages = [
    { docs: Array.from({ length: 101 }, () => row()) },
    { docs: Array.from({ length: 101 }, () => row(ids[1])) },
  ];
  expect(await recordEvidencePresence("owner", [...records, third])).toEqual({
    [ids[0]]: true,
    [ids[1]]: true,
    [third.id]: null,
  });
  expect(state.calls.filter((call) => call[0] === "group")).toHaveLength(2);
  expect(console.warn).toHaveBeenCalledWith(
    "Record evidence lookup incomplete.",
    {
      reason: "result-limit",
    },
  );
});
it("stops without scanning further when capped malformed data cannot establish any presence", async () => {
  state.rows = Array.from({ length: 101 }, () => row(ids[0], { version: 2 }));
  expect(await recordEvidencePresence("owner", records)).toEqual({
    [ids[0]]: null,
    [ids[1]]: null,
  });
  expect(state.calls.filter((call) => call[0] === "group")).toHaveLength(1);
});

it("does not leave provisional absence after row validation throws", async () => {
  state.rows = [
    row(ids[0], {
      createdAt: {
        toDate: () => {
          throw Error("bad timestamp");
        },
      },
    }),
  ];
  expect(await recordEvidencePresence("owner", records)).toEqual({
    [ids[0]]: null,
    [ids[1]]: null,
  });
});
it("establishes absence from a complete follow-up without discarding confirmed evidence", async () => {
  state.pages = [
    { docs: Array.from({ length: 101 }, () => row()) },
    { docs: [] },
  ];
  expect(await recordEvidencePresence("owner", records)).toEqual({
    [ids[0]]: true,
    [ids[1]]: false,
  });
});
