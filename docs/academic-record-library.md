# Academic Record Library, schema version 1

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

| Endpoint                                             | Behavior                                                                                            |
| ---------------------------------------------------- | --------------------------------------------------------------------------------------------------- |
| `GET /api/academic-records?status=active&cursor=...` | Owner's bounded page; status defaults to active; unknown or duplicate query parameters are rejected |
| `POST /api/academic-records`                         | Validated creation; returns the generated ID, HTTP 201                                              |
| `GET /api/academic-records/{recordId}`               | Owner-only detail; HTTP 404 for missing/foreign records                                             |
| `PUT /api/academic-records/{recordId}`               | Full replacement of editable fields; immutable and future fields are preserved                      |
| `PATCH /api/academic-records/{recordId}`             | Strict `{ "status": "active"                                                                        | "archived" }` for archive/restore |

There is no delete operation. Mutations require the existing exact Origin protection, JSON input, and a bounded 128,000-byte streamed body. Zod validates server inputs regardless of browser validation. Responses use `Cache-Control: no-store`. Missing/invalid sessions return 401; inactive profiles or invalid origins return 403; malformed input returns 400; unsupported schema versions return 409; infrastructure failures return a generic 503 without SDK/credential details. Updates read and verify the target in a Firestore transaction before applying the allowed fields and server update timestamp. Concurrent edits use last-committed editable values; no optimistic conflict editor is implemented.

## Pagination, search, and indexes

Status is filtered by Firestore. Each request queries the current user's subcollection with `where(status == active|archived)`, ascending document-ID ordering, and a limit of 26. At most 25 records are returned; the extra document detects another page. `nextCursor` is the last returned ID, or null. A validated string cursor is passed to `startAfter`, confined to that user's collection. No offset or unbounded collection retrieval is used. Previous navigation keeps cursor history in the browser. A refresh starts at page 1.

The query uses Firestore's default single-field index on `status`, including its implicit ascending document-name suffix. No additional composite indexes or changes to `firestore.indexes.json` are required. If single-field indexing has been manually disabled for `status`, an administrator must restore it through their normal reviewed configuration process. This task does not deploy indexes or change Firebase settings.

Keyword search (title, description, organization, contributors, tags), category filters, and date/title sorting apply only to the current loaded page. The UI explicitly labels this scope and never claims library-wide search or global sort order. Keyword matching is case-insensitive; title sorting uses an English collator with stable ID tie-breaking. Accomplishment dates sort lexically. Pages themselves stay in stable document-ID order, not chronological order. Active and archived views query separate owner-scoped pages. A new record opens its details after save; it may be on another page in the list. Pagination is not a point-in-time snapshot: concurrent additions/status changes can alter which documents appear between requests. No global counts or full-text service are implemented.

## Versioning and future dossiers

Future schema additions should be optional or defaulted for version-1 readers, with category-specific metadata validated by a versioned schema. Changes that alter field meaning require an explicit version bump and a reviewed, owner-preserving migration. This release writes version 1 and refuses to update unknown versions rather than rewriting them. There are no deployed academic records to migrate from the old scaffold; no data migration runs automatically.

Future dossiers can reference the canonical owner's record ID (or the full owner-scoped document reference) without duplicating source documents. A record can be referenced by multiple dossiers. All future linking must verify ownership of both the dossier and record; this phase adds no sharing or linking endpoints. Editing a source record changes future live views, while archiving retains its ID and data. Future dossier views must handle archived sources explicitly rather than silently removing references. Submitted dossiers must use immutable snapshots of resolved values and exact evidence versions so later edits/archives cannot change a prior submission. References and snapshots are not implemented in this phase.

## Validation and deployment limitations

Mocked Firestore tests exercise real session/data/HTTP code, user-specific paths, validation, immutable fields, transactional updates, archive/restore, and bounded cursor behavior. UI tests cover empty states, form errors, details, filters, and navigation. Existing authentication tests remain intact. No client rules were opened.

No new environment variables, Firebase projects, or permissions are introduced beyond the Admin/session configuration in `authentication.md`. The existing service identity must have document read/query/create/update transaction permissions for these user subcollections. Live Google/Firebase CRUD must be verified after the existing credentials and default Firestore database are available; mocked tests do not establish live integration readiness. No production configuration changes, index deployments, or Vercel deployments are performed here.
