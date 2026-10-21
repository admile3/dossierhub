# DossierHub: Development Standards

## Product scope
DossierHub serves graduate students preparing for defense and university faculty preparing promotion and tenure materials. It is both a persistent academic record library and a dossier assembly tool.

## Architecture
- Use Next.js, React, and TypeScript, hosted on Vercel.
- Use Firebase Authentication for identities, Cloud Firestore for structured records, and private Firebase Cloud Storage for uploaded files.
- Keep DossierHub in a separate Firebase project from the Vendor Toolkit.
- A canonical academic record must exist independently of dossiers, portfolios, and generated outputs. Reference it by ID rather than copying it.
- Store uploaded file metadata separately from the private storage object. Support versioning and immutable submission snapshots.

## UI standards
- Before implementing UI, consult the [official DossierHub design standard](docs/design/dossierhub-design-standard.md), based on the owner-approved Record Library modal. Adapt its design language without changing existing security or behavior.
- Build from a centralized token system and shared accessible components.
- Reuse established page layouts, form patterns, loading states, and error states before adding new ones.
- Avoid hard-coded colors, typography, or inconsistent spacing within feature modules.

## Security and data integrity
- Default to deny access. Enforce user ownership and authorization server-side and in Firebase security rules.
- Never expose Firebase Admin credentials or other secrets to the client or commit them to Git.
- Validate input at trust boundaries and restrict uploads by size, type, and ownership.
- Keep development and production data separated.

## Engineering workflow
- Prefer small, reviewable changes with clear acceptance criteria.
- Add or update tests for changed behavior and run lint, type checks, tests, and builds before merging.
- Document schema changes, migration plans, and architectural decisions.
- Do not deploy or provision external resources without explicit approval.

## Prototype policy
The Replit export is a reference and potential source of selectively reusable UI or business logic, not the new application's architecture. Do not copy its authentication, PostgreSQL coupling, local uploads, or insecure access patterns.
