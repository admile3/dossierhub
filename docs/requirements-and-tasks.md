# Requirements & Tasks — Stage 4A foundation, V2-D.2 usability

Open `/requirements` after signing in and select an active academic workspace using the existing switcher. The shared sidebar includes Requirements & Tasks between Calendar and Record Library. Stage 4A intentionally left the shared sidebar unchanged; the route existed only as a direct destination: the central `destinations` array omitted its entry; the migration corrects that single source of navigation. The page follows the [official design standard](design/dossierhub-design-standard.md): compact summaries, expandable academic-area groups, selectable requirement rows, and a right-hand details panel. The module now uses the shared resizable `WorkspaceFrame`/`WorkingPanel`, aligned beside the top of the main workspace. Narrow layouts show the selected working panel instead of stacking details below the directory, and closing returns focus to the originating row (or Add Requirement if it is no longer present).

## Behavior

- Requirements have a title, description, custom academic-area label, explicit fulfillment state (`not_started`, `in_progress`, `fulfilled`), priority (`low`, `normal`, `high`), optional date-only target, global tag IDs, and stable academic-record references. Suggested areas differ for Tenure and PhD Defense; suggestions are not predefined requirements or workflow modules.
- Task status (`not_started`, `in_progress`, `complete`) measures work performed. Progress is completed tasks / total tasks, rounded to a percentage; zero tasks means 0%. Completing or reopening tasks never changes requirement fulfillment. Users explicitly fulfill or reopen requirements.
- Tasks support descriptions (1,000 characters), priority, optional date-only due date, edit, completion/reopening, and confirmed deletion. Each requirement supports at most 100 tasks and 20 record links. These are enforced server-side; task arrays remain comfortably within Firestore's document limit even with multibyte input. Split larger objectives into separate requirements.
- Archiving preserves tasks, links, fulfillment, and revision history. Restore before editing an archived requirement. Archived workspaces may be read through the API but cannot be mutated. Ordinary selection uses the existing active-workspace rules.
- Record linking uses the existing multi-select Record Picker, owner-authorized resolver, and shared Library modal. Picker choices are provisional and reauthorized; only stable IDs are persisted. Category/status come from current authorized record metadata and are never inferred. Unlinking leaves the canonical record and its attachments unchanged.
- Global tags reuse the existing registry and assignment validation. This foundation selects existing tags; create/rename/archive tags in Manage Tags. Archived assignments may be retained, but newly assigning archived tags is rejected by the existing validator.
- Overview shows the existing high-level cards, upcoming open requirement targets (today onward, earliest first), attention items (open high-priority requirements, overdue targets or overdue incomplete tasks), and fulfillment/task totals by academic area. Date comparisons use the browser’s local calendar day. Archived requirements and fulfilled requirements are excluded from deadlines/attention; area fulfillment and task completion remain distinct. Summary rows open the same working panel. These summaries cover loaded active requirements independently of management filters.
- Requirements is the grouped management directory with search/status/priority/area/visibility filters; filter state is retained when switching tabs. Tasks uses the same filters and shared compact task presentation, opening the parent requirement for management. Timeline remains deferred and is not offered as an active tab; target/due dates remain usable in details. No fabricated progress, deadlines, examples, or completed features are presented.

## Retrieval and feedback

Each API page returns at most 25 requirements (26 fetched to detect continuation), ordered by document ID, with a validated stable ID cursor. Load more appends/deduplicates results. Search covers title, description, area, and task titles/descriptions **within loaded requirements**; status/priority/area/archive filters and summary cards also cover loaded data. A prominent notice identifies partial retrieval until every page is loaded. Search/filtering is local to the loaded workspace, not a claim of indexed global search. There is no automatic unbounded collection scan. No workspace data is requested until a selection exists; switching remounts local state and rejects stale responses.

All mutations await server confirmation. Concurrent/stale editors receive HTTP 409 and must reopen the latest revision. A successful write followed by a failed detail read is explicitly reported as saved-but-not-refreshed; the stale details are closed to prevent duplicate/stale edits. Reload restarts the directory at its first page. Editors preserve failed drafts, use the shared draft lifecycle with contextual panels/focused task dialogs and in-app discard confirmation, and block dismissal during saves; native unload and guarded history protect pending changes. Record previews preserve the originating module.

## Data and authorization

```
users/{serverSessionUid}/academicWorkspaces/{workspaceId}/requirements/{requirementId}
  schemaVersion: 1
  id, workspaceId, ownerUid                 # assigned on the server
  title, description, area, status, priority, targetDate
  tags: [globalTagId]
  relatedRecords: [{ type: "academicRecord", id: recordId }]
  tasks: [{ id, title, description, status, priority, dueDate }]
  archived, revision, createdAt, updatedAt
  history/{revision}
    full committed requirement revision, action, actorUid
```

Creation and every mutation atomically write the current state and an immutable full revision. Task IDs are generated server-side, preserved on edits, and retained in earlier history when deleted. History is server-only; a history browser and retention policy are future work. Requirements themselves are archived rather than deleted.

All operations verify the server Firebase session and active account, then validate workspace ID, ownership, identity/schema, and status. Transactions recheck workspace ownership and active status together with each write; updates compare the expected revision before mutation. Referenced records/tags are authorized under the session user's path. Clients cannot specify an owner, arbitrary path, timestamps, revision history, or task identity for a new task. Mutation routes retain existing same-origin, JSON type/size, strict schema, no-store and safe-error conventions. No attachment lifecycle or Storage behavior changes.

## Firebase/deployment prerequisites

No Firebase configuration changes, rules deployment, composite indexes, migrations, new services, or new environment variables are required. The existing deny-all client Firestore rules already protect these new paths; requests use the existing authorized Admin SDK with the application's existing Firestore identity/permissions. Queries use only the automatic document-ID index. Existing Firebase Admin authentication/environment requirements remain unchanged. No Firebase changes have been deployed or requested by this implementation.

Review and approve the normal application release separately. The route becomes available with that application version; this stage does not add shared-sidebar navigation, deploy Production, or alter existing records. Revision history increases storage/write usage (two writes per mutation); no automatic deletion/retention infrastructure is introduced.

## Validation boundaries

Focused server/API and UI tests cover owner isolation, account checks, schema validation, transactional history, stale revisions, task operations, independent fulfillment, archive/restore, pagination, links, filters, editor guards and write/read failure reporting. Existing reference/picker/modal/workspace integration tests remain intact. Browser review uses actual components and synthetic loopback-only API responses, including desktop Light/Comfortable and mobile System-dark/Compact; it cannot prove live Firebase permissions or a Vercel deployment. Full-suite/production-build checks are intentionally outside the default targeted-validation policy.

## V2-D presentation migration

The module reuses `Tabs`, `StatisticCard`, `DirectoryToolbar`, `SearchField`, `ExpandableGroup`, `SelectableRow`, `Badge`, `ProgressIndicator` and the shared opt-in resizable working panel. Requirements supply the content and mutation handlers; shared components have no domain dependencies. New optional props only add a disabled row, group summary icon/content and an in-flight disabled panel close control. See the [V2 foundation](design/dossierhub-v2-visual-foundation.md) for sizing and keyboard/persistence conventions. The page header and workspace selector remain in the main region; panel content scrolls separately from its stable header/archive-edit footer.

All counts and progress derive from loaded persisted requirements: requirement fulfillment is explicit, task progress is separate, record-link count counts references rather than unique records. Summaries suppress stale metrics during loading/errors; the partial-retrieval notice remains. Mutation errors remain visible within the narrow working panel. At V2-D, guarded create/edit dialogs, the provisional record picker, global tags and in-place record preview were retained; V2-D.1 below migrates substantive editors to the panel lifecycle. No schema, rules, indexes or production data changes are required.

## V2-D.1 — complete contextual creation and editing

Add Requirement is in the page header alongside the workspace selector. Creation and substantive field editing use the shared resizable working panel and `usePanelDraft`; focused existing-task editing, record selection and confirmations remain dialogs. New requirement drafts can stage up to 100 complete task inputs, existing global tag IDs and up to 20 record links before any write. Staged tasks/links can be edited or removed. Existing task management, explicit fulfillment, archive/restore, owner-scoped data and immutable history are preserved.

The POST input now optionally accepts **transient** `initialTasks` and a validated 20-character `creationId`; legacy field-only requests remain supported. These are request fields, not stored-schema additions. The server validates all fields/limits and existing tag/record associations, then atomically creates the requirement (with its initial task array) and complete history revision 1 in the existing Firestore transaction. Task IDs are server-generated once outside the retryable callback. No parent, task or relationship writes occur on draft staging. No rules, index, permission or stored-schema changes are required.

The client keeps one random creation ID across failed retries. An identical replay returns the existing revision-1 requirement without extra tasks/history. Reusing that ID with changed data, an archived requirement or a later revision returns 409 and instructs the user to reload/reconcile; it never overwrites existing work or creates a second copy. Existing edit/task mutations retain revision conflict checks. A transaction failure leaves no partial requirement/history; transport failures retain the draft. An acknowledged commit followed by a failed refresh is reported as created/saved but not refreshed, rather than inviting another creation. The existing 128,000-byte HTTP body bound remains: oversized drafts receive an error and remain editable; exceptionally large objectives should be split. In-memory drafts are not crash-durable and are not saved to browser storage.

Academic areas still use the requirement's existing string field. The old native datalist started with Teaching and filtered suggestions around that value. The centered dialog's cancel handler treated native cancellation as an editor-close request, while window-focus workspace refresh could unmount the editor. Ordinary text changes themselves did not call the discard handler. The replacement shared combobox shows all context options on focus, supports keyboard search and explicit `Create "name"`, and consumes Enter/Escape without submitting/closing the panel. Options deduplicate case/whitespace; newly selected names normalize whitespace and remain draft-only until save. Saved custom areas reappear from loaded workspace requirements. This does not create an area collection or claim suggestions from unloaded requirements; load the remaining requirements for complete context. Cross-browser native-datalist behavior from the original reported interaction was not independently reproduced.

## V2-D.2 presentation

The shared `TaskRow` renders title, optional notes, human-readable due date, priority, circular completion and status without remapping saved fields. Both staged initial tasks and later task saves use the same validated task shape and presentation. The working panel uses `ActionMore` for Edit/Delete (the existing attachment disclosure extracted into the shared layer; `AttachmentMore` remains a compatible alias). Native disclosure keyboard/outside/Escape behavior is retained, as are deletion confirmation, revision checks and draft guards.

The shared `.header-actions` group centers workspace and primary controls, removes standalone switcher bottom spacing, and wraps on narrow widths. Requirement tag disclosures now say **Global Tags**. Calendar’s Organization disclosure also includes workspace assignment, so its broader heading and actual institution/venue fields remain unchanged. No stored data, queries, credentials, rules or indexes changed.
