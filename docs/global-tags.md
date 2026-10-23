# Global Tags — Stage 3H

## Implemented scope

Account-wide registry tags can be created/reused, searched by name prefix, renamed, archived and restored. Record create/edit uses a multi-select combobox with removable chips and explicit tag creation; creating a tag never submits the record. Manage tags is a lightweight page at `/library/tags`, linked from the Library controls. The Library filters by one stable tag ID before pagination, combined with existing status/category/keyword/sort controls. No billing restrictions, tag merging, universal search, cross-module assignment or new infrastructure are introduced.

## Storage and uniqueness

- `users/{uid}/tags/{tagId}`: immutable server-generated 20-character alphanumeric ID, `ownerUid`, `schemaVersion: 1`, `name`, `normalizedName`, `status: active | archived`, `createdAt`, `updatedAt` (server timestamps).
- `users/{uid}/tagNames/{sha256(normalizedName)}`: private unique-name claim `{normalizedName, tagId}`. The digest is a lookup key, not a tag identity. All claims are scoped to the verified owner.
- Names use Unicode NFKC, trim surrounding whitespace, collapse remaining whitespace runs, and allow 1–64 resulting characters. Control/invisible/unassigned characters (`Unicode C` category) are rejected before normalization; multiline names are invalid. Normalize uniqueness with `toLocaleLowerCase("en")`. This is lowercase comparison, not linguistic full case folding: accents remain distinct and `ß` is distinct from `ss`.
- Creation reads the claim and creates the tag/claim in one Firestore transaction. Concurrent equivalent names converge on the existing active tag without changing its display spelling. An archived name returns a conflict directing the user to restore it.
- Rename transactionally verifies old/new claims, moves the claim and updates the same tag ID. Archive retains the name claim; restore verifies it. Thus active **and archived** names are reserved, collisions cannot be introduced by restore, and no record rewrite is required. Permanent deletion and merge are not implemented.

## Clean record transition

The existing record `tags` array now contains at most 30 unique registry IDs, with a server-written `tagEncoding: registry-v1` marker. Input remains strict; clients cannot write the marker, ownership or server fields. Record schema version stays 1 because this explicit tag encoding distinguishes the transition without invalidating unrelated record/attachment metadata.

An absent marker means legacy free-text labels, even if a label happens to match the ID format. Such strings are **never** interpreted as tag IDs or automatically registered. They appear separately as “Legacy tag labels (not assigned)” and remain keyword-searchable; they do not match the ID filter. On an explicit record edit, the server preserves those labels in `legacyTags` and writes the newly selected IDs/encoding. Editing other fields does not silently erase the old labels. No records are reset/deleted or bulk migrated; status-only archive/restore leaves the stored tag representation unchanged. A future unknown encoding fails closed. Older deployments that only understand free-text tags must not edit registry-encoded records; they can write labels into the ID array without understanding the marker. Use the current branch Preview for this clean transition; no backward-compatible mixed-writer rollout is claimed.

Assignment is checked inside the record's create/update transaction using owner-path tag reads. Nonexistent/foreign tags are rejected; archived tags may be retained on the same existing record but cannot be newly assigned. An autocomplete result is not authorization: an archive race is rechecked at save. Unsupported/unavailable tags show an explanatory label rather than a raw ID; saving a missing assignment requires explicitly removing/replacing it. Valid archived assignments remain selected and visible.

Names are resolved with batched `getAll`, not one request per record. A request-local cache avoids rereading shared IDs while bounded keyword traversal runs. Up to 750 distinct tag references can be resolved per 25-record candidate batch; the existing maximum 200 keyword candidates bounds the worst case at 6,000 distinct tag reads. Ordinary record pages resolve only their displayed candidates. Keyword search matches current resolved names (including archived) and legacy labels, never opaque IDs. Rename is reflected on the next list/detail request; this is not a real-time subscription. Unavailable references cannot leak another owner's name. Resolution failures remain operational errors rather than silently clearing assignments.

## APIs and client behavior

| Endpoint                                    | Contract                                                                                                                                                 |
| ------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `GET /api/tags`                             | `q` optional normalized name prefix (not substring), `status` active/archived/all (default active), optional scoped cursor; 25 results plus continuation |
| `POST /api/tags`                            | Strict `{name}`; returns created or existing active tag                                                                                                  |
| `PATCH /api/tags/{tagId}`                   | Strict `{name}` **or** `{status}`; no delete or owner selector                                                                                           |
| `GET /api/academic-records?...&tag={tagId}` | Validates owned tag; applies encoding equality and ID array membership before existing sorting/pagination                                                |

Every repository operation verifies the revocation-aware session and active profile. Record operations reuse their verified owner for internal tag helpers; helpers never accept an HTTP UID/path. POST/PATCH/record writes preserve same-Origin checks, bounded JSON bodies and no-store responses. Firebase client rules remain deny-by-default. There are no new credentials or environment variables.

Autocomplete debounces 250 ms, returns at most 25 matches, cancels superseded reads, and asks users to refine when more exist. Active tags alone are offered for new assignments. The Library filter includes archived tags so retained assignments remain discoverable. Arrow keys/Enter select, Escape closes suggestions without closing the record dialog, and chips have named remove buttons. Explicit Create is a separate button; Enter in the combobox never submits the record. In-flight tag creation participates in the record modal busy guard; tag selection participates in dirty-state protection. A created registry tag persists even if the unsaved record is later discarded; this is intentional reusable account data, not a partial record save.

Management supports bounded Load more, explicit prefix search and status filtering. Operation success toasts follow confirmed writes; a later refresh failure is distinguished from save failure. Existing inline validation and attachment recovery remain. Tag selection/clearing resets Library pagination; the tag ID is part of cursor scope. No new totals are inferred.

## Required indexes — prepared, not deployed

`firebase/firestore.indexes.json` retains existing indexes and adds the following seven **COLLECTION**-scope composite indexes. Firebase automatically includes document-name ordering; the explicit `__name__ ASC` below preserves stable tie-breaking, including descending dates.

| Collection ID     | Fields in index order                                                                                             |
| ----------------- | ----------------------------------------------------------------------------------------------------------------- |
| `tags`            | `status ASC`, `normalizedName ASC`, `__name__ ASC`                                                                |
| `academicRecords` | `status ASC`, `tagEncoding ASC`, `tags ARRAY_CONTAINS`, `accomplishmentDate DESC`, `__name__ ASC`                 |
| `academicRecords` | `status ASC`, `tagEncoding ASC`, `tags ARRAY_CONTAINS`, `accomplishmentDate ASC`, `__name__ ASC`                  |
| `academicRecords` | `status ASC`, `tagEncoding ASC`, `tags ARRAY_CONTAINS`, `title ASC`, `__name__ ASC`                               |
| `academicRecords` | `status ASC`, `category ASC`, `tagEncoding ASC`, `tags ARRAY_CONTAINS`, `accomplishmentDate DESC`, `__name__ ASC` |
| `academicRecords` | `status ASC`, `category ASC`, `tagEncoding ASC`, `tags ARRAY_CONTAINS`, `accomplishmentDate ASC`, `__name__ ASC`  |
| `academicRecords` | `status ASC`, `category ASC`, `tagEncoding ASC`, `tags ARRAY_CONTAINS`, `title ASC`, `__name__ ASC`               |

The tag status/prefix query uses the first index; the six record indexes cover category/no-category and three sort orders. All-status tag search uses the normal single-field collection index on `normalizedName` with document-name ordering. No collection-group scope or client-read permission is needed for the tag registry. Name-claim transactions use direct document reads, not indexes. No additional index is needed for batched name resolution.

**Live index deployment/readiness is unverified.** Local mocks cannot establish it. Missing/building indexes produce an unavailable/error state rather than silently falling back to page-only filtering.

Browser-only procedure, **only after explicit deployment approval**:

1. Firebase Console → project `dossierhub-6a2e3` → Firestore Database → the application's database → **Indexes → Composite**. Check for matching Enabled indexes before adding anything.
2. **Add index** for each missing table entry: use the exact collection ID, **Collection** scope, and field order/directions above. In the UI choose **Array contains** for `tags`. If `__name__` is automatically supplied, verify its direction rather than adding it twice; descending-date indexes require an ascending document-name tie-breaker as defined in the repository.
3. Wait for all seven relevant indexes to become Enabled. Preserve existing indexes, rules and data; do not deploy an entire unknown configuration from the browser.
4. With approved test data, verify active autocomplete, rename/archive/restore, record save/reopen with selected tags, and each tag/category/sort combination across pages. No production/index action is authorized by this implementation.

## Limits and follow-up

Prefix autocomplete is intentionally not full-text search. Shared labels refresh on fetch, not live subscription. Pathological records with many unique tags can increase bounded read costs as described above; measure usage before adding denormalized names, a search service or counters. Tag filter state follows existing local Library filters rather than extending record/document deep-link formats. Current client-originated tag creation cannot be canceled once submitted; the UI retains errors/recovery and does not blindly retry.

Future modules should reference these IDs under the same account and reuse registry validation, but cross-module assignment, merge redirects and tag analytics require separate approval. [Shared contract](architecture/shared-data-contract.md) and [module dependencies](architecture/module-dependencies.md) distinguish this implemented foundation from those proposals. [Monetization](architecture/monetization-and-account-lifecycle.md) remains documentation-only.

## Current management UI (V2-H.2)

The original Stage 3H scope above is historical: requirements and native Calendar events now also assign the same registry IDs through existing authorized services; individual tasks and attachments have no independent tag assignment. See the [V2 audit and migration status](design/dossierhub-v2-global-tags-migration.md).

Management at `/library/tags` uses the shared V2 header/toolbar/directory and resizable working panel for Add Tag and Rename. Create/reuse, normalization, archive/restore and prefix pagination retain their existing API behavior. Create/rename drafts now use the shared unsaved-change lifecycle, including Save & Exit and guarded filters/selection/navigation. Confirmed writes survive a failed directory refresh and expose a read retry. Loaded-result summaries are not account-wide usage statistics. No permanent deletion, merge, relationship browser, new sidebar destination or Firestore configuration is introduced.
