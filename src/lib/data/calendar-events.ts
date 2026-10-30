import { dashboardReadFailure } from "./dashboard-error";
import "server-only";
import { eventCountWindow } from "@/schemas/dashboard";
import { createHash } from "node:crypto";
import { z } from "zod";
import {
  FieldPath,
  FieldValue,
  type DocumentSnapshot,
  type Transaction,
} from "firebase-admin/firestore";
import { currentSession } from "@/lib/auth/session";
import { ownProfile } from "./user-profile";
import { adminServices } from "@/lib/firebase/admin";
import { validateTagAssignments, resolveRecordTags } from "./tags";
import { resolveItemReference } from "./references";
import { RecordAccessError } from "./academic-records";
import { RecordRequestError } from "@/lib/http/records";
import {
  calendarEventIdSchema,
  calendarEventInputSchema,
  eventTemporal,
  nativeCalendarQuerySchema,
  type CalendarEvent,
  type CalendarEventInput,
  type NativeEventPage,
} from "@/schemas/calendar-event";
import { monthDays } from "@/features/calendar/dates";

async function owned() {
  const identity = await currentSession();
  if (!identity)
    throw new RecordAccessError(
      401,
      "Please sign in to access calendar events.",
    );
  await ownProfile(identity);
  const db = adminServices().db;
  return {
    uid: identity.uid,
    db,
    collection: db.collection(`users/${identity.uid}/calendarEvents`),
  };
}
function serialize(snapshot: DocumentSnapshot, uid: string): CalendarEvent {
  const data = snapshot.data();
  if (!data || data.ownerUid !== uid || data.id !== snapshot.id)
    throw new RecordAccessError(404, "Event unavailable.");
  if (data.schemaVersion !== 1)
    throw new RecordAccessError(
      409,
      "This event needs a newer version of DossierHub.",
    );
  const parsed = calendarEventInputSchema.safeParse(
    Object.fromEntries(
      Object.keys(calendarEventInputSchema.shape).map((key) => [
        key,
        data[key],
      ]),
    ),
  );
  if (!parsed.success) throw Error("Stored calendar event is invalid.");
  const fields = parsed.data;
  const { startsAt, endsAt } = eventTemporal(fields);
  return {
    ...fields,
    id: snapshot.id,
    ownerUid: uid,
    schemaVersion: 1,
    startsAt,
    endsAt,
    createdAt: data.createdAt.toDate().toISOString(),
    updatedAt: data.updatedAt.toDate().toISOString(),
  };
}
async function validateAssociations(
  tx: Transaction,
  uid: string,
  fields: CalendarEventInput,
  previous?: CalendarEvent,
) {
  const db = adminServices().db;
  await validateTagAssignments(tx, uid, fields.tags, previous?.tags);
  if (fields.workspaceId) {
    const workspace = await tx.get(
      db.doc(`users/${uid}/academicWorkspaces/${fields.workspaceId}`),
    );
    const data = workspace.data();
    if (
      !data ||
      data.id !== fields.workspaceId ||
      data.ownerUid !== uid ||
      data.schemaVersion !== 1 ||
      (data.status !== "active" &&
        !(
          data.status === "archived" &&
          previous?.workspaceId === fields.workspaceId
        ))
    )
      throw new RecordAccessError(
        409,
        "Choose an active workspace belonging to your account.",
      );
  }
  if (fields.relatedRecords.length) {
    const refs = await tx.getAll(
      ...fields.relatedRecords.map((ref) =>
        db.doc(`users/${uid}/academicRecords/${ref.id}`),
      ),
    );
    for (const ref of refs) {
      const data = ref.data();
      if (
        !data ||
        data.ownerUid !== uid ||
        data.id !== ref.id ||
        data.schemaVersion !== 1 ||
        !["active", "archived"].includes(data.status)
      )
        throw new RecordAccessError(
          404,
          "A related record is unavailable to this account.",
        );
    }
  }
}
async function labels(uid: string, event: CalendarEvent) {
  const [tagged] = await resolveRecordTags(uid, [event]);
  let workspace: CalendarEvent["workspace"] = null;
  if (event.workspaceId) {
    const snapshot = await adminServices()
      .db.doc(`users/${uid}/academicWorkspaces/${event.workspaceId}`)
      .get();
    const data = snapshot.data();
    if (data && data.ownerUid === uid && data.id === event.workspaceId)
      workspace = { id: data.id, name: data.name, status: data.status };
  }
  return {
    ...tagged,
    workspace,
    resolvedRecords: await Promise.all(
      event.relatedRecords.map(resolveItemReference),
    ),
  };
}
export async function readCalendarEvent(id: unknown) {
  const { uid, collection } = await owned();
  return labels(
    uid,
    serialize(await collection.doc(calendarEventIdSchema.parse(id)).get(), uid),
  );
}
export async function createCalendarEvent(input: unknown) {
  const { uid, db, collection } = await owned();
  const fields = calendarEventInputSchema.parse(input),
    ref = collection.doc();
  await db.runTransaction(async (tx) => {
    await validateAssociations(tx, uid, fields);
    tx.create(ref, {
      ...fields,
      ...eventTemporal(fields),
      id: ref.id,
      ownerUid: uid,
      schemaVersion: 1,
      createdAt: FieldValue.serverTimestamp(),
      updatedAt: FieldValue.serverTimestamp(),
    });
  });
  return { id: ref.id };
}
export async function updateCalendarEvent(id: unknown, input: unknown) {
  const { uid, db, collection } = await owned();
  const fields = calendarEventInputSchema.parse(input),
    ref = collection.doc(calendarEventIdSchema.parse(id));
  await db.runTransaction(async (tx) => {
    const previous = serialize(await tx.get(ref), uid);
    await validateAssociations(tx, uid, fields, previous);
    tx.update(ref, {
      ...fields,
      ...eventTemporal(fields),
      updatedAt: FieldValue.serverTimestamp(),
    });
  });
  return { id: ref.id };
}
export async function deleteCalendarEvent(id: unknown) {
  const { uid, db, collection } = await owned(),
    ref = collection.doc(calendarEventIdSchema.parse(id));
  await db.runTransaction(async (tx) => {
    serialize(await tx.get(ref), uid);
    tx.delete(ref);
  });
  return { deleted: true };
}
const cursorSchema = z
  .object({
    version: z.literal(1),
    scope: z.string(),
    after: calendarEventIdSchema,
    issuedAt: z.number().int().nonnegative(),
  })
  .strict();
/** Two disjoint <=21-day membership queries use automatic array indexes, then merge stable ID order. */
export async function listNativeCalendarEvents(
  input: unknown,
): Promise<NativeEventPage> {
  const query = nativeCalendarQuerySchema.parse(input),
    { uid, collection } = await owned();
  const scope = createHash("sha256")
    .update(
      JSON.stringify([
        uid,
        query.month,
        query.workspace ?? "",
        query.tag ?? "",
      ]),
    )
    .digest("hex");
  let after: string | undefined;
  if (query.cursor) {
    try {
      const cursor = cursorSchema.parse(
        JSON.parse(Buffer.from(query.cursor, "base64url").toString()),
      );
      if (
        cursor.scope !== scope ||
        cursor.issuedAt > Date.now() ||
        Date.now() - cursor.issuedAt > 3600000
      )
        throw Error();
      after = cursor.after;
    } catch {
      throw new RecordRequestError(
        400,
        "Invalid event continuation. Refresh calendar events.",
      );
    }
  }
  const days = monthDays(query.month),
    chunks = [days.slice(0, 21), days.slice(21)];
  const snapshots = await Promise.all(
    chunks
      .filter((chunk) => chunk.length)
      .map((chunk) => {
        let selection = collection
          .where("calendarDays", "array-contains-any", chunk)
          .orderBy(FieldPath.documentId(), "asc");
        if (after) selection = selection.startAfter(after);
        return selection.limit(51).get();
      }),
  );
  const docs = [
    ...new Map(
      snapshots
        .flatMap((snapshot) => snapshot.docs)
        .map((doc) => [doc.id, doc]),
    ).values(),
  ].sort((a, b) => (a.id < b.id ? -1 : a.id > b.id ? 1 : 0));
  const candidates = docs.slice(0, 50).map((doc) => serialize(doc, uid));
  const events = candidates.filter(
    (event) =>
      (!query.workspace ||
        (query.workspace === "none"
          ? !event.workspaceId
          : event.workspaceId === query.workspace)) &&
      (!query.tag || event.tags.includes(query.tag)),
  );
  return {
    events: await resolveRecordTags(uid, events),
    inspected: candidates.length,
    nextCursor:
      docs.length > 50
        ? Buffer.from(
            JSON.stringify({
              version: 1,
              scope,
              after: candidates.at(-1)!.id,
              issuedAt: Date.now(),
            }),
          ).toString("base64url")
        : null,
  };
}

/** Account-wide native events starting in the viewer's next 30 calendar days. */
export async function countUpcomingEvents(zone: unknown, now = new Date()) {
  const { uid, collection } = await owned();
  const window = eventCountWindow(zone, now);
  try {
    const [timed, allDay] = await Promise.all([
      collection
        .where("ownerUid", "==", uid)
        .where("allDay", "==", false)
        .where("startsAt", ">=", window.now)
        .where("startsAt", "<", window.end)
        .count()
        .get(),
      collection
        .where("ownerUid", "==", uid)
        .where("allDay", "==", true)
        .where("startDate", ">=", window.today)
        .where("startDate", "<", window.endDate)
        .count()
        .get(),
    ]);
    return { count: timed.data().count + allDay.data().count, ...window };
  } catch (error) {
    return { count: null, failure: dashboardReadFailure(error), ...window };
  }
}
