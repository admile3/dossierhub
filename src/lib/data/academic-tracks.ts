import "server-only";
import { createHash } from "node:crypto";
import {
  FieldPath,
  FieldValue,
  type DocumentSnapshot,
  type Transaction,
} from "firebase-admin/firestore";
import { z } from "zod";
import { currentSession } from "@/lib/auth/session";
import { adminServices } from "@/lib/firebase/admin";
import { ownProfile } from "./user-profile";
import { RecordAccessError } from "./academic-records";
import { readRequirementSummary } from "./requirements";
import { resolveItemReference } from "./references";
import { workspaceIdSchema } from "@/schemas/academic-workspace";
import { recordIdSchema } from "@/schemas/record";
import {
  TRACK_LIMITS,
  trackProgress,
  trackInputSchema,
  trackCreateSchema,
  trackChangeSchema,
  primaryTrackSchema,
  trackListSchema,
  milestoneInputSchema,
  type AcademicTrack,
  type TrackInput,
  type TrackMilestone,
} from "@/schemas/academic-track";
import { instantiateTrackTemplate } from "@/schemas/academic-track-templates";

async function identity() {
  const session = await currentSession();
  if (!session)
    throw new RecordAccessError(
      401,
      "Please sign in to access academic tracks.",
    );
  await ownProfile(session);
  const db = adminServices().db;
  return {
    uid: session.uid,
    db,
    preference: db.doc(`users/${session.uid}/preferences/academicTrack`),
  };
}
async function owned(workspaceId: unknown) {
  const context = await identity(),
    id = workspaceIdSchema.parse(workspaceId);
  return {
    ...context,
    id,
    workspace: context.db.doc(`users/${context.uid}/academicWorkspaces/${id}`),
    collection: context.db.collection(
      `users/${context.uid}/academicWorkspaces/${id}/academicTracks`,
    ),
  };
}
type Context = Awaited<ReturnType<typeof owned>>;
async function workspace(
  context: Pick<Context, "uid" | "id" | "workspace">,
  tx: Transaction,
  write = false,
) {
  const data = (await tx.get(context.workspace)).data();
  if (
    !data ||
    data.id !== context.id ||
    data.ownerUid !== context.uid ||
    data.schemaVersion !== 1 ||
    !["active", "archived"].includes(data.status)
  )
    throw new RecordAccessError(404, "Workspace unavailable.");
  if (write && data.status !== "active")
    throw new RecordAccessError(
      409,
      "Restore this workspace before changing tracks.",
    );
  return data.status as "active" | "archived";
}
const milestoneStoredSchema = milestoneInputSchema.extend({
  completionProvenance: z.literal("user_reported"),
  institutionalProvenance: z.literal("user_reported"),
  completionReportedAt: z.iso.datetime().nullable(),
  institutionalReportedAt: z.iso.datetime().nullable(),
  createdAt: z.iso.datetime(),
  updatedAt: z.iso.datetime(),
});
const pickInput = (data: Record<string, unknown>) =>
  Object.fromEntries(
    Object.keys(trackInputSchema.shape).map((key) => [key, data[key]]),
  );
function serialize(
  snapshot: DocumentSnapshot,
  context: Pick<Context, "uid" | "id">,
): AcademicTrack {
  const data = snapshot.data();
  if (
    !data ||
    data.id !== snapshot.id ||
    data.ownerUid !== context.uid ||
    data.workspaceId !== context.id
  )
    throw new RecordAccessError(404, "Track unavailable.");
  if (data.schemaVersion !== 1)
    throw new RecordAccessError(
      409,
      "This track needs a newer version of DossierHub.",
    );
  const milestones = z
    .array(milestoneStoredSchema)
    .max(TRACK_LIMITS.milestones)
    .parse(data.milestones);
  const input = trackInputSchema.parse({
    ...pickInput(data),
    milestones: milestones.map((m) =>
      milestoneInputSchema.parse(
        Object.fromEntries(
          Object.keys(milestoneInputSchema.shape).map((key) => [
            key,
            m[key as keyof TrackMilestone],
          ]),
        ),
      ),
    ),
  });
  if (
    references(input).some(
      (ref) => ref.kind !== "record" && ref.workspaceId !== context.id,
    )
  )
    throw new RecordAccessError(404, "Linked resource unavailable.");
  if (data.milestoneCount !== milestones.length)
    throw new RecordAccessError(
      409,
      "Stored track milestone count is inconsistent.",
    );
  const template = trackCreateSchema.shape.template.parse(data.template);
  return {
    ...input,
    id: snapshot.id,
    ownerUid: context.uid,
    workspaceId: context.id,
    schemaVersion: 1,
    template,
    archived: z.boolean().parse(data.archived),
    revision: z.number().int().positive().parse(data.revision),
    milestones,
    createdAt: z.iso.datetime().parse(data.createdAt.toDate().toISOString()),
    updatedAt: z.iso.datetime().parse(data.updatedAt.toDate().toISOString()),
  };
}
function fieldsOf(track: AcademicTrack): TrackInput {
  return trackInputSchema.parse({
    ...pickInput(track),
    milestones: track.milestones.map((m) =>
      milestoneInputSchema.parse(
        Object.fromEntries(
          Object.keys(milestoneInputSchema.shape).map((key) => [
            key,
            m[key as keyof TrackMilestone],
          ]),
        ),
      ),
    ),
  });
}
function references(fields: TrackInput) {
  return fields.milestones.flatMap((m) => [
    ...m.requirements.map((r) => ({
      kind: "requirement" as const,
      key: `requirement:${r.workspaceId}:${r.requirementId}`,
      workspaceId: r.workspaceId,
      requirementId: r.requirementId,
    })),
    ...m.tasks.map((r) => ({
      kind: "task" as const,
      key: `task:${r.workspaceId}:${r.requirementId}:${r.taskId}`,
      workspaceId: r.workspaceId,
      requirementId: r.requirementId,
      taskId: r.taskId,
    })),
    ...m.relatedRecords.map((r) => ({
      kind: "record" as const,
      key: `record:${r.id}`,
      recordId: r.id,
    })),
  ]);
}
async function validateReferences(
  context: Context,
  tx: Transaction,
  fields: TrackInput,
  previous?: AcademicTrack,
) {
  const refs = [...new Map(references(fields).map((r) => [r.key, r])).values()];
  const prior = new Set(
    previous ? references(fieldsOf(previous)).map((r) => r.key) : [],
  );
  if (refs.some((r) => r.kind !== "record" && r.workspaceId !== context.id))
    throw new RecordAccessError(404, "Linked resource unavailable.");
  const paths = [
    ...new Set(
      refs.map((r) =>
        r.kind === "record"
          ? `users/${context.uid}/academicRecords/${r.recordId}`
          : `users/${context.uid}/academicWorkspaces/${context.id}/requirements/${r.requirementId}`,
      ),
    ),
  ];
  const snapshots = paths.length
    ? await tx.getAll(...paths.map((path) => context.db.doc(path)))
    : [];
  const dataByPath = new Map(
    paths.map((path, i) => [path, snapshots[i].data()]),
  );
  for (const ref of refs) {
    const path =
      ref.kind === "record"
        ? `users/${context.uid}/academicRecords/${ref.recordId}`
        : `users/${context.uid}/academicWorkspaces/${context.id}/requirements/${ref.requirementId}`;
    const data = dataByPath.get(path),
      id = ref.kind === "record" ? ref.recordId : ref.requirementId;
    const available =
      data &&
      data.id === id &&
      data.ownerUid === context.uid &&
      data.schemaVersion === 1 &&
      (ref.kind === "record"
        ? ["active", "archived"].includes(data.status) &&
          Array.isArray(data.workspaceIds) &&
          data.workspaceIds.includes(context.id)
        : data.workspaceId === context.id &&
          typeof data.archived === "boolean" &&
          (prior.has(ref.key) || !data.archived) &&
          (ref.kind !== "task" ||
            (Array.isArray(data.tasks) &&
              data.tasks.some(
                (task: { id?: string }) => task.id === ref.taskId,
              ))));
    if (!available && !prior.has(ref.key))
      throw new RecordAccessError(404, "Linked resource unavailable.");
  }
}
function preparedMilestones(fields: TrackInput, previous?: AcademicTrack) {
  const now = new Date().toISOString();
  return fields.milestones.map((m) => {
    const old = previous?.milestones.find((p) => p.id === m.id);
    const oldFields = old
      ? milestoneInputSchema.parse(
          Object.fromEntries(
            Object.keys(milestoneInputSchema.shape).map((key) => [
              key,
              old[key as keyof TrackMilestone],
            ]),
          ),
        )
      : null;
    const same = JSON.stringify(oldFields) === JSON.stringify(m);
    const sameDecision =
      old &&
      [
        "institutionalStatus",
        "decisionDate",
        "reviewingBody",
        "decisionNotes",
        "relatedRecords",
      ].every(
        (key) =>
          JSON.stringify(old[key as keyof TrackMilestone]) ===
          JSON.stringify(m[key as keyof typeof m]),
      );
    return {
      ...m,
      completionProvenance: "user_reported" as const,
      institutionalProvenance: "user_reported" as const,
      completionReportedAt:
        m.completionStatus === "completed"
          ? old?.completionStatus === "completed"
            ? old.completionReportedAt
            : now
          : null,
      institutionalReportedAt: sameDecision
        ? old.institutionalReportedAt
        : m.institutionalStatus === "not_submitted"
          ? null
          : now,
      createdAt: old?.createdAt ?? now,
      updatedAt: same ? old!.updatedAt : now,
    };
  });
}
function enforceSize(data: unknown) {
  // Reserve space for Firestore timestamp encodings, history actor/action and metadata.
  if (
    Buffer.byteLength(JSON.stringify(data), "utf8") >
    TRACK_LIMITS.documentBytes - 4096
  )
    throw new RecordAccessError(
      409,
      "Track exceeds the document size budget. Reduce text or links.",
    );
}
export async function createAcademicTrack(
  workspaceId: unknown,
  input: unknown,
) {
  const context = await owned(workspaceId),
    creation = trackCreateSchema.parse(input),
    ref = creation.creationId
      ? context.collection.doc(creation.creationId)
      : context.collection.doc();
  // Generate identities once, outside retryable transaction callbacks.
  const fields = instantiateTrackTemplate(
    creation.template,
    creation.fields,
    () => context.collection.doc().id,
  );
  const fingerprint = createHash("sha256")
    .update(
      JSON.stringify({ fields: creation.fields, template: creation.template }),
    )
    .digest("hex");
  await context.db.runTransaction(async (tx) => {
    await workspace(context, tx, true);
    const snapshot = await tx.get(ref);
    if (snapshot.exists) {
      serialize(snapshot, context);
      if (snapshot.data()?.creationFingerprint === fingerprint) return;
      throw new RecordAccessError(
        409,
        "This creation ID already exists with different data. Reload before retrying.",
      );
    }
    const occupied = await tx.get(
      context.collection.where("archived", "==", false).limit(2),
    );
    if (occupied.docs.length)
      throw new RecordAccessError(
        409,
        "This workspace already has a nonarchived track. Archive it before creating a replacement.",
      );
    await validateReferences(context, tx, fields);
    const data = {
      ...fields,
      milestones: preparedMilestones(fields),
      milestoneCount: fields.milestones.length,
      id: ref.id,
      ownerUid: context.uid,
      workspaceId: context.id,
      schemaVersion: 1,
      template: creation.template,
      archived: false,
      revision: 1,
      creationFingerprint: fingerprint,
      createdAt: FieldValue.serverTimestamp(),
      updatedAt: FieldValue.serverTimestamp(),
    };
    enforceSize(data);
    tx.update(context.workspace, {
      trackCoordinationUpdatedAt: FieldValue.serverTimestamp(),
    });
    tx.create(ref, data);
    tx.create(ref.collection("history").doc("1"), {
      ...data,
      action: "create",
      actorUid: context.uid,
    });
  });
  return { id: ref.id };
}
export async function readAcademicTrack(
  workspaceId: unknown,
  trackId: unknown,
) {
  const context = await owned(workspaceId),
    id = recordIdSchema.parse(trackId);
  return context.db.runTransaction(async (tx) => {
    await workspace(context, tx);
    return serialize(await tx.get(context.collection.doc(id)), context);
  });
}
export async function listAcademicTracks(workspaceId: unknown, input: unknown) {
  const context = await owned(workspaceId),
    query = trackListSchema.parse(input);
  return context.db.runTransaction(async (tx) => {
    await workspace(context, tx);
    let selection = context.collection.orderBy(FieldPath.documentId());
    if (query.archived !== "all")
      selection = selection.where(
        "archived",
        "==",
        query.archived === "archived",
      );
    if (query.cursor) selection = selection.startAfter(query.cursor);
    // Progress requires the complete bounded milestone array; never calculate from a partial page.
    // One query, metadata/progress only in the response, no per-track follow-up reads.
    const snapshot = await tx.get(selection.limit(26));
    return {
      tracks: snapshot.docs.slice(0, 25).map((doc) => {
        const track = serialize(doc, context);
        const { milestones, phases, ...metadata } = track;
        return {
          ...metadata,
          milestoneCount: milestones.length,
          phaseCount: phases.length,
          progress: trackProgress(milestones, track.archived),
        };
      }),
      nextCursor: snapshot.docs.length > 25 ? snapshot.docs[24].id : null,
    };
  });
}
export async function changeAcademicTrack(
  workspaceId: unknown,
  trackId: unknown,
  input: unknown,
) {
  const context = await owned(workspaceId),
    change = trackChangeSchema.parse(input),
    ref = context.collection.doc(recordIdSchema.parse(trackId));
  const newMilestoneId =
    change.action === "milestone-save"
      ? (change.milestoneId ?? context.collection.doc().id)
      : null;
  await context.db.runTransaction(async (tx) => {
    await workspace(context, tx, true);
    const previousSnapshot = await tx.get(ref);
    const previous = serialize(previousSnapshot, context);
    if (previous.revision !== change.revision)
      throw new RecordAccessError(
        409,
        "This track changed elsewhere. Reload and review before saving.",
      );
    if (previous.archived && !(change.action === "archive" && !change.archived))
      throw new RecordAccessError(409, "Restore this track before editing.");
    if (change.action === "archive" && !change.archived) {
      const occupied = await tx.get(
        context.collection.where("archived", "==", false).limit(2),
      );
      if (occupied.docs.some((doc) => doc.id !== ref.id))
        throw new RecordAccessError(
          409,
          "Archive the current workspace track before restoring another.",
        );
    }
    let fields = fieldsOf(previous);
    if (change.action === "edit") fields = change.fields;
    if (change.action === "milestone-save") {
      if (
        change.milestoneId &&
        !fields.milestones.some((m) => m.id === change.milestoneId)
      )
        throw new RecordAccessError(404, "Milestone unavailable.");
      const milestone = { ...change.fields, id: newMilestoneId! };
      fields = {
        ...fields,
        milestones: change.milestoneId
          ? fields.milestones.map((m) =>
              m.id === change.milestoneId ? milestone : m,
            )
          : [...fields.milestones, milestone],
      };
    }
    if (change.action === "milestone-remove") {
      if (!fields.milestones.some((m) => m.id === change.milestoneId))
        throw new RecordAccessError(404, "Milestone unavailable.");
      fields = {
        ...fields,
        milestones: fields.milestones.filter(
          (m) => m.id !== change.milestoneId,
        ),
      };
    }
    if (change.action === "milestone-reorder") {
      if (
        change.milestoneIds.length !== fields.milestones.length ||
        change.milestoneIds.some(
          (id) => !fields.milestones.some((m) => m.id === id),
        )
      )
        throw new RecordAccessError(
          409,
          "Reorder must include every milestone exactly once.",
        );
      fields = {
        ...fields,
        milestones: change.milestoneIds.map((id) =>
          fields.milestones.find((m) => m.id === id)!,
        ),
      };
    }
    fields = trackInputSchema.parse(fields);
    await validateReferences(context, tx, fields, previous);
    const preference =
      change.action === "archive" && change.archived
        ? (await tx.get(context.preference)).data()
        : null;
    const data = {
      ...fields,
      milestones: preparedMilestones(fields, previous),
      milestoneCount: fields.milestones.length,
      archived:
        change.action === "archive" ? change.archived : previous.archived,
      revision: previous.revision + 1,
      updatedAt: FieldValue.serverTimestamp(),
    };
    enforceSize({ ...previous, ...data });
    if (change.action === "archive")
      tx.update(context.workspace, {
        trackCoordinationUpdatedAt: FieldValue.serverTimestamp(),
      });
    tx.update(ref, data);
    tx.create(ref.collection("history").doc(String(data.revision)), {
      ...previous,
      ...data,
      action: change.action,
      actorUid: context.uid,
      createdAt: previousSnapshot.data()!.createdAt,
    });
    if (
      preference?.workspaceId === context.id &&
      preference?.trackId === ref.id
    )
      tx.set(context.preference, {
        workspaceId: null,
        trackId: null,
        updatedAt: FieldValue.serverTimestamp(),
      });
  });
  return {
    id: ref.id,
    ...(newMilestoneId ? { milestoneId: newMilestoneId } : {}),
  };
}
export async function selectPrimaryAcademicTrack(input: unknown) {
  const context = await identity(),
    selection = primaryTrackSchema.parse(input);
  await context.db.runTransaction(async (tx) => {
    if (selection.workspaceId !== null) {
      const ownedContext = {
        ...context,
        id: selection.workspaceId,
        workspace: context.db.doc(
          `users/${context.uid}/academicWorkspaces/${selection.workspaceId}`,
        ),
      };
      await workspace(ownedContext, tx, true);
      const track = serialize(
        await tx.get(
          context.db.doc(
            `users/${context.uid}/academicWorkspaces/${selection.workspaceId}/academicTracks/${selection.trackId}`,
          ),
        ),
        ownedContext,
      );
      if (track.archived)
        throw new RecordAccessError(
          409,
          "Restore this track before making it primary.",
        );
    }
    tx.set(context.preference, {
      ...selection,
      updatedAt: FieldValue.serverTimestamp(),
    });
  });
  return selection;
}
export async function readPrimaryAcademicTrack() {
  const context = await identity();
  return context.db.runTransaction(async (tx) => {
    const data = (await tx.get(context.preference)).data();
    if (!data) return { target: null, track: null };
    const parsed = primaryTrackSchema.safeParse({
      workspaceId: data.workspaceId,
      trackId: data.trackId,
    });
    if (!parsed.success || parsed.data.workspaceId === null)
      return { target: null, track: null };
    const target = parsed.data,
      scope = {
        ...context,
        id: target.workspaceId,
        workspace: context.db.doc(
          `users/${context.uid}/academicWorkspaces/${target.workspaceId}`,
        ),
      };
    try {
      if ((await workspace(scope, tx)) !== "active")
        return { target: null, track: null };
      const track = serialize(
        await tx.get(
          context.db.doc(
            `users/${context.uid}/academicWorkspaces/${target.workspaceId}/academicTracks/${target.trackId}`,
          ),
        ),
        scope,
      );
      return track.archived ? { target: null, track: null } : { target, track };
    } catch (error) {
      if (error instanceof RecordAccessError && error.status === 404)
        return { target: null, track: null };
      throw error;
    }
  });
}
/** Detail-only resolution through canonical authorized repositories. Never persist labels. */
export async function resolveMilestoneReferences(
  workspaceId: unknown,
  trackId: unknown,
  milestoneId: unknown,
) {
  const track = await readAcademicTrack(workspaceId, trackId),
    id = recordIdSchema.parse(milestoneId),
    milestone = track.milestones.find((m) => m.id === id);
  if (!milestone) throw new RecordAccessError(404, "Milestone unavailable.");
  const cache = new Map<string, ReturnType<typeof resolveRequirement>>();
  const requirementFor = (workspace: string, id: string) => {
    const key = `${workspace}:${id}`;
    let result = cache.get(key);
    if (!result) {
      result = resolveRequirement(workspace, id);
      cache.set(key, result);
    }
    return result;
  };
  const requirements = await Promise.all(
    milestone.requirements.map(async (ref) => ({
      ref,
      ...(await requirementFor(ref.workspaceId, ref.requirementId)),
    })),
  );
  const tasks = await Promise.all(
    milestone.tasks.map(async (ref) => {
      const resolved = await requirementFor(ref.workspaceId, ref.requirementId);
      const task = resolved.requirement?.tasks.find((t) => t.id === ref.taskId);
      return {
        ref,
        availability: task ? "available" : "unavailable",
        title: task?.title ?? "Unavailable task",
        status: task?.status ?? "unavailable",
      };
    }),
  );
  const records = await Promise.all(
    milestone.relatedRecords.map(resolveItemReference),
  );
  return {
    requirements: requirements.map(({ ref, requirement }) => ({
      ref,
      availability: requirement ? "available" : "unavailable",
      title: requirement?.title ?? "Unavailable requirement",
      status: requirement?.status ?? "unavailable",
      archived: requirement?.archived ?? null,
    })),
    tasks,
    records,
  };
}
async function resolveRequirement(workspaceId: string, id: string) {
  try {
    return { requirement: await readRequirementSummary(workspaceId, id) };
  } catch (error) {
    if (error instanceof RecordAccessError && error.status === 404)
      return { requirement: null };
    throw error;
  }
}

/** Bounded revision metadata only; no scan or transfer of every historical draft. */
export async function listAcademicTrackHistory(
  workspaceId: unknown,
  trackId: unknown,
  input: unknown,
) {
  const context = await owned(workspaceId),
    id = recordIdSchema.parse(trackId);
  const { cursor } = z
    .object({ cursor: z.coerce.number().int().positive().optional() })
    .strict()
    .parse(input);
  return context.db.runTransaction(async (tx) => {
    await workspace(context, tx);
    const parent = context.collection.doc(id);
    serialize(await tx.get(parent), context);
    let query = parent.collection("history").orderBy("revision", "desc");
    if (cursor) query = query.startAfter(cursor);
    const snapshot = await tx.get(
      query.limit(26).select("revision", "actorUid", "action", "updatedAt"),
    );
    const rows = snapshot.docs.slice(0, 25).map((doc) => {
      const data = doc.data();
      if (data.actorUid !== context.uid)
        throw new RecordAccessError(404, "Track history unavailable.");
      return {
        revision: z.number().int().positive().parse(data.revision),
        action: z
          .enum([
            "create",
            "edit",
            "archive",
            "milestone-save",
            "milestone-remove",
            "milestone-reorder",
          ])
          .parse(data.action),
        actorUid: context.uid,
        updatedAt: z.iso
          .datetime()
          .parse(data.updatedAt.toDate().toISOString()),
      };
    });
    return {
      revisions: rows,
      nextCursor: snapshot.docs.length > 25 ? rows.at(-1)!.revision : null,
    };
  });
}

/** No preference writes or arbitrary winner for legacy multi-track conflicts. */
export async function readWorkspaceAcademicTrack(workspaceId: unknown) {
  const context = await owned(workspaceId);
  return context.db.runTransaction(async (tx) => {
    await workspace(context, tx);
    const page = await tx.get(
      context.collection.where("archived", "==", false).limit(2),
    );
    const tracks = page.docs.map((doc) => serialize(doc, context));
    return tracks.length > 1
      ? { state: "conflict" as const, track: null }
      : tracks.length
        ? { state: "current" as const, track: tracks[0] }
        : { state: "none" as const, track: null };
  });
}
