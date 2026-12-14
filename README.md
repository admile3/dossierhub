# DossierHub foundation

Clean-room foundation scaffold based on the approved architecture direction. The Replit proof of concept was used as a reference, not imported. Google sign-in, server-verified sessions, a user dashboard, and the Academic Record Library are implemented. Production authentication requires the configuration in [docs/authentication.md](docs/authentication.md).

## Local development

1. Install Node.js 22.23.3 or newer within the Node 22 release line (the worker pins 22.23.3).
2. Run `npm ci` to install the versions in the committed `package-lock.json`.
3. Run `npm run dev`.

The public preview and automated checks require no Firebase credentials or external services. Interactive Google sign-in requires client and server configuration; see [authentication setup](docs/authentication.md). Do not provision infrastructure for this workflow. Future Firebase configuration belongs in ignored local environment files or provider settings, never in source control.

Use `npm install` only when intentionally updating dependencies, and include the resulting lockfile changes for review. Node.js 22 is also recorded in `.nvmrc`.

## Checks

Run `npm run lint`, `npm run typecheck`, `npm test`, and `npm run build`. GitHub Actions runs these checks on pull requests and pushes to `main`, using Node.js 22 and `npm ci` with dependency caching.

To check production startup, stop the development server, run `npm run build`, then `npm start`. The home page should display “Your academic work, organized”. Development and production builds share `.next`; avoid running them simultaneously.

## Security status

Firestore and Storage rules deliberately deny all access. User profiles are accessed only through verified server sessions using Admin SDK authorization. Academic record create/view/update/archive/restore operations are server-authorized. Private supporting-document operations are server-authorized; document generation is not implemented. Never loosen rules without ownership tests.

## Deployment

The source repository is `admile3/dossierhub`. Vercel and Firebase provisioning are separate from local setup and require explicit approval. Set environment variables through the deployment provider, not source control. See `docs/architecture.md` and `AGENTS.md`.

## Academic Record Library

Signed-in users can open `/library` from their dashboard to add, view, edit, search, filter, archive, and restore academic records. Category/status filtering and date/title sorting apply across the library in Firestore. Keyword search traverses the matching library through explicit bounded server-side search continuations, returning up to 25 matches per segment without a fixed collection cap. Sparse segments can be incomplete; choose Continue search until the traversal ends. Six composite indexes require manual deployment before the revised queries can run. See [the library documentation](docs/academic-record-library.md) for schema, ownership, pagination, index behavior, date conventions, and limitations. No additional production environment variables or Firebase projects are required.

## Supporting documents

Open a library record to upload, view/download, rename, and delete private supporting attachments. PDF, DOCX, PPTX, PNG and JPEG files are accepted up to 25 MB each. See [supporting-documents.md](docs/supporting-documents.md) for the required private bucket, CORS, lifecycle, cleanup worker, IAM, index, and server environment configuration **before merging/enabling uploads**. Local builds/tests do not need storage credentials.

Dependency security decisions, supported upgrade constraints, and remaining upstream blockers are documented in [docs/dependency-security.md](docs/dependency-security.md).
