import type { AcademicRecord } from "@/schemas/record";
export type LibrarySort = "date-desc" | "date-asc" | "title";
export function selectRecords(
  records: AcademicRecord[],
  keyword: string,
  category: string,
  sort: LibrarySort,
) {
  const text = keyword.trim().toLocaleLowerCase("en");
  const compare = new Intl.Collator("en", {
    sensitivity: "base",
    numeric: true,
  });
  return records
    .filter(
      (record) =>
        (!category || record.category === category) &&
        (!text ||
          [
            record.title,
            record.description,
            record.organization,
            ...record.collaborators,
            ...record.tags,
          ].some((value) => value.toLocaleLowerCase("en").includes(text))),
    )
    .sort(
      (a, b) =>
        (sort === "title"
          ? compare.compare(a.title, b.title)
          : sort === "date-asc"
            ? a.accomplishmentDate.localeCompare(b.accomplishmentDate)
            : b.accomplishmentDate.localeCompare(a.accomplishmentDate)) ||
        a.id.localeCompare(b.id),
    );
}
