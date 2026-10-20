# Record Library module

The authenticated Library uses an academic blue/slate module header with Add Record, three account summary cards, one search/filter card and a compact directory. Record titles have a stretched click target across the row; Edit and Archive/Restore remain separate controls above that target. The Reference Picker and resolver remain reusable but have no demonstration control on this page. No data schema, authentication, document lifecycle or workspace ownership changes accompany this redesign.

## Summary counts

`readLibrarySummary` uses the existing session/active-account guard and `users/{session.uid}/academicRecords` repository boundary. Two Firestore `count()` aggregates filter stored `ownerUid` to the session owner; Active adds `status == active`. They count the complete collection, not 25 displayed records, and do not download record contents. The total includes active and archived records. Counts ignore the current list filters and workspace selection.

Counts load in parallel with the first bounded list page and refresh after this UI saves, archives or restores a record. They are point-in-time reads, not real-time subscriptions; changes in other tabs may require a page refresh. Aggregate/index failures display Unavailable rather than zero. Session/account failures remain errors. The no-store `GET /api/academic-records/summary` accepts no ownership selector and returns only the two counts.

Supporting Documents explicitly shows Unavailable with “Account-wide count not yet available.” The current nested metadata repository has no efficient parent-authorized account-wide document aggregate. This stage does not introduce a collection-group index, per-record fan-out, counter persistence or new infrastructure just to fill that card. A record's actual evidence remains visible in its detail modal. Existing Firestore field indexes must be enabled for record count queries; if a project's index configuration cannot serve an aggregate, the card fails honestly. No index deployment or cloud configuration changes were performed.

## Search and directory

Status, category and sort changes apply immediately and reset pagination. Keyword search uses explicit Search/Enter submission or a deliberate filter change, avoiding an unbounded or repeatedly restarted full-library search on each keystroke. Clear filters resets text/category/sort while preserving the chosen Active/Archived view.

Existing server-side category/status/global ordering, stable cursors, 25-result pages and at most 200 keyword candidates per segment remain unchanged. Page information describes only the current page/segment and whether more traversal remains; it never uses the global summary as a filtered-result total. Empty keyword segments offer continuation when more records remain.

## Modal management and History

`RecordModal` uses native `dialog.showModal`, the shared focus-wrapping helper, a dimmed/blurred backdrop, a scrollable responsive surface and body scroll locking. View, Create and Edit use the same dialog. Focus enters the appropriate heading, and native modal isolation prevents background interaction. Close, safe Escape and outside-backdrop clicks request the same guarded dismissal. Closing restores focus to the opening control when it still exists, with Add Record as the fallback for direct links.

Uncontrolled form changes and selected files mark a draft dirty. Unsaved form fields, pending rename fields and selected evidence require confirmation before discard. Saves and document mutations/transfers block dismissal until they finish; the dialog explains why. Browser reload/leave uses the platform's beforeunload warning when there is unsaved or in-flight work. Confirmed saved records and successful evidence are never rolled back on a file failure. Open saved record resumes the existing verification/deletion/reselection workflow without posting a duplicate parent. No automatic transfer retry is introduced.

Opening a directory item pushes its ID-based URL; entering Create pushes `action=create`. Saving replaces the current modal URL with its saved record ID. UI close replaces only record/attachment/create parameters, preserving unrelated query parameters and fragments. Back closes a modal and Forward reopens its validated, authorized target. Dirty Back navigation is confirmed and a rejected navigation restores the current draft/history position. Entries created outside this module have no reliable ordinal; cancellation safely restores the current URL rather than assuming a history distance. Newer modal requests abort older record reads. No file is downloaded simply by opening a modal or deep link.

Existing `/library?record=<id>` and `/library?record=<id>&attachment=<id>` URLs remain refreshable. Documents beyond the first metadata page are fetched by exact ID and highlighted. Renames do not change IDs. Missing/foreign/malformed targets stay unavailable, and every content or mutation endpoint independently rechecks authorization.

## Preview review

Use authorized disposable beta data; these are manual review steps, not authorization for an agent to access or delete Firebase data.

1. Check header, real record totals, unavailable document total, single filter card and directory in each theme/density at mobile, tablet and desktop widths.
2. Search by text, change category/status/sort and traverse pages/keyword segments. Verify filtering resets cursors and sparse segments never imply complete results.
3. Click a row/title, test Edit and Archive/Restore separately, close by Escape/close button/backdrop, and verify background isolation, focus return and body scroll restoration.
4. In Create/Edit, change fields or select evidence. Cancel discard, then confirm discard. Use Back/Forward with clean and dirty dialogs. Verify URLs preserve unrelated state.
5. Create with optional files, including a controlled failed upload; verify the saved parent/successful files remain, dismissal is blocked during transfers, and recovery uses the saved record without duplicate creation. Retry verification or remove an incomplete attempt before reselecting that file.
6. Open copied record/document links in a fresh tab, refresh, rename and reopen. Check archived parents, exact documents beyond 25 metadata rows, unavailable targets, file actions and no automatic content requests.

Automated coverage uses synthetic stores and local browser fixtures; it does not verify live Firestore index availability, signed-transfer CORS or actual Firebase data. Production security rules, private paths, signed transfer endpoints and cleanup behavior are unchanged.
