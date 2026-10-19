# Shared interface primitives

Existing `AppShell` and `PageHeader` provide page layout and titles. Authentication reuses them without changing the foundation layout.

- `.button`: shared link/button presentation using primary tokens and radius, with visible global keyboard focus and a disabled/loading appearance. Use native `button` controls for actions, `Link` for navigation, and `aria-busy` for pending work.
- `.surface-card`: bordered content region using shared surface, border, and radius tokens.
- `.muted-text` and `.auth-error`: semantic muted and error text tokens. Authentication errors use `role="alert"`; progress uses a polite status region.

`SignIn` and `SignOut` are feature controls built on these styles; they are not additional design systems. Native browser images are not used for untrusted profile photo URLs.

The library reuses `AppShell`, `PageHeader`, `.button`, and `.surface-card`. `.button-secondary` provides a token-based secondary action. `.form-field` provides shared labels, input/select/textarea styling, and invalid-state borders. Errors pair `aria-invalid` with field descriptions; pending operations disable native fieldsets and use polite status messages. `.record-detail` formats semantic definition lists and `.text-link` keeps reference links recognizable. Lists, form grids, and action groups wrap for narrow screens. The library uses standard native controls and no extra UI framework.
