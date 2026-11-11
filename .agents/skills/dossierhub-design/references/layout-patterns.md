# Layout decisions

The [approved V2 foundation](../../../../docs/design/dossierhub-v2-visual-foundation.md) defines a fluid workspace right of the existing sidebar with modest density-aware gutters and contextual working panels. Keep narrower widths only for actual reading/dialog needs. Do not redesign navigation as part of a module refinement.

Before implementation, state the approved composition: which sections are simultaneous, which are conditional, what updates in place, what navigates and what opens an editor. Interpret each mockup with its approved written requirements. Do not assume a composite image implies a permanent multicolumn page, or split an explicitly unified workspace into separate pages.

Existing module examples establish different compositions:

- [Dashboard](../../../../src/features/dashboard/dashboard.tsx): identity header, honest KPI summaries and responsive two-column content grid. Its track illustration remains a placeholder; it is not implemented track progress and must not be represented as such.
- [Record Library](../../../../src/features/library/library.tsx): searchable directory plus shared resizable record panel; contextual record previews retain a modal host. Preserve title/organization/tag hierarchy and readable attachment columns.
- [Requirements & Tasks](../../../../src/features/requirements/requirements.tsx): main workspace and full-height contextual detail/editor beside it. Panel begins at the top of the content region, not below all main-column filters/cards.
- [Calendar](../../../../src/features/calendar/calendar.tsx): `PageHeader` with composed navigation/utilities and calendar grid plus contextual event panel. Preserve scheduling semantics and multi-day continuity.
- [Academic Tracks](../../../../docs/academic-tracks.md): K.3a explicitly requires upper collapsible overview and lower selected-track details together; milestone editing opens the existing WorkingPanel. Current selection remains query-addressable. Do not restore the superseded split-page interpretation or call the corrections owner-approved before review.

`WorkspaceFrame` is the existing layout authority. Resizable mode currently uses a 24rem minimum, caps width at 720px while reserving 480px for main content, and switches its desktop behavior at 960px of available container width. These are implementation measurements, not viewport-wide mandates. Preserve keyboard resizing and browser width preference. On narrow layouts the working view replaces main content without losing selection/drafts; dismissal restores context.

Avoid unnecessary wrappers, redundant headings, repeated Close controls and excess whitespace. Do not impose unified workspaces universally: respect the module-specific approved layout and preserve routing, scroll and dismissal safeguards.
