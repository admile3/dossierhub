# Frontend Design skill installation

Vendored unchanged from [Anthropic's official frontend-design skill](https://github.com/anthropics/skills/tree/ca45fc496a3436251f191354091d557da31c15b5/skills/frontend-design), upstream commit `ca45fc496a3436251f191354091d557da31c15b5` (reviewed November 3, 2026).

`SKILL.md` and `LICENSE.txt` are byte-for-byte upstream copies. The skill is licensed under Apache 2.0; retain the accompanying license. The upstream skill directory contains no other supporting files, scripts or dependencies. This README is DossierHub installation documentation, not an upstream file.

## Review and compatibility

The reviewed skill contains design and writing guidance, with no credential requests, executable installers, network operations, deployment steps or unexpected external actions. No upstream code was executed. The repository-wide third-party notices concern dependencies/assets that are not included in this self-contained skill.

The skill uses Agent Skills YAML frontmatter with a matching `name: frontend-design`, a nonempty description and a relative license reference. Its repository location, `.agents/skills/frontend-design/SKILL.md`, supports Codex repository skill discovery. No Claude-specific runtime, plugin registration or global installation is required. A running session may need to reload its skill catalog; live discovery in a fresh Codex session has not been tested here.

## DossierHub usage

Follow the [repository guidance](../../../AGENTS.md) and [approved design standard](../../../docs/design/dossierhub-design-standard.md). The skill supplements those requirements. Preserve approved mockups, typography, uppercase eyebrows, tokens, reusable components and established interactions wherever generic upstream suggestions differ. Its planning guidance means working from the existing token system, not creating a competing one. Existing task scope, validation and approval requirements remain in force.

For explicit invocation, ask: `Use $frontend-design to review this interface, following DossierHub's approved design standards and shared components.` The repository's `AGENTS.md` also directs its use for interface creation, modification and visual review.

Before updating the vendored skill, review the new upstream files and license, preserve their relative paths, and update this provenance record.
