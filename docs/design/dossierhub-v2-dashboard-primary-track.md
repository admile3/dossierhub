# V2-K.4 Phase 1 — Dashboard primary track

Implemented November 6, 2026; owner functional/visual review pending. The [K.4 assessment](dossierhub-v2-academic-track-integration-assessment.md) remains the original planning baseline. Only its first phase is implemented; no milestone linking or Calendar integration is included.

## Composition and data boundary

The approved Dashboard grid, page identity and other widgets remain intact. `Dashboard` accepts a `track` summary slot alongside its existing record/recent slots. The authorized Dashboard server page streams `DashboardTrackSummary` through Suspense with the same card's accessible loading state. `DashboardTrackProgress` renders shared `ProgressIndicator`, `Badge`, `PanelEmptyState`, existing buttons, tokens and typography. No new component dependency, API endpoint, navigation owner or shadcn component is added.

`DashboardTrackSummary` calls `readPrimaryAcademicTrack()` once. The existing service verifies the session/account, reads the account-level preference, then authorizes its active owned workspace and track transactionally. It need not match the ambient workspace. No collection listing, client loopback fetch, preference repair or automatic selection is introduced. Existing identity/profile checks remain in force; this stage does not alter repository caching or authorization.

Progress comes exclusively from `trackProgress(track.milestones, track.archived)`. Only nonarchived milestones contribute to the denominator; self-reported completion contributes to the numerator. Institutional decisions do not contribute. The client receives only name, type, Active/Paused status, optional target date, percentage/counts and destination URL—not milestone contents, decisions, history or owner metadata. The read service still hydrates/validates the existing track document internally; this is not a new aggregate query or smaller stored model.

“Open Track” uses `/academic-tracks?workspace={id}&track={id}`, preserving the existing authorized cross-workspace selection and unified workspace. Link prefetch is disabled to avoid unnecessary private destination reads. This read does not mutate the selected-workspace preference; the destination retains its existing selection semantics.

## States

| State                                                | Presentation and action                                                                                               |
| ---------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------- |
| Valid primary                                        | Name/type, Active or Paused badge, explicitly Self-Reported percentage/counts, optional target completion, Open Track |
| Zero eligible milestones                             | `0 of 0 milestones completed`, explanatory guidance, no fabricated percentage/ring; Open Track remains available      |
| No tracks or no primary                              | Choose/Create Track destination; no claim that the account has no tracks                                              |
| Deleted, archived, malformed or inaccessible primary | Existing service normalizes to no available primary; same truthful guidance without changing the preference           |
| Loading                                              | Busy card and status announcement; no stale progress or navigation                                                    |
| Recoverable read failure                             | Safe existing Dashboard diagnostics and Retry Track Progress, which reloads `/dashboard` for a fresh authorized read  |
| Typed authentication/account/access failure          | Propagates through existing error boundaries, never converted into successful empty data                              |

The existing primary DTO does not distinguish an absent preference from an unavailable target. Separate account-wide track counts would require extra reads and are intentionally avoided. Track dates retain the existing UTC calendar-date formatter. Paused is a valid primary state. Archived tracks/workspaces never disclose their progress through this card.

## Verification and critique

- 101 focused tests passed across Dashboard composition/route/data/recent UI, the new primary summary/card tests, and Academic Tracks repository/UI tests. Tests exercise exact primary selection/projection, shared progress semantics, zero milestones, no primary, safe errors, typed authorization failures, loading and canonical navigation. Existing repository tests cover ownership and normalization of stale/missing/archived primary targets using a transactional test double; normalized-state UI tests use mocked service returns.
- Typecheck, targeted ESLint, Prettier and whitespace checks passed. No full suite or production build was needed. No dependencies, services, stored schemas, Firebase rules/indexes/configuration or production modules outside Dashboard changed.
- Actual Chromium rendered the real Dashboard, shell, shared progress and destination Academic Tracks components with synthetic in-memory track/API data at 1920, 1280 and 375px, in Light/Dark and Comfortable/Compact (12 combinations). Each checked percentage/counts, horizontal overflow and keyboard activation of Open Track into the exact workspace/track. Mobile empty, zero, error, loading and long-name cases were captured and checked additionally.
- Screenshots are local review artifacts under `/workspace/artifacts/k4-primary/`: `{width}-{theme}-{density}.png` and `mobile-{state}.png`. They are not approved references or committed application assets.
- Separate screenshot critique checked hierarchy, ring weight, readable counts/date, theme contrast, action visibility and wrapping against the approved Dashboard direction. The first mobile capture stacked the large ring above all details, making the card unnecessarily tall. A local narrow-screen ring size now lets the progress/details sit together when space allows; flex wrapping remains available for smaller widths and long names. The established desktop grid height remains aligned with Quick Access. Other Dashboard layout/spacing is preserved.

Browser requests were local synthetic fixtures, not verified Firebase reads or persistence. No live user preference/data was changed. Session/security behavior is covered by focused mocked/repository tests, not a deployed-rules or screen-reader audit. Live Preview primary-track data/authorization and owner visual review remain pending. Phase 2 requires separate approval.
