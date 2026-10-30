# V2-J.2d: Dashboard data, interaction and refinement feasibility

**Baseline:** `8f18167310433cec2e591707fe0367b15bea0cbe`, `feature/supporting-documents`. Documentation only; no queries against live Firebase, index deployment or application changes.

**Image authority:** follow the user's explicit clarification, which supersedes the reversed numbering in the pasted instructions: **first image (no chart) = current Preview; second image (progress ring) = approved mockup**. The current Dashboard is not visually approved. Mockup figures/content remain illustrative; its ring is not authority to fabricate track progress. Preserve the [V2 standard](dossierhub-design-standard.md), [Dashboard assessment](dossierhub-v2-dashboard-assessment.md) and [future track/verification boundary](../architecture/academic-tracks-and-verification.md).

## Executive recommendation

V2-J.2e should combine: exact recent-record index/query plus shared Library modal rows; canonical task deep links with guarded task-editor opening; distinct due-date/status/priority columns and date-derived urgency; balanced widget proportions and a substantial but unquantified Track Builder planned state. Keep account-wide Total/Active counts. Upcoming native events is a feasible **optional** third KPI once its definition and two bounded range aggregates/indexes are approved. **Do not force a fourth Open Tasks KPI:** embedded tasks have no efficient authoritative aggregate in the current model.

Classification below: **A — Ready to implement** using current data/authorization; **B — Requires limited infrastructure/planning** (new method/index or small navigation enhancement, not a new service); **C — Deferred** because efficient completeness needs materially broader data/product work.

## 1. Open Tasks KPI — C for an efficient account-wide total

[Requirements repository](../../src/lib/data/requirements.ts) stores requirements at `users/{uid}/academicWorkspaces/{workspaceId}/requirements/{requirementId}`. Tasks are an embedded `tasks` array, at most 100 per requirement; **not task documents or a subcollection**. The [schema](../../src/schemas/requirement.ts) supplies `not_started`, `in_progress`, `complete`, title/description, priority and optional date-only `dueDate`. There is no task archive/status-cancellation field: task delete removes an array entry. Requirements have independent `archived` and explicit fulfillment status; a fulfilled requirement does not automatically complete its tasks.

Recommended definition if a total is eventually approved: count tasks whose status is not `complete`, in nonarchived requirements belonging to active owned workspaces. Explicitly approve whether archived workspaces are excluded; do not silently change retained requirement/task data. Existing Dashboard preview excludes archived requirements and complete tasks from **one selected-workspace page**, not all workspaces.

Firestore `count()` counts documents, not matching elements inside arrays. It cannot sum task statuses or join each requirement to its workspace's status. A collection-group count of requirements is not an Open Tasks count. No numeric open-task summary field exists for `sum()`, and no existing endpoint returns a complete task total. [listRequirements](../../src/lib/data/requirements.ts) returns 25 requirements in ID order with continuation, not task count or due-date order.

An exact read-time calculation without schema changes would need authorized traversal of every relevant workspace/requirement, inspect each array and sum matches. Cost scales with the entire account's requirements plus workspace discovery; large embedded arrays also increase transfer/deserialization. A scoped collection-group read with `ownerUid`/archive predicates would still read requirement documents, need scope/index review and validate parent-workspace policy. It cannot replace ownership checks with an arbitrary client UID. A cap makes work bounded but makes the answer unavailable when exceeded, not an authoritative partial total; cross-page concurrent mutations are not an atomic snapshot.

**Smallest reliable action now:** omit this KPI and keep the honest loaded-subset task widget. Do not introduce counters, task documents, collection-group scans or background materialization solely to fill a fourth card. If later indispensable, separately assess transactional per-requirement/per-workspace aggregates, all task mutation/archive/restore paths, backfill and drift recovery. That is architecture/schema work, not an index-only fix. No new index is required for keeping the current preview; an efficient account total has no single query/index solution under the current storage model.

## 2. Upcoming Events KPI — B, feasible for native events with a precise definition

[Calendar events](../../src/lib/data/calendar-events.ts) are independent documents at `users/{uid}/calendarEvents/{eventId}`. [Event input/temporal logic](../../src/schemas/calendar-event.ts) stores date-only `startDate`/`endDate`, `allDay`, optional timed start/end/timezone, normalized ISO UTC strings `startsAt`/`endsAt` for timed events (null for all-day), plus `calendarDays`. Optional `workspaceId` is an owned association, not the event's ownership boundary. Recurrence is not implemented. There is no cancellation/status/archive field: deletion removes the document. Each multi-day native event should count once, not once per date or overlapping month query.

Existing `listNativeCalendarEvents` performs bounded month-membership queries and merges/deduplicates results, with pagination and workspace/tag post-filtering. The [record-calendar projection](../../src/lib/data/calendar.ts) is a separate source of record dates, not native event documents. Summing loaded Calendar entries or month pages is not an authoritative event total.

**Recommended definition for approval:** “Native events starting in the next 30 calendar days, including today.” For a validated viewer IANA timezone, capture one `now`, derive local today and the midnight boundary at today + 30 calendar days. Timed events count if `now <= startsAt < endBoundary`; all-day events count if `today <= startDate < todayPlus30`. Include all owned native events regardless of selected workspace (including unassigned/retained archived-workspace associations); do not imply workspace-scoped counts. Exclude already-started timed/ongoing events and record-derived dates. Explain that all-day events starting today are included. This is a chosen starting-event definition, not a count of every event overlapping the next 30 days.

Small new server method: reuse revocation-aware session/active-profile checks and the server-derived owner collection; run two parallel aggregates with the same captured boundaries:

- `allDay == false`, `startsAt >= nowISO`, `startsAt < endISO`, `count()`.
- `allDay == true`, `startDate >= todayKey`, `startDate < endDateKey`, `count()`.

Sum only if both succeed; failure is unavailable, not zero or one successful partial sum. UTC ISO range comparison requires the canonical format written by `eventTemporal`; no client-supplied UID/path is accepted. Capture an explicit validated viewer timezone because the current profile does not establish a universal Dashboard timezone preference; a browser-derived zone passed to a validated existing/new read contract, or a documented fixed account timezone, requires implementation planning. Do not accidentally calculate “today” in the Vercel server's default timezone. Use calendar-day arithmetic for the boundary, not 30 × 24 hours across DST.

Expected composites for these equality/range aggregates: COLLECTION `calendarEvents`, `allDay ASC + startsAt ASC`; and `allDay ASC + startDate ASC` (Firestore appends document-name ordering). Neither is currently declared. Confirm the final query/index plan and live readiness before activation; this assessment does not create definitions or deploy anything. No new fields/counters are needed. Two aggregate queries read index entries rather than downloading events; billing/latency scale with matching index work, not a fixed O(1) promise, and parallel aggregates are not an atomic snapshot. No tag/reference resolution or Storage access is required.

A simpler single `startDate` range count is authoritative **only** for a different label/definition—recorded start dates, including timed events already started today and event-local timezone differences. Do not silently substitute that definition for upcoming-from-now. If the proper definition/index/zone handling is not approved, omit the KPI. A read-only “Open Calendar” link remains accurate; don't show a subset number as a total.

## 3. Recent active records — B, exact query/index and safe rollout

Reuse authorization and serialization from [academic records](../../src/lib/data/academic-records.ts). Proposed new server-only method (still unimplemented):

```ts
// collection is derived only from the verified active owner:
// users/{uid}/academicRecords
collection
  .where("status", "==", "active")
  .orderBy("updatedAt", "desc")
  .orderBy(FieldPath.documentId(), "desc")
  .limit(5);
```

This is collection scope, **not** collection-group querying. Owner path plus existing metadata checks enforce isolation; do not add an HTTP UID parameter. Only active records are eligible. Equal timestamps have deterministic descending document-ID ties. No cursor, page size parameter, extra lookahead or continuation is needed for the five-row preview. It is not a total. `updatedAt` tracks parent record edits/status changes, not all attachment/registry activity. Records missing that field are excluded by ordering; no fabricated date or unapproved backfill.

The matching declaration can be added to the existing `indexes` array in [Firestore index configuration](../../firebase/firestore.indexes.json), **only after approval**, preserving every existing entry:

```json
{
  "collectionGroup": "academicRecords",
  "queryScope": "COLLECTION",
  "fields": [
    { "fieldPath": "status", "order": "ASCENDING" },
    { "fieldPath": "updatedAt", "order": "DESCENDING" },
    { "fieldPath": "__name__", "order": "DESCENDING" }
  ]
}
```

Despite the configuration key `collectionGroup`, `queryScope: COLLECTION` is essential. The final `__name__ DESC` matches the explicit query; Console may append it automatically. Repository configuration has no `updatedAt` index. Its existing status/accomplishment-date/title indexes cannot produce globally newest edits. Removing the active predicate and filtering five retrieved documents can miss the latest eligible five; increasing the limit until five are found can become unbounded. Do not trade correctness for reuse. Mixed-direction ID ordering is unnecessary here.

Safest sequence: approve exact definition → prepare a scoped configuration PR/commit without deployment → authorized operator checks existing live equivalents and creates only the missing index → wait for Enabled → implement/activate the fixed-limit method and independently sourced Dashboard widget with recoverable unavailable/empty states → verify ordering, archive exclusion and cross-account access with isolated data. If deployment/implementation ordering differs, a missing index must remain a distinct unavailable state rather than an empty list or fallback sort. No live index status is established here.

Reuse [Library preview-only host](../../src/features/library/library.tsx) for opening the five canonical rows, including existing record URL history, authorized detail reads, dirty/in-flight guards and focus restoration; do not implement another editor or panel. The current paused widget only links to Library.

## 4. Task opening — B, small navigation enhancement, no duplicate editor

The [Dashboard task widget](../../src/features/dashboard/tasks.tsx) already retains `requirementId` and `task.id`, but its task entries are static list items; only Manage tasks navigates to `/requirements`. This is a confirmed interaction gap, distinct from missing data.

The [Requirements page](<../../src/app/(workspace)/requirements/page.tsx>) currently accepts no task target. [Requirements UI](../../src/features/requirements/requirements.tsx) derives scope from selected workspace, loads pages, and keeps selected requirement/editor in local state; it does not parse task URL parameters. `directoryTask(requirementId, taskId, "edit")` already reads/opens the requirement, locates the actual embedded task and opens `RequirementEditor` in task mode with existing revision/save/Back/dirty guards. The [single-requirement API](../../src/app/api/academic-workspaces/[workspaceId]/requirements/[requirementId]/route.ts) provides an authorized direct read, independent of whether the parent is in the first page. Reuse it and the existing editor.

Proposed navigation contract for approval: real anchor `/requirements?workspace=<id>&requirement=<id>&task=<id>`; validate IDs strictly and require a complete/consistent target. The workspace parameter is an identifier to authorize, never an ownership grant. Typical Dashboard navigation already has that workspace selected. If a bookmarked target differs from current selection, do **not** silently change persisted global context: show a guarded Switch workspace action using existing `context.select`, then resolve the target. A foreign/missing/archived workspace must not bypass server checks or become an active writable context.

Read the parent through the authorized endpoint, locate the task in its current stored array, select parent and reuse canonical task-edit opening. Missing/deleted tasks show a recoverable unavailable state, not a blank new-task form. Retain existing read-only/archive protections and optimistic revision conflict handling. Don't needlessly page through all requirements to locate one ID. Opening is read-only until the user explicitly saves; no auto-complete checkbox operation from Dashboard in this stage.

Use one target/history owner integrated with existing editor guards: initial URL/refresh and Back/Forward must restore the intended task; close/back should return to parent requirement/clear target parameters predictably; different targets while dirty must preserve the pending intent through Keep/Discard/Save & Exit. Do not install a competing history listener or reuse Library's record-specific URL codec. Test direct links, modified clicks, stale task IDs, off-page parents, workspace mismatch, errors, dirty state and focus/scroll restoration. Task links need native Enter activation and named affordances; the Dashboard must not host a second task editor.

## 5. Due dates and urgency — A, presentation derived from existing dates

Tasks already have a validated `YYYY-MM-DD` or empty `dueDate`, separate `status` and manual `priority`. Propose a compact row with **title + parent context | due date | status | priority | chevron**, giving the date its own aligned scan column. Link the title/row to the canonical target; avoid nested buttons/links or presenting a checkbox that cannot save. On mobile put due date and textual badges on a wrapping metadata line below the title; do not push dates beneath long descriptions or collapse columns to letters.

Suggested rules for approval, only for open tasks: `dueDate < today` → **Overdue** (restrained danger); today or through today + 7 calendar days inclusive → **Due today / Due soon** (amber warning); later → neutral; empty → **No due date**, subdued. Completed tasks should not receive overdue urgency. Priority remains the stored Low/Normal/High label and must not be overwritten or confused with urgency. Do not infer “nearly complete” from deadlines.

Use existing [localToday/date-only helpers](../../src/features/calendar/dates.ts) and [readableDate](../../src/features/library/record-detail.tsx). Derive today in the user's browser timezone (client context is America/New_York here), not the server default or a hard-coded assessment date. Compare validated date keys or calendar-day ordinals; never parse date-only strings as UTC instants and display them in a western timezone. Calculate day offsets using calendar helpers, avoiding DST-sensitive local millisecond division. Refresh classifications on local date rollover/focus without a new backend field/service. Keep text/icons in addition to color, with Light/Dark contrast and unchanged touch targets.

The current widget's five rows remain **a loaded subset**, sorted by due date across up to 25 requirements in the selected workspace. Improve coverage copy's placement/length, not its honesty. A real globally earliest-five task query is a separate problem because tasks are embedded; do not imply completeness through a polished heading.

## 6. Visual correction map (current first image → approved second image)

- **KPI row:** make compact proportional cards with readable icon/value/label hierarchy; support 2–4 via responsive reflow, but initially only two authoritative record counts and optionally an approved event count. No empty fourth-card shell or placeholder task number.
- **Middle row:** current Track planned-state card is much shorter than Quick Access, leaving a large gap. Use intentional matched row/card proportions and a more substantial neutral planned-state illustration/copy area; no fake progress ring, percentage or manage-plan control. Preserve an extensible content slot for future real track data.
- **Quick Access:** use compact aligned icon/title/short supporting copy/chevron tiles; remove redundant per-tile “Open” text where the entire accessible tile already navigates. Keep the four real destinations and existing sidebar unchanged; do not copy mockup-only shell/profile controls.
- **Lower row:** real five-row recent-record preview and task due-date columns restore useful content/density. Keep aligned headers/secondary View All Records/Manage tasks actions and deliberate row dividers. Don't stretch the currently unavailable recent panel with decorative empty space or hide an unavailable/error state.
- **Typography/surfaces:** retain the shared V2 card header, serif display headings, interface text, restrained blue/slate surfaces and modest gutters. The mockup has a stronger readable metadata hierarchy than the current screenshot; refine shared-token sizing/spacing before adding new fonts/colors. Moderate matching row heights without clipping long titles; Compact changes gaps/padding, not interactive target sizes.

## 7. V2-J.2e scope and approval gates

| Feature                                                                                                 | Classification | Recommended next action                                                                                                                                                                                             |
| ------------------------------------------------------------------------------------------------------- | -------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Total/Active record KPIs                                                                                | A              | Preserve existing authorized aggregates/null handling; refine card proportions only.                                                                                                                                |
| Task due-date columns, urgency, Quick Access and balanced planned-state cards                           | A              | Implement existing-data presentation after approving urgency threshold and revised composition.                                                                                                                     |
| Canonical task opening                                                                                  | B              | Approve small workspace/requirement/task URL contract and workspace-mismatch policy; reuse authorized parent read and editor/guards. No task schema or duplicate editor.                                            |
| Recent active records                                                                                   | B              | Approve the exact collection index and operator deployment/readiness gate, then bounded helper/widget/shared record modal integration. No alternative sort or client scan.                                          |
| Upcoming native events                                                                                  | B, optional    | Approve starting-event/time-window/timezone definition, independent aggregate method/read contract and two exact query/index prerequisites. Omit if not approved rather than delaying core visual/interaction work. |
| Efficient account-wide Open Tasks total                                                                 | C              | Omit; no array-element aggregate. Revisit only with a separately justified bounded-read/counter/storage proposal.                                                                                                   |
| Track Builder/progress, institutional verification, milestone tabs, recurrence, near-completion ranking | C              | Preserve planned architecture and defer; no fabricated values, schemas or automatic workflow changes.                                                                                                               |

**Smallest coherent V2-J.2e:** visual/due-date polish plus canonical task links, and recent-record data/modal integration once the one required index is enabled. The event KPI can follow within the same stage only after explicit definition/index approval; a four-card composition is a data-driven maximum, not a release requirement. Preserve the selected-workspace task-subset caveat. No account-wide task scan, new task persistence model or broad backend redesign.

Required approvals: exact recent index preparation/deployment by an authorized operator; the new bounded record helper; task URL/history and workspace-switch policy; due-soon threshold; optional event definition/zone/read contract and its indexes. No Firebase/index/security-rule modification is authorized by this assessment. Repository definitions are evidence of intended indexes, not live readiness.

For implementation, focus tests on recent order/tie/archive exclusion/ownership/missing index; native-event timed/all-day boundaries, DST, multi-day one-count/deletion and aggregate failures if approved; task direct navigation/authorization/history/guards; local-date urgency; narrow row layouts, Light/Dark and both densities at 1920/1280/768/375px. This documentation-only stage performs formatting/link/whitespace checks, not application tests/builds or live data verification.

## V2-J.2e implementation status

The refined Dashboard now has three KPIs, real five-record previews, canonical record modals, task links, date/urgency columns, compact Quick Access and a balanced neutral Track Builder illustration. Open Tasks remains a bounded selected-workspace preview, not a KPI; track percentages, milestone tabs and recurrence remain deferred. Total/Active keep their existing account-wide aggregates. `readRecentAcademicRecords` filters active records before `updatedAt DESC, __name__ DESC, limit(5)` and reuses owner authorization/serialization; streamed loading, empty and unavailable states are distinct.

`GET /api/calendar/summary?timeZone=<IANA zone>` is a strict authenticated no-store read. The browser supplies its validated timezone; the server captures one current instant. Timed native events count starts in `[now, midnight(today+30 days))`; all-day starts count `[today, today+30 days)`. Both are account-wide, independent of selected workspace; overlapping multi-day events count once as documents, already-started timed events/record projections are excluded. No recurrence/cancel/archive state is invented. In addition to the owner-derived path, both aggregates filter `ownerUid == uid` to exclude inconsistent foreign metadata. Both must succeed before returning a total; missing indexes yield null/unavailable. No data logging, Storage reads or event-page traversal is involved.

The repository now prepares these **COLLECTION** composite indexes (not deployed):

| Collection        | Fields in order                                 |
| ----------------- | ----------------------------------------------- |
| `academicRecords` | `status ASC`, `updatedAt DESC`, `__name__ DESC` |
| `calendarEvents`  | `ownerUid ASC`, `allDay ASC`, `startsAt ASC`    |
| `calendarEvents`  | `ownerUid ASC`, `allDay ASC`, `startDate ASC`   |

The two event indexes include the additional ownership equality; this is the final query definition, superseding the shorter feasibility examples above. After separate deployment approval, an authorized operator should inspect Firebase Console → project → Firestore → Indexes for equivalents, create only missing definitions in Collection scope (verify automatically appended document-name direction), and wait for Enabled before live Preview data validation. Live readiness is not verified here. No index deployment, rule change, data backfill or infrastructure modification occurred. Existing collection indexes/field overrides remain intact.

Dashboard tasks link to `/requirements?workspace=<id>&requirement=<id>&task=<id>`. IDs/duplicates/partial targets are validated before target lookup. A different workspace requires explicit selection through the existing authorized context action. Requirements directly reads the owned parent even off-page and reuses its task editor, read-only archive behavior and revision checks. Missing/deleted targets remain unavailable. The existing shared history guard owns task-target history; editor drafts delegate history via `externalHistory`, preserve pending navigation through Keep/Discard/Save & Exit, and bypass only nested record-preview history changes. Closing the linked editor clears target parameters and returns to the parent context. No second task editor or persistence model was added.

Due dates use browser-local today, date-only calendar arithmetic and actual due fields: past is Overdue, today is Due today, through seven calendar days ahead is Due soon, later is neutral, and missing dates remain No due date. Priority stays independent. Classification refreshes on local midnight/focus; no urgency fields are stored. The future multiple-track/primary-track/weighted-milestone/completion-versus-verification contract remains unchanged.

## V2-J.2f delivery status

The three index definitions above are now owner-authorized for activation, but activation was blocked by unavailable usable cloud credentials. No live index state or successful live query is claimed. The [Dashboard activation checklist](../dashboard.md#v2-j2f-polish-and-activation-status) records the browser-only, three-index procedure and required independent read-only widget verification. The query contracts, schema and authorization are unchanged; failures now retain a safe prerequisite/permission/retrieval classification. Dashboard polish adds concise fixed-column due dates, responsive row alignment and existing primary-button styling for section navigation.
