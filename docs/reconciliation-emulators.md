# Credential-free reconciliation emulator integration

This is test-only Stage 1 of the [controlled reconciliation plan](reconciliation-test-plan.md). It creates disposable **local emulator** fixtures, never Firebase/Google Cloud resources. Production project/bucket guards, server authentication, the deployed job, and the production worker/Docker/Cloud Build configuration are unchanged. Production apply and scheduling remain unapproved.

## Run through GitHub's browser UI

After this change is reviewed and separately approved for commit/push, `.github/workflows/reconciliation-emulators.yml` runs on pull requests and pushes to main. The pull-request check works on this feature branch without merging the draft PR. Once GitHub has registered the workflow on the default branch, a trusted operator can also choose **Actions → Reconciliation emulator integration → Run workflow**, selecting the reviewed branch. Do not merge merely to enable manual dispatch. The workflow uses Node 22, Java 21, `npm ci`, and `npm run test:emulators`. It uses no GitHub secrets, Google authentication action, OIDC token permission, or deployment step; checkout credentials are not persisted. No local installation is required. Do not publish emulator ports or expose an emulator UI.

For an existing approved development workspace with Node 22.23.3+ within Node 22 and Java 21 available, the same command is:

```bash
npm ci
npm run test:emulators
```

The Firebase CLI and SDKs come from the committed npm lockfile. The CLI downloads its matching official public emulator binaries on first use; this requires public download egress but no Google credentials or Firebase billing. Neither a cloud test project nor Cloud Run/Artifact Registry/Scheduler/IAM changes are needed. GitHub Actions minutes and public binary downloads are the only external operating requirements. Failure to obtain/start either emulator fails the command; tests are never silently skipped or redirected to live services.

## Isolation and implementation

| Boundary             | Enforcement                                                                                                                               |
| -------------------- | ----------------------------------------------------------------------------------------------------------------------------------------- |
| Project              | Exact `demo-dossierhub-reconciliation` only                                                                                               |
| Bucket               | Exact `demo-dossierhub-reconciliation.appspot.com` only                                                                                   |
| Firestore            | `127.0.0.1:18080`                                                                                                                         |
| Storage              | `127.0.0.1:19199` (matching SDK emulator variables)                                                                                       |
| CLI control services | Loopback-only hub `14405` and logging `14505`; UI disabled                                                                                |
| Credentials          | Reject configured Google credential/key/token variables; fresh disposable CLI HOME/config directory; no copied ADC or service-account key |
| SDK transport        | Process-local `Socket.connect` fence allows only the two fixed emulator sockets; blocks DNS/TLS/token/metadata connections elsewhere      |
| Test runtime         | Separate Vitest config; test-only Admin adapter selects real SDK clients under `NODE_ENV=test` after target checks                        |
| Production runtime   | No changes to `src/`, production guards, credential selection, CLI arguments, Dockerfile, or Cloud Build YAML                             |

`scripts/test-reconciliation-emulators.ts` rejects unsafe inherited configuration and already-occupied fixed ports before starting anything. It passes a minimal environment into a separate Firebase CLI process, starts only the emulators in `firebase.emulators.json` under the demo project, executes the separate Vitest configuration, propagates failure, and removes the temporary CLI home. Normal emulator shutdown is managed by `emulators:exec`. Emulator-generated debug logs are ignored by Git. Optional `FIREBASE_EMULATORS_PATH` can designate a trusted binary-only cache; it must never contain credentials or unreviewed replacement binaries.

`vitest.emulators.config.mts` aliases only the Admin initialization boundary to a test-only adapter and the `server-only` marker for the Node test process. It does not mock Firestore, Storage, query pagination, transactions, or cleanup logic. The suite imports the production reconciliation, attachment lifecycle and Storage functions directly. The production source command and bundle do not use this Vitest alias. An additional unit suite checks target rejection and actual socket-fence rejection before connection; ordinary `npm test` keeps all existing tests and does not start emulators.

The emulator clients use the SDK's emulator routing; `applicationDefault()` constructs the Admin credential type but no real ADC credential is supplied or token fetched. Both endpoints and the demo project are mandatory. A future SDK change attempting credential discovery or a remote connection fails the socket fence rather than reaching a token service. Client deny-by-default rules remain unchanged: the privileged SDK fixture/maintenance requests do not depend on weakening client rules.

## Coverage and evidence

The 12 integration cases use real emulator SDK requests for:

- Nonempty dry-run with byte/generation, journal/update-time, maintenance and quarantine immutability checks, including a future-due negative control.
- Abandoned uploads (including already-missing objects), ready evidence and archived records across two users, and deleted tombstone late-object cleanup.
- 105 equal-timestamp journals spanning snapshot cursor pages after mutated journals.
- Active/expired attachment leases, concurrent apply attempts through real transactions, and expired/global crashed-owner lease recovery.
- Retained malformed journal/objects, persisted quarantine, and continued processing of valid work.
- Failed deletion recovery, unchanged-journal retry scheduling, immediate empty-scan non-recovery, and failed retry-write recovery.

Failure cases deliberately inject a single SDK-call/transaction or pre-lifecycle exception because the emulator does not implement real Google IAM failures. Other SDK operations and subsequent recovery requests remain real. Fixture eligibility/global lease timestamps are advanced **only inside the disposable emulator** to avoid hour-long tests. No such timestamp modification is authorized in production. Test helpers seed/reset only the fixed demo target; before each case, emulator Firestore data and bucket fixtures are cleared. Never use these helpers for a real project.

Initial implementation validation under Node 22.23.3: **291 unit tests passed** across 19 files (265 existing tests plus 26 isolation tests); lint, typecheck, Next.js production build, worker build, documentation references and formatting checks passed. The 12 integration cases collect successfully, but **zero integration cases have been executed/passed**: this environment returned HTTP 403 for the official public Firestore emulator binary download before emulator startup. No cloud-backed fallback was attempted. Full emulator behavior remains unvalidated until the download is permitted and `npm run test:emulators` succeeds in an approved workspace or the GitHub pull-request check.

A successful emulator command and a green GitHub integration job are required evidence before treating Stage 1 as validated; merely collecting tests or passing mocks is insufficient.

## What this cannot prove

- Real IAM permissions, metadata-server ADC, public-access prevention, uniform bucket access, signing, or Firebase billing configuration.
- Complete Storage generation semantics: the installed emulator listing API does not honor `versions=true`. The suite tests current-object deletion and preservation, not reliable cleanup of noncurrent generations, soft-deleted objects, holds, retention policies or lifecycle backstops. No generation expectation is silently relaxed to claim production coverage.
- Production Firestore index readiness, transaction contention/retries/latency at scale, Cloud Run task termination/retries, or alert/notification delivery. Emulator transactions exercise SDK integration but do not establish full production parity.
- A security sandbox for malicious repository code: the process-local socket fence protects against accidental SDK routing; credential-free CI and reviewed code remain necessary.
- A safe production canary scope: the worker still scans due journals across all users and has no per-test-user selector.

Keep the real-service test-project and production approval gates in [reconciliation-test-plan.md](reconciliation-test-plan.md). Emulator success does not authorize production `--apply`, scheduling, permission changes, or any live fixture creation/deletion.
