import { describe, expect, it } from "vitest";
import { academicRecordInputSchema, recordCategories } from "@/schemas/record";
const draft = {
  title: "  Article  ",
  category: "publication",
  accomplishmentDate: "2024-02-29",
};
describe("academic record validation", () => {
  it("trims required text and safely defaults optional metadata", () => {
    expect(academicRecordInputSchema.parse(draft)).toEqual({
      ...draft,
      title: "Article",
      description: "",
      startDate: "",
      endDate: "",
      organization: "",
      collaborators: [],
      externalUrl: "",
      tags: [],
    });
  });
  it.each(Object.keys(recordCategories))(
    "accepts stable category %s",
    (category) => {
      expect(
        academicRecordInputSchema.safeParse({ ...draft, category }).success,
      ).toBe(true);
    },
  );
  it.each([
    "2023-02-29",
    "2026-02-30",
    "2026-13-01",
    "2026-2-01",
    "0000-01-01",
    "2026-10-19T12:00:00Z",
    "",
  ])(
    "rejects impossible or non-calendar accomplishment date %s",
    (accomplishmentDate) => {
      expect(
        academicRecordInputSchema.safeParse({ ...draft, accomplishmentDate })
          .success,
      ).toBe(false);
    },
  );
  it("accepts independent optional dates but rejects reversed ranges", () => {
    expect(
      academicRecordInputSchema.safeParse({ ...draft, startDate: "2024-01-01" })
        .success,
    ).toBe(true);
    const result = academicRecordInputSchema.safeParse({
      ...draft,
      startDate: "2024-04-01",
      endDate: "2024-03-01",
    });
    expect(result.success).toBe(false);
    if (!result.success)
      expect(result.error.flatten().fieldErrors.endDate).toBeDefined();
  });
  it.each([
    "javascript:alert(1)",
    "data:text/html,hello",
    "ftp://example.com",
    "https://user:password@example.com",
    "not a URL",
  ])("rejects unsafe URL %s", (externalUrl) => {
    expect(
      academicRecordInputSchema.safeParse({ ...draft, externalUrl }).success,
    ).toBe(false);
  });
  it.each(["https://example.com/article?q=1", "http://example.org"])(
    "accepts external URL %s",
    (externalUrl) => {
      expect(
        academicRecordInputSchema.safeParse({ ...draft, externalUrl }).success,
      ).toBe(true);
    },
  );
  it.each([
    { title: " " },
    { title: "x".repeat(301) },
    { description: "x".repeat(10001) },
    { organization: "x".repeat(301) },
    { tags: Array(31).fill("tag") },
    { tags: [" "] },
    { collaborators: Array(51).fill("Person") },
    { collaborators: ["x".repeat(201)] },
    { externalUrl: "https://example.com/" + "x".repeat(2048) },
    { category: "professor" },
    { accomplishmentDate: null },
    { ownerUid: "attacker" },
    { id: "forged" },
  ])("rejects malformed, oversized, or protected fields", (invalid) => {
    expect(
      academicRecordInputSchema.safeParse({ ...draft, ...invalid }).success,
    ).toBe(false);
  });
});
