# Calendar — Stage 3J-A

## Scope and architecture

The authenticated `/calendar` route and sidebar item provide an account-wide monthly view of **Record Library dates only**, independent of the selected academic workspace. The module follows the approved Library header, theme/density tokens, compact toolbar, date grid and selected-day agenda. At narrow widths the month shows date/count indicators; the agenda provides readable titles, date types, category/status badges and source-record actions. There is no standalone event creation, event database, recurring scheduling, reminder service, external synchronization or workspace filter.

`src/schemas/calendar.ts` defines a small read-only `CalendarEntry` DTO. Each entry retains its source (`recordLibrary`), source ID, date-field identity, date, title, category/status, typed `academicRecord` reference and existing Library deep link. Identity is deterministic: `recordLibrary:<recordId>:<dateField>`. Title/date edits do not change identity. All three dates on the same day remain distinct entries; no range is expanded into invented daily occurrences.

The source adapter projects the actual required `accomplishmentDate` and optional `startDate`/`endDate`. Missing/invalid dates are not projected. Existing repository validation still rejects corrupt source records with an error rather than claiming successful coverage. No source fields, documents, ownership, lifecycle, references or tags are changed by reading Calendar.

Future real modules may extend the entry union and supply their own authorized bounded source adapters. Dates must remain source-owned. Define their date semantics, authorization, query bounds and coverage before integration; no speculative adapter registry or placeholder source filters exist now.

## Date-only semantics

Record dates are valid `YYYY-MM-DD` calendar days, not instants. Day arithmetic and display formatting use UTC explicitly **as a calendar calculation convention**, never as a conversion to the user's local timezone. These entries have no time or duration. Required date validation is reused from the Record Library schema. UTC full-year construction avoids JavaScript's special treatment of years 00–99.

Weeks begin Sunday. The visible window includes adjacent days to complete four, five or six weeks. Filtering includes dates in that entire visible window. Leap years, month/year boundaries and daylight-saving transitions preserve the original day. The local browser date determines Today and the default month only, after hydration; it does not reinterpret source dates. Technical record timestamps retain the Library modal's existing locale/timezone treatment.

## Navigation, filters and preview

The toolbar provides Previous month, Next month, Today and Refresh dates. Category, Active/Archived/All (default All), and date-type filters combine server-side. There are no workspace associations to justify a workspace filter, nor other implemented calendar sources.

Committed URLs use `/calendar?month=2026-10&category=research&status=active&dateType=startDate`. Changing month/filters pushes history and restarts bounded retrieval. Selecting a visible day replaces the optional `day=YYYY-MM-DD` parameter without adding an entry per click. The selected day defaults to Today when visible, otherwise the first day of the month. Arrow keys move date focus by day/week; Home/End move to week boundaries; Enter/Space select a day. Toolbar buttons are keyboard accessible. Selected-day changes are announced.

Events open the **existing approved Library modal and controller**, not a duplicate record detail interface. `/calendar?...&record=<id>` supports authorized direct refresh and Back/Forward. Closing retains month, filters, selected day, loaded continuation results, scroll and opener focus. A direct preview uses the month heading as its focus fallback. Modal parameters and selected day are excluded from Calendar API requests and the retrieval component key. Open in Record Library uses the existing stable deep link and dirty/in-progress guards. Editing, evidence, Escape/backdrop, upload safeguards and server-authorized loading remain the Library's existing behavior.

Calendar entries remain an in-memory projection after edits. Close the modal and choose **Refresh dates** to update the projection; a save notice explains this. Refresh resets continuation and keeps the selected day. Full-page refresh or navigating between different month/filter URLs restarts retrieval; continuation progress is not a permanent snapshot. Never share Calendar URLs unintentionally if they reveal a private selected record.

## Bounded retrieval and honest coverage

`GET /api/calendar` validates only `month`, optional category/status/dateType, and opaque continuation `cursor`. Repeated/unknown parameters fail validation; responses use `Cache-Control: no-store`. The page rejects continuation URLs so an externally supplied cursor cannot be presented as a complete month without its earlier pages. Malformed page scope offers Reset calendar.

The existing schema could query accomplishment dates by range, but that alone would miss records whose start/end dates fall in the month while their accomplishment date lies elsewhere. Three independent field queries would require additional query/index/merge decisions. This stage reuses `listAcademicRecords` with a server-only predicate and attachment-presence queries disabled:

- Existing status/category queries order accomplishment date descending, then immutable document ID ascending. They traverse **all** qualifying records through explicit continuation, not just the Library's visible page or a fixed initial subset.
- Each request inspects at most **200 candidate records**, stopping at **25 matching records** (at most **75 derived date entries**). Existing batch lookahead can read up to eight additional record documents. The existing serializer also resolves registered tags even though Calendar does not display them: worst case 6,000 distinct tag reads for 200 records with 30 distinct tags, plus bounded profile/cursor queries. This is an inherited ceiling, not an expected typical workload.
- All status checks active records first, then archived through a separate continuation. Even an empty active phase can require Load more dates. No automatic unbounded traversal runs when opening a month or typing.
- A continuation binds owner, month, category, status and date type, carries the existing owner-scoped Library cursor and status phase, and expires after one hour. Invalid, mismatched, cross-owner and expired cursors require Refresh dates. Every request reauthorizes; cursors grant no access.
- Coverage remains prominently **incomplete** until every phase is exhausted. Empty selected days say no **loaded** entries while coverage is incomplete. Errors retain prior dates with unconfirmed-coverage messaging. Continue/retry appends entries with deterministic identity deduplication; loaded entries are sorted by day/title/identity.
- This is not an immutable snapshot: concurrent edits, archival/restoration and date changes can affect subsequent pages. Refresh after mutations. “All matching records checked” describes the completed traversal at request time, not a perpetual completeness guarantee.

Large libraries can require multiple explicit loads even for sparse months. Efficient complete date-range queries may be a future improvement if usage justifies dedicated indexes; a separate calendar database is not needed for this stage.

## Authorization and configuration

Both the server page and API require the existing server-verified Firebase session and active account. The adapter derives the UID from that session and reuses the Library's user-specific path, serializer ownership checks, strict filters and cursor validation. Neither UID, arbitrary storage path nor collection is accepted from clients. Record previews and attachment actions independently reauthorize through their existing APIs. Firestore/Storage client rules, credentials, runtime configuration and document lifecycle remain unchanged.

**No new Firestore indexes, environment variables, dependencies or infrastructure are required.** Calendar reuses these existing collection-scope indexes on `academicRecords` from `firebase/firestore.indexes.json`:

| Query             | Ordered fields                                                          |
| ----------------- | ----------------------------------------------------------------------- |
| Status            | `status ASC`, `accomplishmentDate DESC`, `__name__ ASC`                 |
| Status + category | `status ASC`, `category ASC`, `accomplishmentDate DESC`, `__name__ ASC` |

Their live deployment is not verified by local tests. Existing Library index errors remain recoverable Calendar failures. No index deployment or Firebase access is performed by this stage.

## Targeted validation

Focused tests cover extraction and stable identities, multiple dates, invalid/missing dates, adjacent visible boundaries, four/five/six-week months, leap centuries, timezone/DST safety, filters, actual owner-scoped repository traversal, 200-candidate bounds, more than 25 matching records, archived continuation, cursor validation/expiry/isolation, inactive/anonymous requests, no-store API errors, month/day navigation, incomplete coverage, recovery and shared modal state/history/guards.

Desktop/mobile synthetic browser checks validate the actual components and CSS without credentials or live Firebase. They cannot confirm live Vercel deployment, index availability or production data. The full test suite and production build are intentionally skipped under this stage's targeted-testing policy. Review the resulting Preview before beginning another stage.
