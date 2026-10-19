# ADR 0001: Initial stack

Status: Proposed

Use GitHub, Vercel, Next.js, TypeScript, Firebase Auth, Firestore, and private Cloud Storage. Keep DossierHub separate from Vendor Toolkit at the Firebase project boundary while reusing the existing billing account if approved.

Trade-offs: Firestore reference integrity must be implemented in application services; export workloads may require a worker. Validate with realistic queries and usage estimates before production.
