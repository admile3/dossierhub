# DossierHub: Architecture & Standards v1

**Status:** Proposed baseline for review, not an implemented system  
**Date:** October 19, 2026  
**Scope:** Graduate defense preparation and faculty promotion/tenure dossier management  
**Source reviewed:** `Proof-Concept.zip`, notably `shared/schema.ts`, `server/routes.ts`, `server/storage.ts`, `client/src/pages/`, `client/src/components/`, and `package.json`.

## 1. Product principles

1. **Collect once, reuse everywhere.** Academic accomplishments are canonical records independent of any dossier, portfolio, or generated CV.
2. **Evidence is linked, not copied.** A file has one managed identity and can be linked to multiple records and dossier sections. Revisions create deliberate file versions.
3. **Outputs are reproducible.** Submission snapshots freeze the selected content, ordering, references, and relevant file versions at the time of export.
4. **Two tailored workflows, one platform.** Graduate and faculty experiences share infrastructure, with configurable templates and vocabulary.
5. **Requirements vary by institution.** Institution/department rules are configurable and versioned, never assumed universal.
6. **Privacy by default.** Private files, user-scoped access, minimal data collection, and explicit sharing.
7. **Shared design and engineering standards before features.** New modules use approved components and data services.
8. **Reuse paid infrastructure first.** GitHub, Vercel, Firebase Auth, Firestore, Firebase Cloud Storage; add services only after documenting a concrete limitation.

## 2. Prototype reuse decisions

| Source feature | Decision | Rationale |
|---|---|---|
| React UI patterns, shell, portfolio views | Reference or selectively adapt | Existing user flows inform the design, but must conform to shared components |
| Track/category/item enumerations | Use as starting vocabulary | Refine types and statuses into extensible schemas |
| CV builder | Rebuild | Prototype's print-oriented workflow is not a full document compiler |
| Checklists | Rebuild with templates | Must link requirements to evidence and dossier sections |
| PostgreSQL/Drizzle | Do not migrate wholesale | Firestore is the chosen primary data store |
| Express/password/session auth | Replace | Firebase Authentication |
| Local uploads | Replace | Private Firebase Cloud Storage with authorization |
| Replit config and generated artifacts | Exclude | No Replit runtime dependency |

**Observed schema constraint:** `items.portfolioId` is required in the prototype, so items are portfolio-owned rather than reusable across outputs. The new canonical records are user/workspace-owned.

## 3. Technical architecture

- **Repository:** new private GitHub repository with protected main branch and pull-request workflow.
- **App:** Next.js App Router, React, TypeScript, Tailwind CSS, shadcn/ui primitives, CSS-variable design tokens.
- **Hosting:** Vercel, with separate preview and production environments.
- **Identity:** Firebase Authentication. Firebase project separate from Vendor Toolkit, preferably on the same billing account.
- **Structured data:** Cloud Firestore, with validated document shapes and explicit indexes.
- **Files:** Firebase Cloud Storage, private by default, with opaque storage paths and metadata in Firestore.
- **Backend trust boundary:** server-side operations verify Firebase ID tokens/session claims; never trust a user ID supplied by the client. Use Firebase Admin SDK only in trusted server code.
- **Validation:** Zod schemas shared between form boundaries and server operations.
- **Tests:** Vitest unit/integration tests, Firebase Emulator Suite for rules and repository tests, Playwright browser tests.
- **Document assembly:** server-side export job abstraction from the start. Select PDF generation library after testing bookmarks, TOC, page numbering, PDF merging, and deployment runtime limits. Do not assume Vercel request execution is adequate for large exports.

**Open technical choice:** Firestore remains the preferred default. Before implementation, validate complex dossier queries, transactional updates, search needs, export job workloads, and projected cost with representative test data.

## Stage 3D implementation and development-data decision

[Academic Workspace Management](academic-workspaces.md) now implements owner-scoped PhD Defense/Tenure workspaces with create/list/select/rename/archive/restore and persistent selection. Canonical records remain account-owned; requirements, workspace-to-record associations, and workspace progress are not implemented. See the [shared data contract](architecture/shared-data-contract.md) and [module dependencies](architecture/module-dependencies.md) for current versus proposed behavior.

The user has confirmed that all current user-created content is disposable development/test data. Future approved schema transitions may use clean models without compatibility migrations solely to retain that content, including a separately approved tag-ID replacement. This does not authorize a reset/deletion in Stage 3D, unrelated schema changes, removal of working functionality or weakened security/lifecycle safeguards.

## 4. Data model: proposed Firestore collections

The following are conceptual collections except for user profiles and the implemented Academic Record Library. See [academic-record-library.md](academic-record-library.md) for the version-1 schema, user-scoped collection paths, bounded queries, authorization, and future dossier-reference strategy. Academic records use the owner-scoped path below rather than the original proposed root records collection.

| Collection | Key fields / relationships | Ownership |
|---|---|---|
| `users/{uid}` | profile, preferences, selected track(s), institution | UID |
| `users/{uid}/academicRecords/{recordId}` | ownerUid, type, title, dates, status, metadata, tags, createdAt, updatedAt | ownerUid |
| `files/{fileId}` | ownerUid, storagePath, currentVersionId, filename, mimeType, size, checksum, lifecycle | ownerUid |
| `files/{fileId}/versions/{versionId}` | immutable object path, hash, uploadedAt, size | parent owner |
| `recordFiles/{linkId}` | recordId, fileId, relationshipType, displayOrder | ownerUid |
| `portfolios/{portfolioId}` | ownerUid, track, title, purpose, templateVersionId | ownerUid |
| `portfolioRecords/{linkId}` | portfolioId, recordId, category/position | ownerUid |
| `dossiers/{dossierId}` | ownerUid, track, title, institution, status, templateVersionId | ownerUid |
| `dossierSections/{sectionId}` | dossierId, parentSectionId, title, sortKey, sectionType, narrative | ownerUid |
| `sectionEntries/{entryId}` | dossierId, sectionId, recordId or fileId, order, display options | ownerUid |
| `requirementTemplates/{templateId}` | track, institutionScope, version, requirement tree | curated/public or owner |
| `requirements/{requirementId}` | dossierId, sectionId, requirementId, status, evidence references | ownerUid |
| `exports/{exportId}` | dossierId, immutable manifest, status, output fileId, timestamps | ownerUid |
| `shares/{shareId}` | targetId, targetType, grantee, permission, expiry, revokedAt | ownerUid |
| `auditEvents/{eventId}` | actorUid, action, object IDs, timestamp | scoped admin/owner |

**Design caveat:** Cross-document references are not foreign keys in Firestore. All writes must validate ownership of *every* linked entity, and deletion must use explicit cleanup policies. Consider colocating high-write ordered section trees within a dossier or partitioning by dossier ID, based on measured Firestore document size and query behavior. No collection should rely on client-provided `ownerUid` as authorization proof.

### Canonical record example

A single publication record links to the final article PDF and optionally a draft manuscript. The same `recordId` appears in a tenure dossier, an annual review, and an academic CV. Each output controls presentation independently; no additional copy of the publication is uploaded.

### File lifecycle

1. Validate user and upload intent; check allowed MIME/signature, extension, maximum size, and quota.
2. Upload to an owner-scoped, opaque path; never derive authorization from filename or public URL.
3. Create file metadata only after verifying upload completion and ownership.
4. Attach `fileId` to records through validated relationship operations.
5. New revision creates a new immutable version and advances the current pointer deliberately.
6. Soft-delete or mark for cleanup when no longer referenced; do not delete files still referenced by retained submission snapshots.
7. Export/download requires authorization and short-lived access; do not expose permanently public tokens for private documents.
8. Add antivirus/content scanning and PDF safety handling before public release; test failure and cleanup paths.

### Implemented supporting documents

Phase 6 attachment metadata is stored separately from objects at `users/{uid}/academicRecords/{recordId}/attachments/{attachmentId}`, with immutable version-1 storage objects, checksums/generations, private temporary transfer grants, and recoverable operation journals. See [supporting-documents.md](supporting-documents.md) for authorization, failure recovery, required configuration, and how this record-bound model can evolve toward a reusable file registry and immutable dossier references. No dossier snapshot or cross-record reuse is implemented yet.

## 5. Dossier Builder architecture

- **Library pane:** search/filter canonical academic records and uploaded files.
- **Outline pane:** reorderable nested sections, headings, optional numbering, section templates.
- **Editor pane:** narratives, references to records, attachments, notes, and formatting settings.
- **Requirements pane:** institution-specific checklist mapped to sections and evidence.
- **Preview:** generated TOC, pagination, evidence ordering, section readiness and warnings.
- **Export:** PDF with bookmarks and clickable TOC where supported, optional separate evidence bundle, export manifest.
- **Snapshot:** export captures resolved record values and exact file-version references. Later edits do not change prior submissions.

A section is not a file folder. It is an ordered set of narrative blocks and references to records/files, with its own requirements and presentation options.

## 6. Design system contract

**Tokens:** semantic colors (`background`, `foreground`, `surface`, `muted`, `border`, `primary`, `danger`, `success`, `warning`), type scale, spacing scale, radii, shadows, responsive breakpoints. Theme values live centrally; avoid arbitrary per-page hex colors.

**App shell:** shared sidebar, responsive header, breadcrumb, global search entry, user menu, accessible navigation.

**Page templates:** `DashboardPage`, `CollectionPage`, `RecordDetailPage`, `EditorPage`, `SettingsPage`, `WizardPage`. Standardized page title, actions, filters, empty/loading/error states.

**Components:** `PageHeader`, `SectionHeader`, `DataTable`, `SearchFilterBar`, `StatusBadge`, `RecordCard`, `FilePicker`, `UploadZone`, `ConfirmDialog`, `EmptyState`, `FormField`, `ProgressSummary`, `RequirementChecklist`, `OutlineTree`.

**Interaction rules:** keyboard-accessible controls, visible focus, accessible labels, consistent feedback, optimistic updates only with rollback, responsive layouts, autosave state clearly indicated in editors.

**Change management:** new UI primitives must be documented in a component catalog with examples. No feature-owned duplicate button/table/dialog systems.

## 7. Security and privacy baseline

- All records, files, sections, and links are owner-scoped; authorization is enforced in Firebase rules and trusted server operations.
- Verify cross-entity references before linking; never rely on route protection alone.
- Firebase Admin SDK bypasses Firestore Security Rules, so server handlers must perform equivalent authorization checks explicitly.
- Test unauthorized read/write/list/download, forged references, deleted users, expired shares, and revoked access in emulators.
- Keep secrets in environment configuration, not repository; separate preview and production Firebase projects or tightly isolated environments.
- Define retention, deletion, account export, backup/restore, and incident response before launch.
- Avoid storing unnecessary student data or confidential review materials; conduct FERPA/institutional policy assessment before handling regulated institutional records.
- Sharing is private and invitation-based by default; public links require explicit product and security review.

## 8. Repository standards and quality gates

Proposed directories:

```text
src/app/                 Next.js routes and layouts
src/components/ui/       shared low-level UI primitives
src/components/shared/   shared application components
src/features/            feature-specific UI and orchestration
src/lib/firebase/        client/admin initialization
src/lib/auth/            auth guards and permissions
src/lib/data/            typed repositories and link validation
src/lib/files/           upload/version/download services
src/lib/export/          document assembly pipeline
src/styles/              design tokens and global styles
src/schemas/             Zod models and API contracts
tests/                   unit, emulator integration, E2E
firebase/                Firestore and Storage rules/indexes
docs/                    architecture decisions and specifications
AGENTS.md                Codex instructions
```

**Required checks before merge:** formatting, ESLint, TypeScript, unit tests, Firebase rules tests for data/security changes, build, and Playwright smoke tests for critical workflows. Protect `main`, review PR diffs, and use Vercel preview deployments. Dependabot/security review recommended.

**Architectural decision records (ADRs):** document consequential choices, including Firestore modeling, document export implementation, file versioning, and sharing model. Update specs when decisions change.

## 9. Phased implementation and acceptance criteria

### Phase 0: Approve architecture
- Review this document, choose MVP boundaries, validate Firestore suitability, agree design direction.
- Acceptance: signed-off decisions and unresolved questions tracked as issues.

### Phase 1: Foundation
- Create private GitHub repository; scaffold Next.js, design tokens, Firebase initialization, emulator setup, CI, Vercel preview deployment, AGENTS.md.
- Acceptance: login/logout, protected sample route, reusable page shell, passing CI and security rules tests, preview deployment.

### Phase 2: Academic library
- Canonical records, types, metadata, file upload and versioning, search/filter, ownership and cleanup.
- Acceptance: one record can be linked in two portfolios without duplicate uploads; unauthorized access denied.

### Phase 3: Graduate/faculty workflows
- Configurable templates, portfolios, checklists, progress, institution-specific requirement sets.
- Acceptance: same library supports both tracks; requirements map to evidence and persist correctly.

### Phase 4: Dossier Builder MVP
- Nested outline, assign records/files, narratives, completion tracking, deterministic export.
- Acceptance: generate coherent PDF with ordered sections, TOC, evidence, and frozen snapshot manifest.

### Phase 5: Production hardening
- Accessibility review, quota/cost observability, backups, privacy review, load tests, scanning, export worker strategy, sharing controls.
- Acceptance: release checklist passed, recovery tested, security test suite green.

## 10. Decisions to confirm before coding

1. Will initial release support **individual private accounts only**, or also shared advisor/committee/reviewer access?
2. What are the **first supported file types and maximum upload size**?
3. Should the first document export target **PDF only**, or PDF plus DOCX?
4. Should institution templates start as **user-created custom templates**, with official curated templates later?
5. Which interface aspects from the Replit prototype are **must-keep** versus open to redesign?
6. Will any actual user data from Replit be migrated, or is the ZIP strictly a design/code reference?

## 11. Immediate next action

Approve or revise this v1 architecture. Then prepare the clean GitHub repository and foundational Codex instructions. Do not provision Firebase resources, push code, or deploy production services without explicit approval.
