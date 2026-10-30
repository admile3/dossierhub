# Academic Track Builder — V2-K.2 data and security foundation

**Implemented backend foundation; no Track Builder UI yet.** This stage adds schemas, versioned local templates, transactional repositories and authenticated HTTP endpoints. It does not replace the Dashboard placeholder or change Calendar, record/attachment lifecycle, current navigation or institutional authorization. The [assessment](design/dossierhub-v2-academic-track-builder-assessment.md) is the architecture context; the latest K.2 request supersedes its earlier two-state/verification/phase recommendations as noted below.

## Storage and validation contract

Track: `users/{uid}/academicWorkspaces/{workspaceId}/academicTracks/{trackId}`. Account preference: `users/{uid}/preferences/academicTrack`. History: `.../academicTracks/{trackId}/history/{revision}`.

| Track field                                      | Implemented contract                                                                                                                                                                                                                    |
| ------------------------------------------------ | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `id`, `workspaceId`, `ownerUid`, `schemaVersion` | Server-owned path identities, existing 20-alphanumeric IDs, version 1. Immutable through mutations. UID always comes from verified session.                                                                                             |
| `name`, `type`, `description`                    | Trimmed name 1–150; `phd_completion`, `tenure`, `promotion`, `certification`, `custom`; description ≤5,000. Type conveys intent only and is not restricted by workspace type/template.                                                  |
| `status`, `archived`                             | Active/paused separate from archive boolean; new tracks active unless explicitly paused. Archived tracks and archived workspaces remain readable but not editable; restore parent before restoring/editing a track.                     |
| `startDate`, `targetDate`                        | Optional valid date-only values (empty string when absent). Track target cannot precede track start when both exist. Dates do not control completion.                                                                                   |
| `template`                                       | Immutable `{id, version}` identity of the starting template; not a live dependency.                                                                                                                                                     |
| `phases`, `milestones`                           | Ordered embedded arrays, each capped at 50. Array order is canonical display order, never identity. Phase is a customizable `{id, name}` label, not another workflow level. Phase names ≤100; milestone phase ID must exist or be null. |
| `milestoneCount`                                 | Server-derived array length, updated in the same transaction; list DTOs use it without fetching milestone arrays. Full reads verify consistency. Not accepted from clients.                                                             |
| `revision`, timestamps                           | Positive optimistic revision; track creation/update timestamps are Firestore server timestamps; DTOs are UTC ISO strings.                                                                                                               |
| `creationFingerprint`                            | Internal SHA-256 of normalized creation fields/template identity, used with optional stable `creationId` to recover response-loss retries. Not client-editable or returned in the track DTO.                                            |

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

Creation requires an explicit versioned template selection; **the future UI should offer predefined templates first with an explicit Start Blank alternative**. That UI is deferred to K.3; no creation wizard or new page is implemented here.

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

Track lists use owner/workspace-scoped ID ordering with optional archive equality, 25 + one lookahead and Firestore field masks; history uses single-field revision ordering. Primary/detail reads use document IDs. No new composite indexes are expected with normal automatic single-field indexes. If those defaults were disabled externally, an authorized operator must inspect and approve an exact index correction separately. No such deployment is performed or claimed. New paths are created only after explicit authenticated user mutations; there is no migration/backfill/reset. Existing Admin document-read/write/transaction permissions are reused, but live IAM/index readiness has not been independently verified here.

Inactive-account access is blocked by the existing profile check. The current profile service does not implement a hard-delete/purge workflow; this stage does not add one. Any separately approved future recursive account purge must include tracks/history/preferences; no track operation invokes Storage deletion or the reconciliation worker.

## Verification and remaining stages

Focused unit/HTTP tests exercise template/blank instantiation and customization, IDs/order/limits, date validation, independent decision/completion semantics, trusted provenance/rejected verification writes, ownership/cross-workspace denial, unavailable sources, archive/restore and primary handling, transaction conflicts/retries/history atomicity, payload bounds, pagination and existing HTTP safeguards. Existing workspace/requirements/reference tests cover immediate integration points. Local results: 104 tests passed across `academic-tracks`, `academic-workspaces`, `requirements` and `item-references`; typecheck, targeted ESLint/Prettier, 31 relative documentation links and whitespace checks passed.

The two new rule tests exercise anonymous/owner/foreign direct track access, forged verification writes and primary-preference writes in the isolated demo project. They are wired into the existing GitHub emulator suite. Local emulator execution is not claimed: no running emulator or cached emulator binaries are available, and no download workaround was attempted. Repository mocks validate server behavior, not deployed rules/IAM or real-cloud transaction/index behavior. No UI changed, so no new browser walkthrough, full application suite or Production build is required for this foundation stage.

K.3 remains the Track Builder management interface; subsequent stages add milestone editors, real Dashboard adoption, polished linking and controlled Preview validation. Calendar projections, formal verification/reviewers, weights/partial credit, notifications, automatic evidence fulfillment, direct attachment relationships and institutional templates remain deferred. Do not merge/deploy or change cloud configuration without separate authorization.
