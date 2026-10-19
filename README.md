# DossierHub foundation

Clean-room foundation scaffold based on the approved architecture direction. The Replit proof of concept was used as a reference, not imported. This is **not** a functioning authenticated product.

## Local development

1. Install Node.js 22.
2. Run `npm ci` to install the versions in the committed `package-lock.json`.
3. Run `npm run dev`.

The foundation preview and checks require no Firebase credentials or external services. Authentication and data operations are not active. Do not provision infrastructure for this workflow. Future Firebase configuration belongs in ignored local environment files or provider settings, never in source control.

Use `npm install` only when intentionally updating dependencies, and include the resulting lockfile changes for review. Node.js 22 is also recorded in `.nvmrc`.

## Checks

Run `npm run lint`, `npm run typecheck`, `npm test`, and `npm run build`. GitHub Actions runs these checks on pull requests and pushes to `main`, using Node.js 22 and `npm ci` with dependency caching.

To check production startup, stop the development server, run `npm run build`, then `npm start`. The home page should display “Your academic work, organized”. Development and production builds share `.next`; avoid running them simultaneously.

## Security status

Firestore and Storage rules deliberately deny all access. Authentication, CRUD operations, uploads, permissions, and document generation are not yet implemented. Never loosen rules without ownership tests.

## Deployment

The source repository is `admile3/dossierhub`. Vercel and Firebase provisioning are separate from local setup and require explicit approval. Set environment variables through the deployment provider, not source control. See `docs/architecture.md` and `AGENTS.md`.
