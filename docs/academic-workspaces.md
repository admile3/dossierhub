# Academic Workspace Management — Stage 3D

## Implemented model

Each account can own multiple independent PhD Defense (`phd_defense`) or Tenure (`tenure`) workspaces, including multiple instances of the same type. Workspaces are stored at `users/{uid}/academicWorkspaces/{workspaceId}`. They provide context for future modules; they do not currently filter or own academic records.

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

| Endpoint                                                | Behavior                                                                                                                                                   |
| ------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `GET /api/academic-workspaces?status=active&cursor=...` | 25 workspaces ordered by immutable document ID, plus lookahead and continuation; status defaults active; returns independently resolved selected workspace |
| `POST /api/academic-workspaces`                         | Create; HTTP 201 with assigned ID; does not implicitly select                                                                                              |
| `PATCH /api/academic-workspaces/{workspaceId}`          | Rename or archive/restore using a transaction                                                                                                              |
| `PATCH /api/academic-workspaces/selection`              | Strict `{workspaceId: string \| null}`; transaction verifies owned active target before persisting selection                                               |

Selection is an account preference at `users/{uid}/preferences/academicWorkspace`: `{workspaceId: string | null, updatedAt: server timestamp}`. No preference means no selection. Selection survives navigation, refreshes and later sign-ins, including other browsers. It is not authorization or a UID/path selector.

Archiving the selected workspace updates its lifecycle and clears the matching preference atomically. A concurrent selection transaction reads the target, so Firestore retries/conflicts prevent selecting an archived target. Restoring a workspace never selects it automatically. Archiving preserves workspace data and any future associations; no records or attachment objects are touched. Preference reads resolve ownership/status again: a missing or archived target is returned as unselected, not trusted as an active context.

All operations independently verify the revoked-session-aware Firebase session and active profile. Paths derive only from that identity. Stored IDs/ownership are checked; foreign and missing IDs are indistinguishable. Mutations reuse exact-Origin, JSON and bounded streamed-body protections. Inputs use Zod, responses are `no-store`, operational errors are generic, and client Firestore/Storage rules remain deny-by-default. No client credentials or new service identity are needed.

## User experience

The authenticated layout mounts a shared client provider after session/account verification. It fetches a bounded active page and server-validated selection once, retains them across route navigation, and revalidates on window focus. The sidebar shows the selected name (or Choose workspace / Create a workspace) with an accessible icon-only control when collapsed. Its modal switcher lists active workspaces, supports loading further pages and clearing selection, and links directly to management. Desktop/mobile controls share state; hidden dialogs close when changing breakpoint or route. Theme, density, keyboard focus and the mobile navigation drawer are preserved.

`/academic-workspaces` offers create, rename, select, archive, archived listing and restore. Both lists are paginated; archived workspaces cannot be selected. Loading, unavailable, empty and mutation-result states are explicit. Refresh/selection failures clear an unverified working context; the UI offers retry. An ambiguous save failure asks users to reload before retrying, because a response failure cannot establish whether a committed mutation happened.

Record Library remains account-wide, with an explicit scope description. Dashboard module cards still describe actual modules; they are not workspace instances. Management is a separate sidebar link rather than an invented academic module. No progress, requirements, paths selector/onboarding, record associations or Calendar functionality is added.

## Query and deployment considerations

The bounded list uses a `status == ...` filter and document-ID ordering within the owner's subcollection. Existing automatic single-field indexing for `status` supports this query; no new composite index is declared. If single-field indexing was disabled externally, it must be enabled by an authorized operator before testing. Existing app Admin credentials must permit document reads, creates, updates and transactions on the new workspace/preference paths. No IAM, index, rule, cloud resource or deployed configuration was changed by this task.

The opaque-looking list cursor is simply a validated 20-character document ID, scoped by the independently authenticated owner's query; it is not an access token. No cursor expiry is necessary for ID ordering. Concurrent status changes can affect traversal; restart lists for a fresh view. No list total is claimed.

Unit/HTTP tests cover validation, ownership, missing/unsupported targets, pagination beyond 25, selection persistence, archive/restore, failed atomic writes and request protections. UI tests cover creation, rename, selection/remount, empty/errors, archive/restore and focus revalidation. Local browser fixtures use synthetic data and stub APIs to exercise sidebar, modal, responsive, theme and density behavior; they do not verify a live Firebase deployment.

## Remaining boundaries

There is no real-time subscription: another tab's changes refresh on focus or explicit reload, not instantly while a tab remains focused. Selection is a convenience preference; future module operations must always validate their workspace target and status on the server. Account-wide selection uses last committed explicit choice across devices.

Future association queries, typed references to workspace-local items, tag identities, requirement semantics, progress and evidence retention need separately approved implementation. Existing record/attachment schemas remain unchanged. All current user-created content is disposable development/test data: future approved schema transitions need not preserve it or add compatibility migrations. This is not authorization to delete/reset data now, and security/lifecycle safeguards and working features must remain intact.
