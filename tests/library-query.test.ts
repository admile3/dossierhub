import { describe, expect, it } from "vitest";
import { selectRecords } from "@/features/library/query";
import type { AcademicRecord } from "@/schemas/record";
const a = {
  id: "A",
  title: "Zeta",
  description: "Ocean research",
  category: "publication",
  accomplishmentDate: "2026-01-02",
  organization: "University",
  collaborators: ["Dr Scholar"],
  tags: ["biology"],
} as AcademicRecord;
const b = {
  ...a,
  id: "B",
  title: "Alpha",
  category: "teaching",
  description: "Seminar",
  accomplishmentDate: "2025-06-01",
  organization: "Institute",
  collaborators: [],
  tags: [],
} as AcademicRecord;
describe("bounded page filtering and sorting", () => {
  it.each(["ocean", " UNIVERSITY ", "SCHOLAR", "biology", "zeta"])(
    "searches keyword %s case-insensitively",
    (keyword) => {
      expect(
        selectRecords([a, b], keyword, "", "title").map((record) => record.id),
      ).toEqual(["A"]);
    },
  );
  it("combines category and keyword filters", () => {
    expect(selectRecords([a, b], "seminar", "teaching", "title")).toEqual([b]);
    expect(selectRecords([a, b], "seminar", "publication", "title")).toEqual(
      [],
    );
  });
  it("sorts by date or title without mutating the loaded page", () => {
    const input = [a, b];
    expect(selectRecords(input, "", "", "title")).toEqual([b, a]);
    expect(selectRecords(input, "", "", "date-asc")).toEqual([b, a]);
    expect(selectRecords(input, "", "", "date-desc")).toEqual([a, b]);
    expect(input).toEqual([a, b]);
  });
  it("breaks ties by immutable ID and handles empty pages", () => {
    expect(
      selectRecords([{ ...a, id: "B" }, a], "", "", "title").map(
        (record) => record.id,
      ),
    ).toEqual(["A", "B"]);
    expect(selectRecords([], "needle", "research", "date-desc")).toEqual([]);
  });
});
