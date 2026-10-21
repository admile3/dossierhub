import { describe, expect, it } from "vitest";
import { matchesKeyword } from "@/features/library/query";
import type { AcademicRecord } from "@/schemas/record";
const record = {
  title: "Zeta",
  description: "Ocean research",
  organization: "University",
  collaborators: ["Dr Scholar"],
  tags: ["T".repeat(20)],
  resolvedTags: [{ id: "T".repeat(20), name: "biology", status: "active" }],
} as AcademicRecord;
describe("server keyword predicate", () => {
  it.each(["ocean", " UNIVERSITY ", "SCHOLAR", "biology", "zeta"])(
    "searches %s case-insensitively across supported fields",
    (keyword) => expect(matchesKeyword(record, keyword)).toBe(true),
  );
  it("handles empty searches and rejects absent text", () => {
    expect(matchesKeyword(record, "")).toBe(true);
    expect(matchesKeyword(record, "missing")).toBe(false);
  });
  it("treats punctuation literally instead of as a regular expression", () =>
    expect(matchesKeyword(record, ".*")).toBe(false));
});
