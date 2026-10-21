import type { AcademicRecord } from "@/schemas/record";
export type { LibrarySort } from "@/schemas/record";

/** Literal, case-insensitive substring matching; never a regular expression. */
export function matchesKeyword(record: AcademicRecord, keyword: string) {
  const text = keyword.trim().toLocaleLowerCase("en");
  return (
    !text ||
    [
      record.title,
      record.description,
      record.organization,
      ...record.collaborators,
      ...(record.resolvedTags ?? [])
        .filter((tag) => tag.status !== "unavailable")
        .map((tag) => tag.name),
      ...(record.legacyTags ?? []),
    ].some((value) => value.toLocaleLowerCase("en").includes(text))
  );
}
