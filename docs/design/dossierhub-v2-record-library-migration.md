# V2-G.1 — Record Library audit and V2-G.2 plan

Status: **V2-G.2 implemented; awaiting Preview approval.** The source audit below
records the pre-migration implementation at
`1fcdba79cc884784944837e48177a0d0e582f19e`; proposed sections remain the G.1 plan,
not a description of that older code. G.2 began from
`4a492e4bb434116bacbd04eaa72b226b609bdcda` with the supplied approved Library
mockup and explicit approval for parent-first in-place recovery.

## G.2 implementation outcome

- The existing V2-F header remains. Total/Active aggregates drive two compact cards;
  no document total is fabricated. List/cards share page data, query, selection and
  cursor semantics. View preference is browser-local; true evidence presence opens
  Attachments without a count; unknown stays explicit.
- Library uses one resizable record workspace with four sections and a mounted,
  controlled draft/file queue. Existing modal previews and stable ID/deep-link
  contracts remain. Links exposes existing external URLs and Copy Link, not new
  persisted relationships. Registry creation is staged until Save, with confirmed
  tag identities cached for retry. Metadata/auth/lifecycle services are unchanged.
- Shared `externalDirty` covers files and pending document renames; `saveAndLeave`
  uses the same pending intent as confirmation Save & Exit. `saveAvailable` retains
  safe Keep/Discard decisions for a pending rename requiring its own action. Existing
  `externalHistory` keeps Library's URL controller as the only Back/Forward owner.
- The parent ID is retained and its URL replaced immediately after confirmed save.
  Failed uploads remain selected; retry reuses the original reservation/grant or
  verification step and recognizes ready metadata after an ambiguous completion.
  Successful files are not uploaded again. Unknown reservation/create responses
  block blind recreation and require inspection; expired grants/terminal failures
  require explicit recovery/deletion and reselection. Discard never rolls back saved
  records, registry tags or successful evidence. Local files do not survive reload.
- Validation is targeted tests, scoped lint/format, typecheck and actual-component
  synthetic browser checks at 1920/1280/768/375px across theme/density settings.
  No live Firebase/cloud verification, full test suite or production build is
  implied. See [current UI behavior](../record-library-ui.md).

## Historical G.1 plan

Use the [official standard](dossierhub-design-standard.md) and
[existing V2 foundation](dossierhub-v2-visual-foundation.md), not a parallel system.

## Existing architecture and preservation contract

| Source                                                                                                                                                                             | Current behavior to preserve                                                                                                                                                                                                                                                                                                                                                                                                                                                     |
| ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| [Library controller](../../src/features/library/library.tsx), [history](../../src/features/library/modal-history.ts), [navigation](../../src/features/library/navigation.ts)       | Owns directory state, selected record, create/edit modal, URL/history, abortable detail requests and focus restoration. `previewOnly`, `RecordPreviewHandle` and contextual callbacks serve other modules; preserve their integration contract.                                                                                                                                                                                                                                  |
| [Record schema](../../src/schemas/record.ts), [form](../../src/features/library/record-form.tsx)                                                                                   | All eight categories share one validated form, not separate category-specific schemas. Required category/title/accomplishment date; optional description, start/end dates, organization, collaborators, external URL and registry tag IDs. Preserve field limits, date ordering, HTTP(S)-only URL validation and server field errors.                                                                                                                                            |
| [Record data](../../src/lib/data/academic-records.ts), [HTTP boundary](../../src/lib/http/records.ts)                                                                              | Verified session and active account on every operation; owner-derived `users/{uid}/academicRecords` collection. Strict input and transactional tag authorization. Create active records; edit fields; archive/restore changes status without moving records or deleting attachments. Preserve existing request protections and error responses.                                                                                                                                  |
| [Query validation/cursors](../../src/schemas/record.ts), [query matching](../../src/features/library/query.ts), record data                                                        | Active/archived scope, category and one registry tag filter precede pagination. Server global sort by accomplishment date ascending/descending or stored title ascending, with document-ID ascending tie-breaker. Default 25 records; query/owner-bound validated cursors. Preserve current title ordering rather than claiming locale-aware collation.                                                                                                                          |
| Record data and Library controller                                                                                                                                                 | Explicit keyword submission searches title, description, organization, collaborators, resolved tag names and legacy labels using case-insensitive literal substring matching. Each request scans at most 200 candidates in matching global order, returning up to 25 results and a continuation. Sparse/empty intermediate pages are not definitive absence. Preserve Continue search, scan feedback, previous/next navigation, query-change resets and invalid-cursor recovery. |
| [Summary](../../src/features/library/library-summary.tsx), record data                                                                                                             | Total and Active use owner-scoped Firestore count aggregates across the account, independent of directory filters/page/workspace. Aggregate failure produces unknown, not zero. Supporting Documents currently has an explicitly unavailable count.                                                                                                                                                                                                                              |
| [Directory](../../src/features/library/record-directory.tsx), [evidence lookup](../../src/lib/data/record-evidence.ts)                                                             | Table/list only today; no card view or selected-row prop. `evidencePresence` is true/false/null, not a count. Lookup is bounded to the current page, validates ready attachment identities/paths and returns unknown on limits/errors. True means valid ready metadata exists, not a fresh Storage existence check. The current paperclip is not a button.                                                                                                                       |
| [Tags](../../src/features/tags/tag-picker.tsx), [record detail](../../src/features/library/record-detail.tsx)                                                                      | Stable registry IDs and resolved labels; unavailable/archived tags and unassigned legacy labels remain distinct. Record form currently allows independent immediate registry creation. Do not reinterpret legacy text as assignments or alter normalization/ownership.                                                                                                                                                                                                           |
| [Reference picker](../../src/features/references/reference-picker.tsx), [reference resolver](../../src/lib/data/references.ts), [reference schema](../../src/schemas/reference.ts) | Authorized stable record/document navigation and deep links. Requirements/Calendar own their references to canonical records. A record has an external URL, not a general saved related-record relationship field. Picker navigation does not create a relationship.                                                                                                                                                                                                             |
| [Modal](../../src/features/library/record-modal.tsx), Library controller                                                                                                           | Focus isolation/restoration, guarded dismissal, target-document loading beyond the first attachment page, preserved originating context and contextual Open in Record Library. Current Library uses dirty/busy refs, `window.confirm` and native unload protection; it does **not** yet use `usePanelDraft` or Save & Exit.                                                                                                                                                      |

Records remain **account-wide**, independent of the selected academic workspace.
No workspace-ID filter, schema migration, new status/category, backlink collection
or hard-delete operation belongs in this migration. Existing archive/restore,
edit, Copy Link and supporting-document actions must remain reachable.

## Attachment lifecycle: existing, not proposed infrastructure

Sources: [selection](../../src/features/attachments/file-selection.tsx),
[upload orchestration](../../src/features/attachments/upload-files.ts),
[attachment UI](../../src/features/attachments/attachments.tsx),
[metadata service](../../src/lib/data/attachments.ts),
[storage](../../src/lib/files/storage.ts),
[byte validation](../../src/lib/files/validate.ts),
[lifecycle](../../src/lib/files/lifecycle.ts),
[reconciliation](../../src/lib/files/reconciliation.ts). Operational configuration
and test limitations remain in [supporting documents](../supporting-documents.md)
and the [controlled test plan](../reconciliation-test-plan.md).

1. **Selection:** Browse/drop supports multiple browser `File` objects, names,
   sizes and removal; deduplicates by name/size/lastModified. Client checks reject
   empty files, unsupported extensions and files over 25 MiB (UI: 25 MB).
   Supported formats remain PDF, DOCX, PPTX, PNG and JPEG. This is convenience
   validation; server validation remains authoritative.
2. **Parent first:** selection can precede record creation, but reservation and
   transfer cannot. Every attachment service authorizes an existing parent via
   `readAcademicRecord`. The current create form saves the record once, retains
   its returned ID, then uploads selected files sequentially. No supported
   pre-parent Storage staging API exists. A Firestore transaction cannot make
   record creation, browser transfer and final verification atomic.
3. **Reserve before transfer:** the server derives UID/parent/attachment ID and
   writes a pending journal before issuing a five-minute signed POST policy.
   For base `users/{uid}/academicRecords/{recordId}/attachments/{attachmentId}`,
   staging is `attachment-staging/{base}/upload`; final is `{base}/versions/1`.
   The client never supplies a trusted UID or object path. Size/type policy,
   private/no-store metadata and blank Firebase download token are preserved.
4. **Complete:** the authorized completion endpoint claims a ten-minute operation
   lease, checks size and detected content MIME against extension, pins object
   generation, copies to the immutable final path with create-only precondition,
   and commits ready metadata including generation/hash. Recovery can recognize
   an existing final copy. Ready responses are idempotent. Invalid bytes fail;
   transient failures remain tracked for verification/recovery. Byte detection
   is not malware scanning or evidence-content validation.
5. **Use:** only ready documents can rename or obtain signed access. Download
   checks the pinned final generation and size, then issues a 60-second signed
   GET. PDF/PNG/JPEG can preview inline; Office files download. Display-name
   changes do not change object identity. Private bucket public-access prevention,
   uniform access, deny-by-default client rules and server ownership stay intact.
6. **Delete/retain:** confirmed deletion claims a lease, marks deleting, removes
   final and staging generations, then retains a deleted tombstone. Failed
   deletion remains unavailable and retryable. Archive/restore of the record
   retains ready evidence; the worker removes staging for ready journals, never
   their final objects merely because the parent is archived. There is no separate
   attachment archive/restore lifecycle to invent.
7. **Delayed cleanup:** initial eligibility is upload-policy expiry plus one hour;
   deleted tombstones remain eligible for replay cleanup and are rescheduled.
   Active leases defer processing, expired leases permit recovery, operation
   tokens/state/due-time checks protect concurrent transitions. Worker scans are
   bounded/multi-batch, coordinated by a Firestore run lease, with retry reporting
   and malformed-journal quarantine. Storage failures or capped generation lists
   must not be reported as completed deletion. Cleanup timestamps do not schedule
   execution: separately approved apply runs and monitoring are needed over time.

Existing partial-upload handling preserves the saved record and successful files,
freezes the saved form and offers **Open saved record** recovery. Upload results
contain files/messages, not reservation IDs. A lost reserve/complete response can
be ambiguous; refreshing authorized attachment metadata is safer than automatically
re-reserving. No UI migration should remove journals, bypass verification, retry
an unknown parent POST blindly, or promise that Discard rolls back durable writes.

## Proposed V2-G.2 composition

These names describe proposed module composition, not new shared exports:

```text
Library controller (existing API/history integration retained)
└─ WorkspaceFrame (existing shared sizing/resizing)
   ├─ main: PageHeader → compact Total/Active statistics
   │        → ModuleToolbar + DirectoryToolbar → list OR card directory
   │        → existing pagination/search continuation
   └─ WorkingPanel: record title/badges/actions
        → Details | Attachments | Links | Tags
        → one scrolling body + stable save/navigation footer
```

The panel starts beside the page header, not below statistics/filters. Reuse
`WorkingPanel`/`WorkspaceFrame` from
[workspace-frame.tsx](../../src/components/shared/workspace-frame.tsx), shared
[visual primitives](../../src/components/shared/visual.tsx), `PageHeader`, existing
buttons, `RecordBadges`, `LocalTimestamp`, `TagPicker`, `FileSelection`, document
rows/menus, `CopyReferenceLink`, `ReferencePicker` and `LinkedRecordRow` where
applicable. Refine module content/props rather than copy shared components.
Retain `RecordModal` for cross-module in-place previews and focused selections;
share record content/editor logic between hosts, not a second persistence path.

### Browse presentation

- Total and Active retain account-wide labels and aggregate semantics. Use two
  compact cards; omit a document-total card unless it honestly says unavailable.
  A loaded-page count of records with evidence is neither an attachment count nor
  an account total. Do not add an aggregate service/index just for this redesign.
- One toolbar owns submitted keyword, category, status, registry-tag and sort
  controls. Preserve existing query semantics; no duplicate search interface or
  automatic whole-library read. Keep reference navigation visually secondary.
- Functional List/Card controls switch presentation of the **same loaded page**,
  selection, query, ordering and continuation. Cards wrap long titles and show
  real date/category/status; no invented excerpts, fields or counts. Switching
  views does not refetch or reset pagination. Both retain edit/archive/restore.
- Add selected styling keyed by record ID in both views. Selection opens the
  shared panel without losing filters, cursor history or list scroll. Successful
  mutations refresh affected data/summary; restart pagination when membership or
  sort position changes rather than splice into an assumed global position.
- True evidence presence: accessible paperclip **button**, without a number.
  False: no evidence indicator. Unknown: retain explicit unknown presentation,
  never imply zero. A separate Open Attachments action may still be available.
  Clicking a paperclip opens that authorized record and selects Attachments;
  it must not nest inside another button or trigger a second row action.
- Preserve record/document URL contracts (`record`, `attachment`, create action),
  including direct document resolution beyond the first 25 attachments. Section
  selection can be local state; no new public URL contract is required. Cross-module
  document previews continue to focus the intended document and restore context.

### One record workspace, four sections

| Section     | Proposed presentation and behavior                                                                                                                                                                                                                                                                                     |
| ----------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Details     | Current title/category/status, readable dates, description, organization, contributors and secondary technical metadata. Create/edit uses the current validated fields; no new workflow statuses.                                                                                                                      |
| Attachments | Existing rows/actions, paginated loading, direct-document targeting and upload selection/progress. Before parent save, explicitly say files are selected and will upload after saving; never label them ready.                                                                                                         |
| Links       | Existing external URL, Copy Link and authorized find/open navigation. Clearly distinguish navigation from saved relationships. Do not invent saved record-to-record links, backlinks or a new relationship schema.                                                                                                     |
| Tags        | Existing registry picker, removable selections and separately labeled unassigned legacy values. Preserve archived/unavailable handling. Use its existing staged `onCreate` capability for draft creation rather than a duplicate picker; explain any confirmed tag creation that survives a later record-save failure. |

Section changes preserve one mounted draft/file queue and do not invoke leave or
save. On validation failure select/reveal the relevant section and focus its first
invalid field. Avoid nested forms. Enter/read-only → Edit, nested preview return,
Close, selection changes, sidebar/workspace navigation and Back/Forward must use
the same guarded continuation, with only one active modal focus trap.

## Coordinated creation/editing and generic lifecycle work

**Presentation change:** move complete fields/actions into the working panel.
**New behavior:** shared Save & Exit adoption, draft-preserving section switching,
functional cards/clickable evidence indicators and in-place post-create recovery.
Pre-save file selection and parent-first uploads already exist.

Reuse [usePanelDraft](../../src/components/shared/use-panel-draft.ts) for validation,
duplicate-submit prevention, save errors and pending navigation. Keep the Library
URL controller as the single history owner using the shared `externalHistory`
contract; remove superseded Library-only dirty confirmations as adoption lands.
Do not mount competing modal-history and draft-history guards.

The smallest proposed shared extension is an **external dirty contribution**
(analogous to existing `externalBusy`) for selected files/unfinished recovery.
Files serialize as `{}` under the hook's JSON baseline comparison; putting `File[]`
in that baseline is insufficient. Keep files and confirmed IDs module-owned; the
shared hook must only combine generic dirty/busy signals for all leave paths.
Audit explicit discard/reset so removing a file, renaming a selection or completing
recovery updates that signal correctly. No Firebase or attachment model enters
the hook. Existing async `save` success/failure and pending-intent ref can coordinate
the workflow; do not add a second guard or assume a new workflow engine is needed.

Recommended module save sequence:

1. Validate the **whole** record and selected files before writes; resolve staged
   tags using established registry operations, retaining confirmed IDs on retries.
2. For a new record, POST once and retain the confirmed parent ID immediately.
   For an existing/confirmed parent, use the existing authorized update only when
   record fields need persistence. Never repeat create because a later upload or
   UI refresh failed. A lost create response remains an existing ambiguity: offer
   Library inspection rather than an automatic duplicate POST.
3. With a known parent, reuse `uploadEvidence` sequential transfer/completion.
   Keep the panel mounted and show per-file phases. Guard section-independent
   exit/selection while writes are running. No background transfer after dismissal.
4. Confirmed successes stay saved. Refresh authorized metadata after partial or
   ambiguous outcomes; expose the existing Verify/Delete recovery actions for
   tracked non-ready entries. Preserve failed selections in the module queue
   where safe. Do not automatically reserve again for an uncertain outcome.
   If finer progress/recovery needs reservation IDs, extend the **existing upload
   helper's result contract** narrowly and test it; do not duplicate its pipeline.
5. Save resolves successfully only when requested work is confirmed complete.
   On failure reject through the existing shared save contract, retain parent ID,
   draft/files and pending intent, and distinguish “record saved; evidence needs
   attention” from “record not saved.” Do not let a refresh failure imply that a
   durable save rolled back. Retry reconciles known outcomes before new writes.
6. Save keeps the workspace open. Save & Exit resumes the original continuation
   only after confirmed success. Keep Editing retains everything; Discard abandons
   only unsaved selections/edits, never deletes a saved record/successful evidence.
   After partial persistence, confirmation must disclose that durable data remains.
   Do not silently treat partial upload success as permission to leave.

An explicit leave-with-failed-files acknowledgement may be useful, but needs UX
approval before introducing a fourth action or changing the shared three-action
dialog. Until then, Keep Editing/recovery or informed Discard is the safe route.
No durable browser file queue, new pre-parent upload endpoint, transaction spanning
Storage, server idempotency schema or scheduled cleanup change is proposed.

## Implementation order and acceptance gates

1. **Browse foundation:** compose existing header/statistics/toolbar in the frame;
   implement list/cards, selection and evidence-section targeting using unchanged
   page data. Verify sparse search/unknown evidence states and all existing actions.
2. **Shared record workspace:** extract reusable record body/editor sections,
   preserve preview host/ref/URL integrations, adopt one shared draft/history
   lifecycle with the minimal external-dirty extension. Do not duplicate modal
   controllers or migrate unrelated modules.
3. **Coordinated evidence save:** retain confirmed parent/attachment outcomes,
   implement in-place partial recovery, staged tag retry tracking and Save & Exit
   completion semantics. Preserve server/storage/lifecycle code unless a separately
   approved defect requires a narrowly tested change.
4. **Focused acceptance:** compare against the confirmed Library image and V2 kit;
   verify desktop split, panel resizing, narrow panel-only mode/return focus, theme,
   density, loading/error and keyboard behavior. Report actual checks, then pause.

### Focused G.2 tests (not executed by this documentation stage)

- Extend `library-ui`, `library-modal`, `library-route`, `record-directory`,
  `record-presentation` and `reference-ui` tests: list/card parity, selection,
  paperclip target, deep links, contextual previews and focus/scroll restoration.
- Preserve `library-query`, `academic-records`, `library-summary`, `record-evidence`
  and schema coverage: server ownership/active-account rejection, registry IDs,
  archive retention, stable cursor order/reset, bounded empty continuation and
  unknown counts/presence. Re-run immediate integrations, not the entire suite.
- Extend `panel-draft`, `attachment-ui` and Library creation tests: files-only
  dirtiness, section switching, all three exit actions, pending selection/Back,
  duplicate submits, validation, failed parent save, confirmed-parent/upload
  failure, lost completion response, retry without duplicate create/upload,
  durable-success/refresh failure, unmount and in-flight dismissal protection.
- Retain existing attachment service/storage/byte-validation and reconciliation
  tests. Run targeted ones if orchestration touches their integration contracts;
  do not reproduce lifecycle logic in UI tests. Emulator checks cannot establish
  real IAM, signing/CORS or complete noncurrent-generation behavior. No live data
  writes or worker executions are authorized by this plan.
- Proportionate lint/type/format checks; no full suite/build by default. Browser
  acceptance at 1920/1280/768/375px, Light/Dark/System, Comfortable/Compact:
  readable toolbar/card wrapping, stable action targets, no horizontal overflow,
  visible focus, keyboard section/view controls, focus restoration and reduced
  motion. Panel-only navigation must return to the same browsing context.

## Risks and approvals before implementation

- **Visual reference:** confirm the specific approved Library mockup; the textual
  target above is recorded, not a claim of image-level comparison.
- **Workflow approval:** approve parent-first in-place recovery and explicit
  durable-write messaging; decide whether an additional leave-with-failures flow
  is needed. Browser-only selected files do not survive reload; preserve native
  unload warning rather than promising resumable uploads.
- **Data honesty:** approve presence-only indicators/two authoritative stats and
  Links limited to existing capabilities. Counts/persistent relationships require
  separate design/data approval and are outside G.2.
- **Compatibility:** shared external-dirty changes must preserve Requirements and
  Calendar draft guards; contextual Library previews remain supported. Current
  create/update has no new compare-and-swap or create-idempotency guarantee; do not
  silently promise either during a presentation migration.
- **Operations:** this audit verifies repository behavior only, not deployed
  indexes, credentials, CORS, IAM, scheduler or cleanup execution. Existing
  reconciliation deployment/monitoring prerequisites remain separate operational
  work. G.2 requires no schema, rules, index, bucket/lifecycle or infrastructure
  change; propose any unexpected requirement for approval rather than deploying it.

The historical G.1 stage changed documentation only. G.2 is now implemented as summarized above; pause for Preview approval before further migration.
