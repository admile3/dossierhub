# Universal Search — Stage 3I-A

## Implemented scope

The authenticated **Search** sidebar item opens `/search`. This stage searches account-wide academic records only, independently of selected workspace. Results open the approved Record Library detail modal over Search, using the same `Library` controller in a presentation-only preview mode. There is no second detail interface, attachment indexing, external search service or speculative module adapter. No stored-data schema, security-rule or index changes, or new dependencies, are introduced.

The page follows the [official design standard](design/dossierhub-design-standard.md): serif module heading, blue/slate icon and surfaces, prominent labeled search field, compact filters, restrained directory rows, existing category/status badges and registered-tag chips. Existing shell/mobile navigation, theme tokens, density spacing, focus and reduced-motion conventions remain in use.

## Syntax and matching

| Query                            | Meaning                                                                               |
| -------------------------------- | ------------------------------------------------------------------------------------- |
| `microgreens`                    | Literal case-insensitive substring in a supported field                               |
| `University   of Kentucky`       | One phrase after whitespace normalization, not an OR of separate words                |
| `#Psych102`                      | Exact registered tag-name constraint, resolved to its stable ID                       |
| `#Psych102 publications`         | Assigned tag **AND** text phrase (the existing category label Publications can match) |
| `#"Public Engagement"`           | Quoted tag name containing spaces                                                     |
| `#Psych102 #"Public Engagement"` | Both registered tags required (AND)                                                   |

Text matching normalizes Unicode NFKC, whitespace runs and English-locale lowercase; it treats punctuation literally, never as a regular expression. Supported fields are title, description, contributors, organization/venue, existing category key/label, accomplishment/start/end dates, external URL, resolved registered-tag names and retained legacy labels. It does not search attachment names or file contents.

A tag operator starts at a whitespace-delimited token beginning with `#`; `C# methods` remains ordinary text. Names containing spaces, quotes, backslashes or literal hashes can be quoted with JSON string escaping; suggestions generate the correct token. Names themselves are not changed or stored by searching. Up to five distinct references are supported; normalization/deduplication follows the registry's NFKC/whitespace/lowercase policy. Query length is at most 300 characters. Malformed/incomplete tag syntax produces an explanatory error instead of being silently treated as text.

Exact tag lookup reuses the owner's private name claims and validated tag documents in bounded batched reads. Archived tags resolve normally. Unknown names produce a specific unresolved-tag state without scanning records or falling back to legacy labels. Renaming preserves assigned IDs; searches using the new name find the same assignments, while an old-name URL must be updated (no aliases/merge redirects exist). Legacy text remains ordinary searchable metadata, never a registered constraint.

Typing a trailing unquoted `#prefix` offers at most 25 authorized registry suggestions after 250 ms, including labeled archived tags. Arrow keys/Enter select, Escape dismisses, and selecting completes the query without submitting it. Refine the prefix to find other tags; quoted names are supported on submission even when no completion popup is offered. Suggestion failures do not turn tag syntax into ordinary text. No tag-management or tag-creation UI is duplicated here.

## Filters, ranking and bounded traversal

Category and status combine with text and every tag constraint. Status defaults to **Active**; **Archived** searches archived records; **All** traverses active records first, then archived through continuation requests. There are no workspace filters because records have no implemented workspace memberships. Filter changes reset traversal and update the URL.

The server reuses `listAcademicRecords` with a server-only predicate and optional evidence lookup suppression. The public Library API/input contract and its existing keyword behavior remain unchanged. Each search request:

1. Reauthorizes the account and resolves at most five tag names. For tag constraints, the lexically first stable ID anchors the existing Firestore array-membership query; remaining tags are checked as AND constraints on candidates. No new array-query/index combination is introduced.
2. Applies existing status/category/tag filters and traverses accomplishment date descending, document ID ascending, with existing snapshot-value cursors.
3. Inspects at most **200 candidate records**, returning at most **25 matches**. Existing lookahead can read up to eight additional record documents. It never loops until the entire account has been scanned. With All selected, a request processes one status phase; even an empty active phase can require Continue search to reach archived records.
4. Resolves tag labels with the Library's batched request-local cache. The existing worst case is 6,000 distinct tag reads for 200 candidates with 30 distinct references each, plus bounded name-claim/tag/profile/anchor reads. This is a documented cost ceiling, not a recommended typical workload. Text searching runs only on explicit submission/filter change/continuation, not every keystroke.
5. Skips attachment-presence queries entirely. Attachment metadata, its collection-group index, Storage access and cleanup availability are not prerequisites for a result.

Within each returned batch, rank exact title first, then title prefix, title substring, contributor/organization substring, then description/other metadata. Tag constraints filter rather than boost rank. Ties use accomplishment date descending and ID ascending. Tag-only results retain that date/ID order. **This is not a global relevance ranking:** a later batch can contain a stronger match than an earlier one. The directory appends returned segments in order; the expandable Search coverage disclosure states this limitation without exposing batch headings.

Firestore does not provide arbitrary substring/full-text search. This implementation searches across the authorized collection through bounded continuations, not just a fixed first subset or the Library's current page. It displays loaded results, remaining-search messaging and honest sparse/empty segments, with candidate counts in the secondary Search coverage disclosure; it never calls loaded results an account-wide total. End of traversal applies to the selected filters and point-in-time traversal, not an immutable snapshot. Concurrent edits, date/status changes or renames can affect later pages; refresh/restart to re-evaluate. No fuzzy matching, stemming, content extraction or exhaustive ranking is promised.

## API, authorization and URLs

`GET /api/search` accepts only `q`, `category`, `status` and an opaque `cursor`. Repeated/unknown parameters and invalid values fail validation. Responses are `no-store`. Every operation uses the verified revocation-aware session and active-profile checks; all names, candidates and references are scoped to that owner. No UID, workspace, storage path or arbitrary destination is accepted. Results contain a small `academicRecord` result DTO: stable ID, title, authorized application href, category/status, bounded plain-text context and resolved tags. React renders text, not untrusted HTML.

The outer continuation binds the owner, exact query, category, status, resolved IDs and status phase, and expires after one hour. The existing inner Library cursor independently binds the owner/record filters. These are validated traversal state, **not authorization tokens**: every fetch still rechecks identity and ownership. Invalid, changed-scope or expired continuations instruct users to restart. Querying a tag that was renamed mid-traversal may instead report its old name unresolved; no data is silently substituted.

Committed URLs use encoded parameters, e.g. `/search?q=%23Psych102&status=all&category=publication`. Only explicit submit/filter changes push history; keystrokes and suggestions do not. Back/Forward/direct navigation/refresh restore committed query/filter state and restart bounded traversal. Continuation progress is intentionally in-memory, not part of a permanent/shareable snapshot. Retry keeps prior successfully loaded batches and retries their next cursor; starting a new query resets them. Search URLs may contain personal query terms: avoid sharing them unintentionally, and do not add raw query/content logging.

## In-place record previews

The Search page uses the actual Library modal, record form, tag presentation and supporting-document interface. Its preview-only host suppresses the Library header/directory and list refreshes, while retaining the existing protected record and attachment API requests, request cancellation, error handling, dirty-edit/upload guards, focus management and modal history. Search result summaries are retained snapshots: after editing, a notice asks users to search again to refresh those summaries. Saving still reloads the selected record through its authorized endpoint.

Opening a result adds `record=<id>` to the current Search URL. Closing clears modal parameters, retains query/filters, loaded continuation results and scroll, and returns focus to the opener. Modal parameters are excluded from both the search API request and the Search component's query key, so opening, closing or Back/Forward between previews does not restart the search. Back/Forward across different queries restores the committed query and restarts its traversal. Refreshing `/search?q=...&record=<id>` restores the protected preview and restarts the query; continuation progress is in-memory and is not restored after a full refresh.

The modal provides **Open in Record Library** using the stable `/library?record=<id>` link, guarded by the same unsaved-change and in-progress-operation checks. Modified clicks on result titles retain the existing Library deep link for opening a separate tab. Missing, inaccessible and malformed targets show recoverable messages without revealing protected content. No client preview substitutes for server authorization.

## Index readiness — no new definitions or deployment

Search reuses these existing **COLLECTION** composite indexes on `academicRecords` in `firebase/firestore.indexes.json`:

| Scenario         | Fields in index order                                                                                             |
| ---------------- | ----------------------------------------------------------------------------------------------------------------- |
| No category/tag  | `status ASC`, `accomplishmentDate DESC`, `__name__ ASC`                                                           |
| Category only    | `status ASC`, `category ASC`, `accomplishmentDate DESC`, `__name__ ASC`                                           |
| Tag, no category | `status ASC`, `tagEncoding ASC`, `tags ARRAY_CONTAINS`, `accomplishmentDate DESC`, `__name__ ASC`                 |
| Category and tag | `status ASC`, `category ASC`, `tagEncoding ASC`, `tags ARRAY_CONTAINS`, `accomplishmentDate DESC`, `__name__ ASC` |

Autocomplete uses the existing collection single-field index on `tags.normalizedName` (field `normalizedName` in collection ID `tags`); exact name claims and batched document resolution need no composite index. All-status record traversal uses separate status queries, not an additional `in` query.

Live readiness is **unverified**. If an index is missing, an authorized operator must obtain approval before deployment, then use Firebase Console → `dossierhub-6a2e3` → Firestore Database → application's database → Indexes → Composite → Add index. Match the collection ID, **Collection** scope, exact ordered fields/directions above; choose **Array contains** for the array field and verify automatic `__name__` direction rather than duplicating it. Check existing indexes first, wait for Enabled, and preserve all rules/data. [Global Tags](global-tags.md) documents the previously prepared tag indexes. No deployment is performed or authorized by this stage; failures remain recoverable errors, not successful empty searches.

## Extension boundary and validation

`SearchResult` currently has one real entity kind, `academicRecord`. When another module actually exists, add its discriminated result fields, authorized bounded repository operation, scoped continuation strategy and real destination. Validate source ownership and define cross-module ordering/completeness before adding it. Do not build a plugin framework, speculative adapters, independent search database or workspace associations now.

Focused tests cover syntax/normalization, phrase ranking, exact and archived/renamed tag resolution, multi-tag AND, ownership/inactive accounts, bounded sparse traversal, phase/cursor handling, no attachment dependency, encoded URLs/deep links, autocomplete and recovery states. Local synthetic desktop/mobile browser checks exercise tag submission, compact results, the shared in-place modal, closing without refetch, Back/Forward, direct refresh and the Library destination. They do not verify live Vercel, Firebase indexes, credentials or production data. The full suite and production build are intentionally outside this stage's targeted validation.
