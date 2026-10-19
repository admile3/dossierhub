# Shared interface primitives

Existing `AppShell` and `PageHeader` provide page layout and titles. Authentication reuses them without changing the foundation layout.

- `.button`: shared link/button presentation using primary tokens and radius, with visible global keyboard focus and a disabled/loading appearance. Use native `button` controls for actions, `Link` for navigation, and `aria-busy` for pending work.
- `.surface-card`: bordered content region using shared surface, border, and radius tokens.
- `.muted-text` and `.auth-error`: semantic muted and error text tokens. Authentication errors use `role="alert"`; progress uses a polite status region.

`SignIn` and `SignOut` are feature controls built on these styles; they are not additional design systems. Native browser images are not used for untrusted profile photo URLs.
