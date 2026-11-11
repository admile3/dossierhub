# Visual identity

Source of truth: [Design Standard](../../../../docs/design/dossierhub-design-standard.md), [V2 foundation/status](../../../../docs/design/dossierhub-v2-visual-foundation.md), [global CSS](../../../../src/styles/globals.css), [appearance contract](../../../../docs/appearance.md).

DossierHub is a refined academic SaaS workspace. Preserve readable hierarchy and useful information density; remove decorative containers, repeated headings and empty space that do not serve the approved composition.

Reuse `.academic-shell` tokens rather than copying values into module CSS:

| Existing implementation                                                                   | Application                                                                                                                                                         |
| ----------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `--primary`, `--primary-foreground`, `--navigation-active`                                | Blue actions and restrained selected states; light primary currently `#2563eb`, active background `#e8f0ff`. Dark primary currently `#93c5fd` with dark foreground. |
| `--background`, `--surface`, `--secondary-surface`, `--foreground`, `--muted`, `--border` | Blue/slate workspace, surfaces and readable metadata; use mapped theme tokens, never fixed light colors.                                                            |
| `--font-display` / `--font-workspace`                                                     | Playfair Display with serif fallbacks for headings; Inter with Arial/Helvetica/sans-serif fallbacks for interface text.                                             |
| `--radius`, `--control-radius`                                                            | Existing base surface radius `0.75rem`; shell control radius `0.5rem`. Reuse actual component treatments.                                                           |
| `--card-shadow`, `--card-hover-shadow`, `--interaction-duration`                          | Quiet elevation and existing 180ms interaction timing; preserve reduced-motion rules.                                                                               |
| `--space-section`, `--space-stack`, `--space-grid`, `--space-inline`, `--space-tight`     | Comfortable defaults: `1.5rem`, `1rem`, `1rem`, `0.75rem`, `0.5rem`. Density overrides remain authoritative.                                                        |

These are current implementation details, not permission to standardize all components to identical radii or spacing. Preserve the approved serif hierarchy, small blue uppercase context eyebrows, text-bearing status/category pills and purposeful borders even where upstream guidance discourages common patterns.

[Appearance preferences](../../../../src/features/appearance/preferences.ts) use `dossierhub.appearance`, defaults System/Comfortable, and HTML `data-theme`/`data-density`. Light/Dark/System and Comfortable/Compact must remain compatible. Compact reduces spacing, not readability or minimum targets: controls retain at least 44px and navigation rows 48px. Reuse existing settings and persistence; do not add module-specific theme controls.
