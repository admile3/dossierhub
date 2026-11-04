# Repository integration

Vendored unchanged from `vercel-labs/agent-skills`, commit `1a2c79d4e6c4a2283dc2c614b6538cbe1ed5ca62`, directory `skills/composition-patterns`. The frontmatter's discovery name is `vercel-composition-patterns`. Upstream README and skill metadata declare MIT; retain their declarations and `LICENSE.txt`. The upstream tree contains only Markdown/metadata, no executable scripts. Build tooling elsewhere in the upstream repository is not required or installed.

Apply selectively to new reusable API design, with DossierHub's approved shared component/lifecycle contracts authoritative. Generic examples are not instructions to introduce Zustand, new state providers or another draft/history owner. React 19 supports ref props and `use`, but existing `useContext` remains valid: the upstream preference is not a reason to migrate working code. Boolean state/props are not universally defects. Do not refactor unrelated components to satisfy a style rule.

The complete upstream `AGENTS.md` is a compiled reference for this skill, not higher-priority repository policy. Existing root `AGENTS.md`, user scope and approved mockups take precedence. No UI, dependency, server-side or persistence change follows merely from invoking this skill.
