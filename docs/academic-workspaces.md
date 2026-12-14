# Academic Workspace Management — Stage 3D

## Workspace-scoped academic content

The sidebar selection is context, never authorization. Server helpers independently check the verified account and active owned workspace. The authenticated layout withholds old server-rendered academic content during selection, refreshes it, and remounts academic views only after server and client workspace IDs agree. Existing shared draft navigation guards remain the sole guard before switching. Account/workspace management and the global tag vocabulary remain account-wide; tag-filtered record/search results are workspace-scoped.

Dashboard record counts/recent records, Record Library, Universal Search and record-date Calendar projections query canonical `workspaceIds` membership. Native Calendar appointments query their existing singular `workspaceId`; new appointments inherit the selected workspace, and cross-workspace direct reads/edits/deletes are rejected. Calendar no longer presents a redundant account/workspace filter or editor reassignment selector. Requirements & Tasks retain their existing authorized workspace paths. New record references in requirements/events/milestones require membership; saved references are preserved and can resolve as unavailable.

No legacy memberships, tracks or appointments are automatically reassigned. Legacy records have the explicit Library **Existing records** workflow described in [the record contract](academic-record-library.md). Native appointments with no workspace remain stored, but are excluded from selected-workspace Calendar; a dedicated legacy appointment-assignment workflow is not included. Restore an archived workspace before editing its content.

For reliable ordering/filtering/counts without deploying unapproved composite indexes, record and native-event services hydrate complete scoped sets of at most **200** documents, using membership-only single-field queries with a 201-document sentinel. Larger sets fail visibly with an actionable error, never partial counts/months/search results. Global sort/filter/pagination occurs only after the complete bounded scope is available. Catalog assignment remains independently paginated at 25 metadata rows. Larger workspace support requires separately approved indexed queries/index deployment; no Firebase changes were made here.

Old Admin deployments can still perform their previous unscoped reads/writes. This branch's server checks do not retrofit older deployments; coordinated rollout or a backend fence needs separate approval. No migrations or data cleanup were run.

## Implemented model

Each account can own multiple independent PhD Defense (`phd_defense`) or Tenure (`tenure`) workspaces, including multiple instances of the same type. Workspaces are stored at `users/{uid}/academicWorkspaces/{workspaceId}`. They now scope academic content while canonical records remain account-owned and can be shared across authorized workspaces.

| Field                    | Stored representation                                                   |
| ------------------------ | ----------------------------------------------------------------------- |
| `id`                     | Immutable server-generated Firestore ID, 20 alphanumeric characters     |
| `ownerUid`               | Immutable UID derived from the independently verified session           |
| `schemaVersion`          | Immutable integer `1`                                                   |
| `type`                   | Immutable `phd_defense` or `tenure`                                     |
| `name`                   | User-defined trimmed string, 1–150 characters; names need not be unique |
| `status`                 | `active` or `archived`; created active                                  |
| `createdAt`, `updatedAt` | Firestore server timestamps; browser DTO uses UTC ISO strings           |

Editable input is strict. Creation accepts only `{name, type}`; updates accept either `{name}` or `{status}`. ID, type, owner, creation time and schema version cannot be changed through updates. Unsupported stored versions fail closed. There is no permanent deletion operation, association collection or data reset.

## Server operations and selection

| Endpoint                                             | Behavior                                                                                                                                                                                                    |
| ---------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `GET /api/academic-workspaces?status=all&cursor=...` | 25 workspaces ordered by immutable document ID, plus lookahead and continuation; status supports all/active/archived and defaults active for the sidebar; returns independently resolved selected workspace |
| `POST /api/academic-workspaces`                      | Create; HTTP 201 with assigned ID; subsequent refresh may establish the first active context                                                                                                                |
| `PATCH /api/academic-workspaces/{workspaceId}`       | Rename or archive/restore using a transaction                                                                                                                                                               |
| `PATCH /api/academic-workspaces/selection`           | Strict `{workspaceId: string \| null}`; transaction verifies owned active target before persisting selection                                                                                                |

Selection is an account preference at `users/{uid}/preferences/academicWorkspace`: `{workspaceId: string | null, updatedAt: server timestamp}`. A missing or stale preference is repaired to the first available active workspace in document-ID ascending order. If none exists, the resolved context is unselected. An explicit `{workspaceId: null}` from Clear current selection remains an intentional opt-out during ordinary reads. Selection survives navigation, refreshes and later sign-ins, including other browsers. It is not authorization or a UID/path selector.

Archiving the selected workspace updates its lifecycle and selects the first remaining active workspace in immutable document-ID ascending order **in the same transaction**. A sole remaining active workspace is selected; none remaining clears the preference. The fallback query reads at most two active candidates, sufficient to exclude the archived target. A valid saved selection survives archive/restore of other workspaces. Restore preserves an existing valid selection; when no valid selection exists it establishes context using the same ordering, considering the restored item as active. Archiving preserves workspace data and future associations; no records or attachment objects are touched.

Authenticated list reads also transactionally repair missing, malformed, missing-target or archived-target preferences using an owned active candidate. This is a conditional navigation-preference repair, not a mutation of workspace or academic content. Explicit clearing remains respected on ordinary reads, and creating a workspace does not displace an existing valid choice. Existing documents with forged ownership, invalid stored schemas or unsupported versions still fail closed rather than bypass validation. Concurrent preference/workspace writes conflict and retry through Firestore transactions, so selection is never treated as authorization.

All operations independently verify the revoked-session-aware Firebase session and active profile. Paths derive only from that identity. Stored IDs/ownership are checked; foreign and missing IDs are indistinguishable. Explicit POST/PATCH mutations reuse exact-Origin, JSON and bounded streamed-body protections. Inputs use Zod, responses are `no-store`, operational errors are generic, and client Firestore/Storage rules remain deny-by-default. No client credentials or new service identity are needed.

## User experience

The authenticated layout mounts a shared client provider after session/account verification. It fetches a bounded active page and server-validated selection, retains them across navigation, and revalidates on window focus. The sidebar shows the selected name (or Choose workspace / Create a workspace) with an accessible icon-only control when collapsed.

Ordinary switching uses a compact **nonmodal native popover**, positioned next to the collapsed rail or below the expanded/mobile switcher. It lists active workspace names, marks the current choice with a check and `menuitemradio` semantics, switches on activation, and closes immediately. Arrow keys, Home/End, Enter/Space, Escape, outside click, Tab exit, scrolling and resizing are handled. Loading more active workspaces remains bounded. Errors after dismissal are announced and available through the switcher retry state. The final Create New Workspace link uses `/academic-workspaces?action=create#workspace-create-title` to focus the creation interface. Drawer navigation preserves destination focus rather than returning it to the mobile menu button.

`/academic-workspaces` defaults to an All/Active/Archived segmented filter, with independently paginated results and visible card statuses. Card actions depend on each item's actual status, including in All. Creation uses two responsive native-radio path cards (PhD Defense and Tenure), distinct icons, selected/focus states and shared hover/density/theme tokens. A naming field appears after path selection, suggests the path label, and preserves a customized name when switching paths. The UI explicitly identifies future workflow areas and cross-workspace record reuse as planned, not implemented. There is no wizard or creation modal.

Rename, select, archive/restore, empty/loading/error and mutation-result states remain available. Refresh/selection failures clear an unverified working context. An ambiguous save failure asks users to reload before retrying because a response failure cannot establish whether a committed mutation happened.

Record Library remains account-wide, with an explicit scope description. Dashboard module cards still describe actual modules; they are not workspace instances. Management is a separate sidebar link rather than an invented academic module. No progress, requirements, onboarding wizard, record associations or Calendar functionality is added.

## Query and deployment considerations

The bounded active/archived lists use a `status == ...` filter and document-ID ordering; All uses document-ID ordering without a status filter within the owner's subcollection. Existing automatic single-field indexing for `status` supports this query; no new composite index is declared. If single-field indexing was disabled externally, it must be enabled by an authorized operator before testing. Existing app Admin credentials must permit document reads, creates, updates and transactions on the new workspace/preference paths. No IAM, index, rule, cloud resource or deployed configuration was changed by this task.

The opaque-looking list cursor is simply a validated 20-character document ID, scoped by the independently authenticated owner's query; it is not an access token. No cursor expiry is necessary for ID ordering. Concurrent status changes can affect traversal; restart lists for a fresh view. No list total is claimed.

Unit/HTTP tests cover validation, ownership, missing/unsupported targets, pagination beyond 25, selection persistence, archive/restore, failed atomic writes and request protections. UI tests cover path-card naming, creation focus links, segmented filters, menu selection/keyboard behavior, rename, selection/remount, empty/errors, fallback/restore and request-race protection. Server tests additionally cover deterministic fallback, preference repair and atomic write failure. Local browser fixtures use synthetic data and stub APIs to exercise sidebar, dropdown, responsive, theme and density behavior; they do not verify a live Firebase deployment.

## Remaining boundaries

The native popover requires a current browser with the standard Popover API (supported by modern Chrome, Edge, Firefox and Safari). No polyfill or dependency was added. There is no real-time subscription: another tab's changes refresh on focus or explicit reload, not instantly while a tab remains focused. Selection is a convenience preference; future module operations must always validate their workspace target and status on the server. Account-wide selection uses last committed explicit choice across devices.

Future association queries, typed references to workspace-local items, tag identities, requirement semantics, progress and evidence retention need separately approved implementation. Existing record/attachment schemas remain unchanged. All current user-created content is disposable development/test data: future approved schema transitions need not preserve it or add compatibility migrations. This is not authorization to delete/reset data now, and security/lifecycle safeguards and working features must remain intact.
