# Calendar — Stage 3J-C

## Two source-owned models

The authenticated `/calendar` module combines native **Calendar appointments** with **Record Library dates**. It is account-wide by default and independent of the selected academic workspace. The compact monthly grid, Day Details and Event Details follow the [official design standard](design/dossierhub-design-standard.md). There is no persistent below-the-fold agenda.

- **Native events** live at `users/{uid}/calendarEvents/{eventId}` and own their scheduling fields. Calendar supports create, view, edit and confirmed permanent deletion. Deleting an event removes only that event, never its referenced records, tags, workspace or evidence.
- **Derived academic dates** remain projections of required `accomplishmentDate` and optional `startDate`/`endDate` on canonical records. They are never copied into the native collection. Source editing uses the approved Library modal; Refresh updates the projection. Three date fields may contribute three distinct entries on the same day; record start/end dates do not become an invented daily range.

`CalendarEntry` retains the source module, stable source ID, date-field identity, date, title, category/status and typed record reference. Its identity remains `recordLibrary:<recordId>:<dateField>`. Native occurrences use `calendar:<eventId>:<day>` only for display; multi-day events still have **one** stored document. Future implemented sources can add narrowly typed projections with their own authorization, range/retrieval and completeness contracts. No speculative adapter registry exists.

## Native event contract and CRUD

The strict schema in `src/schemas/calendar-event.ts` accepts title (required, at most 300 characters), start date, optional end date, all-day state, start/end wall-clock times and IANA timezone for timed events, description (10,000), location (300), optional workspace ID, up to 30 distinct registry tag IDs and up to 20 distinct typed `academicRecord` references. Recurrence, attendance, completion and participation hours are not fields.

The server creates the immutable 20-character ID and derives `ownerUid`, `schemaVersion: 1`, created/updated timestamps, UTC instants for timed events, and `calendarDays` for query membership. Clients cannot submit those derived fields or arbitrary paths. User-edited all-day end dates are inclusive; a span can cover at most **366 calendar days**. `calendarDays` is a bounded, server-maintained native-event index field, not a separate event database or a duplicate of dates owned by another module.

`GET/POST /api/calendar/events` and `GET/PUT/DELETE /api/calendar/events/{eventId}` use the existing server-only Firebase Admin, verified session, active-profile and owner-specific path conventions. Responses are no-store. Every mutation reauthorizes, strictly validates input and reuses same-origin protection; DELETE also checks origin. Transactions verify the existing event's ownership and the selected associations before writing. Failed saves preserve the editor and show errors/toasts; successful writes immediately update loaded native entries and open the saved event. A lost network response is ambiguous: check Calendar before manually repeating creation. There is no automatic mutation retry or idempotent-create guarantee in this stage.

## Associations: workspace, # classification and @ references

Workspace defaults to **Account-wide / no workspace**. The editor reuses the existing workspace context and explicit Load more choices. New workspace assignments must resolve to an active workspace owned by the account; an already assigned archived workspace can be retained or removed. Changing workspace selection elsewhere does not move events. Linking a record never assigns it to the event's workspace.

`# Global tags` reuses `TagPicker`, the account-wide registry, stable IDs, normalization and authorization. Search names without typing a leading `#`; display notation does not change stored names. Explicit **Create “#Name”** uses the existing registry API and selects the result. Case-insensitive collisions use existing server validation. Creation is a separate persistent operation: canceling the event never removes the global tag. There is no Calendar-specific registry or implicit creation. Archived assignments can be retained/removed but not newly assigned, matching the Library policy. Native event details resolve current names, so tag rename does not break identity.

**Link a Record** reuses the authorized, bounded `ReferencePicker` with documents disabled. Multiple selections persist `{ type: "academicRecord", id }`, never titles. It is a picker, not rich text. Mutation transactions validate each referenced record under the same owner, allowing active and archived records. Event Details uses the existing authorized resolver for current titles/status. Unavailable references remain identifiable and removable, without disclosing another account's title. Opening an available reference uses the approved Library modal. Renaming a record leaves the stable relationship intact. There are no backlinks, generic relationship database or other reference types in this stage.

## Date/time semantics

Record dates and native all-day dates remain `YYYY-MM-DD` calendar days. UTC is used only for calendar arithmetic/formatting; these values are never converted through the viewer's timezone. Month grids are Sunday-first and support four, five or six weeks, including adjacent days. Today comes from the browser's local date after hydration and is refreshed on window focus.

Timed events require explicit IANA zone, start time and end time. The browser offers its zone as an editable visible default. The server resolves wall-clock input into UTC `startsAt`/`endsAt`, validates chronology and rejects nonexistent DST clock times. Repeated DST clock times use the **first occurrence**, documented here; DST-gap validation remains inline; choosing the second occurrence is not supported yet. Overnight events need the following end date. A timed end exactly at midnight is exclusive of that final day. Native events appear on dates in their **stored event timezone**, with that zone shown in details and timed labels; there is no viewer-zone calendar conversion or invented completed duration.

## Interaction, history and modal context

Clicking any date opens Day Details immediately from loaded data, including empty dates. Desktop cells show up to two entries; `+N more` opens that day's full loaded list with correct hidden count. Mobile uses the condensed grid/counts and the same readable modal. The former persistent Selected Day section is removed. Coverage warnings remain visible for a day whose applicable sources are not complete.

The header's Add Event defaults to Today. Add Event inside Day Details preserves that date. Native items open Event Details with Edit/Delete. The editor uses the approved modal shell, shared form styling, validation, unsaved-change confirmation, in-flight guards and beforeunload protection. Delete requires confirmation; there is no native attachment upload or event archival state.

Context is expressed with optional `day`, `event`, `edit=1`, `new=1` and existing `record`/`attachment` URL fields. Date → event → linked record → event → date is a **transition between dialogs**, not simultaneously active focus traps. Record inspection reuses the existing `Library` controller, detail/form/evidence components and independent server authorization. Close/Escape/backdrop return to the parent context; Open in Record Library remains guarded. Month, filters, loaded continuations, focus and scroll are retained. Direct event/record links refresh safely through their respective authorized APIs. Back/Forward restores modal context and query/filter state; continuation data survives within the mounted module but not a full refresh.

Calendar uses a small local URL observer and the shared guarded-history primitive. Application-written history state omits Next's private `__NA`/`_N` markers, allowing Next's supported native-History synchronization. This fixes the prior selection bug: reusing `window.history.state` caused Next to classify the update as internal and skip `useSearchParams` notification. Local date/modals no longer depend on a route refetch. The existing Library history guard remains responsible for dirty record forms and document operations.

## Filters and performance

Show selects both sources, native appointments only, or Record Library dates only. Secondary Filters contains record category/status/date type and separately native workspace/tag filters. Account-wide/All records remains the default. Native workspace/tag filters never imply workspace ownership or tag assignments for derived record dates. No selectors for future modules are shown.

Each source has its own route-scoped, in-memory cache of up to six query/month entries with a five-minute freshness window. Returning to a loaded month is immediate and does not repeat its traversal while fresh. No private Calendar data is written to browser storage or shared across accounts. Explicit Refresh restarts the visible sources. Native mutations update the current native projection immediately and invalidate other cached native views; confirmed local changes remain visible even if range loading fails or an older request finishes later. A successful explicit Refresh reevaluates those changes against current server results. Source record edits require explicit Refresh. Cached data is a snapshot and changes made elsewhere are not live subscriptions.

Entry projection/grouping is memoized, and Calendar's record traversal no longer resolves unused tag labels or attachment-presence metadata. Normal Library and Search behavior retains its prior defaults. Date selection and Day Details make **no network request**. Event Details resolves one native event and its bounded associations; opening a record retains its authorized API requests.

## Independent retrieval and honest completeness

### Record-derived dates

`GET /api/calendar` retains its validated month/category/status/dateType query and opaque continuation. Existing owner-scoped Library queries inspect at most **200 candidates**, stopping at **25 matching records** (at most 75 date entries). Existing lookahead can read up to eight additional documents; unused registered-tag and evidence lookups are disabled for this adapter. Dates across the full visible window are matched, including records whose accomplishment date is elsewhere but whose start/end date is visible.

All status traverses active then archived. **Load more records** gives immediate disabled/loading feedback, appends without duplicate entry identities and reports how many candidates were checked, including a no-additional-dates message. Moving to archived or finding no dates is legitimate progress. Errors retain successful pages and retry their continuation; Refresh restarts an invalid/expired continuation. Coverage stays incomplete until every phase ends, not merely until one request returns no entries. Continuations bind the owner, month and all source filters and expire after one hour.

### Native events

Native retrieval never uses the record cursor. A large or sparse Record Library cannot hide a newly created appointment. The native query uses `calendarDays ARRAY_CONTAINS_ANY` against the visible day window, split into **two disjoint sets of at most 21 dates** because Firestore limits disjunctions. Each query orders by document ID ascending, resumes after the same stable ID and reads at most **51 documents**. Merge/deduplicate in ID order, inspect the first **50 unique candidates**, then apply native workspace/tag filters. At most **102 documents** are returned by the two underlying queries per request. This avoids scanning historical events outside the date window.

If candidates remain, **Load more appointments** advances an independent owner/month/workspace/tag-scoped, one-hour continuation. Filtering can yield an empty native page with more candidates; coverage remains incomplete. Up to 50 events × 30 tag labels may be resolved per request, plus bounded profile/cursor reads. Native detail association resolution is limited to 20 records, 30 tags and one workspace. These are worst-case bounds, not typical costs.

Both sources can change during traversal. Completion messages describe the loaded traversal, not an immutable or perpetual account-wide snapshot. Record date/status changes, native mutations and changes elsewhere may require Refresh. Native pagination and record coverage have separate controls/status lines and cannot certify each other.

## Firebase configuration and approval boundaries

No new dependencies, external services, environment variables, client rules or composite index definitions are required. Existing Firestore/Storage deny-all client rules also cover `calendarEvents`. Server runtime identities retain their existing Firestore permissions; no extra Storage access is needed for native events.

Record queries retain the existing collection-scope `academicRecords` indexes:

| Query             | Fields                                                                  |
| ----------------- | ----------------------------------------------------------------------- |
| Status            | `status ASC`, `accomplishmentDate DESC`, `__name__ ASC`                 |
| Status + category | `status ASC`, `category ASC`, `accomplishmentDate DESC`, `__name__ ASC` |

Native queries use the **automatic collection-scope array index on `calendarEvents.calendarDays`**, including document-name order. Workspace/tag filters are applied after bounded range membership retrieval, avoiding additional composite indexes. No automatic index deployment is performed.

Before live testing, an authorized operator can check Firebase Console → project → Firestore Database → application's database → Indexes → Single field, verifying that no exemption disables array indexing for `calendarEvents.calendarDays`; under Composite, verify the two existing record indexes are Enabled. This is read-only verification. If a live exemption or restrictive service identity prevents the new collection query/write, **stop and obtain approval before changing configuration or IAM**. Do not loosen rules or replace range retrieval with a full-account scan. Live index/IAM and Preview behavior are not verified by local mocks/browser checks.

## Future activity tracking and dossier compilation — guidance only

Keep four distinct concepts:

1. **Calendar event:** a scheduled occurrence, including a canceled or unattended appointment.
2. **Activity:** an ongoing body of work (service, research, teaching, mentoring, professional development or user-defined participation) that can span events.
3. **Activity log:** explicitly confirmed actual participation, actual time and evidence of what occurred.
4. **Dossier entry:** a curated representation referencing appropriate source activity/logs/evidence, with retention/version semantics suitable for a portfolio or generated document.

Scheduled duration must **never automatically become completed service/volunteer hours**. Future attendance/completion, actual-hour confirmation, categories/subcategories, activity-to-event associations, supporting evidence, date/category/workspace reports and compiled dossier summaries need separately approved schemas and workflows. They should reference immutable event/source IDs through deliberately extended typed references rather than copy event documents. Native scheduling fields and IDs provide a foundation, not a claim that those capabilities exist. No activity collections, speculative tracking fields, reports, recurrence, reminders, external sync or Requirements & Tasks are implemented now.

## Validation and remaining limitations

Targeted automated tests cover native CRUD, strict input and association validation, owner isolation, mutation origins, date-only/zone/DST behavior, multi-day ranges, independent date-window pagination, source bounds, duplicate merges, empty dates, continuation feedback/retry, tags/references, cache reuse, contextual single-modal transitions, dirty/busy guards, direct links and Back/Forward. Direct regressions include Library editing/attachments, Search previews, shared tag resolution/history and a notification portal detaching during a modal transition. Local synthetic desktop/mobile checks exercise actual components/CSS with fake API data; they do not access live Firebase or establish Preview readiness.

The full suite and production build are intentionally skipped under the requested efficient-testing policy. Known limits: 366-day event spans, no recurrence/reminders/viewer-zone conversion, first occurrence only for ambiguous DST times, explicit refresh after source/external edits, bounded continuations for busy calendars, no automatic mutation retry/idempotent creation, no native-event evidence uploads and no permanent snapshot across refresh.

## Premium event editor

New Event / Edit Event use the Scheduling header and the approved modal's single scrolling body and stable footer. Essential scheduling, location and description fields appear first. Organization (workspace and global tags) and Related Records use native disclosures with association counts; existing associations initially expand. Collapsing preserves values, failed saves retain expansion/draft state, and schema errors reveal affected association sections. Linked records use compact removable rows and the existing authorized picker; IDs and record ownership are unchanged.

Time comboboxes display 12-hour AM/PM times, offer 15-minute suggestions and accept exact minutes (for example 9:07 AM). Timezone search supports the browser's worldwide IANA list plus UTC and an existing event's zone, with city/region/identifier and common-name labels. New events default to the browser zone; editing preserves the stored zone. Offsets are date-sensitive previews at midday on the selected start date, not fixed-offset replacements for IANA rules. UTC conversion, DST gaps, first-occurrence fold semantics and server validation remain unchanged. Search suggestions stay in the modal's scrolling flow rather than an overlay clipped by its footer. No recurrence, clock-face widget or UI dependency is added.

Edit mode offers Delete Event separately from Cancel / Save Changes. Details and editor deletion share the owner-authorized API and an in-app confirmation naming the event. Failures retain context; only confirmed success removes loaded occurrences. Referenced records, tags and workspaces are never deleted.

Ordinary unsaved-change dismissal (X, Cancel, Escape, backdrop and Calendar history transitions) uses a reusable confirmation within the owning native dialog. The editor remains mounted but hidden; only one dialog traps focus. Keep Editing restores focus and draft; Discard resumes the attempted transition. Browser Back is first reversed while confirmation is pending, then replayed on approval. The Calendar publishes accepted URLs only, preventing a transient blocked URL from unmounting the draft. Full-page unload retains native beforeunload protection. This does not replace other modules' existing guards.
