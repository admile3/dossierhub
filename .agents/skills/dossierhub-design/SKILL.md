---
name: dossierhub-design
description: Apply DossierHub's approved V2 visual identity, shared components, layout decisions, editing safeguards and visual verification when creating, modifying or reviewing repository interfaces. Use alongside frontend-design.
---

# DossierHub Design

Use this skill with `$frontend-design` for frontend implementation and visual review. Explicit invocation: `Use $dossierhub-design and $frontend-design for this task.` This repository skill adds no runtime dependencies or external actions.

## Authority and workflow

1. Follow explicit user-approved design decisions and mockups.
2. Follow the [DossierHub Design Standard](../../../docs/design/dossierhub-design-standard.md), established components and current module contracts.
3. Apply this skill's project-specific guidance.
4. Apply general [frontend-design](../frontend-design/SKILL.md) advice where compatible.

Resolve conflicts in favor of approved DossierHub conventions. Preserve approved blue/slate tokens, serif headings, uppercase eyebrows, shared surfaces and interactions even when generic upstream advice differs. Use the existing token system in the design plan. This skill does not authorize new functionality, migrations, deployments or data changes; follow [AGENTS.md](../../../AGENTS.md) and the task's scope.

Before implementation, inspect the relevant approved reference, current code and module documentation. Produce a concise plan identifying simultaneous regions, navigation versus in-place selection, panel entry points and responsive behavior. If no approved reference exists, describe the proposed direction and obtain approval before substantial UI implementation. Do not ask again for a direction already approved in the session.

Read the applicable references before changing UI:

- [Reference system](../../../docs/design/dossierhub-design-reference-system.md) and [quality workflow](../../../docs/design/dossierhub-design-quality-workflow.md): approval scope, skill selection, independent critique and delivery evidence.

- [Visual identity](references/visual-identity.md): tokens, typography, density and theme.
- [Components](references/component-patterns.md): actual reuse map and action hierarchy.
- [Interactions](references/interaction-patterns.md): editing, guards, menus and accessibility.
- [Layouts](references/layout-patterns.md): module-specific composition and responsive panels.
- [Validation](references/visual-validation.md): functional workflows, screenshots and truthful reporting.

Implement using shared primitives, run focused functional checks, capture and inspect browser screenshots where tooling permits, compare them against the approved reference, correct material differences and report unresolved discrepancies. Functional success is not visual approval. Report the persistence environment actually exercised. Keep tests proportionate; no full suite or production build by default.

These references summarize existing contracts, not a replacement Design Standard. Recheck linked source before using exact APIs or measurements. Distinguish shipped behavior, proposed work and owner approval; never label a generated screenshot as an approved mockup.

Use `$web-design-guidelines` for targeted accessibility/usability checks and `$vercel-composition-patterns` when designing reusable APIs. Their generic advice cannot override approved DossierHub patterns or justify unrelated refactors. shadcn/ui is an officially supported source for missing components under the [foundation procedure](../../../docs/design/dossierhub-design-intelligence-foundation.md), not a mandate to replace working components or promote the experimental menu.
