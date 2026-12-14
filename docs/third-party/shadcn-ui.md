# shadcn/ui source provenance

The experimental [menu adapter](../../src/components/ui/dropdown-menu.tsx) derives its Root/Trigger/Portal/Positioner/Popup/Item composition from [official shadcn/ui Base menu source](https://github.com/shadcn-ui/ui/blob/4aaea19d9cff3e0908e12a8c1d504b8c5ec34610/apps/v4/registry/bases/base/ui/dropdown-menu.tsx), reviewed November 3, 2026. Retain the accompanying [MIT license](shadcn-ui-LICENSE.txt).

Local adaptations: limited exports; required explicit portal container; fixed collision-aware positioning; existing DossierHub token-based CSS; no generated `cn-*` classes, `cn` utility, icon placeholder, Button component, animation stylesheet or shadcn CLI/runtime package. Icons in the sample use the existing Lucide dependency. This is adapted source, not a byte-for-byte upstream copy.

The single new direct runtime dependency is pinned `@base-ui/react@1.6.0` (MIT), imported through its menu subpath. Its React/React DOM peers include `^19`, matching the existing lockfile's 19.3.1 without overrides. Optional date peers were not installed. The lockfile records eight new packages and promotes the existing Babel runtime dependency from development-only to runtime; no existing package version changed. Dependency licenses remain included in their packages.

Upstream updates are manual review tasks: compare the pinned source, preserve local portal/style/focus contracts, review dependency and license changes, then repeat targeted tests and browser verification. Do not overwrite local code using an unreviewed registry/CLI update. Only the development/Preview showcase imports the adapter; production use is pending owner approval. See the [pilot report](../design/dossierhub-base-ui-menu-pilot.md).
