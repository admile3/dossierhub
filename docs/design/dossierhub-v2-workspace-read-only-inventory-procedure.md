# Workspace inventory — read-only operator procedure

Draft, November 10, 2026. Companion to the [Phase 1 assessment](dossierhub-v2-workspace-inventory-conflict-assessment.md). **Not executed against Firebase.** No migration, credential, rule, index or configuration change is included. The subsequently prepared [Phase 1B utility](dossierhub-v2-workspace-inventory-tooling.md) is an alternative to this manual procedure; neither has been executed against live Firebase. This is a browser-only procedure, not authorization to access Production.

## 1. Authorization and permissions gate

Before running, record the owner-approved **project ID, database ID, environment classification and target account UID(s)**. An available credential, Vercel Preview URL or `--environment` label is not proof of nonproduction isolation. Current hosted code pins the DossierHub Firebase project to `dossierhub-6a2e3`; Production also uses that project. Treat that backend as shared/Production unless the owner establishes otherwise. **Do not inspect it under this task without separate Production-read authorization.** Do not change project guards or create a new backend as a workaround.

Use an existing approved read-only principal with `roles/datastore.viewer` at the narrowest supported database/project scope. The relevant operations need document get/list/query permissions, not write/delete permissions. Do not grant Owner, Editor, Datastore User or Firebase Admin. Verify the principal has no inherited write-capable role; adding Viewer to an existing administrator does not make that identity read-only. If no suitable principal exists, obtain separate access approval rather than changing IAM under this procedure. This IAM role does not itself isolate a UID subtree; the operator must keep every request beneath the approved `users/{uid}` and may need a separate principal/access arrangement approved by the administrator. No Storage/object-read or Firebase Auth user-list permission is needed if the owner supplies the UID. Do not request application service-account private keys in chat.

Use Firebase Console's **read-only Data view**, or the official Firestore REST reference's **Try it** panels for [runQuery](https://cloud.google.com/firestore/docs/reference/rest/v1/projects.databases.documents/runQuery) and [batchGet](https://cloud.google.com/firestore/docs/reference/rest/v1/projects.databases.documents/batchGet). Both are read operations even though their HTTP method is POST. Never use `commit`, `batchWrite`, create, update, delete, import/export or index-management panels. Read-only IAM is the backstop against accidental writes; do not modify roles during this procedure.

Do not launch the application to collect inventory: login can synchronize profile metadata, workspace GET can repair selection, and archive/create paths mutate data. Do not reuse `listAcademicWorkspaces()` or its HTTP endpoint as a supposedly read-only inventory source.

## 2. Bounded queries and consistent evidence

In the runQuery panel set `parent` to `projects/PROJECT/databases/DATABASE/documents/users/UID`, replacing placeholders only with approved values. Use this request for workspaces:

```json
{
  "structuredQuery": {
    "select": {
      "fields": [
        { "fieldPath": "id" },
        { "fieldPath": "ownerUid" },
        { "fieldPath": "schemaVersion" },
        { "fieldPath": "name" },
        { "fieldPath": "type" },
        { "fieldPath": "status" },
        { "fieldPath": "createdAt" },
        { "fieldPath": "updatedAt" }
      ]
    },
    "from": [{ "collectionId": "academicWorkspaces" }],
    "orderBy": [
      { "field": { "fieldPath": "__name__" }, "direction": "ASCENDING" }
    ],
    "limit": 25
  }
}
```

Copy only the minimum report fields, not raw API responses. A returned `document.name` supplies the canonical document path even if its stored `id` field is malformed. Preserve the response's `readTime`. For the next page add this property **inside `structuredQuery`**, replacing the reference with the last returned document path:

```json
{
  "startAt": {
    "values": [
      {
        "referenceValue": "projects/PROJECT/databases/DATABASE/documents/users/UID/academicWorkspaces/LAST_ID"
      }
    ],
    "before": false
  }
}
```

Repeat until a page contains fewer than 25 documents; an exactly full final page requires another query. Never call the first page a complete inventory. Record each collection's page count and final completion status. Use the same document-ID ordering and exclusive continuation for other collections below.

For consistent cross-collection checks, put the initial response's `readTime` at the **top level** of subsequent runQuery and batchGet requests. Use a valid supported recent timestamp; finish within the service's permitted read-time window. If unavailable/expired, restart with a new timestamp or label the inventory non-atomic and revalidate changed references. Do not enable point-in-time recovery or change configuration to complete this procedure. Record failed pages, permission failures, malformed responses and interrupted runs as **partial**, not zero or missing data.

In Console Data view instead, open only the listed paths, paginate all documents and record page boundaries. If the UI cannot prove complete enumeration or a consistent snapshot, label that limitation and use the read-only query panel; never compensate with an unrestricted database export.

## 3. Collections, projections and checks

All parent paths below are below the same approved `users/UID`. In each runQuery change `parent`, `collectionId` and projected fields as listed. No `allDescendants` or account-wide collection-group scan is needed.

| Parent / collection               | Minimum fields to inspect                                                                                                                      | Checks and report output                                                                                                                                                                                                                                                   |
| --------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Account / `academicWorkspaces`    | Fields in the example                                                                                                                          | Path/stored ID and owner consistency; supported schema; name/type; active/archived; creation/update times. Names are needed only in the private owner report.                                                                                                              |
| Account / `preferences`           | `workspaceId`, `trackId`, `updatedAt`                                                                                                          | Inspect only document IDs `academicWorkspace` and `academicTrack`, preferably through batchGet. Do not repair them. Distinguish absent, explicitly cleared, malformed, valid, missing-target, archived-target and owner/path mismatch.                                     |
| Each workspace / `academicTracks` | `id`, `ownerUid`, `workspaceId`, `schemaVersion`, `name`, `status`, `archived`, `template`, `revision`, `createdAt`, `updatedAt`, `milestones` | Count all nonarchived active **and paused** tracks. Record their IDs, archived IDs and revisions. Embedded milestones carry record/requirement/task reference IDs; validate parent identity and extract IDs only.                                                          |
| Each workspace / `requirements`   | `id`, `ownerUid`, `workspaceId`, `schemaVersion`, `archived`, `revision`, `relatedRecords`, `tasks`                                            | Record evidence IDs and embedded task IDs. Retain archive state when validating retained historical links; do not equate archived with missing.                                                                                                                            |
| Account / `academicRecords`       | `id`, `ownerUid`, `schemaVersion`, `status`, `createdAt`, `updatedAt`, `workspaceIds`, `workspaceId`, `workspaceAssociationRevision`           | Existing code has no association fields; inspect for any externally introduced values without trusting them as an approved schema. Record no-formal-association and candidate-reference associations separately. Do not copy titles, descriptions or collaborator details. |
| Account / `calendarEvents`        | `id`, `ownerUid`, `schemaVersion`, `workspaceId`, `relatedRecords`, `createdAt`, `updatedAt`                                                   | Assigned/unassigned, archived/missing workspace targets, canonical record references. No event description/location/time details are needed for this inventory.                                                                                                            |
| Each owned record / `attachments` | `id`, `recordId`, `ownerUid`, `schemaVersion`, `state`, `createdAt`, `updatedAt`                                                               | Paginate metadata only, validate parent path/IDs and aggregate states. Do not read object bytes, signed URLs, filenames, upload grants, private object paths or lifecycle journals. If costly, mark attachment enumeration deferred rather than claim zero.                |
| Each track / `history`            | `revision`, `action`, `schemaVersion`                                                                                                          | Optional history existence/revision completeness check, scoped to that track. Do not export milestone snapshots or decision notes. Missing schemaVersion in a legacy snapshot is an observation, not permission to rewrite it.                                             |

Firestore field masks cannot select only specific properties of every object in an embedded milestone/task array. Reading `milestones`/`tasks` can therefore display descriptions or decision notes in the private API response. Do not download, paste, screenshot or persist that raw response. Extract only IDs, completion/archive flags and typed reference IDs needed for the conflict report; stop if the approved access scope does not permit inspecting those documents. No attachment contents are needed.

For target verification use batchGet with **explicit approved-owner paths** and a field mask, for example:

```json
{
  "documents": [
    "projects/PROJECT/databases/DATABASE/documents/users/UID/academicWorkspaces/WORKSPACE_ID/academicTracks/TRACK_ID"
  ],
  "mask": {
    "fieldPaths": [
      "id",
      "ownerUid",
      "workspaceId",
      "schemaVersion",
      "archived",
      "status",
      "revision"
    ]
  }
}
```

Add the same approved `readTime` if using snapshot consistency. Use separate masks appropriate to records/requirements; task existence is checked within the authorized parent requirement's `tasks` array. A foreign UID or mismatched reference must be flagged without fetching another account. A successful explicit `missing` result differs from a failed/forbidden request. Preserve raw IDs in the private manifest; redact owner/workspace names and IDs from any public report.

## 4. Conflict classification

- `TRACK_CARDINALITY_CONFLICT`: more than one nonarchived track in a workspace, including paused tracks. Include IDs/states/revisions; never select or archive one.
- `NO_TRACK_DOCUMENTS`: complete track enumeration is empty. Distinguish `ARCHIVED_TRACKS_ONLY`, where the current-track count is zero but history exists. Zero current tracks is approved, not a violation.
- `STALE_PRIMARY`: malformed, missing, foreign or archived target. The old account primary is not authority to assign the new workspace track.
- `INVALID_OWNERSHIP_OR_SCHEMA`: path/owner/workspace/schema mismatch. Quarantine in the report only; never mutate or fetch foreign data.
- `REFERENCE_UNAVAILABLE`: a validated same-owner target is absent. Mark unsupported version, archive state, incomplete reads and concurrent changes separately.
- `NO_FORMAL_RECORD_ASSOCIATION`: no valid approved stored membership. A link from workspace W makes W a **candidate** for reviewed association, not an automatic assignment.
- `SHARED_RECORD_CANDIDATE`: the same canonical ID is referenced by multiple validated workspaces. Under the newly approved architecture this is supported usage, **not a duplication conflict**.
- `UNASSIGNED_EVENT` / `STALE_EVENT_WORKSPACE`: report without inferring context from linked records or timestamps.

Validate requirement/task refs from a track against that track's workspace. Validate each task ID against its specified parent requirement, not another requirement containing a coincidentally equal ID. Include source path + milestone/task/reference IDs in the private report, not narrative content. Workspace association candidates can come from requirement evidence, milestone evidence and a native event with a valid explicit workspace; tags, titles and primary preference are not association evidence.

## 5. Report format and completion gate

Use the following **unpopulated template**, not fabricated sample data. Empty arrays here do not mean the database is empty; counts remain null until successfully enumerated.

```json
{
  "reportVersion": 1,
  "evidence": "not_collected",
  "projectId": null,
  "databaseId": null,
  "environmentClassification": null,
  "ownerUid": null,
  "readTime": null,
  "completeness": "not_collected",
  "collections": [],
  "workspaces": [],
  "legacyPreferences": null,
  "records": [],
  "events": [],
  "conflicts": [],
  "totals": null,
  "limitations": ["No live Firebase inventory has been executed."]
}
```

For each completed workspace row record `id`, private `name`, `ownerMatchesPath`, `type`, `status`, `createdAt`, `updatedAt`, `trackIds`, `nonarchivedTrackIds`, `pausedTrackIds`, `archivedTrackIds`, requirements/task-reference findings and per-collection completeness. Record rows need `recordId`, ownership/schema/status, observed formal membership, validated candidate workspace IDs, attachment-metadata completeness and reference findings. Each conflict needs its classification, source/target IDs, evidence/readTime, severity and `resolution: owner_review_required`.

Do not publish the private UID/ID manifest to GitHub. The repository assessment should contain redacted aggregate results and limitations only. Before review, reconcile totals with enumerated pages; flag missing collections versus denied reads; recheck changed revisions if not using a fixed readTime. The output is evidence for review, **not** an executable migration manifest or consent to archive/assign data.
