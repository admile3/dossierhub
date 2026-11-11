import { dashboardReadFailure } from "./dashboard-error";
import "server-only";
import {
  selectedWorkspaceId,
  checkWorkspaceReadSize,
  WORKSPACE_READ_LIMIT,
} from "./workspace-scope";
import { eventCountWindow } from "@/schemas/dashboard";
import { createHash } from "node:crypto";
import { z } from "zod";
import {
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
        (!(
          Array.isArray(data.workspaceIds) &&
          data.workspaceIds.includes(fields.workspaceId)
        ) &&
          !previous?.relatedRecords.some((r) => r.id === ref.id)) ||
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
  const event = serialize(
    await collection.doc(calendarEventIdSchema.parse(id)).get(),
    uid,
  );
  const workspaceId = await selectedWorkspaceId({ uid });
  if (!workspaceId || event.workspaceId !== workspaceId)
    throw new RecordAccessError(404, "Event unavailable in this workspace.");
  return labels(uid, event);
}
export async function createCalendarEvent(input: unknown) {
  const { uid, db, collection } = await owned();
  const workspaceId = await selectedWorkspaceId({ uid });
  if (!workspaceId)
    throw new RecordAccessError(
      409,
      "Choose an active workspace before changing Calendar.",
    );
  const fields = calendarEventInputSchema.parse(input),
    ref = collection.doc();
  if (fields.workspaceId && fields.workspaceId !== workspaceId)
    throw new RecordAccessError(
      404,
      "Choose the selected workspace for this event.",
    );
  fields.workspaceId = workspaceId;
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
  const workspaceId = await selectedWorkspaceId({ uid });
  if (!workspaceId)
    throw new RecordAccessError(
      409,
      "Choose an active workspace before changing Calendar.",
    );
  const fields = calendarEventInputSchema.parse(input),
    ref = collection.doc(calendarEventIdSchema.parse(id));
  await db.runTransaction(async (tx) => {
    const previous = serialize(await tx.get(ref), uid);
    if (
      previous.workspaceId !== workspaceId ||
      (fields.workspaceId && fields.workspaceId !== workspaceId)
    )
      throw new RecordAccessError(404, "Event unavailable in this workspace.");
    fields.workspaceId = workspaceId;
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
  const workspaceId = await selectedWorkspaceId({ uid });
  await db.runTransaction(async (tx) => {
    const event = serialize(await tx.get(ref), uid);
    if (!workspaceId || event.workspaceId !== workspaceId)
      throw new RecordAccessError(404, "Event unavailable in this workspace.");
    tx.delete(ref);
  });
  return { deleted: true };
}
async function scopedEvents(context?: Awaited<ReturnType<typeof owned>>) {
  const { uid, collection } = context ?? (await owned());
  const workspaceId = await selectedWorkspaceId({ uid });
  if (!workspaceId) return { uid, workspaceId, events: [] as CalendarEvent[] };
  const docs = (
    await collection
      .where("workspaceId", "==", workspaceId)
      .limit(WORKSPACE_READ_LIMIT + 1)
      .get()
  ).docs;
  checkWorkspaceReadSize(docs.length);
  return {
    uid,
    workspaceId,
    events: docs
      .map((doc) => serialize(doc, uid))
      .filter((e) => e.workspaceId === workspaceId),
  };
}
export async function listNativeCalendarEvents(
  input: unknown,
): Promise<NativeEventPage> {
  const query = nativeCalendarQuerySchema.parse(input);
  const { uid, workspaceId, events } = await scopedEvents();

  const scope = createHash("sha256")
    .update(
      JSON.stringify([
        uid,
        workspaceId,
        query.month,
        query.tag,
        query.workspace,
      ]),
    )
    .digest("hex");
  let offset = 0;
  if (query.cursor) {
    try {
      const c = z
        .object({
          scope: z.string(),
          issuedAt: z.number().int().nonnegative(),
          offset: z.number().int().nonnegative().max(WORKSPACE_READ_LIMIT),
        })
        .strict()
        .parse(JSON.parse(Buffer.from(query.cursor, "base64url").toString()));
      if (
        c.scope !== scope ||
        c.issuedAt > Date.now() ||
        Date.now() - c.issuedAt > 3600000
      )
        throw Error();
      offset = c.offset;
    } catch {
      throw new RecordRequestError(
        400,
        "Invalid workspace event continuation.",
      );
    }
  }
  if (query.workspace && query.workspace !== workspaceId)
    return { events: [], nextCursor: null, inspected: 0 };
  const days = new Set(monthDays(query.month));
  const all = events
    .filter(
      (e) =>
        eventTemporal(e).calendarDays.some((d) => days.has(d)) &&
        (!query.tag || e.tags.includes(query.tag)),
    )
    .sort((a, b) => a.id.localeCompare(b.id));
  const page = all.slice(offset, offset + 50);
  return {
    events: await resolveRecordTags(uid, page),
    inspected: events.length,
    nextCursor:
      offset + page.length < all.length
        ? Buffer.from(
            JSON.stringify({
              scope,
              issuedAt: Date.now(),
              offset: offset + page.length,
            }),
          ).toString("base64url")
        : null,
  };
}
export async function countUpcomingEvents(zone: unknown, now = new Date()) {
  const window = eventCountWindow(zone, now);
  const context = await owned();
  try {
    const { events } = await scopedEvents(context);
    return {
      count: events.filter((e) =>
        e.allDay
          ? e.startDate >= window.today && e.startDate < window.endDate
          : !!e.startsAt && e.startsAt >= window.now && e.startsAt < window.end,
      ).length,
      ...window,
    };
  } catch (error) {
    if (error instanceof RecordAccessError) throw error;
    return { count: null, failure: dashboardReadFailure(error), ...window };
  }
}
