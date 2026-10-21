import "server-only";
import { createHash } from "node:crypto";
import { z } from "zod";
import { currentSession } from "@/lib/auth/session";
import { ownProfile } from "./user-profile";
import { listAcademicRecords, RecordAccessError } from "./academic-records";
import { RecordRequestError } from "@/lib/http/records";
import { calendarQuerySchema, type CalendarPage } from "@/schemas/calendar";
import {
  monthDays,
  projectRecordDates,
  sortCalendarEntries,
} from "@/features/calendar/dates";

const cursorSchema = z
  .object({
    version: z.literal(1),
    scope: z.string().regex(/^[a-f0-9]{64}$/),
    phase: z.enum(["active", "archived"]),
    after: z.string().min(1).max(2048).nullable(),
    issuedAt: z.number().int().nonnegative(),
  })
  .strict();
export async function listCalendarEntries(
  input: unknown,
): Promise<CalendarPage> {
  const query = calendarQuerySchema.parse(input);
  const identity = await currentSession();
  if (!identity)
    throw new RecordAccessError(401, "Please sign in to view your calendar.");
  await ownProfile(identity);
  const scope = createHash("sha256")
    .update(
      JSON.stringify([
        identity.uid,
        query.month,
        query.category ?? "",
        query.status,
        query.dateType,
      ]),
    )
    .digest("hex");
  let phase: "active" | "archived" =
    query.status === "archived" ? "archived" : "active";
  let after: string | null = null;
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
        "Invalid calendar continuation. Refresh dates to start again.",
      );
    }
  }
  const visibleDays = new Set(monthDays(query.month));
  const page = await listAcademicRecords(
    {
      status: phase,
      sort: "date-desc",
      ...(query.category ? { category: query.category } : {}),
      ...(after ? { cursor: after } : {}),
    },
    {
      matches: (record) =>
        projectRecordDates(record, query, visibleDays).length > 0,
      includeEvidence: false,
      includeTags: false,
    },
  );
  const nextPhase = page.nextCursor
    ? phase
    : query.status === "all" && phase === "active"
      ? "archived"
      : null;
  return {
    entries: sortCalendarEntries(
      page.records.flatMap((record) =>
        projectRecordDates(record, query, visibleDays),
      ),
    ),
    scanned: page.scanned ?? 0,
    nextCursor: nextPhase
      ? Buffer.from(
          JSON.stringify({
            version: 1,
            scope,
            phase: nextPhase,
            after: page.nextCursor,
            issuedAt: Date.now(),
          }),
        ).toString("base64url")
      : null,
  };
}
