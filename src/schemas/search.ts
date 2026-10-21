import { z } from "zod";
import { recordCategorySchema } from "./record";
import { tagNameSchema, normalizeTagName, type TagLabel } from "./tag";
import { recordCategories, type AcademicRecord } from "./record";
export const searchQuerySchema = z
  .object({
    q: z.string().trim().max(300).default(""),
    status: z.enum(["active", "archived", "all"]).default("active"),
    category: recordCategorySchema.optional(),
    cursor: z.string().min(1).max(4096).optional(),
  })
  .strict();
export type SearchQuery = z.infer<typeof searchQuerySchema>;
export function parseSearchQuery(q: string) {
  const names: string[] = [],
    text: string[] = [];
  let index = 0;
  while (index < q.length) {
    if (q[index] !== "#" || (index > 0 && !/\s/u.test(q[index - 1]))) {
      text.push(q[index++]);
      continue;
    }
    index++;
    let name = "";
    if (q[index] === '"') {
      const start = index++;
      let escaped = false,
        closed = false;
      while (index < q.length) {
        const char = q[index++];
        if (!escaped && char === '"') {
          closed = true;
          break;
        }
        if (!escaped && char === "\\") escaped = true;
        else escaped = false;
      }
      if (!closed)
        throw Error(
          'Close the quoted tag name, for example #"Public Engagement".',
        );
      try {
        name = JSON.parse(q.slice(start, index));
      } catch {
        throw Error("Use a valid quoted tag name.");
      }
      if (index < q.length && !/\s/u.test(q[index]))
        throw Error("Separate tag references with spaces.");
    } else {
      const start = index;
      while (index < q.length && !/\s/u.test(q[index])) index++;
      name = q.slice(start, index);
    }
    const parsed = tagNameSchema.safeParse(name);
    if (!parsed.success)
      throw Error("Enter a valid registered tag name after #.");
    if (
      !names.some(
        (value) => normalizeTagName(value) === normalizeTagName(parsed.data),
      )
    )
      names.push(parsed.data);
    if (names.length > 5) throw Error("Use at most five tag references.");
    text.push(" ");
  }
  return { text: text.join("").trim().replace(/\s+/gu, " "), names };
}
export const normalizeSearchText = (value: string) =>
  value.normalize("NFKC").trim().replace(/\s+/gu, " ").toLocaleLowerCase("en");
/** Lower rank is better. Ranking is only within each bounded result batch. */
export function recordSearchRank(
  record: AcademicRecord,
  text: string,
): number | null {
  const q = normalizeSearchText(text),
    title = normalizeSearchText(record.title);
  if (!q) return 4;
  if (title === q) return 0;
  if (title.startsWith(q)) return 1;
  if (title.includes(q)) return 2;
  if (
    [record.organization, ...record.collaborators].some((value) =>
      normalizeSearchText(value).includes(q),
    )
  )
    return 3;
  if (
    [
      record.description,
      recordCategories[record.category],
      record.category,
      record.accomplishmentDate,
      record.startDate,
      record.endDate,
      record.externalUrl,
      ...(record.resolvedTags ?? [])
        .filter((tag) => tag.status !== "unavailable")
        .map((tag) => tag.name),
      ...(record.legacyTags ?? []),
    ].some((value) => normalizeSearchText(value).includes(q))
  )
    return 4;
  return null;
}
export function tagSearchToken(name: string) {
  return /[\s"\\#]/u.test(name) ? `#${JSON.stringify(name)}` : `#${name}`;
}
export type SearchResult = {
  type: "academicRecord";
  id: string;
  title: string;
  href: string;
  category: AcademicRecord["category"];
  status: AcademicRecord["status"];
  context: string;
  tags: TagLabel[];
};
export type SearchPage = {
  results: SearchResult[];
  nextCursor: string | null;
  scanned: number;
  phase: "active" | "archived";
  unresolvedTags: string[];
};
