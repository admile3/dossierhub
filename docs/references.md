# Shared References and Deep Links — Stage 3E

## Implemented scope

This stage adds read-only item identity, authorized resolution, stable navigation and reusable selection UI. It stores no relationships, workspace-to-record associations, mentions, backlinks, file copies or new schema fields. Existing record ownership, IDs, private transfers, archive/restore and attachment cleanup remain unchanged. No index, environment variable, dependency or infrastructure change is required.

`src/schemas/reference.ts` exports `itemReferenceSchema`, the discriminated `ItemReference` union and `referenceHref`:

```ts
// Existing immutable identifiers, without any owner or data/storage path.
{ type: "academicRecord", id: "<20-character record ID>" }
{ type: "supportingDocument", recordId: "<parent record ID>", id: "<32-character attachment ID>" }
```

Both variants are strict Zod objects. Extra fields, arbitrary paths, signed URLs, ownership selectors, missing parent IDs and unknown types are rejected. Future entity types must extend validation, authorization, resolution and navigation deliberately; no generic path resolver exists.

## Resolution and authorization

`resolveItemReference(unknown)` is server-only and returns exactly a reference, type, display title, status, availability and navigation destination. Available status is the record's `active`/`archived` lifecycle, including for documents under archived records. Unavailable summaries have generic labels, `status: unavailable` and `href: null`; missing and foreign records are indistinguishable. Deleted, deleting, failed, pending and finalizing documents are unavailable for reference selection. A valid ready document retains its current display name.

The resolver reuses `readAcademicRecord` and the metadata-only `readAttachmentReference` repository helper. Every lookup verifies the current session and active account, derives paths from that owner, and validates stored identity/ownership/schema. Document resolution checks the parent before reading its nested metadata. Ready metadata is allowlisted and validated. No UID from a reference, URL or active-workspace selection determines authorization.

`POST /api/references/resolve` accepts the reference object directly. It uses existing exact-Origin, bounded JSON-body, no-store response and server error-handling conventions. Malformed references return 400, invalid sessions 401, unavailable accounts 403, unsupported record versions 409 and operational failures generic 503. Missing/deleted/not-ready targets return a normal unavailable resolution; outages are not disguised as missing data.

The public resolver never returns filenames, ownership, storage paths, generations, hashes, operation IDs, leases, cleanup timestamps, maintenance errors or file-transfer URLs. `resolveLibraryReference` is a separate server page adapter that also supplies the authorized record and safe ready attachment DTO to the existing Library UI. `GET /api/academic-records/{recordId}/attachments/{attachmentId}` returns only the ready public attachment DTO for precise highlighting; unavailable documents return 404. Its `error` is null, never an internal maintenance error. All download/view requests still run the existing independent authorization, generation and object-metadata checks.

Resolution is metadata-only: a ready journal does not independently prove the Storage object still exists. Opening a reference performs no Storage request, signed-URL generation, file download, lifecycle mutation or repair.

## Deep-link contract

| Target              | Stable relative URL                                    |
| ------------------- | ------------------------------------------------------ |
| Record              | `/library?record=<recordId>`                           |
| Individual document | `/library?record=<recordId>&attachment=<attachmentId>` |

Links contain immutable IDs, never mutable titles or signed grants. The Library server page validates the complete target on every fresh request, then resolves it separately from the first 25 library results. It seeds the existing record-detail modal; an archived target initializes the archived list view. The authenticated shell and localized Library loading boundary remain in place. Closing the modal clears record/attachment/create intent from its URL; native History updates keep the list mounted. Back/Forward restores validated targets through owner-authorized APIs. Dirty forms or selected files require discard confirmation, and active saves/transfers prevent dismissal.

An exact document is fetched by ID independently of attachment-list pagination and pinned/highlighted once at the top of its parent's attachment list, with focus moved to its heading. No automatic pagination scan is needed. A metadata refresh after mutation removes a deleted target instead of reinserting stale list data. A missing document can still show its authorized parent, with an unavailable message. A missing/foreign record shows a generic unavailable message and the ordinary owned Library. Malformed or repeated target IDs and attachment-without-parent links open no target. Target navigation takes precedence over a conflicting create intent; existing category and create links remain supported.

Following a deep link or reloading its URL repeats authorization; it does not require prior in-memory selection. Opening a URL never opens a new file tab. Users must explicitly choose View or Download through the unchanged private content endpoints.

Record titles and directory rows open the existing detail modal. Use **Copy link** in record details or ready document cards to obtain the canonical item URL, or follow a resolved Reference Link. Filter/editor state is not encoded as an item reference or promised as a bookmark snapshot.

## Reusable UI

- `ReferenceLink({ resolution })`: semantic internal link with record/document icon and current resolved title, archived context, or an unavailable non-link label. It disables speculative prefetch. Resolve on the server or through the API before passing the result; handle operational errors separately.
- `ReferencePicker({ onSelect, onCancel?, allowDocuments? })`: account-wide record browse/search and optional document selection. `onSelect(reference, summary)` returns a validated structured reference and available summary after server revalidation, not a title string or persisted association. Archived records are supported. Non-ready documents cannot be selected.
- `CopyReferenceLink`: copies an absolute same-origin canonical URL, with a manual-copy fallback if clipboard access is blocked. Copying a link grants no access.
- `OpenReference` remains a reusable navigation-only picker integration for future consumers. Its demonstration control has been removed from the primary Library page; ordinary module search opens record modals. No sidebar module was added. Wording such as **Link Existing Evidence** is reserved for future contexts that actually persist a reference.

Search runs only on explicit submission, reusing the Library's bounded owner-scoped queries: up to 25 results, at most 200 inspected record candidates per keyword segment, and explicit continuations when more remain. Sparse/empty segments never imply complete no-results. Document choices use the existing 25-item metadata pages for the chosen parent; there is no global attachment-content search. Picker controls are native inputs/buttons, with visible loading/error/empty states, focus on view changes and cancellation support. No keystroke-based unbounded reads occur.

## Preview verification

Use an authorized private-beta account and disposable files. These steps are for manual Preview review; implementation validation used local synthetic fixtures and did not access Firebase data.

1. Open an active record by its title or row, choose Copy link, paste the URL into a new tab, and refresh. Confirm the same record opens even if it is outside the first list page.
2. Rename the record, reopen the original URL, then refresh. Confirm the updated title and unchanged ID-based URL.
3. Copy a ready attachment's link, open it in a fresh tab and refresh. Confirm its parent opens and that exact attachment is highlighted, including when it is beyond the first 25 attachments. No download or file-view tab should start.
4. Rename the attachment and reopen its original link. Then archive/restore the parent and reopen again. Confirm current labels, archived context and preserved evidence.
5. Open and close a record modal using keyboard controls, then use browser Back/Forward. Closing removes only modal-specific URL parameters, preserving category and unrelated navigation state. The reusable picker is covered by automated component tests and is no longer demonstrated on the Library page.
6. Open a link already known to be unavailable, or substitute a valid-format missing attachment ID under an owned parent. Expect an unavailable document message without highlighting another file. Deletion recovery is tested with local synthetic fixtures; this stage does not authorize deleting Preview data.
7. Sign out before opening a saved URL: expect the existing login redirect. In another authorized account, the same target must be unavailable, with no foreign title or file access. Invalid IDs/repeated parameters should show an invalid-link message.
8. Check desktop/mobile, collapsed sidebar, all themes and densities. Ordinary Library search, forms and attachment actions should remain usable.

## Future boundaries

References are live identities, not frozen evidence versions or permission tokens. Labels can change and targets can become unavailable between resolution, selection and opening; every subsequent server operation rechecks access. A picker callback is not authorization to create a relationship.

Before Requirements, narratives or dossiers persist evidence dependencies, separately implement source-and-target validation, reference-aware deletion/retention and impact handling. Submitted dossiers need explicit immutable version/hash snapshots. Workspace-local types must validate workspace ownership/associations independently; this stage creates no workspace membership. Tags, Calendar, mentions, backlinks, rich text, file reuse/version registries and relationship persistence remain future work.
