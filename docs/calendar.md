# Calendar — Stage V2-E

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

`# Global tags` reuses `TagPicker`, the account-wide registry, stable IDs, normalization and authorization. Search without a leading `#`; notation does not change stored names. Existing tags are staged by ID. Explicit Create stages a validated name in memory without a request; complete event validation runs before any tag/event write. Saving resolves staged names through the existing registry API, caches confirmed IDs for retry, and submits only stable IDs. Tag/event writes are separate: a failed event write can leave successfully created tags available, with an explicit recovery warning. Cancel before save creates nothing; cancel after a partial save does not delete tags. Existing server collision and archived-assignment policies are unchanged. Details resolve current names, so renaming a tag preserves identity.

**Link a Record** reuses the authorized, bounded `ReferencePicker` with documents disabled. Multiple selections persist `{ type: "academicRecord", id }`, never titles. It is a picker, not rich text. Mutation transactions validate each referenced record under the same owner, allowing active and archived records. Event Details uses the existing authorized resolver for current titles/status. Unavailable references remain identifiable and removable, without disclosing another account's title. Opening an available reference uses the approved Library modal. Renaming a record leaves the stable relationship intact. There are no backlinks, generic relationship database or other reference types in this stage.

## Date/time semantics

Record dates and native all-day dates remain `YYYY-MM-DD` calendar days. UTC is used only for calendar arithmetic/formatting; these values are never converted through the viewer's timezone. Month grids are Sunday-first and support four, five or six weeks, including adjacent days. Today comes from the browser's local date after hydration and is refreshed on window focus.

Timed events require explicit IANA zone, start time and end time. The browser offers its zone as an editable visible default. The server resolves wall-clock input into UTC `startsAt`/`endsAt`, validates chronology and rejects nonexistent DST clock times. Repeated DST clock times use the **first occurrence**, documented here; DST-gap validation remains inline; choosing the second occurrence is not supported yet. Overnight events need the following end date. A timed end exactly at midnight is exclusive of that final day. Native events appear on dates in their **stored event timezone**, with that zone shown in details and timed labels; there is no viewer-zone calendar conversion or invented completed duration.

## Interaction, history and modal context

Clicking any date opens Day Details immediately from loaded data, including empty dates. Desktop cells show up to two entries; `+N more` opens that day's full loaded list with correct hidden count. Mobile uses the condensed grid/counts and the same readable modal. The former persistent Selected Day section is removed. Month loading/error status stays near the toolbar; Day Details qualifies provisional counts/empty states until loading completes.

The header's Add Event defaults to Today. Add Event inside Day Details preserves that date. Native items open Event Details with Edit/Delete. The editor uses the shared resizable working panel and `usePanelDraft`, with shared validation feedback, Save & Exit, unsaved-change decisions, in-flight guards and beforeunload protection. Delete requires confirmation; there is no native attachment upload or event archival state.

Context is expressed with optional `day`, `event`, `edit=1`, `new=1` and existing `record`/`attachment` URL fields. Date → event → linked record → event → date preserves context: Day Details is a focused dialog, native events use one working panel, and record inspection temporarily uses the authorized Library dialog above the still-mounted panel. Record inspection reuses the existing `Library` controller, detail/form/evidence components and independent server authorization. Close/Escape return to the parent context (backdrop dismissal applies to dialogs only); Open in Record Library remains guarded. Month, filters, loaded continuations, focus and scroll are retained. Direct event/record links refresh safely through their respective authorized APIs. Back/Forward restores modal context and query/filter state; continuation data survives within the mounted module but not a full refresh.

Calendar uses a small local URL observer and the shared guarded-history primitive. Application-written history state omits Next's private `__NA`/`_N` markers, allowing Next's supported native-History synchronization. This fixes the prior selection bug: reusing `window.history.state` caused Next to classify the update as internal and skip `useSearchParams` notification. Local date/modals no longer depend on a route refetch. The existing Library history guard remains responsible for dirty record forms and document operations.

## Filters and performance

Show selects both sources, native appointments only, or Record Library dates only. Secondary Filters contains record category/status/date type and separately native workspace/tag filters. Account-wide/All records remains the default. Native workspace/tag filters never imply workspace ownership or tag assignments for derived record dates. No selectors for future modules are shown.

Each source has its own route-scoped, in-memory cache of up to six query/month entries with a five-minute freshness window. Returning to a loaded month is immediate and does not repeat its traversal while fresh. No private Calendar data is written to browser storage or shared across accounts. Explicit Refresh restarts the visible sources. Native mutations update the current native projection immediately and invalidate other cached native views; confirmed local changes remain visible even if range loading fails or an older request finishes later. A successful explicit Refresh reevaluates those changes against current server results. Source record edits require explicit Refresh. Cached data is a snapshot and changes made elsewhere are not live subscriptions.

Entry projection/grouping is memoized. Source retrieval reuses the Library's stored-record serializer (including ownership/schema checks) without tag-name/evidence lookups. Normal Library/Search retrieval is unchanged. Day selection itself makes no request; automatic month loading may still be in flight. Event Details resolves one native event and its bounded associations.

## Automatic month-complete retrieval

The two sources load independently and automatically follow their bounded continuations until complete. One request per source runs at a time; duplicate load attempts share that request. There is no manual Load More workflow or unlimited full-library traversal. Entries appear progressively, deduplicate by source/date-field identity, and the toolbar says **Finishing calendar loading…**, **Calendar is up to date**, or **Some calendar entries couldn’t be loaded** with Retry. No repeated technical banners appear in Day Details. A pending/failed empty date says **No events to show yet**, not that absence is established; complete empty dates use the approved calendar-icon empty state.

### Record-derived dates

`GET /api/calendar` keeps its month/category/status/dateType contract. For each requested date field (accomplishment, start, end), query only the visible grid's inclusive first/last `YYYY-MM-DD` values under `users/{verifiedUid}/academicRecords`. Single-field ascending date order plus document ID ascending provides a stable cursor, including identical dates. Each response reads at most **101 documents**, emits at most **100 field-specific entries**, and advances within that field or to the next one. Empty optional dates and absent fields naturally fall outside the range. A record with several relevant fields can be read once per field; each distinct date-field occurrence is emitted once.

Status/category are applied after the bounded date query. This can read other categories/statuses **within that date window**, avoiding new composite indexes while never scanning the account's unrelated history. There are at most three initial field queries, even for an empty month. Calendar range retrieval replaces the former 200-candidate Library traversal entirely; a start date in the month is found directly even when its accomplishment date is years earlier. No tags, evidence counts, journals or attachments are fetched by this projection.

Version-2 source cursors bind verified owner, month and every source filter, identify the field and date/ID position, enforce visible bounds and expire after one hour. Old/invalid cursors fail safely; Refresh restarts them. Authorization and active-profile verification run on every request. The normal Record Library API and its search/filter/pagination behavior remain unchanged.

### Native events

Native retrieval remains independent, using `calendarDays ARRAY_CONTAINS_ANY` over two disjoint sets of at most 21 visible dates. Stable document ID order and at most **51 documents per underlying query / 102 per response** yield 50 unique candidates per page before workspace/tag filtering. The client automatically follows the existing owner/month/workspace/tag-bound one-hour cursor, including empty filtered pages. Source Library pagination cannot delay or hide native results. Tag/detail association bounds remain unchanged (30 tags, 20 related records, one workspace).

### Cache, refresh and failures

Each source retains six query/month snapshots with five-minute freshness in route-local memory only. Completed months are reused immediately; unfinished ones resume. Navigation aborts obsolete requests, and late responses cannot populate another month. Refresh retains the previous display while building a replacement; partial refresh failures retain both valid old entries and fresh pages until a successful completion replaces the snapshot. Retry resumes the failed continuation. A repeated continuation token stops with actionable feedback rather than looping. Invalid/expired cursors require Refresh. No automatic mutation or failed-request retries are added.

Completion means both requested traversals finished, not an immutable snapshot. Concurrent edits can change query membership/order; Refresh after source or external edits. Large but relevant months require proportionate requests/reads and memory; there is no silent event cap. Native mutation projections/overrides, cache invalidation and modal context remain intact.

## Firebase configuration and approval boundaries

**No new schema fields, backfill, composite indexes, dependencies, services, environment variables, IAM grants or rule changes are required.** Source queries use Firestore's default **collection-scope ascending single-field indexes** on `academicRecords.accomplishmentDate`, `academicRecords.startDate` and `academicRecords.endDate`, whose implicit document-name direction is also ascending. Existing composite Library indexes are retained for Library/Search. Native queries retain the automatic array index on `calendarEvents.calendarDays`. Filtering category/status/workspace/tag after bounded membership queries deliberately avoids new composites.

Before live validation, an authorized operator can read Firebase Console → Firestore Database → Indexes → Single field and confirm there are no exemptions disabling these date-field ascending indexes or the native array index. Repository configuration contains no such exemptions; live deployed indexing/IAM is **not verified** by local mocks. If an exemption or access restriction blocks queries, obtain approval before changing configuration. Do not weaken rules, deploy indexes or fall back to full-account scans. The existing deny-all client rules and server identity protections are unchanged.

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

## V2 Calendar workspace and event editor

Stage V2-E replaces the primary event dialogs with the existing `WorkspaceFrame` / `WorkingPanel`, opting into shared persistent resizing. The panel starts beside the page header; desktop keeps the seven-column month beside it. At the shared 960px container breakpoint, narrower screens show the working panel alone without unmounting the draft. Its header/footer stay visible while fields scroll; Calendar reserves the existing mobile header/footer space. Below a 420px Calendar column, cells use accessible date/count targets and Day Details rather than illegible event titles.

The month has quiet borders, adjacent-month shading, today/selected-date treatments, compact tinted time/title blocks and dots. Native appointments use the shared blue default; record start/end projections retain semantic accents. Colors are presentation of existing source/date kinds, not persisted event categories. Up to two entries plus an honest overflow count remain available per day. Navigation, filters, progressive coverage, cache and Refresh retain existing behavior.

**Month is the only supported calendar view.** A noninteractive Month view indicator makes that explicit. Week/Day selectors, recurrence and separate calendars in the mockup are intentionally omitted: they were not implemented, and this migration does not invent scheduling models or decorative controls. Day Details remains a date agenda, not a new Day view.

New/Edit Event exposes title, description, all-day state, start/optional end dates, times/timezone when timed, location, workspace, global tags and linked records before saving. Dates remain inclusive for all-day events and midnight-exclusive where already defined for timed events. The existing searchable 12-hour time controls retain exact minutes, worldwide IANA search and DST validation; their optional change callbacks feed the shared draft without changing the API contract.

`usePanelDraft` owns independent drafts, validation/save state and Keep Editing / Discard Changes / Save & Exit. Save opens confirmed Details; explicit Save & Exit saves then closes, or the shared decision resumes the original pending month/filter/selection/Back action. Validation or persistence failure retains fields and intent; duplicate submissions are blocked. Nested editor Back returns to event Details through the same decision. Full-page unload uses the native warning, not asynchronous saving.

Calendar retains its contextual URL/history controller, delegating decisions to the registered draft guard (`externalHistory: true`) rather than installing a second Back/Forward owner. Record-only preview history transitions do not discard or re-confirm the underlying event draft. `externalBusy` includes confirmed deletion in the shared in-flight guards. Delete remains confirmed and authorized in both Details and Edit; failed deletion retains the editor.

## Day Details visual conventions

The compact **DAY DETAILS** header shows a serif date and event count. Whole-row buttons share bordered surfaces, full-height date-type accents, circular source icons, subdued type labels, aligned titles, badges where the actual source supplies them, and right chevrons. Native events show their real all-day/time context rather than record-only badges. Related-record rows keep deliberate separation from Link a Record. Day footers place Close left / Add Event right. The completed empty state uses a restrained calendar icon and the approved explanatory copy. Light/Dark/System, density, keyboard focus, single-dialog transitions and guards remain supported.

## Premium record picker and Event Details

**Link a Record** opens the existing focused **ACADEMIC RECORDS / Choose a record** dialog above the nonmodal working panel. The editor stays mounted, preserving fields, associations and validation. Cancel, X, Escape and backdrop close only the picker and restore the trigger. There is one modal focus trap and one working panel, not stacked dialogs or a second panel. Selected references use the shared `LinkedRecordRow` with actual authorized category/status metadata and removable IDs; opening a record preview preserves the draft.

Picker rows use a flexible wrapping title/metadata column and a dedicated selection column; long titles cannot move the action underneath the text. Desktop titles wrap naturally; mobile titles use a four-line clamp with full accessible action names (and the complete title retained in the DOM). Category/status badges come from the authorized browse response. Multiple selections persist by stable record ID across explicit Search, status changes and More/Continue results. Search uses the existing bounded owner-authorized Library query; it is submitted explicitly rather than requested per keystroke. A page or empty search segment is never labeled as the entire library; continuation remains visible when available. Already-linked IDs are disabled. The existing **20 total event references** limit includes both previous associations and new selections.

Selections are provisional. **Link Selected Record(s)** re-resolves each chosen typed ID through the existing authorized endpoint, then adds the results to the pending editor together. Unavailable, mismatched or failed resolution keeps the picker/selection available for correction and does not partially link. Cancel discards only this picker session. Confirmation does **not** save the event or modify source records; persistence still occurs only through Create Event / Save Changes and the existing transactional association validation.

Event Details now uses a content-appropriate width, one **CALENDAR EVENT** eyebrow and a serif event title, without invented subtitle content. A tinted scheduling panel shows date/date range, 12-hour AM/PM wall-clock times and a friendly generic timezone name (for example Eastern Time (New York)), preserving the stored IANA zone and DST semantics. Date ranges format across months/years; all-day ranges remain inclusive. No viewer-zone conversion, fixed-offset substitution or inferred duration is introduced.

Location and workspace are grouped compactly and omitted when not associated; unavailable/archived workspace associations stay explicit. Description preserves line breaks, tags use registry chips including archived/unavailable states, and related records use whole-row buttons with icons, current titles and available status. The resolver supplies optional category metadata from its existing authorized record read; Details, the picker and selected references reuse the shared category/status badges. Missing categories are omitted, never inferred, with no extra per-record query or persisted schema change. Missing references remain visible and are never silently removed. Related-row navigation reuses the approved Library modal and returns to the event's Calendar context.

Details places Delete Event left and Close / Edit Event right, retaining the existing in-app delete confirmation and authorization. Successful creation still opens Details only after persistence and shows one existing success toast. Picker work does not alter automatic month loading, range queries, cache/Refresh or source-date projection. No schema, index, rules, Storage, IAM, environment or dependency changes are required.

The Stage 3J-E browser flow also exposed and corrected a time-combobox Enter case: a typed quarter-hour value now remains the typed value, rather than selecting the first suggestion. Arrow-key increment selection and exact-minute storage remain supported.

## V2-E validation scope

Focused automated checks cover Calendar navigation/coverage/cache, CRUD, canonical date/time/DST validation, staged references/tags, partial tag-write recovery, pending-navigation Save & Exit, duplicate submissions, nested preview Back, confirmed deletion in flight, shared draft/panel behavior, and immediate Requirements integration. Browser review uses actual components/CSS with synthetic localhost APIs at 1920, 1280, 768 and 375px, including panel-open/closed month comparisons, resize, theme/density, keyboard/focus, overflow and unexpected requests. This is not live Firebase or Preview verification. No new Firebase configuration, schema, index, dependency or deployment requirement accompanies the migration.
