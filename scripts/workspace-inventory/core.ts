import { createHash } from "node:crypto";
import { ReadFailure, type Document, type ReadPort } from "./firestore-read";
const ID = /^[A-Za-z0-9]{20}$/;
const W_FIELDS = [
  "id",
  "ownerUid",
  "schemaVersion",
  "type",
  "status",
  "createdAt",
  "updatedAt",
];
const T_FIELDS = [
  "id",
  "ownerUid",
  "workspaceId",
  "schemaVersion",
  "status",
  "archived",
  "revision",
  "template",
  "milestones",
];
const Q_FIELDS = [
  "id",
  "ownerUid",
  "workspaceId",
  "schemaVersion",
  "archived",
  "relatedRecords",
  "tasks",
];
const R_FIELDS = ["id", "ownerUid", "schemaVersion", "status", "workspaceIds"];
const E_FIELDS = [
  "id",
  "ownerUid",
  "schemaVersion",
  "workspaceId",
  "relatedRecords",
];
const P_FIELDS = ["workspaceId", "trackId"];
const object = (v: unknown): v is Record<string, unknown> =>
  !!v && typeof v === "object" && !Array.isArray(v);
const array = (v: unknown): unknown[] => (Array.isArray(v) ? v : []);
const id = (v: unknown): v is string => typeof v === "string" && ID.test(v);
const sort = (a: string, b: string) => (a < b ? -1 : a > b ? 1 : 0);
const date = (v: unknown) =>
  typeof v === "string" &&
  /^\d{4}-\d\d-\d\dT/.test(v) &&
  Number.isFinite(Date.parse(v))
    ? new Date(v).toISOString()
    : null;
export type InventoryOptions = {
  projectId: string;
  accountUids: string[];
  source: "synthetic" | "firestore";
  databaseId?: string;
  readTime?: string;
  includeIds?: boolean;
  maxDocuments?: number;
  maxPages?: number;
  maxReferences?: number;
};
/** This layer can only enumerate/get through a capability containing no mutation methods. */
export async function inventory(read: ReadPort, options: InventoryOptions) {
  const maxDocuments = options.maxDocuments ?? 20_000,
    maxPages = options.maxPages ?? 1_000,
    maxReferences = options.maxReferences ?? 100_000;
  let referenceBudgetReported = false;
  let documents = 0,
    pages = 0,
    refs = 0,
    partial = false;
  const issues: { code: string; source: string; target?: string }[] = [];
  const collections: {
    scope: string;
    collection: string;
    account: string;
    workspace: string | null;
    documents: number;
    pages: number;
    complete: boolean;
  }[] = [];
  function alias(kind: string, key: string) {
    const parts = key.split("/");
    const safe =
      kind === "account"
        ? /^[A-Za-z0-9_-]{1,128}$/.test(key)
        : !["collection", "preference"].includes(kind) &&
          /^[A-Za-z0-9_-]{1,128}$/.test(parts[0]) &&
          parts.slice(1).every(id);
    return options.includeIds && safe
      ? `${kind}:${key}`
      : `${kind}:${createHash("sha256").update(`${options.projectId}|${kind}|${key}`).digest("hex").slice(0, 20)}`;
  }
  function issue(code: string, source: string, target?: string) {
    if (issues.length >= 10_000) {
      partial = true;
      if (issues.at(-1)?.code !== "issue_budget_exhausted")
        issues.push({ code: "issue_budget_exhausted", source: "report" });
      return;
    }
    issues.push({ code, source, ...(target ? { target } : {}) });
  }
  function failure(error: unknown) {
    return error instanceof ReadFailure &&
      [
        "not_found",
        "permission_denied",
        "invalid_response",
        "response_too_large",
        "path_refused",
      ].includes(error.code)
      ? error.code
      : "read_failed";
  }
  async function scan(path: string, fields: readonly string[]) {
    const result: Document[] = [],
      tokens = new Set<string>(),
      seen = new Set<string>();
    let token: string | undefined;
    const entry = {
      scope: alias("collection", path),
      collection: path.split("/").at(-1)!,
      account: alias("account", path.split("/")[1]),
      workspace:
        path.split("/").length === 5
          ? alias("workspace", `${path.split("/")[1]}/${path.split("/")[3]}`)
          : null,
      documents: 0,
      pages: 0,
      complete: false,
    };
    collections.push(entry);
    try {
      do {
        if (pages >= maxPages || documents >= maxDocuments)
          throw new ReadFailure("budget_exhausted");
        const page = await read.list(path, fields, token);
        pages++;
        entry.pages++;
        if (page.documents.length > 25)
          throw new ReadFailure("invalid_response");
        for (const doc of page.documents) {
          if (documents >= maxDocuments)
            throw new ReadFailure("budget_exhausted");
          if (seen.has(doc.id)) throw new ReadFailure("duplicate_document");
          seen.add(doc.id);
          result.push(doc);
          documents++;
          entry.documents++;
        }
        token = page.next;
        if (token) {
          if (tokens.has(token)) throw new ReadFailure("repeated_page_token");
          tokens.add(token);
        }
      } while (token);
      entry.complete = true;
    } catch (error) {
      partial = true;
      issue(
        error instanceof ReadFailure &&
          [
            "budget_exhausted",
            "duplicate_document",
            "repeated_page_token",
          ].includes(error.code)
          ? error.code
          : failure(error),
        entry.scope,
      );
    }
    return {
      rows: result.sort((a, b) => sort(a.id, b.id)),
      complete: entry.complete,
    };
  }
  async function preference(path: string) {
    try {
      if (documents >= maxDocuments) throw new ReadFailure("budget_exhausted");
      const d = await read.get(path, P_FIELDS);
      if (d) documents++;
      return { data: d?.data ?? null, complete: true };
    } catch {
      partial = true;
      issue("preference_read_failed", alias("preference", path));
      return { data: null, complete: false };
    }
  }
  const accounts = [];
  for (const uid of [...options.accountUids].sort(sort)) {
    const base = `users/${uid}`,
      owner = alias("account", uid);
    const ws = await scan(`${base}/academicWorkspaces`, W_FIELDS);
    const records = await scan(`${base}/academicRecords`, R_FIELDS);
    const events = await scan(`${base}/calendarEvents`, E_FIELDS);
    const workspaces = new Map(ws.rows.map((w) => [w.id, w]));
    const valid = (doc: Document, workspace?: string) =>
      id(doc.id) &&
      doc.data.id === doc.id &&
      doc.data.ownerUid === uid &&
      doc.data.schemaVersion === 1 &&
      (workspace === undefined || doc.data.workspaceId === workspace);
    const validWorkspace = (w: Document) =>
      valid(w) &&
      typeof w.data.status === "string" &&
      ["active", "archived"].includes(w.data.status) &&
      typeof w.data.type === "string" &&
      ["phd_defense", "tenure"].includes(w.data.type);
    const validRecord = (r: Document) =>
      valid(r) &&
      typeof r.data.status === "string" &&
      ["active", "archived"].includes(r.data.status);
    const recordMap = new Map(records.rows.map((r) => [r.id, r]));
    const tracks = new Map<string, { doc: Document; valid: boolean }>();
    const requirements = new Map<string, { doc: Document; valid: boolean }>();
    const trackComplete = new Map<string, boolean>(),
      reqComplete = new Map<string, boolean>();
    const candidates = new Map<string, Set<string>>();
    const references: {
      source: string;
      kind: string;
      target: string;
      availability: string;
    }[] = [];
    const pending: {
      source: string;
      workspace: string;
      kind: "record" | "requirement" | "task";
      target: string;
      parent?: string;
    }[] = [];
    function reference(
      source: string,
      workspace: string,
      kind: "record" | "requirement" | "task",
      target: unknown,
      parent?: unknown,
    ) {
      if (refs >= maxReferences) {
        if (!referenceBudgetReported) {
          issue("reference_budget_exhausted", owner);
          referenceBudgetReported = true;
        }
        partial = true;
        return;
      }
      refs++;
      if (!id(target) || (kind === "task" && !id(parent))) {
        issue("malformed_reference", source);
        return;
      }
      pending.push({
        source,
        workspace,
        kind,
        target,
        ...(typeof parent === "string" ? { parent } : {}),
      });
    }
    function related(raw: unknown, source: string, workspace: string) {
      if (!Array.isArray(raw)) {
        issue("malformed_record_references", source);
        return;
      }
      for (const r of raw)
        if (object(r) && r.type === "academicRecord")
          reference(source, workspace, "record", r.id);
        else issue("malformed_reference", source);
    }
    const workspaceRows = [];
    for (const w of ws.rows) {
      const key = alias("workspace", `${uid}/${w.id}`),
        ok = validWorkspace(w);
      if (!ok) {
        partial = true;
        issue("invalid_workspace", key);
        workspaceRows.push({
          workspace: key,
          valid: false,
          ownerMatches: w.data.ownerUid === uid,
          idMatches: w.data.id === w.id,
          schemaSupported: w.data.schemaVersion === 1,
        });
        continue;
      }
      const tp = await scan(
        `${base}/academicWorkspaces/${w.id}/academicTracks`,
        T_FIELDS,
      );
      const qp = await scan(
        `${base}/academicWorkspaces/${w.id}/requirements`,
        Q_FIELDS,
      );
      trackComplete.set(w.id, tp.complete);
      reqComplete.set(w.id, qp.complete);
      for (const q of qp.rows) {
        const qk = alias("requirement", `${uid}/${w.id}/${q.id}`),
          qok =
            valid(q, w.id) &&
            typeof q.data.archived === "boolean" &&
            Array.isArray(q.data.tasks) &&
            Array.isArray(q.data.relatedRecords);
        requirements.set(`${w.id}/${q.id}`, { doc: q, valid: qok });
        if (!qok) {
          issue("invalid_requirement", qk);
          continue;
        }
        const taskIds = array(q.data.tasks).map((t) =>
          object(t) ? t.id : null,
        );
        if (
          taskIds.some((t) => !id(t)) ||
          new Set(taskIds).size !== taskIds.length
        )
          issue("invalid_tasks", qk);
        related(q.data.relatedRecords, qk, w.id);
      }
      const trackRows = [];
      for (const t of tp.rows) {
        const tk = alias("track", `${uid}/${w.id}/${t.id}`),
          ok =
            valid(t, w.id) &&
            typeof t.data.archived === "boolean" &&
            typeof t.data.status === "string" &&
            ["active", "paused"].includes(t.data.status) &&
            Number.isInteger(t.data.revision) &&
            Number(t.data.revision) > 0 &&
            Array.isArray(t.data.milestones);
        tracks.set(`${w.id}/${t.id}`, { doc: t, valid: ok });
        if (!ok) {
          issue("invalid_track", tk);
          trackRows.push({
            track: tk,
            valid: false,
            ownerMatches: t.data.ownerUid === uid,
            workspaceMatches: t.data.workspaceId === w.id,
          });
          continue;
        }
        const mids = new Set<string>();
        for (const m of array(t.data.milestones)) {
          if (!object(m) || !id(m.id) || mids.has(m.id)) {
            issue("invalid_milestone", tk);
            continue;
          }
          mids.add(m.id);
          const mk = alias("milestone", `${uid}/${w.id}/${t.id}/${m.id}`);
          if (
            typeof m.archived !== "boolean" ||
            typeof m.completionStatus !== "string" ||
            !["completed", "not_completed"].includes(m.completionStatus)
          )
            issue("invalid_milestone_lifecycle", mk);
          related(m.relatedRecords, mk, w.id);
          for (const kind of ["requirements", "tasks"] as const) {
            if (!Array.isArray(m[kind])) {
              issue("malformed_milestone_references", mk);
              continue;
            }
            for (const ref of m[kind] as unknown[]) {
              if (!object(ref) || ref.workspaceId !== w.id) {
                issue("cross_workspace_or_malformed_reference", mk);
                continue;
              }
              reference(
                mk,
                w.id,
                kind === "tasks" ? "task" : "requirement",
                kind === "tasks" ? ref.taskId : ref.requirementId,
                kind === "tasks" ? ref.requirementId : undefined,
              );
            }
          }
        }
        trackRows.push({
          track: tk,
          valid: true,
          status: t.data.status as string,
          archived: t.data.archived as boolean,
          revision: t.data.revision as number,
          milestones: array(t.data.milestones).length,
        });
      }
      const nonarchived = trackRows.filter(
          (t) => t.valid && t.archived === false,
        ),
        invalid = trackRows.some((t) => !t.valid);
      const cardinality =
        nonarchived.length > 1
          ? "conflict"
          : !tp.complete || invalid
            ? "indeterminate"
            : nonarchived.length === 1
              ? "one_current"
              : trackRows.length
                ? "archived_only"
                : "no_tracks";
      if (cardinality === "conflict") issue("multiple_nonarchived_tracks", key);
      workspaceRows.push({
        workspace: key,
        valid: true,
        ownerMatches: true,
        status: w.data.status as string,
        type: w.data.type as string,
        createdAt: date(w.data.createdAt),
        updatedAt: date(w.data.updatedAt),
        cardinality,
        tracks: trackRows,
      });
    }
    for (const e of events.rows) {
      const ek = alias("event", `${uid}/${e.id}`);
      if (
        !valid(e) ||
        !(e.data.workspaceId === null || id(e.data.workspaceId))
      ) {
        issue("invalid_event", ek);
        continue;
      }
      if (e.data.workspaceId === null) {
        issue("unassigned_event", ek);
        related(e.data.relatedRecords, ek, "");
        continue;
      }
      const w = workspaces.get(e.data.workspaceId);
      if (!w || !validWorkspace(w)) {
        issue(
          ws.complete ? "stale_event_workspace" : "event_workspace_unverified",
          ek,
        );
        related(e.data.relatedRecords, ek, "");
        continue;
      }
      if (w.data.status === "archived") issue("event_archived_workspace", ek);
      related(e.data.relatedRecords, ek, w.id);
    }
    for (const ref of pending) {
      let availability = "unverified";
      if (ref.kind === "record") {
        const r = recordMap.get(ref.target);
        availability = r
          ? validRecord(r)
            ? r.data.status === "archived"
              ? "archived"
              : "available"
            : "invalid"
          : records.complete
            ? "missing"
            : "unverified";
        if (r && validRecord(r) && ref.workspace) {
          const set = candidates.get(r.id) ?? new Set<string>();
          set.add(ref.workspace);
          candidates.set(r.id, set);
        }
      } else {
        const q = requirements.get(
          `${ref.workspace}/${ref.kind === "task" ? ref.parent : ref.target}`,
        );
        availability = q
          ? q.valid
            ? q.doc.data.archived
              ? "archived"
              : "available"
            : "invalid"
          : reqComplete.get(ref.workspace)
            ? "missing"
            : "unverified";
        if (
          ref.kind === "task" &&
          q?.valid &&
          !array(q.doc.data.tasks).some((t) => object(t) && t.id === ref.target)
        )
          availability = "missing";
      }
      const target = alias(
        ref.kind,
        `${uid}/${ref.kind === "record" ? "" : ref.workspace + "/"}${ref.parent ? ref.parent + "/" : ""}${ref.target}`,
      );
      references.push({
        source: ref.source,
        kind: ref.kind,
        target,
        availability,
      });
      if (["missing", "invalid", "unverified"].includes(availability))
        issue(`reference_${availability}`, ref.source, target);
    }
    const recordRows = records.rows.map((r) => {
      const rk = alias("record", `${uid}/${r.id}`),
        ok = validRecord(r);
      if (!ok) issue("invalid_record", rk);
      const raw = r.data.workspaceIds;
      let membership =
        raw === undefined
          ? "legacy_missing"
          : Array.isArray(raw) && raw.length === 0
            ? "empty"
            : "observed";
      const associations: string[] = [];
      if (raw !== undefined) {
        if (
          !Array.isArray(raw) ||
          raw.some((w) => !id(w)) ||
          new Set(raw).size !== raw.length
        ) {
          membership = "invalid";
          issue("malformed_membership", rk);
        } else
          for (const wid of raw) {
            const w = workspaces.get(wid as string);
            associations.push(alias("workspace", `${uid}/${String(wid)}`));
            if (!w || !validWorkspace(w))
              issue(
                ws.complete ? "stale_membership" : "membership_unverified",
                rk,
              );
          }
      }
      const proposed = [...(candidates.get(r.id) ?? [])]
        .sort(sort)
        .map((w) => alias("workspace", `${uid}/${w}`));
      if (proposed.length > 1) issue("shared_record_candidate", rk);
      return {
        record: rk,
        valid: ok,
        ownerMatches: r.data.ownerUid === uid,
        status: ok ? (r.data.status as string) : "invalid",
        membership,
        observedWorkspaces: associations.sort(sort),
        candidateWorkspaces: proposed,
      };
    });
    const primary = await preference(`${base}/preferences/academicTrack`);
    let primaryStatus = "unverified";
    if (primary.complete) {
      const p = primary.data;
      if (!p) primaryStatus = "missing";
      else if (p.workspaceId === null && p.trackId === null)
        primaryStatus = "cleared";
      else if (!id(p.workspaceId) || !id(p.trackId))
        primaryStatus = "malformed";
      else {
        const w = workspaces.get(p.workspaceId),
          t = tracks.get(`${p.workspaceId}/${p.trackId}`);
        primaryStatus = !w
          ? ws.complete
            ? "missing_workspace"
            : "unverified"
          : !validWorkspace(w)
            ? "invalid_workspace"
            : w.data.status === "archived"
              ? "archived_workspace"
              : !t
                ? trackComplete.get(w.id)
                  ? "missing_track"
                  : "unverified"
                : !t.valid
                  ? "invalid_track"
                  : t.doc.data.archived
                    ? "archived_track"
                    : "valid";
      }
      if (!["missing", "cleared", "valid"].includes(primaryStatus))
        issue("stale_or_invalid_primary", owner);
    }
    const selected = await preference(`${base}/preferences/academicWorkspace`);
    let selectedStatus = "unverified";
    if (selected.complete) {
      const p = selected.data;
      selectedStatus = !p
        ? "missing"
        : p.workspaceId === null
          ? "cleared"
          : !id(p.workspaceId)
            ? "malformed"
            : !workspaces.has(p.workspaceId)
              ? ws.complete
                ? "missing_workspace"
                : "unverified"
              : !validWorkspace(workspaces.get(p.workspaceId)!)
                ? "invalid_workspace"
                : workspaces.get(p.workspaceId)!.data.status === "archived"
                  ? "archived_workspace"
                  : "valid";
    }
    if (!["missing", "cleared", "valid", "unverified"].includes(selectedStatus))
      issue("stale_workspace_selection", owner);
    accounts.push({
      account: owner,
      workspaces: workspaceRows,
      records: recordRows,
      references: references.sort((a, b) =>
        sort(JSON.stringify(a), JSON.stringify(b)),
      ),
      primaryPreference: primaryStatus,
      primaryTarget:
        primary.data && id(primary.data.workspaceId) && id(primary.data.trackId)
          ? {
              workspace: alias(
                "workspace",
                `${uid}/${primary.data.workspaceId}`,
              ),
              track: alias(
                "track",
                `${uid}/${primary.data.workspaceId}/${primary.data.trackId}`,
              ),
            }
          : null,
      workspaceSelection: selectedStatus,
    });
  }
  return {
    reportVersion: 1,
    source: options.source,
    projectId: options.projectId,
    databaseId: options.databaseId ?? "(default)",
    consistency:
      options.source === "synthetic"
        ? "fixed_fixture"
        : options.readTime
          ? "requested_read_time"
          : "non_atomic_reads",
    readTime: options.readTime ?? null,
    identifiers: options.includeIds ? "private_ids" : "pseudonymized",
    completeness: partial ? "partial" : "enumerated",
    attachmentMetadata: "not_collected",
    attachmentContentsRead: false,
    totals: { documents, pages, references: refs },
    collections,
    accounts,
    issues: issues.sort((a, b) => sort(JSON.stringify(a), JSON.stringify(b))),
    limitations: [
      "Not a migration manifest or approval.",
      "Unlisted orphan subcollections and unknown resource kinds are not discovered. Children of invalid workspaces are skipped.",
      "Nested milestone/task arrays are inspected in memory; narrative fields are never included in this report.",
      "Owner-provided nonproduction classification and effective IAM require independent review.",
    ],
  };
}
