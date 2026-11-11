import { expect, it } from "vitest";
import {
  parseSearchQuery,
  recordSearchRank,
  searchQuerySchema,
  tagSearchToken,
} from "@/schemas/search";
import type { AcademicRecord } from "@/schemas/record";
const record = {
  title: "Microgreens",
  organization: "University of Kentucky",
  description: "Soil trials",
  collaborators: ["Dr Scholar"],
  category: "publication",
  tags: [],
  resolvedTags: [],
  accomplishmentDate: "2026-10-21",
  startDate: "",
  endDate: "",
  externalUrl: "",
  legacyTags: ["legacy"],
} as unknown as AcademicRecord;
it("parses normalized single/multiple quoted tag references and keeps ordinary text", () => {
  expect(
    parseSearchQuery('#Psych102 publications #"Public Engagement" #psych102'),
  ).toEqual({ names: ["Psych102", "Public Engagement"], text: "publications" });
  expect(parseSearchQuery("C# methods")).toEqual({
    names: [],
    text: "C# methods",
  });
});
it("round-trips punctuation/whitespace tag suggestions without changing stored names", () => {
  for (const name of [
    "Psych102",
    "Public Engagement",
    'He said "Hi"',
    "C#",
    "Back\\slash",
  ])
    expect(parseSearchQuery(tagSearchToken(name)).names).toEqual([name]);
});
it.each([
  "#",
  '#"unfinished',
  '#"name"suffix',
  "#one #two #three #four #five #six",
])("rejects malformed syntax %s", (q) =>
  expect(() => parseSearchQuery(q)).toThrow(),
);
it("ranks exact, prefix, partial titles then people/venues then metadata, case-insensitively", () => {
  expect(recordSearchRank(record, " MICROGREENS ")).toBe(0);
  expect(recordSearchRank(record, "micro")).toBe(1);
  expect(recordSearchRank(record, "greens")).toBe(2);
  expect(recordSearchRank(record, "University   of Kentucky")).toBe(3);
  expect(recordSearchRank(record, "scholar")).toBe(3);
  expect(recordSearchRank(record, "publications")).toBe(4);
  expect(recordSearchRank(record, "soil")).toBe(4);
  expect(recordSearchRank(record, "missing")).toBeNull();
  expect(recordSearchRank(record, ".*")).toBeNull();
});
it("rejects oversized/unknown inputs and defaults to active records", () => {
  expect(searchQuerySchema.parse({ q: " test " })).toEqual({
    q: "test",
    status: "active",
  });
  expect(searchQuerySchema.safeParse({ q: "x".repeat(301) }).success).toBe(
    false,
  );
  expect(
    searchQuerySchema.safeParse({ q: "test", uid: "foreign" }).success,
  ).toBe(false);
});
