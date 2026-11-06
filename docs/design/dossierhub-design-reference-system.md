# DossierHub design reference system

The [Design Standard](dossierhub-design-standard.md), [V2 implementation ledger](dossierhub-v2-visual-foundation.md), shared code and explicit owner decisions form one design system. This index makes their authority and limits visible; it does not approve new layouts or replace them with third-party styles.

## Identity and foundations

Use the actual `.academic-shell` tokens in [global CSS](../../src/styles/globals.css): blue/slate semantic surfaces, foreground/muted/border, primary/primary-foreground, success/warning/danger and theme-aware category colors. Keep `--font-display` (Playfair Display with serif fallbacks) for established headings and `--font-workspace` (Inter with sans-serif fallbacks) for interfaces. Preserve meaningful blue uppercase context eyebrows. Do not load a new font/palette because a generic skill recommends novelty.

Spacing uses existing section/stack/grid/inline/tight, field, surface and page-gutter tokens. Comfortable/Compact changes spacing rather than reducing readability or the 44px control/48px navigation targets. Appearance uses existing Light/Dark/System and browser preference initialization, not a second `.dark` provider. Native controls need readable mapped foreground/background in both themes.

## Reference ledger

| Screen/reference                  | Authority and approval scope                                                                                                                                                                                                  | Code to inspect                                                                                                                 |
| --------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------- |
| V2 UI Kit mockup                  | Explicitly approved component styling/typography direction. `/dev/design-system` demonstrates actual primitives; its experimental examples are not automatically approved.                                                    | `src/features/design-system/`, `src/components/shared/visual.tsx`                                                               |
| Record Library                    | User explicitly approved V2-G visual layout before Global Tags work. Preserve approved directory/control hierarchy and contextual record behavior. Later feature changes still require review.                                | `src/features/library/`, `src/features/attachments/`                                                                            |
| Requirements & Tasks mockup       | Approved reference for spatial hierarchy and contextual working-panel composition. This does not blanket-approve every later implementation/detail.                                                                           | `src/features/requirements/`, `workspace-frame.tsx`                                                                             |
| Calendar mockups                  | Owner-supplied approved direction for event/picker presentation and later panel integration. Retain approved module composition and scheduling semantics; do not call all later refinements approved without a review record. | `src/features/calendar/`                                                                                                        |
| Dashboard mockup                  | User explicitly identified the second Dashboard screenshot as the approved mockup. Its illustrative counts/track progress are not real-data specifications or proof of real persistence.                                      | `src/features/dashboard/`; K.4 Phase 1 primary-track card implemented, visual review pending; later phases remain planning only |
| Academic Tracks unified workspace | User explicitly approved the unified structure in K.3b. That approval does not automatically approve the later footer/progress/phase refinements or new integrations still awaiting review.                                   | `src/features/academic-tracks/`, `docs/academic-tracks.md`                                                                      |
| Base UI action-menu pilot         | Experimental development/Preview comparison; functional tests/screenshots do not establish production visual approval.                                                                                                        | `menu-example.tsx`, `docs/design/dossierhub-base-ui-menu-pilot.md`                                                              |

The approved images were supplied in the conversation; there is no committed approved screenshot archive. Do not invent or reproduce unlicensed reference images, or label generated screenshots as approved mockups. For a future archive, use `docs/design/references/<module>/` with owner-provided assets plus provenance, approved scope and review status; keep generated comparisons separate. If a needed image cannot be accessed, report that and request it only if the work depends on it. Existing written approval remains usable within its scope.

## Composition and component decisions

State which regions appear simultaneously, which update in place, which navigate and which open panels/modals before implementation. Preserve unified Track composition; do not impose it on every module. Use fluid workspace gutters and the existing sidebar. Let `WorkspaceFrame` handle available-width panel behavior/resizing; retain modal hosts for focused selections/inspection/confirmations where approved.

Reuse `PageHeader`, `ModuleToolbar`, `PanelSection`, `PanelEmptyState`, badges, progress and existing pickers. Native selects, dates, disclosures and tables remain valid. Consider an official shadcn component only for a demonstrated gap; generated visual defaults are not authority. Keep columns flexible enough for long content, actions stable and menus physically clickable beyond scroller/phase boundaries. Do not clip overflow to hide a layout defect.

Forms use `.form-field`, real labels and recognizable editable surfaces; retain validation feedback. Editors reuse `usePanelDraft` and one existing history owner. Save & Exit resumes the original intent after confirmed success only; Discard/delete retain safeguards. Records remain canonical IDs; status, completion, user-reported institutional decisions and unavailable references remain semantically distinct.

Navigation uses links for destinations and buttons for actions, with keyboard/focus behavior, origin context and deep links preserved. Confirmations and nested selections must not create competing active focus traps. Portal placement must preserve scoped tokens and account for native-dialog top layers; z-index alone cannot solve these constraints.

## States, responsiveness and critique

- Empty: real absence plus a valid next action, not a claim based on incomplete loading.
- Loading: nearby polite status, stable useful content/footprint and truthful completeness.
- Error: preserve valid content/draft, explain recovery and distinguish authorization, unavailable resources and outages.
- Success: announce only confirmed operations; use the existing toast provider without replacing inline validation/recovery.
- Responsive: deliberate stacking/wrapping, stable visible footer actions, sensible scroll regions and no horizontal overflow. Check desktop and mobile, theme/density and relevant panel widths.
- Accessibility: semantic controls/headings, named icons, visible focus, contrast, keyboard equivalents, reduced motion and adequately sized targets. Do not use hover or color as the sole signal.

Avoid excessive whitespace, duplicate headings/searches, ornamental card nesting, oversized row controls, tiny controls to simulate density, invented KPI values, decorative statuses, placeholder functionality, arbitrary width patches and module-specific guard/theme systems. Use the [quality workflow](dossierhub-design-quality-workflow.md) to independently critique the result before asking for owner review.
