# Academic Track Builder — V2-K.2 data and security foundation

**V2-K.2 backend foundation and V2-K.3 Track Builder interface are implemented.** This stage adds schemas, versioned local templates, transactional repositories and authenticated HTTP endpoints. The interface adds Academic Tracks to existing navigation; it does not replace the Dashboard placeholder or change Calendar, record/attachment lifecycle or institutional authorization. The [assessment](design/dossierhub-v2-academic-track-builder-assessment.md) is the architecture context; the latest K.2 request supersedes its earlier two-state/verification/phase recommendations as noted below.

## Storage and validation contract

Track: `users/{uid}/academicWorkspaces/{workspaceId}/academicTracks/{trackId}`. Account preference: `users/{uid}/preferences/academicTrack`. History: `.../academicTracks/{trackId}/history/{revision}`.

| Track field                                      | Implemented contract                                                                                                                                                                                                                         |
| ------------------------------------------------ | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `id`, `workspaceId`, `ownerUid`, `schemaVersion` | Server-owned path identities, existing 20-alphanumeric IDs, version 1. Immutable through mutations. UID always comes from verified session.                                                                                                  |
| `name`, `type`, `description`                    | Trimmed name 1–150; `phd_completion`, `tenure`, `promotion`, `certification`, `custom`; description ≤5,000. Type conveys intent only and is not restricted by workspace type/template.                                                       |
| `status`, `archived`                             | Active/paused separate from archive boolean; new tracks active unless explicitly paused. Archived tracks and archived workspaces remain readable but not editable; restore parent before restoring/editing a track.                          |
| `startDate`, `targetDate`                        | Optional valid date-only values (empty string when absent). Track target cannot precede track start when both exist. Dates do not control completion.                                                                                        |
| `template`                                       | Immutable `{id, version}` identity of the starting template; not a live dependency.                                                                                                                                                          |
| `phases`, `milestones`                           | Ordered embedded arrays, each capped at 50. Array order is canonical display order, never identity. Phase is a customizable `{id, name}` label, not another workflow level. Phase names ≤100; milestone phase ID must exist or be null.      |
| `milestoneCount`                                 | Server-derived array length, updated in the same transaction; list DTOs omit milestone arrays. K.3 list progress is calculated server-side from each complete bounded track; full reads verify count consistency. Not accepted from clients. |
| `revision`, timestamps                           | Positive optimistic revision; track creation/update timestamps are Firestore server timestamps; DTOs are UTC ISO strings.                                                                                                                    |
| `creationFingerprint`                            | Internal SHA-256 of normalized creation fields/template identity, used with optional stable `creationId` to recover response-loss retries. Not client-editable or returned in the track DTO.                                                 |

Sources: [schemas and progress](../src/schemas/academic-track.ts), [templates](../src/schemas/academic-track-templates.ts), [repository](../src/lib/data/academic-tracks.ts).

### Milestones

Each milestone has stable `id`, `title` (1–200), `description` (≤1,000), `criteria` (≤1,000), nullable `phaseId`, optional `targetDate`, `archived`, and two independent statuses:

- **Self-reported completion:** `completionStatus`: `not_completed` or `completed`.
- **Institutional Status (User Reported):** `institutionalStatus`: `not_submitted`, `pending_review`, `accepted`, `revisions_requested`, `rejected`, `not_applicable`.

Optional user-entered decision details are `decisionDate`, `reviewingBody` (≤300) and `decisionNotes` (≤1,000). Existing `relatedRecords` are supporting evidence for the milestone/decision; evidence is never required to record a decision. Milestone removal removes it from the current array, preserving prior immutable revisions; it does not delete any linked source. Archive retains it and excludes it from progress.

Trusted backend metadata: `completionProvenance` and `institutionalProvenance` are always `user_reported`; `completionReportedAt` is assigned when a milestone first becomes completed, retained while still completed, and cleared on reopening. `institutionalReportedAt` is assigned on a decision/status/evidence change when status is not `not_submitted`, otherwise null. Milestone `createdAt` is preserved by ID; `updatedAt` changes only when its editable fields change. These nested values are server-clock UTC ISO strings, not Firestore timestamp transforms inside arrays. Track history includes trusted `actorUid`, action and all snapshot fields; owner identity plus actor history attributes reports to their user.

Ordinary clients cannot submit any provenance/timestamp/actor/verified/reviewer fields, including inside nested milestone objects. Unknown properties are rejected. There are **no authoritative institutional verification fields or reviewer roles in this owner-writable model**. Acceptance is a user report of an external decision, never DossierHub verification. A future authorized-review workflow must use separate protected authority/evidence-revision records and permissions, not promote these user fields into verified claims.

### References and bounds

Per milestone, at most 20 each:

- `requirements`: `{workspaceId, requirementId}`.
- `tasks`: `{workspaceId, requirementId, taskId}`.
- `relatedRecords`: existing `{type: "academicRecord", id}` references.

IDs are validated and duplicates rejected per list. Across a track, at most 100 distinct typed target identities. Requirement/task workspace must equal the track workspace, even for the same owner. New requirement links require nonarchived owned parents; task links must exist inside their authorized requirement. Account-wide record references allow actual Active or Archived records. IDs, owner and stored versions are checked inside the transaction, never supplied by a URL UID.

Unchanged previously saved missing/archived/unavailable references may survive unrelated edits; clients cannot inject a new unavailable reference. Full reads reject cross-workspace references in malformed stored tracks. Detail-only resolution calls canonical authorized requirement summaries and record resolvers; repeated parent requirements are deduplicated within the request. The new [requirement summary helper](../src/lib/data/requirements.ts) shares existing ownership/serialization without hydrating unrelated tags/evidence. Missing targets become explicit unavailable placeholders; authentication, inactive accounts, schema-version and outage errors remain errors. No source content or DTO labels are persisted into tracks, and record categories/status come from the current resolver.

The initial configurable limits live in `TRACK_LIMITS`. Stored payloads have a conservative 512-KiB budget with 4-KiB reserved for timestamp/history metadata overhead; this is below Firestore's 1-MiB document maximum. Existing streamed HTTP JSON parsing additionally caps request bodies at 128,000 bytes. These limits combine: a field-valid request may still exceed the transport/document budget. Raising limits requires a read/write-size review, not a schema migration automatically performed here.

## Starter templates

Version 1 local code definitions:

| Stable template ID   | Name               | Initial phases/milestones                                                                                           |
| -------------------- | ------------------ | ------------------------------------------------------------------------------------------------------------------- |
| `phd_completion`     | PhD Completion     | Coursework; Candidacy; Research; Dissertation; Defense and completion                                               |
| `tenure`             | Tenure Track       | Research and scholarship; Teaching; Service; Professional development; Institutional review                         |
| `academic_promotion` | Academic Promotion | Research contributions; Teaching accomplishments; Service and leadership; Promotion portfolio; Institutional review |
| `blank`              | Start Blank        | No phases or milestones                                                                                             |

Nonblank templates create one suggested milestone per phase, all not completed/not submitted, with fresh stable phase/milestone IDs generated once outside transaction retries. Descriptions explicitly say they are customizable suggestions, not official institutional requirements. Template ID/version are validated. Customization supports renaming, descriptions, phase changes, target dates, independent statuses, adding/removing/reordering milestones, and editable track intent without template-specific constraints. Later template edits never rewrite persisted tracks. Future versions must preserve supported old definitions/identities; no updater or backfill exists.

Creation requires an explicit versioned template selection; **the future UI should offer predefined templates first with an explicit Start Blank alternative**. The K.3 interface implements that sequence; see the interface section below.

## Progress

`trackProgress` is a pure, independently tested helper. Among nonarchived milestones:

`percent = total > 0 ? round(100 × completed / total) : null`

It returns exact `complete`/`total`, `percent`, `provenance: user_reported`, archive/eligibility flags, and a separate count for each user-reported institutional status. Institutional acceptance, linked task completion, linked records and dates never earn completion credit. No weights or partial credit. Empty/all-archived milestone sets return null, not fictional 0/100 completion. Archived tracks may retain their historical percentage but return `eligible: false`; primary resolution also excludes archived workspaces. Never label these values institutional approval. Dashboard integration remains deferred.

## Primary preference and archival

Preference stores one `{workspaceId, trackId, updatedAt}` or both IDs null, never per-track primary flags. Selection independently authenticates, validates both path/metadata owners, active workspace and nonarchived track in a transaction. Paused tracks may remain primary. It is independent of the sidebar workspace preference and does not switch that context.

Fallback is deterministic **no primary selection**, not an arbitrary replacement: missing, malformed, missing-target, foreign or archived targets resolve to `{target: null, track: null}`. Creation and restoration never auto-select. Track archival clears a matching preference atomically; the existing workspace-archive transaction now also clears a primary pointer into that workspace. It does not traverse or mutate its tracks, records or attachments. Failed archive transactions preserve both content and preference; unrelated preferences remain intact. Unsupported stored versions/outages remain errors rather than becoming a misleading empty primary state.

## Concurrency, history and retries

Mutations require the current track `revision`; Firestore transactions read parent, track, bounded linked targets and any affected preference **before writes**. Mismatched revisions return HTTP 409 with reload/review guidance. A successful mutation updates the track and creates an immutable history snapshot for the new revision atomically. Concurrent writers cannot silently overwrite a committed edit. Reorder requires every current milestone ID exactly once; individual milestone edits require an existing ID or generate a new ID outside retryable callbacks. Full-track edit also validates duplicate IDs, phase membership and limits.

Stable `creationId` is optional but recommended for coordinated creation/retry. The same ID and normalized creation payload returns the existing owned track without overwriting later edits; a different payload returns 409. Without a stable ID, ambiguous creation responses require reload before retry. Later mutations deliberately conflict rather than silently repeat after an ambiguous response; reload the latest revision before deciding. HTTP errors retain existing generic provider-error handling, never credentials/query details.

History snapshots are append-only via server transactions. The history endpoint returns at most 25 revision metadata rows plus lookahead/continuation, not every full historical draft; no history browser or purge service is implemented.

## HTTP surface

All routes use Node runtime, dynamic/no-store responses, existing revoked-session-aware authentication, active-profile enforcement and server repositories. Mutations reuse exact-Origin, JSON and streamed body-limit protections.

| Endpoint                                                   | Operations                                                                                                                                                  |
| ---------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `/api/academic-workspaces/{workspaceId}/tracks`            | GET bounded metadata list, optional `archived=all\|active\|archived` and ID `cursor`; POST `{creationId?, template: {id,version}, fields: track metadata}`. |
| `/api/academic-workspaces/{workspaceId}/tracks/{trackId}`  | GET full owned track; PATCH discriminated action `edit`, `archive`, `milestone-save`, `milestone-remove`, `milestone-reorder`, each with `revision`.        |
| `.../tracks/{trackId}/history`                             | GET bounded metadata page, optional positive revision `cursor`, descending revision order.                                                                  |
| `.../tracks/{trackId}/milestones/{milestoneId}/references` | GET current authorized reference metadata for one milestone only.                                                                                           |
| `/api/academic-tracks/primary`                             | GET independently authorized primary or null; PATCH strict `{workspaceId,trackId}`, both valid IDs or both null.                                            |

`edit` takes validated track metadata, phase and milestone arrays, never stored provenance or immutable fields. `milestone-save` takes editable fields and optional existing `milestoneId`; `milestone-remove` takes `milestoneId`; `milestone-reorder` takes `milestoneIds`; `archive` takes boolean `archived`. Ordering is the array itself. The template identity cannot be changed by edit. Read/list IDs derive from the current session owner, not the selected-workspace preference. Repeated/unknown list/history query parameters are rejected. Authentication errors are 401, inactive account/origin 403, invalid JSON/schema 400, unsupported media 415, oversized HTTP body 413, inaccessible resources 404, and archive/revision/size/creation conflicts 409. Provider failures become generic 503 through the existing HTTP handler.

## Security rules, deployment and account lifecycle

No rules, index files, Firebase settings, IAM or deployed resources changed. Existing client Firestore rules deny all reads/writes, including owner clients and forged verified decisions; server Admin SDK operations bypass rules and therefore enforce authorization themselves. No new service identity/credentials required. Authoritative future verification stays outside the owner-writable model. [Focused rule tests](../integration/reconciliation/academic-track-rules.test.ts) reuse the existing demo-project emulator runner/socket fence; automatic hub discovery is disabled only during rule-test initialization so no endpoint outside the explicit Firestore/Storage allowlist is contacted.

Track lists use owner/workspace-scoped ID ordering with optional archive equality and 25 + one lookahead. For K.3, the same single bounded query reads full track documents to calculate truthful progress and returns metadata/progress only to the browser; history retains field masks and single-field revision ordering. This increases bounded server payload compared with K.2 metadata-only field masks, avoids per-track follow-up queries or a new progress-cache schema, and needs no migration. Primary/detail reads use document IDs. No new composite indexes are expected with normal automatic single-field indexes. If those defaults were disabled externally, an authorized operator must inspect and approve an exact index correction separately. No such deployment is performed or claimed. New paths are created only after explicit authenticated user mutations; there is no migration/backfill/reset. Existing Admin document-read/write/transaction permissions are reused, but live IAM/index readiness has not been independently verified here.

Inactive-account access is blocked by the existing profile check. The current profile service does not implement a hard-delete/purge workflow; this stage does not add one. Any separately approved future recursive account purge must include tracks/history/preferences; no track operation invokes Storage deletion or the reconciliation worker.

## Verification and remaining stages

Focused unit/HTTP tests exercise template/blank instantiation and customization, IDs/order/limits, date validation, independent decision/completion semantics, trusted provenance/rejected verification writes, ownership/cross-workspace denial, unavailable sources, archive/restore and primary handling, transaction conflicts/retries/history atomicity, payload bounds, pagination and existing HTTP safeguards. Existing workspace/requirements/reference tests cover immediate integration points. Local results: 104 tests passed across `academic-tracks`, `academic-workspaces`, `requirements` and `item-references`; typecheck, targeted ESLint/Prettier, 31 relative documentation links and whitespace checks passed.

The two new rule tests exercise anonymous/owner/foreign direct track access, forged verification writes and primary-preference writes in the isolated demo project. They are wired into the existing GitHub emulator suite. Local emulator execution is not claimed: no running emulator or cached emulator binaries are available, and no download workaround was attempted. Repository mocks validate server behavior, not deployed rules/IAM or real-cloud transaction/index behavior. No UI changed, so no new browser walkthrough, full application suite or Production build is required for this foundation stage.

K.3 now supplies track management and milestone editors as documented below. Subsequent approved stages can add real Dashboard adoption, advanced linking and controlled live validation. Calendar projections, formal verification/reviewers, weights/partial credit, notifications, automatic evidence fulfillment, direct attachment relationships and institutional templates remain deferred. Do not merge/deploy or change cloud configuration without separate authorization.

## V2-K.3 interface and routes

The authenticated `/academic-tracks` page reuses session/active-account checks and the existing sidebar destination registry. `/academic-tracks?workspace=<id>&track=<id>` opens a specific owned track. Malformed/repeated parameters are rejected before a lookup; a different workspace requires explicit context switching through the existing provider. Sidebar workspace switching returns to the new workspace's overview and respects the shared draft guard. No additional workspace selector is introduced.

- **Overview:** shared `PageHeader` and `ModuleToolbar`; compact responsive Track, Type, Progress (Self-Reported), Milestones, Target Completion, Status and Actions columns. All/Active/Archived filtering defaults to All. Load More uses existing 25-item continuation; counts/progress belong to each loaded track, not a fabricated workspace total. Empty, loading, failed/unauthorized and invalid-primary states remain distinct.
- **Template-first creation:** temporary shared working panel, predefined templates first and PhD selected by default, then Start Blank. Descriptions/phases/counts come from the versioned catalog. Continue opens configuration for name, type, description, dates and active/paused status in the current workspace. Stable creation identity survives failed retries. Successful manual creation navigates to detail; Save & Exit during a pending navigation preserves that original intent instead of forcing navigation back to the created item. No existing track is overwritten when choosing a template.
- **Detail:** breadcrumb, actual type/primary/lifecycle/workspace badges, circular progress using the same `trackProgress` helper as the list, completed/total and target date. Milestones and Details tabs have real content; no nonfunctional Activity tab. Created/updated values use the existing localized timestamp component.
- **Milestones:** native collapsible phase groups with first group initially open; ordered rows, completion checkbox, user-reported institutional badge, target date and existing `ActionMore`. Add/Edit uses the resizable shared `WorkingPanel`; Delete confirms the effect on progress and preserves source items/history. Add is disabled with an explanation at the configured 50-item cap. Archived tracks are readable, with mutation controls disabled/omitted until restore.
- **Customization:** milestone phase selection moves items between groups. Move up/down reorders stable IDs within a phase; Edit Track provides phase rename/add/remove/up/down controls to order groups. Removing a phase moves its milestones to Ungrouped without changing their IDs. An unfinished new-phase name is guarded and must be added or cleared before save. Description, criteria, completion, all six institutional states, optional decision date/body/notes and existing references survive edits. Full reference-linking UI remains deferred.
- **Primary/archive:** primary changes use the existing account preference, not redundant document flags. Archive/restore confirmations reuse shared dialogs. Archive clears a matching primary through the backend; restore does not silently reinstate it. Paused is displayed accurately as an existing supported state, rather than mislabeled Active.

### Component and lifecycle reuse

[AcademicTracks](../src/features/academic-tracks/academic-tracks.tsx) coordinates bounded reads, guarded selection, mutations and error/toast states. [Track views](../src/features/academic-tracks/track-views.tsx) compose the existing V2 header/table/badges/progress/disclosures. [Editors](../src/features/academic-tracks/track-editors.tsx) use `usePanelDraft` for local drafts, validation, duplicate submission prevention, Save/Save & Exit, failure retention and confirmation. [Navigation](../src/features/academic-tracks/track-navigation.ts) delegates Back/Forward to the existing shared `useGuardedHistory`; there is one history owner and no competing listener system. The shared `ExpandableGroup` gains an optional initial-open setting with its existing default unchanged.

Editor snapshots retain their original expected revision and advance it only after a confirmed own save. A conflict leaves the draft intact and never automatically retries against a newer remote revision. Reload current data requires an explicit guarded exit. A pending archive may use the revision from a confirmed save in the same interface; it does not bypass a later remote conflict. New milestone editors retain the confirmed milestone ID on later saves, preventing accidental duplicates. Consequential confirmations block underlying editor/navigation operations until cancelled or finished; Back, close, selection, workspace navigation and supported links preserve pending intent. Panel close restores the triggering control or a safe heading; track navigation focuses its heading.

### Visual interpretation and verification limits

The approved mockup is a composite of **three separate states**, not a permanently visible three-column layout. The implementation uses a full-width overview and temporary creation/detail editors within `WorkspaceFrame`. The shared remembered panel widths and responsive panel-replaces-main behavior take precedence over illustrative mockup dimensions. Real v1 templates contain five initial milestones (not the mockup's sample 17–20); Blank has none. Empty tracks show no invented percentage. The interface includes real Paused state and omits Activity until a history interface is separately implemented.

Scoped styles reuse blue/slate and semantic tokens, serif hierarchy, restrained cards/borders, the shared circular/horizontal progress components and density spacing. Narrow directories reflow into labeled compact rows; panels scroll their own body and keep wrapped footer actions accessible. No hard-coded palette values, application dependencies, credentials, stored-schema, rule or index changes are required. Generic template catalog descriptions were added for presentation only; template identities, phase definitions and existing instantiated tracks are unchanged.

Focused component tests cover overview, default/blank creation, failed retries, grouping, edits, independent statuses, same-ID repeated saves, preserved links, phase changes/reordering, primary/archive/restore, conflict/validation retention, pending Save & Exit, guarded Back/Forward, direct/invalid/cross-workspace targets and the milestone cap. Browser checks use the actual components in an isolated synthetic API fixture at 1920/1280/768/375px, Light/Dark and Comfortable/Compact, comparing overview/template/detail-editor states, resizing, focus, navigation, save and guarded dismissal. They do not prove live authentication, Firestore IAM or Vercel deployment behavior, and do not constitute owner visual approval. The two K.2 emulator-rule tests remain pending local execution; no emulator-download workaround was attempted.

Dashboard integration, Calendar synchronization, advanced resource linking, authoritative verification, weights and dependencies remain deferred. No Production or Firebase configuration deployment is part of K.3; pause for functional and visual Preview review.

K.3 delivery validation: 152 focused tests passed across nine track/workspace/requirements/reference/shell/design-system/frame/draft test files, including 17 new Track Builder UI cases. Node 22.23.3 typecheck, targeted ESLint/Prettier, 36 relative documentation links and whitespace checks passed. Chromium checked 16 width/theme/density combinations across overview, template selection and detail/editor, plus sidebar collapse/mobile drawer, guarded Back/Forward, focus restoration and panel minimum/expanded widths using local synthetic APIs. No full suite, Production build, live-data writes or Firebase deployment was performed. Owner Preview approval remains pending.
