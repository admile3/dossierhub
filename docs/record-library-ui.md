# Record Library module

The authenticated Library uses an academic blue/slate module header with Add Record, three account summary cards, one search/filter card and a compact directory. The directory is a compact table on desktop and condensed rows on narrow screens. Clickable titles and separate View/Edit/Copy Link icon buttons preserve the existing modals. More contains Archive/Restore; focus returns to the directory heading after those actions refresh the list. The Reference Picker and resolver remain reusable but have no demonstration control on this page. No data schema, authentication, document lifecycle or workspace ownership changes accompany this redesign.

## Summary counts

`readLibrarySummary` uses the existing session/active-account guard and `users/{session.uid}/academicRecords` repository boundary. Two Firestore `count()` aggregates filter stored `ownerUid` to the session owner; Active adds `status == active`. They count the complete collection, not 25 displayed records, and do not download record contents. The total includes active and archived records. Counts ignore the current list filters and workspace selection.

Counts load in parallel with the first bounded list page and refresh after this UI saves, archives or restores a record. They are point-in-time reads, not real-time subscriptions; changes in other tabs may require a page refresh. Aggregate/index failures display a dash with an accessible unavailable label rather than zero. Session/account failures remain errors. The no-store `GET /api/academic-records/summary` accepts no ownership selector and returns only the two counts.

Supporting Documents shows a neutral dash with “Count not yet available.” No account-wide attachment aggregation or counter persistence has been added. Actual evidence remains visible in each record modal.

## Current-page evidence indicators

`RecordPage.evidencePresence` is a read-only response map, not a Firestore document field. After authorizing/serializing the displayed records, the list repository performs a collection-group query:

- Collection group `attachments`.
- `ownerUid == session.uid`, `recordId in displayedRecordIds` (at most 25), `state == ready`.
- Limit 101 metadata documents, with no custom ordering.

It validates the exact owner-specific path, parent/attachment identity, schema version, ready-reference metadata contract and timestamp before showing a paperclip. This matches the existing upload metadata and ready-reference contract. No Storage objects, URLs or journal fields are returned; availability here is metadata eligibility, not a fresh Storage existence check.

If the first query reaches 101 results and establishes any presence, one follow-up query excludes parents already confirmed to have evidence. This prevents a single parent's many documents from hiding every other parent's evidence. The hard budget is **two batched queries / 202 returned metadata documents**, never one request per directory row or an account-wide scan. The 101-per-query cap remains. Pathological distributions or malformed rows may still leave records unknown; this is deliberately a presence indicator, not a count. Only a complete result establishes absence. No-progress capped results stop immediately.

A paperclip means verified ready metadata; a small neutral question-mark icon means availability was not checked, failed, or remains incomplete. Its accessible name and tooltip explain that opening the record reviews its documents. Confirmed absence has no icon. Index/read failures never become false absence. Successfully observed presence survives a failed follow-up query. Server logs contain only a fixed diagnostic reason (`index-or-query-precondition`, `permission-denied`, `lookup-failed`, or `result-limit`); raw SDK errors, owner IDs, paths and index creation URLs are not logged. No background toast is emitted.

Presence is a list-load snapshot; refresh/search/page navigation updates it after document changes. Deleted/non-ready/unsupported archived attachment states do not qualify. Archiving a parent still preserves its ready evidence, as before.

### Index deployment prerequisite (not performed)

`firebase/firestore.indexes.json` already contains the appropriate composite index; no duplicate or configuration change is needed: collection group **attachments**, scope **COLLECTION_GROUP**, fields **ownerUid ASC**, **recordId ASC**, **state ASC**, with Firestore's implicit ****name** ASC**. Both queries above use this same definition. Collection-scoped indexes alone do not supply this collection-group query.

The Stage 3F workspace has no authenticated Firebase/Google Cloud inspection tool, so live index existence and readiness are **not verified**. A missing/building index is the leading deployment hypothesis, not a confirmed live diagnosis. The earlier code caught every lookup error without diagnostics and hid unknown states visually. The cap could also suppress paperclips for nonobserved parents, although it did not incorrectly label those parents as absent. Metadata schema and rendering checks match the upload path; no demonstrated lifecycle or ownership defect was found.

Minimum browser-only verification/deployment procedure:

1. An authorized operator opens Firebase Console → **dossierhub-6a2e3** → Firestore Database → the application's database → **Indexes → Composite**.
2. Look for collection ID **attachments**, scope **Collection group**, fields **ownerUid Ascending**, **recordId Ascending**, **state Ascending** (and automatic document-name ordering). If it is already Enabled, do not create another index. If Building, wait.
3. If absent, obtain explicit approval before deployment, then **Add index** with those exact settings. No CLI, security-rule change, client-read permission or data reset is needed.
4. Wait for Enabled, reload the Preview Library with known ready evidence, and check for paperclips. If unavailable remains, inspect Vercel runtime logs for the fixed diagnostic reason. `index-or-query-precondition` is not exclusive proof of a missing index; confirm the project/database and exact index before taking further action.

This work does not deploy an index, modify cloud settings, or access Firebase data. Until live verification, no claim is made that Preview is fixed. The account-wide Supporting Documents card remains uncounted regardless of this index.

## Search and directory

Status, category and sort changes apply immediately and reset pagination. Keyword search uses explicit Search/Enter submission or a deliberate filter change, avoiding an unbounded or repeatedly restarted full-library search on each keystroke. Clear filters resets text/category/sort while preserving the chosen Active/Archived view.

Existing server-side category/status/global ordering, stable cursors, 25-result pages and at most 200 keyword candidates per segment remain unchanged. Page information describes only the current page/segment and whether more traversal remains; it never uses the global summary as a filtered-result total. Empty keyword segments offer continuation when more records remain.

## Modal management and History

`RecordModal` uses native `dialog.showModal`, the shared focus-wrapping helper, a dimmed/blurred backdrop, a scrollable responsive surface and body scroll locking. View, Create and Edit use the same dialog. Its context/close bar and footer sit outside a single scrolling content body; footer dismissal uses the same dirty/in-flight guards. View mode follows the compact reference layout: title/badges with primary actions, four-cell metadata, Description, grouped contributor/registry/legacy chips, collapsed Details and evidence. Footer dates use real local-date presentation; Details retains full localized timestamps. Legacy labels remain separate, with archived registry tags preserved. The horizontal evidence selector shows the explicit Upload files action after selection; selection still does not start a transfer. Create/Edit retain the existing form, tags, save/cancel and recovery flow inside the same scrolling shell. Focus enters the appropriate heading, and native modal isolation prevents background interaction. Close, safe Escape and outside-backdrop clicks request the same guarded dismissal. Closing restores focus to the opening control when it still exists, with Add Record as the fallback for direct links.

Uncontrolled form changes and selected files mark a draft dirty. Unsaved form fields, pending rename fields and selected evidence require confirmation before discard. Saves and document mutations/transfers block dismissal until they finish; the dialog explains why. Browser reload/leave uses the platform's beforeunload warning when there is unsaved or in-flight work. Confirmed saved records and successful evidence are never rolled back on a file failure. Open saved record resumes the existing verification/deletion/reselection workflow without posting a duplicate parent. No automatic transfer retry is introduced.

Opening a directory item pushes its ID-based URL; entering Create pushes `action=create`. Saving replaces the current modal URL with its saved record ID. UI close replaces only record/attachment/create parameters, preserving unrelated query parameters and fragments. Back closes a modal and Forward reopens its validated, authorized target. Dirty Back navigation is confirmed and a rejected navigation restores the current draft/history position. Entries created outside this module have no reliable ordinal; cancellation safely restores the current URL rather than assuming a history distance. Newer modal requests abort older record reads. No file is downloaded simply by opening a modal or deep link.

Existing `/library?record=<id>` and `/library?record=<id>&attachment=<id>` URLs remain refreshable. Documents beyond the first metadata page are fetched by exact ID and highlighted. Renames do not change IDs. Missing/foreign/malformed targets stay unavailable, and every content or mutation endpoint independently rechecks authorization.

## Preview review

Use authorized disposable beta data; these are manual review steps, not authorization for an agent to access or delete Firebase data.

1. Check header, real record totals, unavailable document total, single filter card and directory in each theme/density at mobile, tablet and desktop widths.
2. Search by text, change category/status/sort and traverse pages/keyword segments. Verify filtering resets cursors and sparse segments never imply complete results.
3. Click a title or View icon, test Edit/Copy Link and More → Archive/Restore separately, close by Escape/close button/backdrop, and verify background isolation, focus return and body scroll restoration.
4. In Create/Edit, change fields or select evidence. Cancel discard, then confirm discard. Use Back/Forward with clean and dirty dialogs. Verify URLs preserve unrelated state.
5. Create with optional files, including a controlled failed upload; verify the saved parent/successful files remain, dismissal is blocked during transfers, and recovery uses the saved record without duplicate creation. Retry verification or remove an incomplete attempt before reselecting that file.
6. Open copied record/document links in a fresh tab, refresh, rename and reopen. Check archived parents, exact documents beyond 25 metadata rows, unavailable targets, file actions and no automatic content requests.

Automated coverage uses synthetic stores and local browser fixtures; it does not verify live Firestore index availability, signed-transfer CORS or actual Firebase data. Production security rules, private paths, signed transfer endpoints and cleanup behavior are unchanged.

## Global Tags

[Stage 3H](global-tags.md) adds owner-scoped registry IDs, record tag selection, a single tag filter and lightweight Manage tags navigation. Names resolve in batches; legacy free-text labels remain separately visible and are not inferred to be IDs. Tag filtering is server-side before pagination and uses the additional collection indexes documented there; no indexes have been deployed by this change.
