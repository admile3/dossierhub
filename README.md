# DossierHub foundation

Clean-room foundation scaffold based on the approved architecture direction. The Replit proof of concept was used as a reference, not imported. This is **not** a functioning authenticated product.

## Local development

1. Install Node.js 22.
2. Run `npm install` to generate `package-lock.json` (not generated in this offline scaffold).
3. Copy `.env.example` to `.env.local` and fill values only after creating the DossierHub Firebase project.
4. Run `npm run dev`.

## Checks

`npm run lint`, `npm run typecheck`, `npm test`, and `npm run build`. CI uses `npm ci` and will **not** work until the lockfile is generated and committed.

## Security status

Firestore and Storage rules deliberately deny all access. Authentication, CRUD operations, uploads, permissions, and document generation are not yet implemented. Never loosen rules without ownership tests.

## Deployment

No Vercel project, Firebase resources, or GitHub repository have been provisioned. Set environment variables through the deployment provider, not source control. See `docs/architecture.md` and `AGENTS.md`.
