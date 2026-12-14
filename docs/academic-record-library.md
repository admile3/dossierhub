# Academic Record Library, schema version 1

## Workspace membership (additive, schema version unchanged)

Canonical paths, record IDs, attachment identities and Storage paths are unchanged. Records add `workspaceIds` (unique authorized workspace IDs, maximum 100), `workspaceAssociationRevision` (nonnegative integer), and a server association-update timestamp. Missing legacy fields deserialize as `[]` / `0`; they are never implicitly backfilled. New records belong to the active selected workspace. Normal record mutations cannot submit membership fields and preserve unknown metadata through updates.

Library **Existing records** opens an owner-only, paginated metadata catalog (title/category/status/membership/revision; no record bodies or attachment contents). Add to workspace assigns a legacy record or shares an existing canonical record. Remove from workspace changes visibility only; it never deletes a record, evidence link or attachment. Editing or archiving a shared canonical record affects all associated workspaces. These consequences are stated in the picker. Removing membership makes existing evidence links unavailable in that workspace until re-added.

- `GET /api/academic-records/associations?cursor=...`: owner-only metadata catalog, 25 results; strict query validation, no-store.
- `PATCH /api/academic-records/{recordId}/workspaces`: same-origin JSON `{workspaceId, action: "add" | "remove", revision}`. A transaction verifies record ownership, active workspace ownership/schema, expected membership revision and the 100-workspace bound. Idempotent retries succeed without a duplicate write; stale conflicting operations return 409 and require catalog reload. Only membership metadata changes; the record-content update timestamp is preserved.
- Normal list, detail, update, archival and attachment access now require selected-workspace membership. Account/profile checks precede access; missing/foreign/unassociated direct records are unavailable. Universal Search inherits the same membership query and binds continuation to the workspace. The global tag vocabulary is still shared, without fabricated workspace usage counts.

Complete scoped reads currently have a 200-document ceiling; see [workspace query limitations](academic-workspaces.md#workspace-scoped-academic-content). No composite indexes were added or deployed. Older deployed application versions still have their former access semantics and can create unassociated records; the explicit catalog keeps these records assignable. No destructive migration, automatic assignment, preference migration or live Firebase validation was performed.

The historical querying descriptions below refer to the pre-workspace implementation where they conflict with this section.

## Canonical records

Each accomplishment is an independent document at `users/{uid}/academicRecords/{recordId}`. IDs are Firestore-generated, immutable 20-character alphanumeric identifiers. Records are not owned by a dossier, portfolio, or academic role. This implemented user-scoped path supersedes the conceptual root `records/{recordId}` path in the original architecture proposal.

Document fields:

| Field                    | Representation / limit                                                                                                              |
| ------------------------ | ----------------------------------------------------------------------------------------------------------------------------------- |
| `id`                     | Immutable document ID, assigned by the server                                                                                       |
| `ownerUid`               | Immutable UID derived exclusively from the verified session                                                                         |
| `schemaVersion`          | Immutable integer `1`                                                                                                               |
| `category`               | Stable identifier listed below                                                                                                      |
| `title`                  | Required, trimmed, 1–300 characters                                                                                                 |
| `description`            | Optional, trimmed, at most 10,000 characters                                                                                        |
| `accomplishmentDate`     | Required valid Gregorian calendar date, `YYYY-MM-DD`                                                                                |
| `startDate`, `endDate`   | Optional calendar dates; end cannot precede start when both are present                                                             |
| `organization`           | Optional institution, organization, publisher, or venue, at most 300 characters; no claim of affiliation or credentials is inferred |
| `collaborators`          | At most 50 trimmed names, 1–200 characters each                                                                                     |
| `externalUrl`            | Optional HTTP/HTTPS URL, at most 2,048 characters; embedded credentials and other schemes rejected                                  |
| `tags`                   | At most 30 trimmed tags, 1–64 characters each                                                                                       |
| `status`                 | `active` or `archived`; created active                                                                                              |
| `createdAt`, `updatedAt` | Firestore server timestamps; creation timestamp is immutable                                                                        |

Optional text/dates are stored as empty strings and lists as empty arrays, never `undefined` or null. Input objects are strict: IDs, ownership, timestamps, version, status, and unknown fields are rejected by the editable-field endpoint. Category identifiers are `publication`, `presentation`, `research`, `teaching`, `service`, `award`, `professional_development`, and `other`; display labels are centralized in the schema. Earlier scaffold `recordDraftSchema` exports remain for compatibility and are not used by this feature.

Dates describe calendar days, without a time zone or local-midnight conversion. Years 0001–9999 and real month/day combinations are validated. The UI displays the exact `YYYY-MM-DD` value. Creation/update timestamps are stored as instants and serialized to UTC ISO strings for the browser. Partial dates and unknown accomplishment dates are not supported yet.

## Authorization and operations

The `/library` server page requires the existing verified Firebase session. Every data helper independently verifies the session (including expiration/revocation), checks that the current profile is active, and derives the collection path from that identity. No UID selector is accepted in a body, query, or URL. Reads additionally verify stored ownership and document identity. A foreign record ID looks identical to a missing record; no lookup is performed in another user's collection.

All Firestore operations use the server-only Admin SDK. Client Firestore rules remain deny-by-default, and Cloud Storage rules are unchanged. No uploads or generic database endpoints exist.

| Endpoint                                                                                             | Behavior                                                                                            |
| ---------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------- |
| `GET /api/academic-records?status=active&category=publication&sort=date-desc&keyword=...&cursor=...` | Owner's bounded page; status defaults to active; unknown or duplicate query parameters are rejected |
| `POST /api/academic-records`                                                                         | Validated creation; returns the generated ID, HTTP 201                                              |
| `GET /api/academic-records/{recordId}`                                                               | Owner-only detail; HTTP 404 for missing/foreign records                                             |
| `PUT /api/academic-records/{recordId}`                                                               | Full replacement of editable fields; immutable and future fields are preserved                      |
| `PATCH /api/academic-records/{recordId}`                                                             | Strict `{ "status": "active"                                                                        | "archived" }` for archive/restore |

There is no delete operation. Mutations require the existing exact Origin protection, JSON input, and a bounded 128,000-byte streamed body. Zod validates server inputs regardless of browser validation. Responses use `Cache-Control: no-store`. Missing/invalid sessions return 401; inactive profiles or invalid origins return 403; malformed input returns 400; unsupported schema versions return 409; infrastructure failures return a generic 503 without SDK/credential details. Updates read and verify the target in a Firestore transaction before applying the allowed fields and server update timestamp. Concurrent edits use last-committed editable values; no optimistic conflict editor is implemented.

## Library-wide filtering, sorting, and search

Status and optional category are Firestore equality filters applied to the owner's subcollection **before pagination**. Sort order is global: `accomplishmentDate DESC`, `accomplishmentDate ASC`, or `title ASC`, each followed by `__name__ ASC` as an immutable tie-breaker. Title ordering uses Firestore's case-sensitive UTF-8/Unicode ordering, not locale-aware, case-insensitive, or natural-number collation. It deliberately uses the existing title field so existing version-1 records need no migration or derived sort field. Dates remain calendar strings and sort chronologically.

Firestore has no native arbitrary substring/full-text matching across title, description, organization, collaborators, and tags. Prefix range queries or `array-contains` token indexes cannot preserve general substring behavior across existing records without changes/backfills and significant indexing overhead. No third-party provider, paid search product, separate service, new environment variable, or record-schema change is introduced.

Keyword search therefore uses an exact, case-insensitive **literal substring** predicate on the server across those five fields. A multiword term is a literal phrase within a field; there is no stemming, accent folding, relevance ranking, regular expression evaluation, or fuzzy matching. Category/status filters reduce Firestore candidates first. Candidates are walked in the selected global sort order; only matching records are returned, so returned matches stay globally sorted across continuations.

The user explicitly chooses **Search / Apply filters**; typing does not read Firestore. Each request returns up to 25 matching records. Queries fetch at most 26 candidates at a time (25 plus lookahead). A keyword request inspects at most 200 candidates through up to eight queries before yielding a continuation; a dense result page stops at its 25th match. Up to 208 candidate documents may be read, including repeated lookaheads, in a keyword request; the existing profile lookup and any Firestore index-entry billing are additional. Browsing without a keyword needs only one bounded 26-document query. Prefetched but unconsumed documents are not skipped: the next cursor resumes after the **last inspected** candidate, not the last fetched one.

The 200-candidate budget is a per-request cost/latency bound, **not a fixed subset of the library**. Sparse searches can return fewer than 25 matches, including zero, with a non-null continuation. The UI calls these search segments, shows inspected/matching counts, explicitly says more records remain, and offers **Continue search**. Repeating continuation eventually searches every record in the selected status/category, including matches beyond the first 25 or 200 candidates. Empty segments never imply complete no-results. A null continuation means the end of this traversal has been reached; earlier segments can contain other matches. This is a maintainable exhaustive traversal, not a full-text index: reaching all sparse matches is O(N) reads and can require many user-requested continuations. Very large libraries will need a separately approved indexed-search design; this release does not silently switch to partial-library search or load the whole collection on every keystroke.

Opaque versioned base64url cursors carry the last sort value and ID plus a hash binding the user, status, category, sort, and normalized keyword. Strict parsing, size limits, valid sort values, and a one-hour expiry reject malformed, incompatible, or old cursors with HTTP 400 and instructions to restart. Cursors are positions, not authentication tokens: authorization always comes from the independently verified session, and a cursor can never select another collection. Deleting the boundary record does not break value-based continuation. Previous navigation stores cursor history. Applying a search/category/sort change, changing status, clearing filters, or saving a record resets pagination. Refresh starts at the initial active/date-newest view.

Stable ID tie-breaking prevents duplicates or omissions from equal dates/titles. Pagination is not a point-in-time snapshot: edits, additions, or status changes between requests can move records across boundaries and cause repeats/omissions under concurrent mutation. Restart the search after edits for a fresh traversal. No total counts or relevance scores are claimed.

### Required composite indexes and manual deployment

`firebase/firestore.indexes.json` declares the following six collection-scoped indexes on `academicRecords`. The first group supports status-only views; the second supports status plus category. Explicit document-name ascending order is important when the primary date direction is descending.

| Equality fields (ascending) | Primary order             | Tie-breaker    |
| --------------------------- | ------------------------- | -------------- |
| `status`                    | `accomplishmentDate DESC` | `__name__ ASC` |
| `status`                    | `accomplishmentDate ASC`  | `__name__ ASC` |
| `status`                    | `title ASC`               | `__name__ ASC` |
| `status`, `category`        | `accomplishmentDate DESC` | `__name__ ASC` |
| `status`, `category`        | `accomplishmentDate ASC`  | `__name__ ASC` |
| `status`, `category`        | `title ASC`               | `__name__ ASC` |

An authorized administrator must review these definitions and manually deploy them from the repository root before releasing the new queries:

```bash
firebase deploy --only firestore:indexes --project dossierhub-6a2e3
```

Wait for all six indexes to finish building and become ready in Cloud Firestore. This index-only command does not deploy application code or security rules. Review any proposed index deletions rather than blindly accepting changes to existing production indexes. Queries can fail until the indexes are ready; the API fails closed with a generic 503. This task does **not** run the deployment, change production settings, or merge/deploy PR #3. Existing single-field indexing should remain enabled. No new credential or Firebase project is required beyond the existing Admin/session configuration.

## Versioning and future dossiers

The current implementation writes version 1 and refuses to update unknown versions rather than rewriting them. Stage 3D leaves this record schema and its validation unchanged. The user has confirmed that all existing content is disposable development/test data: future separately approved schema transitions may use a clean versioned model without backward compatibility or migrations solely to preserve test content. This does not authorize deleting/resetting data in Stage 3D, removing working features, or weakening ownership and attachment lifecycle safeguards. No migration runs automatically.

Future dossiers can reference the canonical owner's record ID (or the full owner-scoped document reference) without duplicating source documents. A record can be referenced by multiple dossiers. All future linking must verify ownership of both the dossier and record; this phase adds no sharing or linking endpoints. Editing a source record changes future live views, while archiving retains its ID and data. Future dossier views must handle archived sources explicitly rather than silently removing references. Submitted dossiers must use immutable snapshots of resolved values and exact evidence versions so later edits/archives cannot change a prior submission. Stage 3E now provides read-only typed references and item-specific deep links through the existing Library detail UI; see [Shared References](references.md). Persistent dossier relationships and immutable snapshots remain future work.

## Validation and deployment limitations

Mocked Firestore tests exercise real session/data/HTTP code, user-specific paths, validation, immutable fields, transactional updates, archive/restore, and bounded cursor behavior. UI tests cover empty states, form errors, details, filters, and navigation. Existing authentication tests remain intact. No client rules were opened.

No new environment variables, Firebase projects, or runtime service permissions are introduced beyond the Admin/session configuration in `authentication.md`. The six new composite indexes require the manual index deployment described above. The existing service identity must have document read/query/create/update transaction permissions for these user subcollections. Live Google/Firebase CRUD must be verified after the existing credentials and default Firestore database are available; mocked tests do not establish live integration readiness. No production configuration changes, index deployments, or Vercel deployments are performed here.
