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

A privileged maintenance command reconciles due journals in bounded pages of 100, up to 5,000 journals and a ten-minute work budget per invocation. It removes expired pending/failed uploads, retries deletions, cleans staging for ready files, and retains deleted tombstones for periodic late-write cleanup. Active leases are respected. Failures are counted, exit nonzero, and are rescheduled for retry. No credentials or file content are logged. It is dry-run by default:

```bash
NODE_ENV=production npm run attachments:reconcile
# Operator-approved mutations only:
NODE_ENV=production npm run attachments:reconcile -- --apply
```

Run with the existing server Admin configuration injected securely into a trusted operator runtime. This plain Node command does not automatically load Next.js `.env.local`; use approved environment bindings rather than copying keys into scripts. Set `NODE_ENV=production` for the production project so its project/bucket/emulator checks apply. `tsx` is a development dependency used by this command; retain dev dependencies when using the source command; Cloud Run uses the compiled production-only build described below. Bounded multi-batch processing continues automatically; monitor incomplete scans and errors. **An approved operator/scheduler must run this at least hourly before enabling uploads.** This PR does not provision a scheduler or run the mutating command. `cleanupAfter` uses a collection-group index declared in the repository. A staging-only native lifecycle rule is a required backstop for abandoned/replayed transfers; it must never target final evidence paths. Existing bucket soft-delete, versioning, or retention policies can retain recoverable copies or temporarily block physical deletion; the journal reports retry needs instead of claiming success on a failed object deletion.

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

## Cloud Run reconciliation worker — deployed for manual dry-run

For the build-only Cloud Build configuration, private GitHub connection, dedicated builder IAM, and browser-based image/digest verification, see [worker-cloud-build.md](worker-cloud-build.md). That builder identity has no Cloud Run deployment or maintenance-data permissions; future release/runtime identities remain separate.

### Operator-verified deployment and execution results

The following deployment and execution facts were supplied by the project operator. This documentation task did not query, execute, or modify Google Cloud/Firebase resources. Execution IDs, timestamps, the exact bucket value, source commit, and build provenance were not supplied; record them in the release evidence before apply approval rather than inferring them from an image digest.

| Setting | Reported current value |
| --- | --- |
| Project / region | `dossierhub-6a2e3` / `us-central1` |
| Cloud Run Job | `dossierhub-attachment-reconciler` |
| Runtime service account | `dossierhub-reconciler@dossierhub-6a2e3.iam.gserviceaccount.com` |
| Image digest | `sha256:06a56f689c1522ebc3a0831224a118580efd71d10fc0f26ecca9a561f6e6808c` |
| Explicit container arguments | `--adc` only: dry-run, no `--apply` |
| Environment | `FIREBASE_ADMIN_PROJECT_ID=dossierhub-6a2e3`; `FIREBASE_ADMIN_STORAGE_BUCKET` configured (exact value not supplied) |
| Tasks / timeout / retries | 1 / 900 seconds / 0 |
| Automatic scheduling | None |

1. The initial execution failed with a generic configuration error. Missing Firebase environment variables were identified as the likely cause; the generic error alone does not prove the root cause.
2. After both variables were configured, the next execution exited **0** and reported `apply=false`, `status=succeeded`, `inspected=0`, `processed=0`, `failures=0`, `malformed=0`, with no retries reported. This was one successful empty dry-run, not a cleanup test.

This validates startup of the reported deployed image, its ADC-based Firestore read path, and completion of the due-journal query in that execution. `inspected=0` means no journals matched that query at the scan cutoff; it does not mean the entire library is empty, that no objects need recovery, or that journals missing/using an invalid `cleanupAfter` were examined. The bucket configuration passed local name/production guards; **the dry-run makes no Storage list/delete request and does not inspect live bucket privacy settings**. It does not validate Storage permissions, Firestore mutation permissions, global lock/heartbeats, quarantine/retry/status writes, physical deletion, or failure recovery. Dry-run does not update `_maintenance/attachmentReconciliation` or advance apply-mode monitoring.

Keep the job manual and `--adc`-only with zero retries during this review. Do not confuse the image's default `--apply --adc` with the job's explicit safe override. The full [controlled reconciliation test plan](reconciliation-test-plan.md) defines future approvals, fixtures, expected results, abort conditions, and the remaining apply/scheduling gates. No cleanup or scheduling approval is implied by the successful execution.

### Image packaging

The repository includes `Dockerfile.reconciliation` and a secret-excluding `.dockerignore`. The image uses Node **22.23.3**, installs the committed lockfile in a build stage, bundles the maintenance TypeScript with the explicitly pinned esbuild tool, then prunes development dependencies from the runtime image, runs as the unprivileged `node` user, and invokes Node directly so termination signals reach the process. Dependency install scripts are disabled; the worker does not require a Next.js build. `npm run attachments:worker:build` produces the ignored `.worker/reconcile-attachments.mjs` executable; the container runs this compiled entry point with the `react-server` condition. The original Node/tsx command remains available for operators. Runtime packages stay external to the bundle so SDK module loading remains native. The runtime image contains production dependencies from the existing application lockfile, but no `tsx`, test runners, Firebase CLI, source tree, or development tools. For a build network using an approved TLS inspection CA, BuildKit optionally accepts a public trust certificate as secret `npm_ca`; it is mounted only for installation and never copied into the image. Standard proxy build arguments can be supplied by the build runtime. Do not disable TLS verification or inject npm tokens into image layers. The base image is pinned by its upstream multi-platform SHA-256 digest and dependencies by lockfile integrity hashes. Release through a reviewed GitHub/Cloud Build workflow and deploy the resulting immutable image digest. Refresh the base digest deliberately for security patches. No build/push/deployment workflow or cloud resources are activated by this change.

All operations can be managed through GitHub's browser UI and Google Cloud Console; no local Docker, Firebase CLI, or Google Cloud SDK installation is required. Use the build guide for separately approved future rebuilds and digest publication; the reported deployment does not by itself establish the image-to-source/build provenance. Do not give pull-request code production credentials or deploy from an unreviewed feature branch.

### Credentials and invocation

The image defaults to `--apply --adc`. For inspection, retain the explicit job override **only `--adc`** (no `--apply`), as used in the successful reported execution. A dry-run scans and validates journals but performs no deletes, retry writes, quarantine writes, or run-status writes. It can overlap another run because it does not mutate anything. Unknown arguments fail closed.

Set server-only `FIREBASE_ADMIN_PROJECT_ID=dossierhub-6a2e3` and `FIREBASE_ADMIN_STORAGE_BUCKET` to the approved bucket. `NODE_ENV=production` is already set in the image. Attach a dedicated maintenance service account to the Cloud Run Job. Do not inject a private key, `GOOGLE_APPLICATION_CREDENTIALS`, Firebase client configuration, session cookies, or emulator environment variables into that job. `--adc` explicitly selects Application Default Credentials inside an asynchronous maintenance-only context and uses the separate `dossierhub-maintenance` Admin app. Without that flag, the operator command and Vercel retain their existing explicit certificate credentials and `dossierhub-admin` app. Environment variables cannot silently switch web requests to ADC. Existing production project, bucket, and emulator guards still apply. The worker never signs upload/download grants or exposes an HTTP endpoint.

### Processing and coordination

Each invocation fixes its due cutoff at its start time, reads pages of at most **100** journals ordered by `cleanupAfter` (with Firestore's implicit document-name tie-breaker), and uses snapshot cursors. It scans at most **5,000** journals and starts no additional journal work after **10 minutes**. It probes for another page at the record limit, detects a non-advancing cursor, and exits nonzero if bounded work remains. A separate **15-minute hard process watchdog** covers hung SDK operations; individual requests already in flight may outlive the soft budget. Configure the platform task timeout to 15 minutes as well. Work becoming due or moving behind the cursor is revisited on the next invocation; there is no permanent cursor that can skip it indefinitely.

Apply runs transactionally acquire `_maintenance/attachmentReconciliation` using a random run ID and a **20-minute lease**. An unexpired lease makes a competing invocation report `locked` without processing. Heartbeats renew the lease every **30 seconds**, including while Storage operations are awaited, and ownership is rechecked before starting each journal. Losing ownership or failing a heartbeat stops new work. Final status/release is transactional and requires the same unexpired owner; an old worker cannot release or overwrite its successor's lease. Never shorten the lease below the hard task timeout. A malformed coordination document fails closed and requires operator investigation. After abrupt termination the lease expires naturally; do not manually remove an active lease. Task count/parallelism of one is also recommended, but does not replace this lock across separate executions.

Existing per-attachment operation leases and operation-ID checks remain authoritative. Active finalization/deletion is deferred without modifying its lease or retry schedule. Snapshot pagination advances beyond these unchanged entries. A claim that races with user activity is also deferred. Maintenance deletion checks its observed state, operation ID and due timestamp in the same transaction that claims deletion; an upload that becomes ready between scanning and claiming cannot be deleted as abandoned. Ready-file cleanup removes staging only; deleted-tombstone rescheduling now conditionally checks the current state/operation transactionally. Archive/restore behavior and final-file protections are unchanged. Storage deletes are idempotent, not exactly-once; a global lease cannot atomically fence an already-issued Storage request. Time bounds, ownership checks, and lifecycle safeguards must remain together.

### Failures, quarantine, and monitoring

Failed unchanged journals are rescheduled for 15 minutes later. The retry write is transactional, checks run ownership, and compares the journal's update time: a concurrent lifecycle transition is never overwritten. Changed journals retain their current recovery schedule and report `retryUnchanged`; this includes a failed deletion whose lifecycle helper already journaled its recovery. A failed retry write reports `retryWriteFailures`, leaves the journal tracked, and fails the run; logs never claim that retry was scheduled when it was not. A future execution is still needed; writing a timestamp does not schedule a task.

Malformed paths, ownership/schema/state mismatches, or invalid required timestamps are not used to derive Storage deletion paths. The original row and objects remain intact. Apply runs write an operator-only quarantine report at `_maintenance/attachmentReconciliation/quarantine/{sha256(documentPath)}` and continue scanning later rows. Quarantine records include the private source path and safe reason, never file contents or credentials. They require explicit operator repair and resolution/removal after repair; the original journal remains visible on subsequent scans. A large malformed backlog can consume the bounded scan: alert and repair it rather than silently removing untrusted journals. A quarantine write failure fails the run.

The coordination document retains `startedAt`, `heartbeatAt`, `progress`, `lastCompletedAt`, `lastSuccessfulAt`, and `lastResult`. Results distinguish inspected, processed, deferred, malformed, failed, retry-scheduled, unchanged-retry, and retry-write-failed entries, plus the oldest currently due timestamp. `lastSuccessfulAt` means a completed scan without reported errors, not that every due attachment was deleted: live leases may be deferred. A timeout/signal/bounded backlog is not a successful scan. Oldest-due age may reflect a leased or quarantined row; investigate it alongside those counters. There is no full backlog count or history collection; structured Cloud Logging supplies run history. Logs use controlled event/error codes and hashes for malformed paths, not arbitrary SDK error messages, filenames, signed URLs, or file contents.

The command exits **0** for successful scans and lock skips, **1** for failures, interruption, or incomplete bounded scans. Lock skips do not update the last-completed/successful status. Cloud Run's execution success alone is therefore insufficient evidence of healthy reconciliation. A crash can leave status `running`; a stale heartbeat/expired lease reveals that condition. If the final status write fails, the process fails and leaves the lease/status recoverable by expiry.

Configure alerts and a runbook before enabling uploads. For missing-run detection, a logs-based counter can filter `jsonPayload.event="reconciliation_finished"`, `jsonPayload.apply=true`, and `jsonPayload.status="succeeded"`, followed by a 60-minute metric-absence alert. Verify the platform actually parses stdout as structured JSON. Seed/test the metric with an approved successful execution and explicitly check initial bootstrap failure; absence policies do not necessarily alert before their first observation. Firestore status is an operator diagnostic, not an automatically exported Monitoring metric:

- Missing successful completion for **60 minutes**, including the case where no status document exists yet. Use absence detection or an independent periodic check; a metric that only updates on success cannot detect its own absence without such a policy.
- Any `attachment_cleanup_failed` event or failed/incomplete `reconciliation_finished` event, even if a later Cloud Run task retry succeeds. Also alert on failed/exhausted job executions, heartbeat/status-write failures, malformed journals, and retry-write failures. A successful immediate retry can find no due rows because failures were postponed; it is not proof that those failed attachments recovered.
- Growing oldest-due age and repeated incomplete scans. Separate deferred live leases from persistent failures; tune bounds only after measuring actual workload.
- Cloud Scheduler dispatch failures separately from job failures. The Cloud Run execution API acknowledges job creation, not its eventual completion. Before future scheduling approval, validate bounded Scheduler dispatch retries and, separately, the proposed **two task retries** for failed execution. The reported current job has zero retries and no schedule. A retry during a still-live lease can exit `locked`; alerts must rely on maintenance completion/backlog, not only the platform execution status.

After correcting IAM, indexes, transient service failures, or malformed data, use **Execute** in the Cloud Run browser console. Wait for any live lease to expire after a confirmed dead execution; the next run starts from the oldest due work. Never bypass attachment leases, delete final evidence by hand, or discard journals merely to clear an alert. If the container reaches its watchdog, verify execution termination before recovery. Repeated tombstone cleanup is intentionally retained; its long-term cost/retention policy remains an operational limitation.

### Remaining apply/scheduling prerequisites and IAM

Review these requirements against the reported dry-run deployment. A successful empty scan does not mark the full checklist complete. Any additional configuration, permission change, apply execution, or scheduling needs separate approval; none is performed by this documentation task:

1. Confirm billing, the existing Firebase bucket privacy/lifecycle configuration, and readiness of the existing `attachments.cleanupAfter` ascending collection-group index in `firebase/firestore.indexes.json`. The worker adds no composite index and does not change Firestore/Storage rules. Do not enable automatic TTL deletion on maintenance journals or tombstones. The `_maintenance` documents remain denied to clients by existing deny-by-default rules.
2. Preserve the existing dry-run job, reported digest, one task, 900-second timeout, zero retries, and no schedule while testing is reviewed. Confirm parallelism is one and map the digest to reviewed source/build evidence. Review Cloud Run, Artifact Registry, Logging, and any future Scheduler/build APIs without recreating existing resources. A future approved operational configuration may use two task retries, but only after controlled failure/retry tests and alert validation; that recommendation is not the current configuration. Complete the controlled plan before an explicitly approved apply verification, and measure memory/runtime before selecting final resources.
3. Assign a dedicated runtime identity Firestore IAM permissions `datastore.entities.get`, `datastore.entities.list`, `datastore.entities.create`, `datastore.entities.update`, and transaction permission `datastore.databases.get` as required by the SDK. These cover collection-group reads, quarantine creation, status creation/update, and transactional journal updates. No Firestore document deletion is required. Validate the final custom role against actual SDK calls; Firestore IAM is generally database-scoped, not a per-document substitute for client rules. Do not grant Owner, Editor, Firebase Admin, or Authentication administration. Consider a custom role instead of the broader predefined Datastore User role.
4. Grant the runtime identity `storage.objects.list` and `storage.objects.delete` for the intended bucket. Reconciliation does not read object contents, create files, inspect bucket privacy metadata, or sign URLs, so it does not require the app's object get/create, bucket metadata, or signing permissions. Prefix restrictions on object listing/deletion need careful IAM validation; do not assume client Storage rules restrict Admin SDK access. Bucket retention/holds or soft-delete policies can still affect physical cleanup.
5. Give a separate Scheduler identity Cloud Run job execution permission (`run.jobs.run`, commonly `roles/run.invoker` scoped to this job). Configure an authenticated **OAuth** request to the Cloud Run Jobs execution API, scheduled every **30 minutes in UTC**. Do not expose a public web endpoint or put credentials in the Scheduler payload. Ensure the Cloud Scheduler service agent has its required service-agent role; do not assign that role to the worker.
6. The eventual release identity needs only the reviewed build/publish/update permissions: Artifact Registry repository upload access, Cloud Run job deployment/update permissions, and `iam.serviceAccounts.actAs` for the runtime identity. The Cloud Run service agent needs image-read access, especially for cross-project repositories. A GitHub-based deployment should use tightly restricted Workload Identity Federation, trusted branch/environment approval, and pinned actions; it should not receive runtime private keys. Additional build-service-agent, API-enablement, custom-role, and alert-management permissions belong to authorized administrators, not the running worker.
7. Configure Cloud Logging/Monitoring alert policies and notification channels, verify IAM failures and missing-run alarms, and execute the existing live attachment configuration checklist before enabling uploads. The 30-minute schedule is a target with recovery headroom, not an outage-proof hourly completion guarantee. Cleanup eligibility delays also mean an hourly run is not a promise to delete every abandoned upload within one hour of reservation.

No Google Cloud APIs, IAM bindings, images, jobs, schedules, alerts, production settings, deployments, or merges are created by application-side preparation.

### Dependency audit limitation

Targeted security remediation now reduces the production audit to **4 high** affected-package entries and the full audit to **16 entries (12 high, 4 moderate, zero critical)**. The remaining production entries are the Firebase client Firestore/gRPC chain; development-only findings remain in glob tooling and Firebase CLI dependencies. See [dependency-security.md](dependency-security.md) for exact updates, supported Node constraints, upstream blockers and reachability assessment. The worker build still prunes development dependencies; it retains the application's production dependency set, including browser SDK packages the worker does not execute. A future dedicated runtime manifest could reduce that further, at the cost of another lockfile. Passing tests/builds do not establish dependency safety or production IAM/signing readiness.
