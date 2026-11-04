# DossierHub official design standard

## Authority and implementation status

**Design intelligence foundation:** shadcn/ui is an officially supported component resource for justified gaps, under the [safe foundation procedure](dossierhub-design-intelligence-foundation.md). The [reference ledger](dossierhub-design-reference-system.md) and [quality workflow](dossierhub-design-quality-workflow.md) govern reference selection and independent critique. Existing approved components/tokens remain preferred; configuration support does not promote the experimental menu or authorize global generated styles.

**Experimental menu pilot:** `/dev/design-system#kit-menus` compares the existing disclosure with a Base UI-backed action menu. See the [pilot report](dossierhub-base-ui-menu-pilot.md). This is showcase-only and establishes no production-wide component preference; existing approved components remain authoritative.

**V2 authority:** The approved **V2 UI Kit** supplied with Stage V2-C governs components, typography, colors and styling. The approved **Requirements & Tasks mockup** governs layout and spatial hierarchy. See the [V2 visual foundation specification and implementation status](dossierhub-v2-visual-foundation.md).

**Implemented through Stage V2-F:** Fluid authenticated workspace, refined existing shell/tokens/shared controls and an interactive development/Preview showcase at `/dev/design-system`. Shared selection, progress and contextual-panel primitives are available, with refined real statistic cards, a compact reusable directory toolbar and a default desktop context in the showcase; Requirements & Tasks now adopts the shared full-height, resizable working-panel composition. The showcase uses local samples and never loads Firebase data. The linked specification records actual exports, guard behavior and measurements; proposed module migration remains distinct from shipped primitives.

**Retained behavioral baseline:** The Record Library modal (original approval at commit `d7723426a591762abcb00565ba7542c3041ebdf0`) and subsequent shared refinements remain the source for existing components, accessible interactions and safety. The sections below retain those behavioral conventions; visual details now inherit the shared V2 foundation. Preserve functionality, authorization, attachment lifecycle, appearance and modal safeguards during later migration. The older Replit prototype remains contextual reference.

V2 calls for a fluid authenticated workspace and a full-height working panel beside the main column. It does not remove local readability limits or existing bounded record dialogs, and does not require every module to use a panel. A nonmodal working panel and an in-place record modal serve different purposes; do not place the working panel below the entire directory or replace modal safeguards with layout styling.

Working panels are application-level containers, independent of module models, statuses, routes and Firebase collections. Modules own content, actions, validation and state. Use them where surrounding workspace context benefits the workflow; retain dialogs for confirmations and focused selections. Optional shared resizing and cross-module adoption are documented in the V2 specification; do not duplicate that behavior per module.

**Record Library migration (V2-G.2 implemented):** Library now composes the existing header, compact authoritative Total/Active statistics, functional list/cards and presence-only attachment indicators opening Attachments. One resizable working panel provides Details, Attachments, Links and Tags; contextual previews retain their modal host. The [audit and migration plan](dossierhub-v2-record-library-migration.md) preserves the pre-migration source audit and records implementation/recovery limits. No schema, security-rule, index or storage configuration changes accompany this migration.

Shared navigation uses `SidebarItem` for quiet inactive rows, soft-blue active states, 20px icons and stable 48px targets. Keep Profile and Settings below the account separator: Profile exposes the existing sign-out action; Settings reuses appearance/density preferences. These are minimal shared dialogs, not comprehensive account modules. Preserve routes, workspace switching, collapsed labels/tooltips and the mobile drawer.

Contextual substantive creation/editing uses the shared `usePanelDraft` lifecycle rather than a module-specific guard system. Keep draft fields and related entities unsaved until the coordinated save; validation/persistence belong to the module. `CreatableSelect` supports local searchable/creatable string choices without a collection. Confirmations and focused record pickers/task dialogs remain appropriate modal uses. See the V2 specification for the API and future Calendar contract.

## Visual identity

Build a premium, contemporary academic SaaS interface: restrained blue/slate surfaces, clear hierarchy, subtle borders, moderate rounding and purposeful shadows. Primary information should read immediately; secondary metadata should remain discoverable without competing with it. Do not add decoration, saturated panels or repeated card boundaries merely to fill space.

Reuse [the actual CSS tokens](../../src/styles/globals.css) under `.academic-shell`. Do not copy palette values into feature components or invent a parallel token system.

| Existing tokens                                                  | Use                                                                                                    |
| ---------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------ |
| `--background`, `--surface`, `--secondary-surface`               | Workspace background, cards/dialogs and quietly tinted metadata/upload panels                          |
| `--foreground`, `--muted`                                        | Primary and secondary text; muted text must remain readable                                            |
| `--primary`, `--primary-foreground`, `--primary-hover`           | Main actions and brand accents                                                                         |
| `--border`, `--input-border`, `--hover-border`                   | Region boundaries, recognizable inputs and interactive feedback                                        |
| `--success`, `--warning`, `--danger`                             | Semantic feedback, always accompanied by words/icons                                                   |
| `--category-*`, `--dark-category-*`                              | Existing academic category accents, not new workflow states                                            |
| `--radius`                                                       | Shared rounding; its root value is `0.75rem`; compact pills and controls use existing component styles |
| `--card-shadow`, `--card-hover-shadow`, `--control-hover-shadow` | Restrained depth; hover elevation belongs on interactive elements                                      |
| `--interaction-duration`, `--dialog-backdrop`                    | Existing transition rhythm and modal separation                                                        |
| `--font-display`, `--font-workspace`                             | Serif title/section hierarchy and complementary interface text                                         |

The declared font stacks are Playfair Display/Georgia/Times New Roman for display text and Inter/Arial/Helvetica for workspace text. These declarations are not a promise that named webfonts have been downloaded; preserve the existing fallbacks and loading behavior. In the approved modal, major headings use the display treatment while contributor/tag column headings use interface typography.

Light, Dark and System use the same hierarchy and component structure with existing token overrides. Never hardcode white cards or dark text into a feature. Appearance is scoped to the authenticated shell; this standard does not authorize restyling public pages. See [appearance and density](../appearance.md).

## Layout, hierarchy and density

- Group related information horizontally when it makes comparisons easier. The baseline uses a four-cell metadata panel and three contributor/tag columns, rather than a full-width section for every field.
- Keep short content compact and let long titles, descriptions and chips wrap naturally. Do not constrain content to a short fixed height, shrink text to avoid scrolling, or replace missing values with fabricated information.
- Use aligned edges, consistent gaps and a small number of meaningful dividers. Avoid oversized padding, repeated headings and nested cards around every value.
- Reuse `--surface-padding`, `--space-section`, `--space-stack`, `--space-grid`, `--space-inline`, `--space-tight`, `--field-gap`, `--field-padding-y`, `--control-padding-y` and page-padding tokens. Existing helpers include `.ui-section`, `.ui-stack`, `.ui-grid`, `.ui-inline` and `.ui-tight`.
- Support Comfortable/Compact without shrinking body text or interactive targets. Compact changes spacing, not the meaning of content or interaction. Some approved modal proportions use scoped CSS rather than density tokens; do not turn those values into invented global tokens.
- Review ordinary desktop viewport heights and approximately 90% browser zoom when the UI changes. Browser zoom is a review condition, not a CSS scaling technique.

## Headers and actions

The application-wide default is the **existing Record Library identity card**, now shared by `PageHeader` in `src/components/shared/page-header.tsx`. Reuse its actual `surface-card` background, token-based padding/radius/shadow, 3px primary-blue top border, uppercase eyebrow (0.7rem, 700 weight, 0.12em spacing), and display-serif title (600 weight; existing clamp and 0.4rem/0.75rem margins). Do not approximate it with another header design or copy these declarations into modules. Light/Dark/System use the existing surface and contrast tokens; Compact changes spacing, not target sizes.

`PageHeader` takes title, optional description/eyebrow/breadcrumb content, existing children as primary/contextual actions, and optional `navigation` / `utilities` React-node slots. It renders a semantic identity header card, then the supplied regions as **siblings beneath that card**; omitted slots leave no empty rows. `headingLevel` defaults to 1; UI-kit samples use level 3. `appearance="plain"` preserves existing public/account/Dashboard/Academic Workspaces presentations pending their own migration; do not comprehensively redesign those modules just to adopt the default.

`PageBreadcrumbs` supplies a wrapping labeled navigation list with decorative chevrons and a current-page indicator. Pass actual route links, never invented destinations. The four migrated modules use Home (`/dashboard`) followed by their account-wide section; Requirements & Tasks adds the selected workspace as current context, linking the existing `/requirements` section when appropriate. It preserves the existing workspace switcher. The shared header owns no routes, workspace fetching, data models or Firebase behavior.

`ModuleToolbar` aligns a wrapping main group with optional trailing actions. It is a named `group`, not an ARIA toolbar that imposes arrow keys on native controls. Reuse Tabs/SearchField and labeled native controls; maintain logical DOM/focus order. Calendar's Today/month/view/Refresh and Show/Filters sit beneath its card. Requirements tabs remain beneath its card. Record Library and Universal Search keep their existing controls/search panels below page identity. Do not force unrelated controls into the card for uniformity.

Record Library, Requirements & Tasks, Calendar and Universal Search now use this same card component. `/dev/design-system` demonstrates actual cards, breadcrumbs, eyebrows, primary/contextual actions, and separate Requirements-style tabs and Calendar-style toolbars using only local data, with Comfortable/Compact comparisons through the existing density selector.

Use a prominent title, restrained context label, and adjacent status/category badges where space permits. Keep primary and secondary actions grouped and easy to distinguish. The baseline puts title/badges together and Edit record/Copy link on the right, wrapping intelligently on mobile.

Reuse `.button`, `.button-secondary`, `.text-link` and `.workspace-icon-button`. Use native buttons for actions and links for navigation/downloads. Existing Lucide icons accompany readable labels; decorative icons use `aria-hidden`. An icon-only control needs an accessible name and an appropriate tooltip. Do not add decorative Edit buttons, duplicated close actions without a usability purpose, or destinations that do not exist.

## Information presentation

Use semantic headings, definition lists, lists and native disclosures. Labels are smaller/secondary; values remain readable. Status and category badges include text, not color alone. Chips wrap and preserve actual values; archived registry tags remain identifiable and legacy labels remain explicitly separate.

The baseline's `.record-overview` has a tinted surface, rounded border, four metadata cells, contextual date/organization icons and subtle vertical separators. `.record-chip-columns` groups contributors, registry tags and legacy labels. `.record-technical` uses a compact, initially collapsed Details disclosure, with full localized timestamps retained inside. Secondary information may collapse when appropriate; essential actions and meaningful errors must stay discoverable.

Preserve data semantics: calendar dates use the existing `readableDate`; timestamp instants use `LocalTimestamp`. Do not turn a date-only field into a timezone-dependent instant, invent missing values, infer new statuses, or reinterpret legacy labels as tag identities.

### Compact panel sections

Use [PanelSection and PanelEmptyState](../../src/components/shared/panel-section.tsx) for consistent working-panel headings, real count badges, wrapping actions, concise descriptions and quiet empty states. They are presentation primitives, not a new editing or navigation layer. Reuse existing cards, chips, controls and pickers inside them. An optional `titleId` allows coordinated content to share one heading rather than repeat section titles or upload guidance. The local Library example at `/dev/design-system` demonstrates their empty/populated states.

## Forms and feedback

Every editable field must look editable: use the **`.form-field` wrapper**, a real label, native input/select/textarea, token-based background/border, padding, rounding and visible focus. A bare input outside that wrapper does not inherit the shared field treatment. Placeholder text is supplementary, not a label or an editability cue.

Align inputs and action buttons intentionally. The tag rename baseline uses `.tag-rename-controls` to center the flexible field and fixed-size buttons, wrapping on narrow screens; this class is specific to that interaction. Do not change unrelated creation forms to solve an inline-edit alignment problem.

Preserve field validation, `aria-invalid`/descriptions, inline error/recovery details and polite progress. Disable applicable native controls/fieldsets while operations run. Keep keyboard selection and accessible names. Focus/select on deliberate entry into inline editing; Enter saves through the existing form, and Escape/Cancel returns focus where that flow supports it. Do not steal focus on background updates.

Use the existing `ToastProvider` / `useToast()` API for concise confirmed-action feedback. Success/info last about two seconds; errors about five seconds with dismissal. Toasts do not replace validation, upload progress, recovery instructions or destructive confirmations. Never announce success before the underlying action succeeds. See [shared components](../components.md#global-notifications).

## Modal structure and safety

The approved native `RecordModal` contains a context/X bar, **one scrolling `.record-modal-body`**, and a non-scrolling `.record-modal-footer`. This flex layout provides the useful equivalent of a sticky footer without a second content scrollbar or an overlay covering the last row. View mode shows real created/updated dates and Close record; Create/Edit preserve their existing save/cancel forms and add guarded Close editor access.

Current sizing is up to `82rem`, bounded by viewport width and height. Metadata moves from four to two columns and then one on the narrowest screens; chip columns stack. These are implementation details to consult, not mandatory widths/breakpoints for every future module.

Reuse native modal isolation, accessible dialog naming, initial heading focus, [Tab wrapping](../../src/components/shared/dialog-focus.ts), body scroll locking, Escape/backdrop dismissal and focus restoration. Every close path must pass the same dirty-state confirmation and in-flight-operation checks. Never make a new footer/X path bypass them. Preserve visible keyboard focus, including the programmatically focused heading in the current implementation.

Shared unsaved-change decisions use the compact V2 confirmation surface and three choices only when the editor supplies a compatible save handler. Reuse `usePanelDraft` for Save & Exit and pending navigation; retain safe two-choice confirmations for other editors. See [shared decisions and adoption](../components.md#shared-unsaved-changes-decisions).

## Files and evidence

The baseline uses a paperclip heading with restrained format/size guidance, a short horizontal drop zone, and compact document rows. Keep Browse Files obvious. Selection is **not** upload: the explicit Upload files control appears after selection in the modal. Selected filenames/sizes and removal controls remain available before transfer.

In the migrated Library working panel, Save record coordinates locally selected files with parent persistence; contextual read modals retain their independent Upload files action. Selection and ready documents must remain clearly distinguished.

Document rows group file icon, display name/status and secondary type/size/upload date, with View/Download/Copy link and an accessible More menu. Show original filename when it differs from the display name. Do not fabricate dates, sizes, availability or actions for unsupported file states.

Reuse the current `FileSelection`, `Attachments`, `AttachmentMore` and `CopyReferenceLink` implementations. Preserve supported formats, 25 MB per-file validation, multi-file handling, authorized links, confirmation, progress, partial-failure recovery and lifecycle guards. Styling is not authorization to alter upload, Storage or cleanup behavior.

## Responsive and accessibility expectations

Keep title/actions, metadata and evidence understandable at narrow widths. Give title groups enough width to avoid letter-by-letter wrapping; stack/wrap controls rather than force desktop columns onto mobile. Avoid clipped chips, horizontal document scrolling and footers that cover content. Long names must not push actions off-screen.

Existing form controls and primary actions retain at least 44px touch targets; navigation retains its existing row dimensions. Preserve contrast, focus indicators, screen-reader labels, native disclosure behavior and reduced-motion preferences. Do not use hover or color as the only indication of interactivity/status. Test Light/Dark/System and Comfortable/Compact proportionately to the actual change rather than inventing a new testing framework.

## Reuse map

All entries below exist in the approved code; this is not a proposal for new component APIs.

| Source                                                                                                                               | Existing components/classes to consult                                                                                                                                         | Adaptation boundary                                                                                               |
| ------------------------------------------------------------------------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ----------------------------------------------------------------------------------------------------------------- |
| [Global CSS](../../src/styles/globals.css)                                                                                           | Tokens, `.button`, `.surface-card`, `.form-field`, focus/hover/disabled styles, density helpers                                                                                | Reuse shared tokens/classes; keep feature selectors scoped                                                        |
| [Authenticated shell](../../src/components/shared/authenticated-shell.tsx)                                                           | `AuthenticatedShell` and responsive sidebar/drawer                                                                                                                             | Preserve navigation, appearance and authentication behavior                                                       |
| [Library presentation](../../src/features/library/library.tsx)                                                                       | `.record-detail-header`, `.record-title-group`, `.record-detail-actions`, footer composition                                                                                   | Reuse hierarchy; do not copy Library fetching/history state into other modules                                    |
| [Record detail](../../src/features/library/record-detail.tsx)                                                                        | `RecordBadges`, `RecordStatusBadge`, `RecordCategoryBadge`, `RecordContent`, `readableDate`, `LocalTimestamp`; `.record-overview`, `.record-chip-columns`, `.record-technical` | Badge enums/data are record-specific; adapt grouping without inventing fields or statuses                         |
| [Record modal](../../src/features/library/record-modal.tsx)                                                                          | `RecordModal`, `.record-modal-bar`, `.record-modal-body`, `.record-modal-footer`                                                                                               | Existing API uses `titleId`, guarded close callbacks, message, children and optional footer; retain caller guards |
| [Record form](../../src/features/library/record-form.tsx)                                                                            | `RecordForm`, `.form-field`, native fieldsets and recovery UI                                                                                                                  | Preserve validation, dirty state and saved-record recovery                                                        |
| [Tags](../../src/features/tags/tag-picker.tsx) / [management](../../src/features/tags/tag-manager.tsx)                               | `TagPicker`, `.record-chips`, `.tag-rename-controls`                                                                                                                           | Reuse implemented identity/selection behavior only within approved scope                                          |
| [Evidence](../../src/features/attachments/attachments.tsx) / [selection](../../src/features/attachments/file-selection.tsx)          | `Attachments`, `FileSelection`, `.record-evidence-heading`, `.file-dropzone`, `.document-row`, `.document-actions`                                                             | Compact modal overrides are scoped to `.record-modal`; do not globally compress every file selector               |
| [More menu](../../src/features/attachments/attachment-more.tsx) / [copy link](../../src/features/references/copy-reference-link.tsx) | `AttachmentMore`, `CopyReferenceLink`                                                                                                                                          | Keep authorized actions, accessible names, clipboard fallback and existing link semantics                         |
| [Notifications](../../src/components/shared/toast-provider.tsx)                                                                      | `ToastProvider`, `useToast`                                                                                                                                                    | Use the existing root provider; do not mount per-module notification stacks                                       |

For future modules, start with these shared primitives and adapt the compact information hierarchy to actual content. Do not force every page into a record modal, four metadata cells or three chip columns. Extract a new shared abstraction only when real reuse justifies it. [Record Library UI](../record-library-ui.md) documents the feature's behavioral contract; visual consistency must not weaken that contract or server-side security.

## New-interface checklist

- [ ] Does hierarchy, typography and action grouping look consistent with the approved Record Library modal?
- [ ] Is spacing intentional and compact without making text or controls too small?
- [ ] Are editable fields and interactive actions unmistakable, labeled and aligned?
- [ ] Are related details grouped, with secondary information appropriately subdued/disclosed?
- [ ] Do Light/Dark/System and Comfortable/Compact retain readable contrast and proportions?
- [ ] Is narrow-screen stacking deliberate, with no clipped controls or horizontal overflow?
- [ ] Are keyboard navigation, visible focus, screen-reader behavior and reduced motion preserved?
- [ ] Do confirmation, unsaved-change, in-flight, validation and recovery safeguards still apply?
- [ ] Are displayed values/actions real, with no fabricated counts, statuses or placeholder functionality?

Validate the changed interfaces with the project's targeted-testing policy. The standard itself does not authorize a redesign, new infrastructure or Universal Search implementation.

## In-Place Detail Modal Conventions

Prefer in-place modals for individual-item inspection, preserving the originating module's state and scroll. Use the approved Record Library modal's visual baseline: consistent headers, density, action placement, scrollable body/footer and guarded dismissal. Related-item navigation should preserve its parent context; transition between dialogs or use a safe stack so only the active dialog traps focus. Keep Escape, backdrop, keyboard focus restoration, unsaved changes and in-flight safeguards consistent.

Full-page navigation remains appropriate for complex workflows needing dedicated space. Avoid below-the-fold detail panels as the default response to selecting an item. Apply these conventions when new modules are first implemented, rather than deferring them to a refinement stage. This is a preferred pattern, not an absolute requirement for every interaction.

## Progressive-disclosure editors

Show essential fields first. Group optional associations in native disclosures with useful collapsed summaries; preserve mounted values and expansion through errors and reveal sections containing validation errors. Keep all content within the modal's single body scroller.

Use compact, labeled application-styled time and searchable timezone controls where native presentation is unsuitable. Support exact times, worldwide IANA identities and DST-aware semantics; do not substitute fixed offsets for zones or make technical identifiers the primary input.

Reuse registry tags with consistent removable chips and typed references with compact icon/title/remove rows. Keep helper text user-oriented. Explicit registry creation persists independently of the containing draft; explain this before users cancel.

Separate destructive actions from the save group in the stable footer. Prefer in-app confirmations for ordinary deletion and draft dismissal; reuse the shared confirmation content inside the owning modal, preserving the mounted draft and a single active focus trap. Default focus to the safe action; Escape cancels confirmation only and returns focus. Preserve dirty/in-flight guards, Back/Forward and reliable native unload protection. Apply these conventions when implementing future modules.

## Calendar-refined reusable conventions

- **Modal footers:** place the primary action on the right. New-item Cancel and detail Close belong on the left; Edit places Delete left with Cancel/Save grouped right. Keep actions vertically aligned and the footer outside the body scroller; wrap intentionally on mobile.
- **Expandable sections:** keep consistent heading/chevron alignment, separators and section padding. Leave deliberate space between selected-item rows and their Add/Link control; collapsing must preserve values and clear association summaries.
- **Detail lists:** use one compact bordered whole-row target, full-height semantic accent, source icon, subdued type label, aligned title/badges and trailing chevron. Do not force source-specific badges onto unrelated sources. Wrap long content without pushing actions offscreen; retain focus/hover boundaries in both themes.
- **Loading:** use concise, actionable status near the module toolbar. Show ready only after all relevant retrieval completes, preserve valid content on failure and offer Retry. Avoid persistent technical banners inside every detail modal or definitive empty-state claims while loading is incomplete.

Apply these conventions when implementing future modules, using actual data and existing authorization rather than copying mockup examples.

## Entity pickers and polished detail views

- Use a purpose-built selection surface with fixed header/search/footer and one scrolling result area. Keep title text in a flexible `min-width: 0` column and selection controls in a dedicated stable column; wrap long names rather than displacing actions. Show real type/category/status metadata.
- Multi-select remains provisional until a clear footer confirmation. Preserve stable-ID selection across search/filter/pagination, indicate already-linked entities, enforce the containing module's limits, and reauthorize references before accepting them. Cancel affects the picker session; it does not undo pre-existing associations or save the parent item. Keep bounded continuation honest and actionable.
- Transition modal surfaces without unmounting drafts or exposing competing active dialogs. Retain guards, focus trapping/restoration, Escape/backdrop behavior and existing URL/history semantics. Never embed a search form inside the editor form.
- Detail dialogs should fit their content, use one context eyebrow and serif title, human-readable scheduling, compact metadata groups and styled whole-row related entities. Omit absent optional fields/subtitles; retain unavailable associations explicitly. Keep date-only fields and stored timezone semantics accurate, including ranges and DST.
- Place Delete separately on the left and Close/Edit together on the right. Use the existing in-app destructive confirmation and navigate related entities in place while preserving origin context. Apply these patterns from the start in future modules.
