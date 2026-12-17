# Authentication and account operations

Google popup sign-in uses the Firebase client SDK. Tokens are held in memory, exchanged with the same-origin server, then client authentication is cleared. Firebase Admin verifies the ID token with revocation checking and requires a verified Google identity with authentication within the last five minutes. No client-supplied UID or profile fields are accepted.

The Node.js session endpoint creates a five-day Firebase session cookie. Production uses `__Host-dossierhub-session`, HttpOnly, Secure, SameSite=Lax, path `/`, no Domain. Local development uses an unprefixed non-Secure cookie over localhost. Every dashboard request verifies the cookie with revocation checking and loads only `users/{verified session uid}`. Expired, forged, revoked, deleted-user, and disabled-user sessions cannot access the dashboard. Backend/configuration errors fail closed. Pages are dynamic and session API responses use `Cache-Control: no-store`.

POST and DELETE require an exact trusted Origin. Cross-site and same-site-but-cross-origin browser requests are rejected; missing Origin is rejected. JSON session exchanges are streamed with an 18 KB limit and strict input validation. Never log tokens, cookies, private keys, or request bodies.

Sign-out deletes the session cookie even if expired and performs a full navigation to discard private router state. It signs out this browser, not all devices, and does not revoke previously copied cookies; those remain usable until expiry or Admin revocation. For account compromise, revoke the Firebase user's refresh tokens administratively. Session verification checks revocation on subsequent requests. The login popup does not retain browser refresh tokens.

## Profile schema and authorization

Profiles are accessed exclusively by server-only modules; Firestore and Storage client rules remain deny-by-default. Admin bypasses rules, so profile helpers accept a verified identity, derive the path from its UID, and never accept an arbitrary target UID from requests. The session endpoint also loads the current Firebase Auth user and checks UID consistency and disabled status before writing.

A Firestore transaction creates a missing profile exactly once and updates identity metadata on later sign-ins:

- `uid`: Firebase UID, document ID.
- `displayName`, `email`, `photoURL`: current Firebase Auth identity metadata (nullable); no separate profile editing is implemented.
- `createdAt`, `updatedAt`: Firestore server timestamps; creation time never resets.
- `accountStatus`: initially `active`; any other value blocks session creation and dashboard data access. Subsequent sign-ins cannot reset it.

Updates touch only identity metadata and `updatedAt`; other user-managed fields are preserved. Concurrent sign-ins are serialized by Firestore transactions. No academic role, institution profile, or uploads are implemented. Academic records are kept in a separate owner-scoped subcollection; see [the library documentation](academic-record-library.md). An Auth user with no profile may retry sign-in to create one; an existing inactive profile requires administrative attention.

## Required Vercel configuration before production use

No infrastructure or Firebase Console changes are performed by this code. The production Firebase project must be `dossierhub-6a2e3` and must have a usable default Firestore database. Confirm the existing Google provider is enabled and `dossierhub.vercel.app` is in Authentication's authorized domains.

The five existing public build-time values must be set in the target Vercel environment:

```
NEXT_PUBLIC_FIREBASE_API_KEY
NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN
NEXT_PUBLIC_FIREBASE_PROJECT_ID
NEXT_PUBLIC_FIREBASE_STORAGE_BUCKET
NEXT_PUBLIC_FIREBASE_APP_ID
```

Set the following additional server-only values using Vercel's protected/sensitive environment settings (never prefix them with `NEXT_PUBLIC_`):

```
AUTH_ORIGIN=https://dossierhub.vercel.app
FIREBASE_ADMIN_PROJECT_ID=dossierhub-6a2e3
FIREBASE_ADMIN_CLIENT_EMAIL=<service account email for this project>
FIREBASE_ADMIN_PRIVATE_KEY=<private PEM key for that service account>
```

Use an existing dedicated service identity approved by the project owner. Vercel does not automatically supply Firebase Admin credentials. This implementation requires explicit service-account credentials and does not fall back to application-default authentication. Obtain and store credentials through your organization's approved secure process; do not paste them into chat, Git, or a local tracked file. Multiline PEM or literal `\n` newlines are supported. Rotate credentials under the organization's key-management policy.

The service account needs Firebase Auth user lookup and session creation permissions (`firebaseauth.users.get`, `firebaseauth.users.createSession`) and Firestore document transaction read/write access. A project administrator should grant the least-privilege custom role appropriate to these operations; `roles/firebaseauth.admin` and `roles/datastore.user` are broader predefined roles and should not be granted automatically by this task. Ensure the relevant Firebase Authentication/Identity Toolkit and Firestore APIs and the database are available in the intended project. No Storage permissions are needed for this feature.

Production rejects emulator environment variables and any other Firebase project. Do not connect preview deployments to production data. Preview authentication requires a separately reviewed environment/project policy; under this implementation production-mode builds accept only the specified DossierHub project, so leave preview sign-in unconfigured until that separation is designed. To use a custom production domain, update both `AUTH_ORIGIN` and Firebase authorized domains explicitly. Public values are embedded during the build; changing them requires a new approved deployment/build. No deployment is performed as part of this task.

For local interactive Google testing, configure approved nonproduction Firebase client/Admin values and `AUTH_ORIGIN=http://localhost:3000` in ignored `.env.local`. Authorize localhost in the appropriate nonproduction Firebase project manually if needed. No emulators or development credentials are selected automatically.

## Validation and limitations

`npm ci`, lint, TypeScript, unit tests, and production build require no Firebase credentials. Missing browser configuration produces an accessible sign-in message; missing server credentials prevent session creation with a generic service-unavailable response. Service error pages do not expose credential details. Mocked tests verify session guards, CSRF, token rejection, profile transactions/ownership, cookie deletion, and sign-in error/loading behavior. No client security rules were opened, so no new rules emulator tests are needed.

Before production approval, an administrator must complete the configuration above and perform a real Google popup login, session refresh, authenticated dashboard, profile creation/repeat sign-in, and logout check on the intended domain. These live integration checks cannot be substituted with mocked tests. Confirm disabled accounts, token revocation, cookie attributes, and origin rejection in the deployed environment. API/Firestore outages intentionally deny access.

### Concept D mobile preview

On the stable Concept D branch host only, phones and touch iPads use Firebase redirect sign-in. Desktop, deployment-specific hosts and the mobile popup fallback retain the existing popup path. Use the stable branch alias when sharing. Confirm the approved environment's AUTH_ORIGIN matches the alias and the Firebase authorized domains include its hostname. Register this exact additional redirect URI on the Firebase Google web OAuth client before live testing.

`https://dossierhub-git-feature-concept-d-redesign-admile3s-projects.vercel.app/__/auth/handler`

The same-origin route serves five fixed Firebase helper files so the iframe can use first-party storage. It forwards no request headers, cookies, query values or bodies. Only a pending flag is written by the app to tab storage. The mobile Auth instance uses memory persistence and exchanges the Google sign-in result through the existing verified session endpoint. No production domain, session policy, Firebase project or data permissions change.

Check in a signed-out iPhone browser with preview access. Confirm navigation to Google in the current tab, account selection, return to the dashboard, reload, logout, Back/cancel and popup fallback. Do not paste Vercel sharing tokens into OAuth settings.
