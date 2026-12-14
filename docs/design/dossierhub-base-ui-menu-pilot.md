# Base UI action-menu pilot

Implemented for development/Preview review on November 3, 2026, following the [integration assessment](dossierhub-shadcn-integration-assessment.md). **Experimental showcase only; no production-menu preference or migration is approved.**

## Scope and source

`/dev/design-system#kit-menus` now contains the existing native `ActionMore` beside a Base UI candidate. The existing server-only design-route environment gate is unchanged: the pilot is not exposed as a Production page. All actions use local state; no API, Firebase, clipboard, account or stored-data operations occur.

Reviewed current official shadcn/ui Base dropdown documentation/source at commit `4aaea19d9cff3e0908e12a8c1d504b8c5ec34610` (the same official upstream snapshot used by the assessment). The website was unavailable through this environment, so the official repository documentation was used. The minimal adapter retains the primitive composition, with DossierHub CSS instead of generated theme classes and utility dependencies. See [provenance and MIT notice](../third-party/shadcn-ui.md).

Only `@base-ui/react@1.6.0` was added as a direct dependency. Its React peers support the existing 19.3.1 lockfile. Eight new packages were resolved: Base UI React/utils, Floating UI core/dom/react-dom/utils, reselect and use-sync-external-store. The existing Babel runtime became a runtime dependency; no existing version changed. Installation used Node 22 with lifecycle scripts disabled, without force/legacy-peer overrides. No shadcn CLI, cn/CVA, date library, alternative theme provider or new framework was installed.

## What the example demonstrates

- Standard View/Copy, disabled Move and restrained destructive Delete items. Copy/Delete only announce local selections; they do not perform those operations. No production deletion flow is modeled or bypassed.
- Arrow/Home/End navigation, typeahead, disabled behavior, Escape/Tab/outside dismissal and focus restoration. Explicit item labels prevent icon/leading whitespace from breaking typeahead; a regression assertion covers that discovery.
- View opens the existing resizable `WorkingPanel` with local informational content. Popup final-focus behavior yields to the panel heading; closing restores the originating trigger. It is not a new editor/draft or persistence implementation.
- A deliberately clipped scrollbox and lower-boundary trigger. The popup portals into an explicit shell-local sibling host outside the frame/scroller, preserving `.academic-shell` theme and density inheritance. Base Positioner handles available space; the popup is constrained to viewport width and available height.
- Nonmodal menu behavior permits surrounding page/panel interaction and scrolling. No native-dialog portal integration is claimed. Portal host selection is mandatory; there is no silent body fallback.
- Light/Dark and Comfortable/Compact use existing appearance preferences and tokens, with at least 44px menu items. The sample introduces no palette, fonts, animation system, navigation or panel replacement.

## Comparison and cost

| Concern        | Existing ActionMore                                                                           | Candidate                                                                                   |
| -------------- | --------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------- |
| Semantics      | Native disclosure with ordinary buttons                                                       | Actual menu/menuitems, roving keyboard focus and typeahead                                  |
| Keyboard       | Native disclosure activation and Tab to actions; Escape/outside logic                         | Arrow/Home/End/typeahead, Tab/Escape/outside tested in the browser                          |
| Positioning    | Inline absolute content; some callers opt into upward placement and need appropriate overflow | Portal + collision-aware Positioner escapes the demonstrated scroller clipping              |
| Theme          | Naturally inherits in place                                                                   | Correct only with the deliberate shell-local host; host verified in tests/browser           |
| Focus transfer | Caller-owned interaction                                                                      | Popup `finalFocus` yields during sample panel handoff; regular dismissal returns to trigger |
| Dependencies   | Existing React/Lucide                                                                         | New Base UI/Floating UI dependency graph                                                    |
| Native dialogs | Existing module-specific handling                                                             | Not verified; body/shell portals may be behind or inert outside native top-layer dialogs    |

A targeted esbuild browser/ESM analysis, minified with React/React DOM external, measured the adapter at **149,010 bytes / 51,288 bytes gzip**, versus **2,805 / 1,354 bytes gzip** for isolated ActionMore. These are standalone component bundle measurements, **not** a Next.js production-route delta or proof of deployment size. No full production build was run. The size cost is material and must be weighed against keyboard/positioning benefits; a subpath import is not evidence of negligible weight.

## Verification and evidence

Focused checks: `tests/dropdown-menu.test.tsx`, `tests/design-system.test.tsx`, `tests/design-system-route.test.tsx` and `tests/workspace-frame.test.tsx`: **33 passing tests**. New checks cover explicit portal ownership, disabled/destructive state, typeahead, End/Escape, trigger restoration, panel focus handoff and experimental showcase presence. Typecheck, targeted ESLint, Prettier and whitespace/link checks passed. No full suite or production build was run.

Real Chromium checks used the actual local Next.js development route, not a synthetic API/component bundle: 1920/1280/768/375px × Light/Dark × Comfortable/Compact, **16 combinations**. Checks exercised keyboard/typeahead, disabled/destructive actions, Tab/Escape/outside dismissal, panel handoff/return, resizing when the available container exposes it, popup hit targets beyond the clipping boundary, viewport bounds, inherited surface token, minimum target height and horizontal overflow. External/API requests were blocked and none were observed; no page errors were observed. Captured screenshots were inspected for both themes, narrow layouts and the current/candidate comparison.

Environment-local screenshots are review artifacts under `/workspace/artifacts/menu-pilot-<width>-<theme>-<density>.png` and `menu-pilot-current.png`, not approved mockups or a new committed screenshot archive. Screen-reader usability was not tested with assistive technology; native-dialog contexts, production deployment and production-route bundle impact remain unverified. No real persistence test is relevant to these deliberately local actions. Existing Firebase verification gaps in other modules are unchanged.

## Recommendation and approval gate

The pilot is functionally promising for menus needing collision-aware positioning and complete menu keyboard semantics. **Retain it as experimental; do not adopt it across production modules yet.** Request owner visual/functional approval and acceptance of the measured dependency tradeoff before the separately scoped one-menu production trial proposed by the assessment. Retain existing production menus where they already suffice. Native-dialog/attachment menus require their own top-layer and focus review and are excluded from that first trial.

No Academic Track Builder, production menu, WorkingPanel/sidebar implementation, backend, route gate or Firebase configuration changed. The assessment and pilot documentation record different stages; the assessment's roadmap is not a blanket authorization for later phases. Roll back by removing the local example, adapter, isolated menu CSS, test additions and dependency/lockfile changes; no stored-data migration is involved.
