# Attachment worker: browser-managed Cloud Build

## Scope and build contract

`cloudbuild.reconciliation.yaml` prepares a **build and publication only** pipeline for the existing `Dockerfile.reconciliation`. It does not deploy a Cloud Run Job, execute reconciliation, schedule anything, or access Firebase data. No infrastructure has been created by adding these files. The configuration must first be reviewed and, in a separately approved change, committed/pushed before Cloud Build can read it from GitHub.

Fixed values:

| Setting | Value |
| --- | --- |
| Project | `dossierhub-6a2e3` |
| Connection/trigger/build region | `us-central1` |
| Artifact Registry Docker repository | `us-central1-docker.pkg.dev/dossierhub-6a2e3/dossierhub-workers` |
| Image | `attachment-reconciler` |
| Build execution identity | `dossierhub-worker-builder@dossierhub-6a2e3.iam.gserviceaccount.com` |
| Configuration path | `cloudbuild.reconciliation.yaml` |
| Dockerfile / target / platform | `Dockerfile.reconciliation` / `worker` / `linux/amd64` |
| Build timeout | 1,200 seconds |
| Logs | Cloud Logging only; no custom GCS log bucket |

The Docker builder and existing Node 22.23.3 base image are pinned by digest; dependencies use the committed lockfile and `npm ci`. Keep those digests deliberately reviewed and refreshed for security updates. The existing Dockerfile preserves the non-root runtime, compiled worker, pruned development tooling, and credential-excluding build context. No Next.js build or Firebase credentials are needed. The build uses a normal Cloud Build pool with BuildKit enabled, including support for the Dockerfile's optional secret mount; no local TLS/proxy settings belong in the cloud configuration.

The preflight rejects another project, another execution identity, or a missing/non-SHA source revision. An offline smoke test checks Node 22, UID 1000, the compiled entry point, absence of development tools, and fail-closed startup without configuration. It disables container networking and never runs `--apply`. Native Cloud Build `images` publication occurs only after all steps succeed. A failed build/smoke test therefore does not publish a release image through this configuration.

The tag is the resolved full source commit plus Cloud Build ID (`$COMMIT_SHA-$BUILD_ID`), with no `latest` tag. Cloud Build records the pushed digest in its build results. Reproducible inputs do not imply byte-for-byte identical rebuilds: npm/filesystem timestamps and builder metadata can change image digests. Later deployment must use the digest from the particular successful reviewed build:

```text
us-central1-docker.pkg.dev/dossierhub-6a2e3/dossierhub-workers/attachment-reconciler@sha256:<actual-build-result-digest>
```

## Prerequisites requiring separate approval

All steps below are future administrator/operator actions in browser services, **not actions performed by this repository change**. No local Git, Docker, gcloud, or Firebase CLI installation is required.

1. Confirm the existing project, dedicated builder service account, and `us-central1` **Docker** Artifact Registry repository `dossierhub-workers` exist. Creation, billing, quota, organizational policy, and API enablement require owner approval; this YAML creates none of them.
2. In Google Cloud Console → **APIs & Services → Library**, authorized administrators must enable/verify Cloud Build (`cloudbuild.googleapis.com`), Artifact Registry (`artifactregistry.googleapis.com`), Cloud Logging (`logging.googleapis.com`), and Secret Manager (`secretmanager.googleapis.com`, used by the managed GitHub connection). IAM administration must be available for the existing service account. This build does not require enabling Cloud Run or Scheduler.
3. Obtain private GitHub repository access through the Google Cloud Build GitHub App. A GitHub owner/administrator must approve installation for `admile3/dossierhub`, including any organization/SSO restrictions. Google Cloud IAM alone does not grant GitHub access. Never put a GitHub token, Firebase key, or service-account key in YAML, substitutions, image layers, or repository files.
4. Keep connection administration, trigger administration, build execution, future deployment, and worker runtime permissions separate.

### Least-privilege IAM

| Principal | Required permission/role and scope |
| --- | --- |
| Dedicated builder | `roles/artifactregistry.writer` on **only** repository `dossierhub-workers` in `us-central1` |
| Dedicated builder | `roles/logging.logWriter` on project `dossierhub-6a2e3` |
| Trigger creator/operator | Build/trigger creation and run permissions (commonly `roles/cloudbuild.builds.editor`; use a custom narrower operator role when separating creation from execution), plus `iam.serviceAccounts.actAs` (`roles/iam.serviceAccountUser`) on **only the builder account** |
| Reviewers | Build viewing (`roles/cloudbuild.builds.viewer`), log viewing (`roles/logging.viewer`), and Artifact Registry read access as needed |
| Connection administrator | Connection creation/linking/IAM permissions, commonly `roles/cloudbuild.connectionAdmin`, plus the Secret Manager creation/IAM permissions required by the GitHub connection setup; these are setup permissions, not builder permissions |

Use Artifact Registry → **Repositories → dossierhub-workers → Permissions → Grant access** for the repository binding. Use **IAM & Admin → IAM → Grant access** for project log writing; use **IAM & Admin → Service Accounts → builder account → Permissions** for the human's narrowly scoped service-account usage binding. Review existing bindings before adding any.

The Cloud Build connection service agent (`service-PROJECT_NUMBER@gcp-sa-cloudbuild.iam.gserviceaccount.com`) manages the source connection and is distinct from the dedicated build execution account. Retain its Google-managed `roles/cloudbuild.serviceAgent` role and verify the connection wizard grants it access to the specific connection secrets. Do not give that service-agent role or Secret Manager secret access to the builder. No Owner, Editor, broad legacy Cloud Build builder role, Firebase Auth, Firestore, application Storage, Cloud Run deployment/invocation, or worker runtime-account impersonation permission is required by the execution identity. Native build publication authenticates as the named account; no Docker password/login step is needed.

Only trusted operators may create, edit, or run triggers or impersonate/use the builder account. Repository-controlled YAML, Dockerfile instructions, and build scripts execute with the builder's publication permissions. A manual trigger is not an isolation boundary: source/configuration writers plus trigger access can publish arbitrary images. Restrict those permissions and repository changes to the trusted review process. Checking the SHA after a moving-branch build can prevent promotion, but cannot undo code already executed with builder credentials.

## Connect the private GitHub repository in the browser

1. Open Google Cloud Console, select project **dossierhub-6a2e3**, then **Cloud Build → Repositories → 2nd gen**. Select region **us-central1**. (Console labels can change; use Cloud Build's regional second-generation GitHub connection, not an archive upload or public Git clone.)
2. Choose **Create host connection → GitHub**, name it `dossierhub-workers-github`, and complete the Google Cloud Build GitHub App authorization/install flow. In GitHub, choose **Only select repositories → admile3/dossierhub**. Wait for the connection to show a completed installation.
3. Choose **Link repository**, select that connection and `admile3/dossierhub`, and name the linked repository `dossierhub`. Expected resource:
   `projects/dossierhub-6a2e3/locations/us-central1/connections/dossierhub-workers-github/repositories/dossierhub`.
4. Verify the connection service agent's managed role and access to the specific GitHub connection secrets. Do **not** grant source-token access to the execution account by default: the supplied steps do not clone GitHub or request a repository token. For native source resolution, first confirm the requesting principal using current Google documentation and, during a separately approved build, any precise permission-denied/audit evidence. Connection-secret access and repository-token access are separate permissions.
5. Only if an additional token permission is confirmed necessary, grant `roles/cloudbuild.readTokenAccessor` to the **identified requesting principal**, not automatically to the builder, on connection `projects/dossierhub-6a2e3/locations/us-central1/connections/dossierhub-workers-github`. Connection IAM is the narrowest exposed IAM policy scope; repository resources have no IAM policy endpoint. Keep this connection dedicated to DossierHub because a connection binding covers all linked repositories. Do not add project-wide access or duplicate permissions already supplied by the service agent's managed role.
6. If a confirmed connection IAM change cannot be expressed in Console, an authorized administrator can use the browser **Try it** panels in the official Cloud Build v2 [connections.getIamPolicy](https://cloud.google.com/build/docs/api/reference/rest/v2/projects.locations.connections/getIamPolicy) and [connections.setIamPolicy](https://cloud.google.com/build/docs/api/reference/rest/v2/projects.locations.connections/setIamPolicy) references. Set `resource` to that connection, read the existing policy with `options.requestedPolicyVersion=3`, preserve its version, bindings (including conditions), and `etag`, and add only the confirmed principal/role binding. Set the complete updated policy with update mask `bindings,etag,version`. Never replace an unread policy. The builder still needs no Secret Manager access, Firestore access, or private attachment Storage access.

## Configure a manual trigger, then initiate an approved build

Only do this after separate infrastructure approval and after the reviewed configuration is available on GitHub.

1. In **Cloud Build → Triggers**, select **us-central1**, then **Create trigger**. Name: `attachment-reconciler-manual`. Event: **Manual invocation**. Do not select push, pull-request, webhook, or scheduled execution.
2. For source, choose the connected second-generation repository above, with branch `feature/supporting-documents`. The corresponding source reference is `refs/heads/feature/supporting-documents`; keep the repository in the same region as the trigger.
3. Choose **Cloud Build configuration file (YAML or JSON)** in the repository, path `cloudbuild.reconciliation.yaml` at the root. Verify both `sourceToBuild.repository` and `gitFileSource.repository` identify the connected DossierHub repository, and both `sourceToBuild.ref` and `gitFileSource.revision` identify the intended reviewed revision. Do not resolve the YAML from a separate default branch. Use the browser API fallback below if Console cannot express or verify these settings.
4. In **Service account**, explicitly select `dossierhub-worker-builder@dossierhub-6a2e3.iam.gserviceaccount.com`. Trigger settings can override the YAML service account; selecting it here is mandatory. The preflight also verifies the effective account. Do not accept an automatically selected default account.
5. Do not add Firebase environment variables, secrets, credential substitutions, or a fabricated `COMMIT_SHA`. Native GitHub source resolution must supply the full commit SHA. Save the manual trigger without running it until build approval is given.
6. Prefer a protected, non-moving tag created through the trusted GitHub review process for a reviewed build; use the same `refs/tags/<reviewed-tag>` in both fields. `sourceToBuild.ref` supports branch/tag refs beginning with `refs/`, not a bare commit SHA. If using the feature branch, record and verify its resolved SHA as described below. When approved, use GitHub's browser UI to record the full reviewed commit SHA. In **Cloud Build → Triggers → attachment-reconciler-manual → Run**, select the reviewed branch/revision offered by the Console and confirm the named account. Click **Run**. A moving branch can resolve to newer code: verify the resolved source SHA in build details before accepting any output. If it differs from the approved commit, do not promote that image; arrange a new reviewed build.
7. Open **Cloud Build → History** in `us-central1`, then the build. Check the source SHA, service account, all three successful steps, and Cloud Logging output. Use the build's **Images/build results** to record the full pushed image digest, not just a tag or intermediate Docker layer ID. In **Artifact Registry → dossierhub-workers → attachment-reconciler**, confirm the same digest and unique commit/build-ID tag. Record the build ID, source SHA, digest, and validation outcome together for release review.
8. Stop. Any Cloud Run Job creation/update, runtime IAM, environment configuration, execution, or scheduling remains a separate approved operation governed by [supporting-documents.md](supporting-documents.md). The builder has no deployment permission.

### Browser API Explorer fallback for a manual trigger

This fallback uses the supported regional Cloud Build v1 API, not local tools. An authorized trusted operator can open [projects.locations.triggers.create](https://cloud.google.com/build/docs/api/reference/rest/v1/projects.locations.triggers/create), choose **Try it**, authenticate, and set `parent` to `projects/dossierhub-6a2e3/locations/us-central1`. Only after separate infrastructure approval, submit a body with these fields (or use [triggers.patch](https://cloud.google.com/build/docs/api/reference/rest/v1/projects.locations.triggers/patch) for an existing trigger; do not create a duplicate):

```json
{
  "name": "attachment-reconciler-manual",
  "serviceAccount": "projects/dossierhub-6a2e3/serviceAccounts/dossierhub-worker-builder@dossierhub-6a2e3.iam.gserviceaccount.com",
  "sourceToBuild": {
    "repository": "projects/dossierhub-6a2e3/locations/us-central1/connections/dossierhub-workers-github/repositories/dossierhub",
    "repoType": "GITHUB",
    "ref": "refs/heads/feature/supporting-documents"
  },
  "gitFileSource": {
    "repository": "projects/dossierhub-6a2e3/locations/us-central1/connections/dossierhub-workers-github/repositories/dossierhub",
    "repoType": "GITHUB",
    "revision": "refs/heads/feature/supporting-documents",
    "path": "cloudbuild.reconciliation.yaml"
  }
}
```

Replace **both** branch refs with the same reviewed protected tag if used. Omitting SCM event, webhook, Pub/Sub, and schedule settings leaves this a manual trigger. `gitFileSource` supplies the configuration template; do not additionally set `filename` or an inline `build`. For patching, first read the existing trigger, preserve unrelated settings, and set `updateMask` to only the fields being corrected. Verify there are no automatic event settings before using an existing trigger.

Read back the saved trigger with [triggers.get](https://cloud.google.com/build/docs/api/reference/rest/v1/projects.locations.triggers/get) and verify both repository/revision pairs and the service account. For a separately approved invocation, use Console **Run**, or [triggers.run](https://cloud.google.com/build/docs/api/reference/rest/v1/projects.locations.triggers/run) in browser API Explorer with `name=projects/dossierhub-6a2e3/locations/us-central1/triggers/<saved-trigger-id>` and request body `{"projectId":"dossierhub-6a2e3","triggerId":"<saved-trigger-id>"}` (omit `source` overrides) to use the saved manual source settings. Do not assume Console revision overrides update both fields; inspect the effective settings and resulting source/configuration provenance. Exact Console labels and live authorization remain unverified until an approved cloud operation. The API Explorer create, patch, and run buttons change infrastructure or initiate builds; they are instructions for future approval, not validation steps performed here.

## Failures and verification boundaries

A source authorization failure requires checking the GitHub App installation, linked repository, service agent's managed role/connection-secret access, and the precise principal denied source-token access (if any); add a narrowly scoped token permission only after confirming that need. A logging denial requires project log-writer permission, not a broad GCS role. A registry denial requires the exact repository writer binding. A wrong-account preflight failure requires fixing the trigger service account, not removing the guard. A missing revision requires the connected repository source flow, not spoofing a substitution. Preserve these boundaries when diagnosing failures.

The offline smoke test checks packaging and fail-closed startup; it does not replace the full regression suite or validate live reconciliation behavior. Local schema, preflight, Docker build, and offline container checks cannot prove live GitHub access, organization policy, regional availability, Cloud Build quotas/timeout, Cloud Logging permissions, or Artifact Registry publication. Those require the first separately approved cloud build. Do not add broad project permissions preemptively; investigate the precise denied resource if the managed platform needs additional source-staging access.

Existing dependency advisory blockers remain documented in [dependency-security.md](dependency-security.md); successfully building an image does not remove them or constitute release approval. Maintain the existing application/worker validation and security review alongside this build-only pipeline.
