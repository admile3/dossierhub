import "server-only";
import {
  FieldPath,
  FieldValue,
  type DocumentSnapshot,
  type Transaction,
} from "firebase-admin/firestore";
import { z } from "zod";
import { currentSession } from "@/lib/auth/session";
import { ownProfile } from "./user-profile";
import { adminServices } from "@/lib/firebase/admin";
import { RecordAccessError } from "./academic-records";
import { workspaceIdSchema } from "@/schemas/academic-workspace";
import { recordIdSchema } from "@/schemas/record";
import {
  requirementInputSchema,
  requirementChangeSchema,
  taskSchema,
  taskInputSchema,
  type Requirement,
  type RequirementInput,
} from "@/schemas/requirement";
import { validateTagAssignments, resolveRecordTags } from "./tags";
import { resolveItemReference } from "./references";

async function owned(workspaceId: unknown) {
  const identity = await currentSession();
  if (!identity)
    throw new RecordAccessError(401, "Please sign in to access requirements.");
  await ownProfile(identity);
  const id = workspaceIdSchema.parse(workspaceId),
    db = adminServices().db;
  return {
    uid: identity.uid,
    db,
    id,
    workspace: db.doc(`users/${identity.uid}/academicWorkspaces/${id}`),
    collection: db.collection(
      `users/${identity.uid}/academicWorkspaces/${id}/requirements`,
    ),
  };
}
type Context = Awaited<ReturnType<typeof owned>>;
async function workspace(context: Context, tx: Transaction, write = false) {
  const data = (await tx.get(context.workspace)).data();
  if (
    !data ||
    data.ownerUid !== context.uid ||
    data.id !== context.id ||
    data.schemaVersion !== 1 ||
    !["active", "archived"].includes(data.status)
  )
    throw new RecordAccessError(404, "Workspace unavailable.");
  if (write && data.status !== "active")
    throw new RecordAccessError(
      409,
      "Restore this workspace before changing requirements.",
    );
}
function serialize(snapshot: DocumentSnapshot, context: Context): Requirement {
  const data = snapshot.data();
  if (
    !data ||
    data.id !== snapshot.id ||
    data.ownerUid !== context.uid ||
    data.workspaceId !== context.id
  )
    throw new RecordAccessError(404, "Requirement unavailable.");
  if (data.schemaVersion !== 1)
    throw new RecordAccessError(
      409,
      "This requirement needs a newer version of DossierHub.",
    );
  const fields = requirementInputSchema.parse(
    Object.fromEntries(
      Object.keys(requirementInputSchema.shape).map((key) => [key, data[key]]),
    ),
  );
  return {
    ...fields,
    id: snapshot.id,
    ownerUid: context.uid,
    workspaceId: context.id,
    schemaVersion: 1,
    archived: z.boolean().parse(data.archived),
    revision: z.number().int().positive().parse(data.revision),
    tasks: z.array(taskSchema).max(100).parse(data.tasks),
    createdAt: data.createdAt.toDate().toISOString(),
    updatedAt: data.updatedAt.toDate().toISOString(),
  };
}
async function associations(
  context: Context,
  tx: Transaction,
  fields: RequirementInput,
  previous?: Requirement,
) {
  await validateTagAssignments(tx, context.uid, fields.tags, previous?.tags);
  if (!fields.relatedRecords.length) return;
  const snapshots = await tx.getAll(
    ...fields.relatedRecords.map((ref) =>
      context.db.doc(`users/${context.uid}/academicRecords/${ref.id}`),
    ),
  );
  for (const snapshot of snapshots) {
    const data = snapshot.data();
    if (
      !data ||
      data.id !== snapshot.id ||
      data.ownerUid !== context.uid ||
      data.schemaVersion !== 1 ||
      !["active", "archived"].includes(data.status) ||
      (!(
        Array.isArray(data.workspaceIds) &&
        data.workspaceIds.includes(context.id)
      ) &&
        !previous?.relatedRecords.some((r) => r.id === snapshot.id))
    )
      throw new RecordAccessError(
        404,
        "A linked record is unavailable to this account.",
      );
  }
}
export async function listRequirements(workspaceId: unknown, input: unknown) {
  const context = await owned(workspaceId);
  const query = z
    .object({ cursor: recordIdSchema.optional() })
    .strict()
    .parse(input);
  return context.db.runTransaction(async (tx) => {
    await workspace(context, tx);
    let selection = context.collection.orderBy(FieldPath.documentId());
    if (query.cursor) selection = selection.startAfter(query.cursor);
    const snapshot = await tx.get(selection.limit(26));
    const rows = snapshot.docs.slice(0, 25);
    return {
      requirements: rows.map((row) => serialize(row, context)),
      nextCursor: snapshot.docs.length > 25 ? rows.at(-1)!.id : null,
    };
  });
}
async function readOwnedRequirement(workspaceId: unknown, id: unknown) {
  const context = await owned(workspaceId);
  const requirement = await context.db.runTransaction(async (tx) => {
    await workspace(context, tx);
    return serialize(
      await tx.get(context.collection.doc(recordIdSchema.parse(id))),
      context,
    );
  });
  return { context, requirement };
}
/** Authorized link metadata without hydrating unrelated tags or record links. */
export async function readRequirementSummary(
  workspaceId: unknown,
  id: unknown,
) {
  const { requirement } = await readOwnedRequirement(workspaceId, id);
  return {
    id: requirement.id,
    title: requirement.title,
    status: requirement.status,
    archived: requirement.archived,
    tasks: requirement.tasks.map((task) => ({
      id: task.id,
      title: task.title,
      status: task.status,
    })),
  };
}
export async function readRequirement(workspaceId: unknown, id: unknown) {
  const { context, requirement } = await readOwnedRequirement(workspaceId, id);
  const [tagged] = await resolveRecordTags(context.uid, [requirement]);
  return {
    ...tagged,
    resolvedRecords: await Promise.all(
      requirement.relatedRecords.map(resolveItemReference),
    ),
  };
}
export async function createRequirement(workspaceId: unknown, input: unknown) {
  const context = await owned(workspaceId),
    creation = requirementInputSchema
      .extend({
        creationId: recordIdSchema.optional(),
        initialTasks: z.array(taskInputSchema).max(100).default([]),
      })
      .parse(input),
    { creationId, initialTasks, ...fields } = creation,
    ref = creationId
      ? context.collection.doc(creationId)
      : context.collection.doc(),
    tasks = initialTasks.map((task) => ({
      ...task,
      id: context.collection.doc().id,
    }));
  await context.db.runTransaction(async (tx) => {
    await workspace(context, tx, true);
    const existing = await tx.get(ref);
    if (existing.exists) {
      const previous = serialize(existing, context);
      const previousFields = requirementInputSchema.parse(
        Object.fromEntries(
          Object.keys(requirementInputSchema.shape).map((key) => [
            key,
            previous[key as keyof Requirement],
          ]),
        ),
      );
      if (
        previous.revision === 1 &&
        !previous.archived &&
        JSON.stringify(previousFields) === JSON.stringify(fields) &&
        JSON.stringify(
          previous.tasks.map((task) =>
            taskInputSchema.parse({
              title: task.title,
              description: task.description,
              status: task.status,
              priority: task.priority,
              dueDate: task.dueDate,
            }),
          ),
        ) === JSON.stringify(initialTasks)
      )
        return;
      throw new RecordAccessError(
        409,
        "This creation may already exist with different data. Reload requirements before creating another copy.",
      );
    }
    await associations(context, tx, fields);
    const data = {
      ...fields,
      id: ref.id,
      ownerUid: context.uid,
      workspaceId: context.id,
      schemaVersion: 1,
      archived: false,
      revision: 1,
      tasks,
      createdAt: FieldValue.serverTimestamp(),
      updatedAt: FieldValue.serverTimestamp(),
    };
    tx.create(ref, data);
    tx.create(ref.collection("history").doc("1"), {
      ...data,
      action: "create",
      actorUid: context.uid,
    });
  });
  return { id: ref.id };
}
export async function changeRequirement(
  workspaceId: unknown,
  id: unknown,
  input: unknown,
) {
  const context = await owned(workspaceId),
    change = requirementChangeSchema.parse(input),
    ref = context.collection.doc(recordIdSchema.parse(id));
  // Generate once outside retryable transaction callbacks.
  const taskId =
    change.action === "task-save"
      ? (change.taskId ?? context.collection.doc().id)
      : "";
  await context.db.runTransaction(async (tx) => {
    await workspace(context, tx, true);
    const snapshot = await tx.get(ref),
      previous = serialize(snapshot, context);
    if (previous.revision !== change.revision)
      throw new RecordAccessError(
        409,
        "This requirement changed. Close and reopen it before trying again.",
      );
    if (previous.archived && change.action !== "archive")
      throw new RecordAccessError(
        409,
        "Restore this requirement before editing it.",
      );
    let update: Record<string, unknown>;
    switch (change.action) {
      case "edit":
        await associations(context, tx, change.fields, previous);
        update = change.fields;
        break;
      case "archive":
        update = { archived: change.archived };
        break;
      case "task-save": {
        if (change.taskId && !previous.tasks.some((task) => task.id === taskId))
          throw new RecordAccessError(404, "Task unavailable.");
        if (!change.taskId && previous.tasks.length >= 100)
          throw new RecordAccessError(
            409,
            "A requirement supports up to 100 tasks. Organize further work as another requirement.",
          );
        const task = { ...change.fields, id: taskId };
        update = {
          tasks: change.taskId
            ? previous.tasks.map((item) => (item.id === taskId ? task : item))
            : [...previous.tasks, task],
        };
        break;
      }
      case "task-delete":
        if (!previous.tasks.some((task) => task.id === change.taskId))
          throw new RecordAccessError(404, "Task unavailable.");
        update = {
          tasks: previous.tasks.filter((task) => task.id !== change.taskId),
        };
        break;
    }
    const revision = previous.revision + 1,
      data = { ...update, revision, updatedAt: FieldValue.serverTimestamp() };
    tx.update(ref, data);
    // Retain full immutable revisions, including deleted tasks, in the same commit.
    tx.create(ref.collection("history").doc(String(revision)), {
      ...snapshot.data(),
      ...data,
      action: change.action,
      actorUid: context.uid,
    });
  });
  return { id: ref.id };
}
