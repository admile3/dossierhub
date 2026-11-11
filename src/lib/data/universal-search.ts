import "server-only";
import { createHash } from "node:crypto";
import { z } from "zod";
import { selectedWorkspaceId } from "./workspace-scope";
import { listAcademicRecords } from "./academic-records";
import { resolveSearchTagNames } from "./tags";
import { referenceHref } from "@/schemas/reference";
import {
  searchQuerySchema,
  parseSearchQuery,
  recordSearchRank,
  type SearchPage,
} from "@/schemas/search";
import { RecordRequestError } from "@/lib/http/records";
const cursorSchema = z
  .object({
    version: z.literal(1),
    scope: z.string().regex(/^[a-f0-9]{64}$/),
    phase: z.enum(["active", "archived"]),
    after: z.string().min(1).max(2048).nullable(),
    issuedAt: z.number().int().nonnegative(),
  })
  .strict();
export async function universalSearch(input: unknown): Promise<SearchPage> {
  const query = searchQuerySchema.parse(input);
  let parsed: ReturnType<typeof parseSearchQuery>;
  try {
    parsed = parseSearchQuery(query.q);
  } catch (error) {
    throw new RecordRequestError(
      400,
      error instanceof Error ? error.message : "Invalid search query.",
    );
  }
  // Authorizes even empty/unknown-tag queries; no search state is public.
  const resolved = await resolveSearchTagNames(parsed.names);
  const ids = resolved.tags.map((tag) => tag.id).sort();
  const workspaceId = await selectedWorkspaceId({ uid: resolved.uid });
  const scope = createHash("sha256")
    .update(
      JSON.stringify([
        resolved.uid,
        workspaceId,
        query.q,
        query.category ?? "",
        query.status,
        ids,
      ]),
    )
    .digest("hex");
  let phase: "active" | "archived" =
      query.status === "archived" ? "archived" : "active",
    after: string | null = null;
  if (query.cursor) {
    try {
      const bytes = Buffer.from(query.cursor, "base64url");
      if (bytes.toString("base64url") !== query.cursor) throw Error();
      const cursor = cursorSchema.parse(JSON.parse(bytes.toString("utf8")));
      if (
        cursor.scope !== scope ||
        cursor.issuedAt > Date.now() ||
        Date.now() - cursor.issuedAt > 3600000 ||
        (query.status !== "all" && cursor.phase !== phase)
      )
        throw Error();
      phase = cursor.phase;
      after = cursor.after;
    } catch {
      throw new RecordRequestError(
        400,
        "Invalid search continuation. Search again from the beginning.",
      );
    }
  }
  if (resolved.unresolved.length || !query.q)
    return {
      results: [],
      nextCursor: null,
      scanned: 0,
      phase,
      unresolvedTags: resolved.unresolved,
    };
  const page = await listAcademicRecords(
    {
      status: phase,
      sort: "date-desc",
      ...(query.category ? { category: query.category } : {}),
      ...(ids[0] ? { tag: ids[0] } : {}),
      ...(after ? { cursor: after } : {}),
    },
    {
      matches: (record) =>
        ids.every((id) => record.tags.includes(id)) &&
        recordSearchRank(record, parsed.text) !== null,
      includeEvidence: false,
    },
  );
  const sorted = [...page.records].sort(
    (a, b) =>
      recordSearchRank(a, parsed.text)! - recordSearchRank(b, parsed.text)! ||
      (a.accomplishmentDate > b.accomplishmentDate
        ? -1
        : a.accomplishmentDate < b.accomplishmentDate
          ? 1
          : a.id < b.id
            ? -1
            : a.id > b.id
              ? 1
              : 0),
  );
  const nextPhase = page.nextCursor
    ? phase
    : query.status === "all" && phase === "active"
      ? "archived"
      : null;
  const nextCursor = nextPhase
    ? Buffer.from(
        JSON.stringify({
          version: 1,
          scope,
          phase: nextPhase,
          after: page.nextCursor,
          issuedAt: Date.now(),
        }),
      ).toString("base64url")
    : null;
  return {
    results: sorted.map((record) => ({
      type: "academicRecord",
      id: record.id,
      title: record.title,
      href: referenceHref({ type: "academicRecord", id: record.id }),
      category: record.category,
      status: record.status,
      context: (
        record.organization ||
        record.collaborators.join(", ") ||
        record.description
      )
        .trim()
        .replace(/\s+/gu, " ")
        .slice(0, 220),
      tags: (record.resolvedTags ?? []).filter(
        (tag) => tag.status !== "unavailable",
      ),
    })),
    nextCursor,
    scanned: page.scanned ?? 0,
    phase,
    unresolvedTags: [],
  };
}
