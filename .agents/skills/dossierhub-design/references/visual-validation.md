# Visual and functional validation

Follow the [quality workflow](../../../../docs/design/dossierhub-design-quality-workflow.md), including a separate critique pass after tests and screenshot inspection. Judge hierarchy, density, discoverability, keyboard/focus and actual workflows against the approved reference, not the implementation plan alone. Resolve significant findings before owner review; independently identify remaining gaps and report them. Independent means a distinct evaluation pass; delegation is not required or implicitly authorized.

For frontend work, inspect approved references, write a concise plan, reuse components, run relevant functional checks, capture browser screenshots where tooling permits, inspect/compare them, correct material differences and report remaining discrepancies. Documentation-only work needs documentation validation, not browser runs. Follow task-specific testing limits; do not run the full suite or production build by default.

## Evidence and available tools

The repository has the actual-component `/dev/design-system` showcase and focused Vitest coverage, including [design-system tests](../../../../tests/design-system.test.tsx), [workspace-frame tests](../../../../tests/workspace-frame.test.tsx), [draft tests](../../../../tests/panel-draft.test.tsx) and [appearance tests](../../../../tests/appearance.test.tsx). The showcase uses local samples, not Firebase data. No committed Playwright runner or approved screenshot archive was found in this audit. Prior browser checks used environment-local Chromium/Playwright fixtures; their availability is not guaranteed in another session. Inspect current tooling before claiming browser coverage; do not add dependencies or infrastructure just to satisfy this skill.

Approved mockups supplied in the conversation and documented owner decisions remain the design references. Obtain a missing necessary reference rather than inventing an image or silently treating current UI as approved. If no approved direction exists, propose one and obtain approval before substantial UI implementation; existing session approval counts.

Proposed future archive, requiring a separate decision: `docs/design/references/<module>/` with owner-provided images and a provenance/status manifest, while generated comparison screenshots live in separate validation artifacts. No such archive or fabricated reference is created by this skill.

## Browser comparison

Use representative desktop, tablet and mobile widths; 1920, 1280, 768 and 375px are established checks when proportionate. Exercise Light/Dark and Comfortable/Compact; check System's resolved appearance where relevant. Include minimum/default/expanded panels when panel sizing changes. Compare hierarchy, gutters, typography, section relationships, density, wrapping, scroll regions, visible footer actions, focus and overflow against approved references.

Capture screenshots and actually inspect them. Verify physical pointer targets, especially menus near clipped ancestors/scroller edges, not only programmatic clicks. Report exact widths/states checked and unresolved differences. A functional test pass or screenshot capture alone does not establish visual approval; owner review remains separate. If screenshots cannot be captured or references cannot be accessed, state that limitation.

## Editing workflow

Explicitly verify discovery of Edit, opening an existing item, modifying supported fields, Save, close/reopen and retained values; also Save & Exit/pending navigation, safe Discard, validation recovery, revision conflicts and duplicate submission protection. Check title/row/menu routes, independent checkboxes, keyboard activation, focus restoration, Back/Forward and access/read-only states as applicable.

Prefer actual authorized persistence where practical. Distinguish component mocks, synthetic browser APIs, real handlers/repositories with persistence test doubles, SDK/emulator storage and live Preview/Firebase. Synthetic save/reopen is not real Firebase verification. Never access production data, change configuration or bypass credentials to obtain stronger evidence. Report unexecuted checks explicitly; [Academic Tracks](../../../../docs/academic-tracks.md) records pending SDK persistence and two emulator-rule checks that stay pending until actually run.
