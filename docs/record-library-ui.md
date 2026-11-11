# Record Library module

The authenticated Library preserves its V2-F header and now uses two compact account summary cards, one search/filter toolbar, functional List/Card views and a resizable working panel. Both presentations share the same loaded records, query, selection and cursor history; the browser remembers the view. Titles and View/Edit/Copy Link actions remain independent. More contains Archive/Restore; successful status changes restart pagination and return focus to the directory. No schema, authorization, storage or workspace-ownership change accompanies this migration.

The panel starts beside the header on wide screens and becomes the working view on narrow screens, retaining the mounted directory context. Details, Attachments, Links and Tags preserve one controlled draft and selected files. Links offers the existing external URL and Copy Link; it does not invent persistent record-to-record relationships. Existing contextual previews in Calendar, Requirements and Search keep their modal host and focus safeguards. The Reference Picker/resolver remain reusable without a demonstration picker competing with primary Library actions.

## Summary counts

`readLibrarySummary` uses the existing session/active-account guard and `users/{session.uid}/academicRecords` repository boundary. Two Firestore `count()` aggregates filter stored `ownerUid` to the session owner; Active adds `status == active`. They count the complete collection, not 25 displayed records, and do not download record contents. The total includes active and archived records. Counts ignore the current list filters and workspace selection.

Counts load in parallel with the first bounded list page and refresh after this UI saves, archives or restores a record. They are point-in-time reads, not real-time subscriptions; changes in other tabs may require a page refresh. Aggregate/index failures display a dash with an accessible unavailable label rather than zero. Session/account failures remain errors. The no-store `GET /api/academic-records/summary` accepts no ownership selector and returns only the two counts.

Only Total Records and Active Records cards are shown. No authoritative Supporting Documents total exists, so no account-wide attachment count is displayed. Actual evidence remains available in Attachments.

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

This work does not deploy an index, modify cloud settings, or access Firebase data. Until live verification, no claim is made that Preview is fixed. There is no account-wide Supporting Documents card/count regardless of this index.

## Search and directory

Status, category and sort changes apply immediately and reset pagination. Keyword search uses explicit Search/Enter submission or a deliberate filter change, avoiding an unbounded or repeatedly restarted full-library search on each keystroke. Clear filters resets text/category/sort while preserving the chosen Active/Archived view.

Existing server-side category/status/global ordering, stable cursors, 25-result pages and at most 200 keyword candidates per segment remain unchanged. Page information describes only the current page/segment and whether more traversal remains; it never uses the global summary as a filtered-result total. Empty keyword segments offer continuation when more records remain.

## Working panel, creation and History

Library uses shared `WorkspaceFrame`/`WorkingPanel` sizing, keyboard/pointer resizing,
one body scroller and a stable footer. Section changes retain the draft; validation
reveals the relevant section. `usePanelDraft` owns field/file dirtiness, save state,
Keep Editing/Discard/Save & Exit, native unload protection and contextual navigation.
The existing URL controller owns Back/Forward and resumes the original intent once
approved; no second history guard is mounted. Cross-module previews retain native
modal isolation, guarded close/Escape/backdrop and focus restoration.

File selection is local, not a transfer. On Save, validate first, resolve staged
registry tags, persist the parent, retain its ID/replace the URL, then use the
existing reserve → signed transfer → verify pipeline. Successful files remain saved;
failed files stay selected with recovery instructions. Retry checks the same journal,
recognizes already-ready completion, and reuses its grant/verification step rather
than reserving successful files again. Expired grants or terminal failed journals
need explicit recovery/deletion and reselection. Unconfirmed reservation/create
responses block automatic recreation: inspect the saved Library/journals first.
Confirmed registry tags survive a later record failure and are cached for retry.

Save & Exit completes the pending Close/selection/navigation only after selected
uploads succeed. Active writes block dismissal; partial persistence is disclosed.
Discard abandons unsaved edits/selections, never a saved parent/successful document.
Local files do not survive refresh/restart. Existing document rename retains its own
Save/Cancel action; while unfinished, shared exit offers Keep/Discard rather than
pretending the parent save can finish the rename.

Record/document URL formats are unchanged. Exact document deep links select
Attachments and pin an authorized target beyond the first metadata page. Newer
record reads abort older ones; mutations/content endpoints still authorize separately.
Attachment operations load metadata, never file contents, on section entry.

## Preview review

Use authorized disposable beta data; these are manual review steps, not authorization for an agent to access or delete Firebase data.

1. Check header, real record totals, single filter toolbar and both directory views in each theme/density at mobile, tablet and desktop widths.
2. Search by text, change category/status/sort and traverse pages/keyword segments. Verify filtering resets cursors and sparse segments never imply complete results.
3. Click a title or View icon, test Edit/Copy Link and More → Archive/Restore separately, close by Escape/close button and verify focus return; verify backdrop/isolation for contextual modal previews.
4. In Create/Edit, change fields or select evidence. Cancel discard, then confirm discard. Use Back/Forward with clean and dirty editors. Verify URLs preserve unrelated state.
5. Create with optional files, including a controlled failed upload; verify the saved parent/successful files remain, dismissal is blocked during transfers, and recovery uses the saved record without duplicate creation. Retry verification or remove an incomplete attempt before reselecting that file.
6. Open copied record/document links in a fresh tab, refresh, rename and reopen. Check archived parents, exact documents beyond 25 metadata rows, unavailable targets, file actions and no automatic content requests.

Automated coverage uses synthetic stores and local browser fixtures; it does not verify live Firestore index availability, signed-transfer CORS or actual Firebase data. Production security rules, private paths, signed transfer endpoints and cleanup behavior are unchanged.

## Global Tags

[Stage 3H](global-tags.md) adds owner-scoped registry IDs, record tag selection, a single tag filter and lightweight Manage tags navigation. Names resolve in batches; legacy free-text labels remain separately visible and are not inferred to be IDs. Tag filtering is server-side before pagination and uses the additional collection indexes documented there; no indexes have been deployed by this change.

## V2-G.2 verification scope

Focused tests cover query/authorization integrations, list/card/paperclip selection,
section/file draft retention, parent-first partial failure/retry, pending selection,
Save & Exit, unknown responses and document operations. Browser fixtures render the
actual production components with synthetic APIs and compare open/closed layouts
at 1920, 1280, 768 and 375px, across Light/Dark/System and Comfortable/Compact.
They are not live Firebase signing, CORS, IAM or reconciliation verification. The
worker, rules, indexes and Storage configuration were not modified.

## V2-G.2.1 attachment presentation

Working-panel evidence uses a content-width container query, not the old modal/viewport breakpoint. Rows stack document information above wrapping actions until the evidence region has 40rem for both information and action groups; wider regions use two columns. The heading gives filename and status their own grid cells beside the file icon, so neither the badge nor intrinsic action widths can collapse the filename. Soft breaks at filename separators preserve exact names, with character wrapping reserved for unbroken tokens. Contextual menus stay anchored within the evidence region. Modal row layout and all document operations are unchanged. Directory paperclips use a 24px inline keyboard-focusable target instead of the 44px outlined workspace control, in both list and card views; organization and registry tags retain their existing order below the title.

## V2-G.2.2 directory and section polish

List view now reserves a title line and an organization line, including an aria-hidden blank line when no organization is stored. Long titles/organizations use accessible full text and tooltips with visual ellipsis; no placeholder organization is fabricated. Global Tags are omitted from List rows and retained in Card view, filtering and the working panel. Card rows keep their richer metadata and existing bottom-aligned actions.

The panel reuses shared `PanelSection`/`PanelEmptyState` presentation. Attachments has one heading/upload guidance block; document cards favor display names and label retained original filenames separately. Links presents the existing account-only record reference/Copy Link and an actual external URL or concise empty state. Tags shows actual assigned IDs (or selected draft tags during editing), excludes legacy labels from the count, keeps archived labels visible, and reuses `TagPicker`/Manage Tags with the existing leave guard. Deliberate Edit tags focuses the picker. Resizing, save/recovery, URL/history and server authorization are unchanged.
