# Shared interface primitives

Existing `AppShell` and `PageHeader` provide page layout and titles. Authentication reuses them without changing the foundation layout.

- `.button`: shared link/button presentation using primary tokens and radius, with visible global keyboard focus and a disabled/loading appearance. Use native `button` controls for actions, `Link` for navigation, and `aria-busy` for pending work.
- `.surface-card`: bordered content region using shared surface, border, and radius tokens.
- `.muted-text` and `.auth-error`: semantic muted and error text tokens. Authentication errors use `role="alert"`; progress uses a polite status region.

`SignIn` and `SignOut` are feature controls built on these styles; they are not additional design systems. Native browser images are not used for untrusted profile photo URLs.

Dashboard and library pages share the server-authorized `(workspace)` layout and persistent `AuthenticatedShell`. Public and unavailable-account screens retain `AppShell`. The library reuses `PageHeader`, `.button`, and `.surface-card`. `.button-secondary` provides a token-based secondary action. `.form-field` provides shared labels, input/select/textarea styling, and invalid-state borders. Errors pair `aria-invalid` with field descriptions; pending operations disable native fieldsets and use polite status messages. `.record-detail` formats semantic definition lists and `.text-link` keeps reference links recognizable. Lists, form grids, and action groups wrap for narrow screens. The library uses standard native controls and no extra UI framework.

`Attachments` is mounted inside the existing record detail view. It reuses shared buttons, surface cards, form fields, semantic status/error regions, and native file controls. Multiple transfers run sequentially with progress messages. Rename is an inline labeled form. Deletion uses a native, keyboard-accessible confirmation prompt before the protected DELETE request. PDF/image view and file download links target the authorized app endpoint, never permanent storage URLs.

The authenticated shell uses a 250px desktop sidebar and a native modal navigation drawer on mobile (Escape, focus containment, backdrop dismissal, and focus return). Both use the same ordered navigation model; no placeholder destinations are included. The desktop sidebar collapses horizontally to a 72px icon rail, with accessible link names, native tooltips, and a labeled expand/collapse control. Its preference is stored in browser local storage (`dossierhub.sidebar.collapsed`); unavailable storage falls back to an in-session preference. Mobile always retains the full drawer. The drawer closes on navigation or when switching to desktop. Account/sign-out controls stay at the bottom. Sidebar customization is deferred.

The shared layout checks the server session and active account before rendering the shell. Each page and data operation retains its own authorization checks; a persistent layout is not an authorization substitute. Library record loading streams through a content-level Suspense boundary with a status and static skeletons, leaving the page heading and sidebar visible. The initial bounded page is passed directly to the existing client Library without a duplicate client fetch. Workspace errors retain the shell and provide retry; failures are not replaced with an empty successful library.
