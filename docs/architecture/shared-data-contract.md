# Shared data contract — Stage 3C

**Status:** Shared conventions remain proposals except where explicitly marked implemented. Stage 3D has implemented Academic Workspace Management; see [its contract](../academic-workspaces.md). Stage 3E implements the read-only record/document [reference and deep-link core](../references.md); relationships remain future. Stage 3H implements the account-wide [Global Tags foundation](../global-tags.md), including the explicit record tag-encoding transition. Existing behavior below is verified from repository code, not live cloud configuration. Future implementation requires scoped approval. See [module dependencies](module-dependencies.md) for sequencing.

**Stage 3J-B implemented:** [Calendar](../calendar.md) combines bounded Record Library date projections with owner-scoped native appointments at `users/{uid}/calendarEvents/{id}`. Native appointments own date/time fields, optional workspace, stable tag IDs and typed academic-record references; derived record dates are not copied or assigned to workspaces. Day/Event/Record details preserve context through in-place modal transitions. Activity logs, reporting, recurrence and future date sources remain proposals.

## Development-data decision

All existing user-created records, documents, tags and other content are disposable development/test data. Future approved schema transitions need not preserve it or add compatibility migrations. This does not authorize deletion/reset during Stage 3D or removal of working features and safeguards. A future separately approved Tags implementation may replace string labels directly with stable IDs.

## Existing foundations

| Capability        | Implemented contract and source                                                                                                                                                                                                                          | Reuse / boundary                                                                                                                                                                           |
| ----------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Identity          | [Session guard](../../src/lib/auth/session.ts): revoked-session checking, verified email, Google provider; [profile access](../../src/lib/data/user-profile.ts) checks active account                                                                    | Derive UID on the server for every operation; route protection alone is insufficient                                                                                                       |
| Canonical records | [Record schemas](../../src/schemas/record.ts), [data access](../../src/lib/data/academic-records.ts): `users/{uid}/academicRecords/{recordId}`, immutable 20-character alphanumeric ID, `ownerUid`, `schemaVersion: 1`                                   | Account-owned, independent of any workspace/dossier; reuse without copying                                                                                                                 |
| Metadata          | Title, description, category, organization, collaborator names, external URL, registry tag IDs (legacy labels separately), date fields; server timestamps                                                                                                | Eight categories remain authoritative in `recordCategories`; old scaffold `recordDraftSchema` is not the Library contract                                                                  |
| Dates             | Required `accomplishmentDate`, optional `startDate`/`endDate`: valid `YYYY-MM-DD`; optional values are empty strings; end cannot precede start                                                                                                           | Calendar days without timezone conversion; created/updated timestamps are instants serialized to UTC ISO strings                                                                           |
| Record status     | `active` / `archived`; archive/restore preserves identity and attachments                                                                                                                                                                                | No record-delete API; neither status means academic completion                                                                                                                             |
| Evidence          | [Attachment schema](../../src/schemas/attachment.ts), [data access](../../src/lib/data/attachments.ts), [lifecycle](../../src/lib/files/lifecycle.ts): nested record-owned metadata, 32-character hexadecimal attachment ID, immutable version 1 objects | Individual attachment needs parent record ID; no standalone file registry or cross-record reuse yet                                                                                        |
| Recovery          | Metadata journal precedes upload grant; leased finalization/deletion, deleted tombstones, `cleanupAfter`, retries and bounded reconciliation                                                                                                             | Internal lifecycle/maintenance state is not user activity or academic progress; see [supporting documents](../supporting-documents.md)                                                     |
| Discovery         | Owner-scoped Library category/status queries, stable date/title ordering, 25-record pages; keyword continuations inspect up to 200 candidates per request                                                                                                | Literal case-insensitive substring matching across title, description, organization, collaborators and resolved tag names/legacy labels; no global full-text index or exact keyword totals |
| Navigation        | [Shared destinations](../../src/components/shared/navigation.ts): Dashboard and Record Library; [Dashboard](../dashboard.md) uses module metadata for Workspace cards                                                                                    | Dashboard “Workspaces” means navigable modules; the sidebar separately selects persisted academic workspace instances                                                                      |

All data operations use the server-only Admin SDK with explicit authorization; Firestore and Storage client rules deny access. Mutation routes enforce existing request protections and strict input validation. Reuse these boundaries and existing error/loading conventions. Do not introduce client-direct data access as a shortcut for future shared features.

## Implemented reference core and proposed extensions

Stage 3E exports strict `itemReferenceSchema`, `ItemReference` and `referenceHref` from `src/schemas/reference.ts`. The two implemented variants are:

```ts
type ItemReference =
  | { type: "academicRecord"; id: string }
  | { type: "supportingDocument"; recordId: string; id: string };
```

IDs use the existing record/attachment validators. Server-only `resolveItemReference` reuses owner-scoped repositories and returns a minimal available/unavailable summary. `ReferenceLink`, `ReferencePicker` and copy-link controls are implemented. See [the reference contract](../references.md) for API errors, safe metadata, bounded picker queries and Preview checks.

**Future reference targets:** Requirements, native calendar events, tasks, dissertation entries and tenure entries would need explicit union variants, validation and server resolvers before other entities can reference them. The following general relationship shape remains conceptual; there is no generic relationship collection or linking endpoint. Native Calendar events now persist their own typed academic-record reference fields, as documented in [Calendar](../calendar.md):

```ts
type Relationship = {
  source: ItemReference;
  target: ItemReference;
  relation?: "evidenceFor" | "supports" | "dependsOn" | "relatedTo";
  workspaceId?: string;
};
```

Use a discriminated union and per-type ID validation/resolvers, extending it deliberately for future module types. IDs remain immutable, opaque and independent of labels; do not impose one ID format on existing records and attachments. A reference carries neither a trusted UID nor an arbitrary document path, bucket, URL, or collection name. Resolve it under the authenticated owner using a server-controlled type-to-repository map. Future workspace-local item types must resolve and validate their workspace association as well; an item ID is not proof of access.

Before creating/updating a relationship, independently authorize source, target and any workspace under the same active account. Validate relationship type, duplicates, and relevant domain constraints; a `dependsOn` task graph would need cycle checks before enabling that relation. Use transactions where link validity depends on concurrently changing state. References do not grant access or bypass source lifecycle checks. Sharing across accounts is outside this proposal.

Relationship identity should be server-assigned and duplicate links rejected by a stable source/target/type key within the relevant scope. Avoid indefinitely growing relationship arrays on record documents: start with bounded owner-scoped link queries, choosing exact collection paths and indexes with the first approved consumer. No generic graph service is needed.

## Academic workspaces and shared metadata

**Implemented in Stage 3D:** One account can own multiple academic workspaces at `users/{uid}/academicWorkspaces/{workspaceId}`, with immutable ID, owner, type (`phd_defense` / `tenure`), schema version, editable name, active/archived lifecycle and server timestamps. Multiple instances of either type are supported. Selection persists in an account preference. Archiving the selected workspace atomically selects the first remaining active document ID, or clears it if none remain. Missing/stale selections are repaired; restore preserves a valid selection and may establish one when none is valid. Explicit clearing remains respected on ordinary reads. See [workspace management](../academic-workspaces.md) for endpoints, authorization and paging.

**Future:** Each workspace will have independent requirements, milestones and progress; none exist yet. Type is workflow context, not a permission level or a global account role.

Keep existing academic records account-owned at their current paths. Model workspace membership as references/associations, so a record can participate in multiple workspaces without moving or copying it. Evidence references retain their parent record identity. The implemented Library is explicitly account-wide and does not filter on selection. Future workspace-filtered views must explicitly select associations and reauthorize them. A workspace filter is query context, never ownership proof. Exact association persistence/query/index design is deferred until workspace management implementation.

New module entities should consistently define an immutable ID, server-derived owner, schema version, title where applicable, server-created/updated timestamps, explicit lifecycle and validated optional workspace associations. Do not introduce unrelated record changes in Stage 3D; future approved clean schema transitions need not retain disposable test content. Centralize reusable types/Zod validation in the existing schema layer and server repositories in `src/lib/data`; keep module-specific fields in their module. Use UTC instants for audit metadata, calendar dates for dates, and documented serializers at the server/client boundary.

A requirement's assessment belongs to its workspace and requirement identity/version. Linking the same publication to two requirements does not transfer satisfaction, assessor decisions, or progress. Deleting/archiving a workspace must not delete shared records or evidence. Whether it archives or removes its associations and local items needs an approved retention policy.

## Global tags and discovery

**Stage 3H update:** [Global Tags](../global-tags.md) now implements owner identities, uniqueness claims, bounded prefix selection, rename/archive/restore and record ID assignments/filtering. Its normalization and archived-name reservation policies are authoritative for this implemented slice. The merge, cross-module and universal-search material below remains future design; no merge redirects or persistent cross-module relationships exist.

**Implemented in Stage 3H:** Owner-scoped immutable tag IDs, names, normalized uniqueness claims and active/archived lifecycle. The [tag contract](../global-tags.md) specifies Unicode NFKC, whitespace cleanup and English-locale lowercase comparison without accent folding. The record `tags` array holds registry IDs only when the server-written encoding marker is present; legacy labels remain separately visible and are never inferred to be IDs. Transactions enforce uniqueness, and archived names stay reserved.

Autocomplete offers active owner tags with bounded prefix results and explicit creation. Rename preserves ID; archive preserves existing assignments. The Library can filter by active or archived registry ID, before existing pagination. No account-wide tag counts or cross-module assignment interface exists.

**Future:** Merge may pick a surviving ID and maintain a redirect while bounded, resumable updates replace references; reject loops and preserve recoverability. Workspace filtering will combine item membership with account-wide tag references only after membership itself is implemented. Merge semantics, cross-module integration and any data reset remain separately approved work; Stage 3H performs no bulk migration or deletion.

**Stage 3I-A implemented slice:** [Universal Search](../universal-search.md) provides account-wide record search with registered tag constraints, bounded traversal, local batch ranking and existing deep links. Its small `academicRecord` result type and continuation contract are authoritative for the current route; attachment indexing, workspace filters and other module adapters remain future.

**Future cross-module search result:** `{ ref, title, snippet?, moduleId, workspaceIds, lifecycle, href }`, with pagination/continuation metadata including whether traversal is complete. Resolve labels, links and snippets only after ownership checks. Search must never leak foreign/inaccessible/deleted targets through snippets, counts, autocomplete or stale indexes. Workspace filters intersect authorized membership. Treat snippets and labels as plain text, and provide server-controlled same-application links.

Start with bounded module-specific queries behind a common result adapter; retain honest incomplete/continuation states. The Library traversal is reused by Stage 3I-A for records; broader cross-module result adapters remain future. Do not fan out unbounded scans per keystroke or claim ranked/global totals. Choose cross-module pagination/ordering and any indexes based on actual scope; defer external search services until measured needs justify approval.

## Dates and centralized Calendar

**Implemented in Stage 3J-B:** Modules remain authoritative for their dates. Calendar combines bounded Record Library date-window projections with separately owned native appointments. Existing record dates are not automatically deadlines, are not copied into native events, and do not acquire workspace membership through an event reference. See [Calendar](../calendar.md) for CRUD, query bounds and exact native temporal semantics. No event bus or duplicate source-date documents are introduced.

Future source projections should expose a stable event identity (source item reference plus date-field/event role), title, event type, source module, source reference, workspace associations, temporal value, completion/cancellation state and source deep link. Different roles on the same source may be different events; the same event found through two workspace associations should render once in an account-wide view.

| Temporal convention       | Meaning / implementation boundary                                                                                                                                                                                                                          |
| ------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| All-day point             | A date-only `YYYY-MM-DD`; display unchanged in every viewer timezone                                                                                                                                                                                       |
| All-day range             | Native Calendar UI uses an inclusive last day (maximum 366 days). Record start/end dates remain separate points, not a continuous range. Future source adapters must define their own exclusive/inclusive projection boundary without rewriting the source |
| Timed event               | Start/end UTC instants plus an IANA timezone representing event intent; end after start, half-open interval                                                                                                                                                |
| User timezone             | Presentation preference for instants; never convert all-day values through local midnight                                                                                                                                                                  |
| Daylight-saving ambiguity | Native events reject nonexistent clock times and disclose a first-occurrence policy for repeated times in the editor. Selecting the second occurrence remains future; no offset is silently inferred from the viewer timezone                              |
| Completion/cancellation   | Separate from date, item archive state and requirement satisfaction; cancelled events stay distinguishable from completed ones                                                                                                                             |

Validate timezone names, ranges and event types on the server. Exact enums and UI date precision are future decisions; no recurrence, external calendar synchronization, reminders or scheduling infrastructure is required for the first Calendar.

Calendar-created personal events own their dates and have a calendar-event reference; an optional source relationship does not create a second editable date. Module-owned projected events navigate to their source editor, or call that module's authorized mutation in a future inline editor. Editing from Calendar must update the single authoritative field. Calendar-created events later promoted to module-owned milestones need an explicit ownership transfer, not parallel copies. Date-window query limits/index needs must be reviewed when adapters are implemented; existing record date ordering is not a complete interval-overlap query solution.

## Evidence, relationships and mentions

A supporting-document reference resolves `{ type: "supportingDocument", recordId, id }` to the current authorized metadata and lifecycle, independently of a record reference. Rename changes the resolved display label, not reference identity or storage path. Resolve content only through the existing ready-state, generation-checked, short-lived signed-transfer operations; never store a signed URL as a permanent reference. Do not expose storage paths or maintenance fields in shared DTOs.

**Current limitation:** Deleting an attachment can remove bytes regardless of any future workspace use, because those links do not exist today. Before persistent cross-module evidence dependencies ship, implement reference-aware deletion/retention and user-visible impact handling. Read-only navigation references do not prevent deletion or promise retained evidence. A future canonical file registry can reference existing immutable objects without relocating them, but is not needed merely to link a record to a workspace. Version pinning and immutable submitted dossier snapshots require explicit implementation; current version 1 is not a general revision API.

Inline @mentions should eventually store structured ItemRefs with optional fallback display text, rather than parse titles or raw document paths as identity. Autocomplete must use bounded, ownership-aware discovery and indicate unavailable/archived targets. Rendering resolves current labels, so renames propagate; a safe fallback label is display only, never authorization evidence. Check permissions again on selection/save/open. Do not interpret existing description text containing `@` as links or introduce rich text in this stage.

Future backlinks are derived queries over authorized relationships/mention references, not manually synchronized title strings. Cross-workspace links are allowed within one account when both ends authorize; they do not imply workspace membership or inherited completion. Source/target deletion policies and backlink query indexes must be defined before the first consumer, not replaced with cascading deletion of canonical data.

## Lifecycle, navigation, activity and progress

| Reference condition    | Proposed resolution/UI policy                                                                                                                                   |
| ---------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Available              | Resolve current label and server-approved deep link                                                                                                             |
| Archived               | Preserve reference; show archived indicator; allow authorized viewing with explicit archived context                                                            |
| Deleted                | Preserve a minimal unavailable marker where retention permits; do not resurrect bytes, silently unlink evidence, or continue reporting requirement satisfaction |
| Inaccessible / missing | Return an indistinguishable unavailable response to untrusted callers; no title/owner leakage                                                                   |
| Unknown type/version   | Fail closed; show unsupported reference rather than guessing paths or overwriting data                                                                          |

Current records can archive/restore but not delete. Attachment tombstones are internal cleanup metadata, not a promise of permanent user-facing reference history. Future retention must explicitly preserve a suitable marker without depending on indefinite journal retention. Submitted snapshots require separately approved retention and immutable evidence semantics.

Stage 3E implements server-controlled `/library?record=<id>` and `/library?record=<id>&attachment=<id>` deep links, alongside existing validated category/create navigation. Fresh requests authorize and initialize the existing detail UI independently of list pagination; targeted documents are loaded directly and highlighted without automatically opening content. Renames preserve these ID-based destinations. Missing/foreign/deleted targets are unavailable; archived parents remain explicitly viewable. Future item types still need their own protected routes before modules or mentions promise direct opening. URLs must not accept UID/path selectors or carry private transfer grants as persistent identifiers. Deep links repeat session/ownership checks and handle unavailable targets gracefully.

**Future tasks/requirements:** Distinguish task execution states (for example pending/done/cancelled) from requirement evaluation (for example unassessed/satisfied/not satisfied). Exact enums, evidence criteria, weights and requirement-template versions need approval. Dates belong to their owning task/requirement and use Calendar adapters. Progress is scoped to a workspace and a defined requirement set/version, with a documented denominator and treatment of optional/not-applicable items. Never derive completion from raw record/document counts or transfer it automatically across workspaces. Missing data is unavailable, not zero or complete.

**Future activity:** Owner-scoped bounded activity records should identify event type, source ItemRef, server occurrence timestamp and safe display metadata. Write activity with the owning mutation transaction where practical, with an idempotency key for retries. File operations span Firestore and Storage; their existing journal remains authoritative for recovery, and a success event must reflect the completed transition rather than the upload reservation. Activity is a user-facing feed, not a compliance audit or a replacement for maintenance monitoring. Retention and minimal personal data need an explicit policy.

Dashboard currently shows unavailable statistics/activity/milestones. Add reliable summaries only when a consumer and definition exist: bounded aggregates for simple totals or transactionally maintained counters with recovery when justified. Keep owner/workspace scope explicit and stale/unavailable states visible. No counter service or new query is approved here.

## Conflicts and approval boundaries

The earlier [architecture baseline](../architecture.md) is explicitly proposed; its root file/link collections, track fields, version registry and snapshot examples are not implemented schema. Current nested attachments and account-owned records remain authoritative. Do not migrate them simply to match that conceptual table.

Before the relevant implementation, obtain approval for: future workspace association persistence and deletion policy; tag normalization and replacement; reusable-evidence retention/deletion and version/snapshot rules; Calendar date conventions and event scope; requirement templates/status/progress semantics; universal search scope/completeness; supported deep-link routes; activity retention. These are decision gates, not requests to provision infrastructure now. Collection/index choices should accompany concrete query designs and ownership tests, not speculative shared services.
