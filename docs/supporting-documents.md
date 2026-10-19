# Supporting documents and evidence

A record can have multiple attachments, including while archived. The record detail view provides upload, private view/download, display-name rename, and confirmed deletion. PDF, DOCX, PPTX, PNG and JPEG (including `.jpg`) are allowed. Maximum object size is 25 MiB (26,214,400 bytes), labeled 25 MB in the interface. Empty files are rejected. Attachment listing is cursor-paginated in batches of 25; incomplete/deleting entries remain visible with recovery actions. A batch containing only tombstones may be empty with a continuation.

## Storage model and immutable evidence

Metadata: `users/{uid}/academicRecords/{recordId}/attachments/{attachmentId}`.

- `schemaVersion: 1`, immutable 32-character random hex `id`, `ownerUid`, `recordId`, `version: 1`.
- Original validated `filename`, editable `displayName`, declared/verified `size`, detected `mime`, server `createdAt`/`updatedAt` timestamps.
- `state`: pending, finalizing, ready, failed, deleting, or deleted.
- Ready files have a SHA-256 digest and the exact Cloud Storage `generation` that was verified.
- Operational journal: upload expiration, `cleanupAfter`, operation ID, lease expiration, safe `lastError`.

Objects are separate from metadata:

```
attachment-staging/users/{uid}/academicRecords/{recordId}/attachments/{attachmentId}/upload
users/{uid}/academicRecords/{recordId}/attachments/{attachmentId}/versions/1
```

Storage paths are derived exclusively on the server. Names do not control object paths. Rename changes the display/download name only, preserving the original filename, content, ID, checksum, and version. Record archive/restore changes no attachment data. Version 1 cannot be replaced through this API. Future file versions can use new immutable version paths and generations; submitted dossier snapshots must reference the exact evidence version/hash instead of mutable display names. Cross-record reuse, version replacement, retention-aware dossier deletion, and snapshots are future features, not implemented here. The current record-owned metadata can later reference a separate canonical file registry without relocating immutable objects.

## Server authorization and validation

All entry points verify the existing Firebase session and active profile through the parent record helper. Every lookup derives the UID from that verified identity, checks parent ownership, validates record/attachment IDs, and checks stored ownership/association. There is no UID or storage-path selector. Mutations require the existing exact-origin protection. JSON payloads are strict and bounded; clients cannot set status, hashes, paths, ownership or generations. Firestore and Storage client rules remain unchanged and deny all access.

The server requires explicitly configured private storage: public access prevention must be **enforced**, uniform bucket-level access enabled. No default bucket or emulator is silently selected. Production accepts only the specified DossierHub project's default `.firebasestorage.app` or `.appspot.com` bucket. No Firebase permanent download tokens are created. Upload policy explicitly requires an empty Firebase download-token metadata field; verified copies replace custom metadata with server-controlled values.

The initial filename extension and size are validated before granting upload. Completion retrieves trusted Storage metadata, rejects excess/incorrect lengths or encoded objects, then downloads the exact generation with CRC32C verification and no decompression. The maintained `file-type` detector checks bytes against the extension's MIME type, including OOXML container detection and bounded ZIP detection safeguards. Spoofed browser MIME values are not trusted. This classifies supported file formats; it is not a malware scanner or a full Office/PDF document validator. Password-protected/unidentifiable files are rejected. Do not treat a successful type check as proof that a document is safe to execute. Antivirus scanning/sanitization remains separate future hardening, not a new external service in this change.

## Transfers compatible with Vercel

Vercel function request/response body limits are below 25 MiB. Files therefore do not pass through a multipart Next.js request or a streamed Next.js download response.

1. The authorized server writes a pending Firestore journal **before** issuing a five-minute V4 signed POST policy. The policy fixes the staging object and MIME, restricts object size, disallows Firebase download tokens, and grants no read access.
2. The browser posts the file directly to Cloud Storage, with credentials omitted. Only small JSON requests reach Next.js.
3. The authorized completion endpoint claims a ten-minute operation lease, validates stored bytes, and copies the verified source generation to the final version path with `ifGenerationMatch: 0`. The copy cannot overwrite an existing version. It sets private/no-store caching and controlled metadata.
4. Only after the final object exists and passes validation does the journal become ready. A replay of the still-valid upload policy affects staging only, never the immutable final file.
5. Each view/download request reauthorizes the record and attachment and checks its ready state/generation. The server redirects to a generation-specific signed URL expiring in 60 seconds. PDF/images may be viewed in a separate tab; Office files download. Content type and RFC 5987 download names are server-controlled. Redirects are no-store/no-referrer; there are no permanent public links.

Signed upload policies and download URLs are temporary bearer capabilities. They must not be logged or shared. An already-issued download grant lasts up to 60 seconds; deletion removes the underlying object. No authorization check can revoke a copy already downloaded by the user. Download content is served from Cloud Storage, not the app origin. Completion/deletion routes have a 60-second function duration; deployment must support that duration and sufficient memory for a verified file buffer.

## Consistency, failures, and cleanup

Firestore and Storage do not share a transaction. This implementation uses a durable operation journal rather than pretending that the two writes are atomic.

- Signing errors retain a failed/pending entry; no untracked storage grant is issued before a journal exists.
- Interrupted or abandoned transfers remain pending and private; users can retry verification or delete them.
- Invalid contents become failed and never downloadable. Users delete the rejected upload.
- If copying succeeded but the response or ready commit failed, retry validates the existing immutable final object and repairs metadata instead of overwriting it.
- A live lease rejects concurrent completion/deletion. If a process dies before persisting an error, retry is possible after ten minutes. The row remains tracked throughout.
- Deletion first marks the attachment deleting (blocking fresh downloads), removes staged/final object generations, then marks deleted. Storage/commit errors leave a visible, non-downloadable deleting row with a retry action. A bounded 100-object cleanup pass signals retry if more generations remain.
- Deleted tombstones remain as a private cleanup journal, since a previously granted staging upload can still be replayed before expiry. They are excluded from user lists. They continue to receive periodic cleanup passes. Ready entries need delayed staging cleanup too.

A privileged maintenance command reconciles up to 100 due journals per invocation. It removes expired pending/failed uploads, retries deletions, cleans staging for ready files, and retains deleted tombstones for periodic late-write cleanup. Active leases are respected. Failures are counted, exit nonzero, and are rescheduled for retry. No credentials or file content are logged. It is dry-run by default:

```bash
NODE_ENV=production npm run attachments:reconcile
# Operator-approved mutations only:
NODE_ENV=production npm run attachments:reconcile -- --apply
```

Run with the existing server Admin configuration injected securely into a trusted operator runtime. This plain Node command does not automatically load Next.js `.env.local`; use approved environment bindings rather than copying keys into scripts. Set `NODE_ENV=production` for the production project so its project/bucket/emulator checks apply. `tsx` is a development dependency used by this command; retain dev dependencies there or prepare a separate reviewed compiled operator build. Repeat batches while due work remains and monitor errors. **An approved operator/scheduler must run this at least hourly before enabling uploads.** This PR does not provision a scheduler or run the mutating command. `cleanupAfter` uses a collection-group index declared in the repository. A staging-only native lifecycle rule is a required backstop for abandoned/replayed transfers; it must never target final evidence paths. Existing bucket soft-delete, versioning, or retention policies can retain recoverable copies or temporarily block physical deletion; the journal reports retry needs instead of claiming success on a failed object deletion.

## Configuration checklist — required before merging/enabling uploads

No production settings are changed by this work. An authorized Firebase/project owner must complete and verify:

- [ ] Confirm Cloud Storage is provisioned in `dossierhub-6a2e3`, with any Firebase-required billing plan enabled. Do not create another project. Confirm the actual default bucket name.
- [ ] Set server-only `FIREBASE_ADMIN_STORAGE_BUCKET` to that bucket's name, without `gs://` or a path. Existing Admin key/email/project and `AUTH_ORIGIN` remain required. Never use a public-prefixed variable for credentials. No client Firebase values or new secret values are needed for direct transfers.
- [ ] Require uniform bucket-level access and explicitly enforced public access prevention. Audit/remediate legacy public access/download tokens. The code fails closed on unsupported privacy settings; Firebase client rules remain deny-by-default.
- [ ] Grant the existing dedicated service identity bucket metadata lookup (`storage.buckets.get`) and object get/create/delete/list permissions for the intended bucket. The predefined `roles/storage.objectAdmin` is broader than a least-privilege custom role; do not grant it automatically. Local private-key V4 signing needs no additional `signBlob`/Token Creator grant. Maintenance requires Firestore collection-group read/update in addition to existing document transactions.
- [ ] Configure bucket CORS for the exact approved production origin and POST; see `storage-cors.example.json`. Preserve other approved settings and avoid wildcard origins. Do not connect previews to production data. The JSON is a reviewable example, not automatically applied configuration.
- [ ] Add a native lifecycle Delete rule scoped **only** to `attachment-staging/` objects older than one day; see `storage-lifecycle.example.json`. Merge with existing lifecycle/retention policies rather than replacing unknown rules. Do not add a deletion rule for `users/` final objects.
- [ ] Review/deploy the updated index configuration, including the `attachments.cleanupAfter` collection-group ascending index. The prior six academic-record indexes are preserved. From the checkout, an authorized operator can run `firebase deploy --only firestore:indexes --project dossierhub-6a2e3`; wait until ready. This PR does not execute it or deploy security rules.
- [ ] Arrange hourly monitored reconciliation using the dry-run/apply command above, in a trusted runtime with approved Admin credentials. Confirm staging lifecycle backstop is active.
- [ ] Confirm the deployment supports the completion/deletion duration and memory budget. Public pages/build/tests must continue to work with storage unconfigured.
- [ ] Before production approval, perform live sign-in, allowed-format uploads (including a file near 25 MiB), type spoof/oversize rejection, private generation-bound downloads, rename, archive/restore preservation, confirmed deletion, failed-transfer recovery and reconciliation. Verify CORS, policy expiry/replay isolation, and deny-by-default anonymous client access.

All automated tests mock Firebase and/or use harmless byte fixtures. Missing local credentials intentionally prevent live Storage integration checks; local passing tests do not establish that bucket IAM, CORS, billing, lifecycle, or signing is configured. No merge or deployment is performed by this task.
