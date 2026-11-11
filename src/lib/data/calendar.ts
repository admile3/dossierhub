import "server-only";
import { createHash } from "node:crypto";
import { z } from "zod";
import { readWorkspaceRecords } from "./academic-records";
import { RecordRequestError } from "@/lib/http/records";
import { calendarQuerySchema, type CalendarPage } from "@/schemas/calendar";
import {
  monthDays,
  projectRecordDates,
  sortCalendarEntries,
} from "@/features/calendar/dates";
const cursorSchema = z
  .object({
    scope: z.string(),
    issuedAt: z.number().int().nonnegative(),
    offset: z.number().int().nonnegative().max(600),
  })
  .strict();
export async function listCalendarEntries(
  input: unknown,
): Promise<CalendarPage> {
  const query = calendarQuerySchema.parse(input);
  const { uid, workspaceId, records } = await readWorkspaceRecords();
  const scope = createHash("sha256")
    .update(
      JSON.stringify([
        uid,
        workspaceId,
        query.month,
        query.category,
        query.status,
        query.dateType,
      ]),
    )
    .digest("hex");
  let offset = 0;
  if (query.cursor) {
    try {
      const parsed = cursorSchema.parse(
        JSON.parse(Buffer.from(query.cursor, "base64url").toString()),
      );
      if (
        parsed.scope !== scope ||
        parsed.issuedAt > Date.now() ||
        Date.now() - parsed.issuedAt > 3600000
      )
        throw Error();
      offset = parsed.offset;
    } catch {
      throw new RecordRequestError(
        400,
        "Invalid workspace calendar continuation. Refresh Calendar.",
      );
    }
  }
  const days = new Set(monthDays(query.month));
  const all = sortCalendarEntries(
    records
      .filter(
        (r) =>
          (query.status === "all" || r.status === query.status) &&
          (!query.category || r.category === query.category),
      )
      .flatMap((r) => projectRecordDates(r, query, days)),
  );
  const entries = all.slice(offset, offset + 100);
  return {
    entries,
    scanned: records.length,
    nextCursor:
      offset + entries.length < all.length
        ? Buffer.from(
            JSON.stringify({
              scope,
              issuedAt: Date.now(),
              offset: offset + entries.length,
            }),
          ).toString("base64url")
        : null,
  };
}
