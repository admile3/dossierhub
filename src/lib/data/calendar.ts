import "server-only";
import { createHash } from "node:crypto";
import { FieldPath, type Query } from "firebase-admin/firestore";
import { z } from "zod";
import { currentSession } from "@/lib/auth/session";
import { adminServices } from "@/lib/firebase/admin";
import { ownProfile } from "./user-profile";
import { serializeAcademicRecord, RecordAccessError } from "./academic-records";
import { RecordRequestError } from "@/lib/http/records";
import {
  calendarDateTypes,
  calendarQuerySchema,
  type CalendarPage,
} from "@/schemas/calendar";
import {
  monthDays,
  projectRecordDates,
  sortCalendarEntries,
} from "@/features/calendar/dates";

const cursorSchema = z
  .object({
    version: z.literal(2),
    scope: z.string().regex(/^[a-f0-9]{64}$/),
    field: z.enum(["accomplishmentDate", "startDate", "endDate"]),
    after: z
      .object({
        date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
        id: z.string().regex(/^[A-Za-z0-9]{20}$/),
      })
      .nullable(),
    issuedAt: z.number().int().nonnegative(),
  })
  .strict();
const PAGE_SIZE = 100;
/** Date-bounded queries use default ascending single-field indexes (including implicit __name__). */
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
  const fields =
    query.dateType === "all"
      ? (Object.keys(calendarDateTypes) as (keyof typeof calendarDateTypes)[])
      : [query.dateType];
  const days = monthDays(query.month),
    first = days[0],
    last = days.at(-1)!;
  let field = fields[0],
    after: z.infer<typeof cursorSchema>["after"] = null;
  if (query.cursor) {
    try {
      const bytes = Buffer.from(query.cursor, "base64url");
      if (bytes.toString("base64url") !== query.cursor) throw Error();
      const cursor = cursorSchema.parse(JSON.parse(bytes.toString("utf8")));
      if (
        cursor.scope !== scope ||
        !fields.includes(cursor.field) ||
        cursor.issuedAt > Date.now() ||
        Date.now() - cursor.issuedAt > 3600000 ||
        (cursor.after &&
          (cursor.after.date < first || cursor.after.date > last))
      )
        throw Error();
      field = cursor.field;
      after = cursor.after;
    } catch {
      throw new RecordRequestError(
        400,
        "Invalid calendar continuation. Refresh Calendar to start again.",
      );
    }
  }
  let selection: Query = adminServices()
    .db.collection(`users/${identity.uid}/academicRecords`)
    .where(field, ">=", first)
    .where(field, "<=", last)
    .orderBy(field, "asc")
    .orderBy(FieldPath.documentId(), "asc");
  if (after) selection = selection.startAfter(after.date, after.id);
  const snapshots = (await selection.limit(PAGE_SIZE + 1).get()).docs;
  const page = snapshots.slice(0, PAGE_SIZE);
  const records = page.map((snapshot) =>
    serializeAcademicRecord(snapshot, identity.uid),
  );
  const matching = records.filter(
    (record) =>
      (query.status === "all" || record.status === query.status) &&
      (!query.category || record.category === query.category),
  );
  // Project only this phase's field: a record matching several ranges is read
  // at most once per field, and each source/date-field identity is emitted once.
  const entries = sortCalendarEntries(
    matching.flatMap((record) =>
      projectRecordDates(record, { ...query, dateType: field }, new Set(days)),
    ),
  );
  const more = snapshots.length > PAGE_SIZE;
  const nextField = more ? field : fields[fields.indexOf(field) + 1];
  const tail = records.at(-1);
  return {
    entries,
    scanned: page.length,
    nextCursor: nextField
      ? Buffer.from(
          JSON.stringify({
            version: 2,
            scope,
            field: nextField,
            after: more && tail ? { date: tail[field], id: tail.id } : null,
            issuedAt: Date.now(),
          }),
        ).toString("base64url")
      : null,
  };
}
