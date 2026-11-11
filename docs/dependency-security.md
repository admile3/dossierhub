# Targeted dependency security remediation

Reviewed against `9ac19e1562fa5db8829a1d056ef068c0e3514e46` on 2026-10-19. This is application preparation only: no deployment, IAM/rules change, or infrastructure provisioning is part of this change. Audit counts describe affected package entries, including propagated dependency-chain findings, not independent vulnerabilities. Re-run audits before release because advisory data changes.

## Supported updates selected

These are deliberate, individually selected major updates, not a blanket `npm audit fix`. No forced fixes, SDK downgrades, engine bypasses, or dependency overrides are used. Updated direct dependencies are pinned to their reviewed versions; the existing lockfile still controls all resolved dependencies.

| Direct package | Previous locked version | New version | Reason / compatibility |
| --- | --- | --- | --- |
| `firebase-admin` | 13.10.0 | 14.5.0 | Supported on Node >=22; upgrades the supported Firestore/Storage and Google Auth dependency families. Existing modular Admin, certificate credentials, scoped ADC and session verification APIs remain in place. |
| `next` | 15.5.28 | 16.4.2 | Latest 15.x backport still pins affected PostCSS 8.4.31; 16.4.2 pins fixed 8.5.23 and supports Node 22 / existing React 19. |
| `eslint-config-next` | 15.5.28 | 16.4.2 | Matches the framework; uses its supported native flat configurations. No lint rules are disabled. |
| `firebase-tools` | 14.27.0 | 15.34.0 | Supported on Node 22; replaces vulnerable tar, CSV/JSON parsing and proxy dependency paths. This does not run a deploy or change a project. |
| `vitest` | 3.2.7 | 4.1.12 | Supported patched 4.x release fixes mocker issues and removes the vulnerable Tinypool dependency; avoids an unnecessary jump to 5.x. |
| `vite` | 7.3.7 (transitive) | 7.3.7 (explicit dev dependency) | Pins the previously locked supported peer for Vitest 4, preventing automatic selection of Vite 8 and its different JSX transformer. |

The manifest now declares Node `>=22.23.3 <23`, matching the validated Node 22 patch and the full locked toolchain, including transitive ESLint and optional native build tools. `.nvmrc` and CI still select Node 22; the worker still pins Node 22.23.3 and its existing upstream image digest. Use a current Node 22 patch in hosted builds. No remote runtime setting is modified by editing the manifest.

Important resolved dependency transitions (the lockfile is the complete, exact inventory):

| Dependency | Previous | New |
| --- | --- | --- |
| `@google-cloud/firestore` | 7.11.6 | 9.3.1 |
| `@google-cloud/storage` | 7.22.0 | 8.4.0 |
| `google-gax` | 4.6.1 | 6.12.1 |
| `google-auth-library` (Admin path) | 10.9.1 | 11.3.1 |
| `retry-request` (Admin path) | 7.0.2 | 9.1.0 |
| `teeny-request` (Admin path) | 9.0.0 | 11.1.1 |
| `gaxios` (Storage path) | 6.7.1 (shared) | 7.3.1 |
| `gaxios` (Google Auth path) | 7.3.1 | 8.3.1 |
| `next/node_modules/postcss` | 8.4.31 | 8.5.23 |
| `tar` (development) | 6.2.1 | 7.5.22 |
| `csv-parse` (development) | 5.6.0 | 7.0.3 |
| `stream-json` (development) | 1.9.1 | 3.7.0 |
| `@vitest/mocker` | 3.2.7 | 4.1.12 |
| `tinypool` | 1.1.1 | Removed |

Vulnerable UUID 9 instances are removed from the production Google SDK chain. One development-only UUID 9.0.1 remains through the CLI's Gaxios 6.7.1. Firebase's separate gRPC 1.9.16 remains; the Admin Google Gax client uses its separate patched gRPC 1.14.6. Adding a patched root gRPC or UUID dependency would not replace incompatible upstream pins, and forcing those ranges is not a supported remediation.

## Migration and regression scope

Next 16 uses the automatic React JSX runtime, so its required TypeScript `jsx: react-jsx`, generated route/root-parameter type references and development type include are retained. Strict TypeScript settings remain unchanged. Next's native ESLint flat exports replace `FlatCompat`. Next 16 no longer lints as part of `next build`; CI retains its explicit `npm run lint` step. Production builds now use Next 16's default Turbopack; no bundler escape flag or ignored build error is added.

The stricter effect lint check requires attachment list state updates to occur in the fetch completion callback. Loading, mutation, private transfer and confirmation flows remain the same. The callback also ignores an aborted response; a regression test ensures a delayed response cannot replace another record's attachment list. The test configuration is renamed to `vitest.config.mts` for explicit ESM and remains included in TypeScript validation. Tests retain their original assertions and suites.

Additional offline tests use the **real** new Admin/Auth/Firestore/Storage constructors with a synthetic in-memory RSA key, and separately exercise ADC initialization and context isolation. They perform no token requests or Firebase reads/writes. Existing authorization, session cookies/revocation checks, active-account checks, storage paths/privacy validation, file validation, deny-by-default rules and maintenance journals/leases remain unchanged. Major SDK and framework changes still require an approved live integration smoke test before release; mocks and offline constructors do not prove production IAM, signing or bucket configuration.

## Audit outcome and remaining blockers

| Audit scope | Before | After |
| --- | --- | --- |
| Production | 14: 5 high, 9 moderate | **4 high**, 0 moderate/critical |
| Full graph | 37: 3 critical, 17 high, 17 moderate | **16: 12 high, 4 moderate**, 0 critical |
| Additional development-only entries | 23: 3 critical, 12 high, 8 moderate | **12: 8 high, 4 moderate**, 0 critical |

`npm audit` exits nonzero for these retained findings. That exit is reported as unresolved advisories, not a successful security clearance. The prior tar/Tinypool/Vitest critical findings and production PostCSS/UUID/Google SDK findings are removed. Remaining entries:

| Packages | Scope / severity | Blocker and supported next step |
| --- | --- | --- |
| `@grpc/grpc-js` 1.9.16, `@firebase/firestore` 4.17.2, `@firebase/firestore-compat` 0.4.14, `firebase` 12.19.0 | Production, high (4 entries) | Firebase 12.19.0 is the latest stable 12.x. It pins gRPC `~1.9.0`, excluding fixed >=1.13.6. Firebase 13's Firestore 4.18.0 still pins that same gRPC range and requires Node >=24.12.0; upgrading would violate Node 22 without fixing this issue. Wait for a compatible upstream Firebase release; do not downgrade to npm's proposed Firebase 9.14.0 or force a transitive override. |
| `@firebase/rules-unit-testing` 5.0.2 | Development, high | Inherits the Firebase finding. Version 6 requires Firebase 13 and Node >=24.12.0; retain the supported Firebase 12 peer pairing. |
| `braces` 3.0.3, `micromatch` 4.0.8, `fast-glob` 3.3.1, `@next/eslint-plugin-next` 16.4.2, `eslint-config-next` 16.4.2, `chokidar` 3.6.0, `firebase-tools` 15.34.0 | Development, high (7 entries) | Deeply nested glob patterns can exhaust the stack. Registry's latest Braces is still affected 3.0.3; current supported Next lint / CLI releases retain these paths. Wait for upstream fixes or supported parent releases. Older Next lint 14.2.35 / CLI 14.23.0 suggestions are downgrades, not accepted fixes. |
| `uuid` 9.0.1, `gaxios` 6.7.1 | Development, moderate (2 entries) | CLI still requires Gaxios `^6.7.0`, which requires UUID `^9.0.1`. Fixed UUID >=11.1.1 does not satisfy that range. Wait for a supported CLI dependency update; do not force a UUID major under it. |
| `@opentelemetry/core` 1.30.1, `@google-cloud/pubsub` 5.3.1 | Development, moderate (2 entries) | CLI's Pub/Sub 5.x retains affected OpenTelemetry 1.x. Fixed core >=2.8.0 requires a supported parent update. No speculative OpenTelemetry or Pub/Sub major override is applied. |

Advisory references: [gRPC certificate handling](https://github.com/advisories/GHSA-m9gg-hp2v-232j), [gRPC error disclosure](https://github.com/advisories/GHSA-f596-whhp-79r4), [Braces stack exhaustion](https://github.com/advisories/GHSA-vfj7-8cjw-p6xm), [UUID bounds](https://github.com/advisories/GHSA-w5hq-g745-h8pq), [OpenTelemetry baggage allocation](https://github.com/advisories/GHSA-8988-4f7v-96qf).

No exploit path was demonstrated in the reviewed application: it exposes no gRPC server or `getAuthContext` handler; the worker uses the Admin SDK's patched outbound gRPC path, not Firebase client Firestore. The browser SDK does not run Node gRPC. Development findings remain relevant to CI/build processes accepting untrusted patterns, inputs or telemetry; do not run untrusted PR code with production secrets. They are excluded from the worker runtime. The shared application production dependency set still includes Firebase client packages, so production-only audit counts also cover packages unused by this worker. This is reachability assessment, not a live-environment penetration test or proof of non-exploitability.

## Reproduce validation

Use Node 22.23.3 or newer within Node 22: `npm ci`, `npm audit --omit=dev`, `npm audit`, `npm run lint`, `npm run typecheck`, `npm test`, `npm run build`, and `npm run attachments:worker:build`. Audit exit code 1 is expected until upstream blockers resolve; do not suppress it or treat it as zero findings. The Firebase CLI version check does not authenticate or deploy. Build the existing `Dockerfile.reconciliation`, then run isolated/no-network checks for startup failure without credentials, invalid arguments, Node patch/non-root execution, and absence of development tooling/source/build certificates. Real Firebase IAM/signing and production Cloud Run execution remain outside these offline checks.

### Validation results for this working tree

- Node 22.23.3 clean `npm ci`: passed without engine bypasses or lockfile rewriting.
- Production/full audits: completed with the unresolved counts above (exit 1).
- Lint: passed, zero warnings; TypeScript: passed with strict settings retained.
- Full tests: **265 passed across 18 files** (four added regression tests).
- Next 16 production build (default Turbopack), worker compilation and Firebase CLI 15.34.0 version smoke: passed.
- Existing worker Dockerfile: built successfully; no-network startup/invalid-argument checks fail closed as expected. Node patch, non-root UID, absence of dev tooling/source/build CA, and matching host/container worker bundle SHA-256: passed.
- Local built-server HTTP smoke: **13 checks passed** covering public pages, login redirects, unauthorized library/attachment APIs, protected mutations and cross-origin/insecure-origin rejection. The library's loading boundary produces the framework's streamed login redirect (HTTP 200 with the explicit login redirect marker); the dashboard uses HTTP 307. No record data is fetched without authorization. The process used a synthetic approved HTTPS origin header while connecting only to local loopback; production HTTPS-origin checks were retained.
- No authenticated live Firebase, Storage signing/IAM, deployed Vercel or production Cloud Run checks were performed; they require separately approved credentials/integration validation.
