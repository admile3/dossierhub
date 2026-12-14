# Stage 3B Dashboard

The fixed hierarchy is Welcome and Quick Actions → At a glance → Workspaces → Recent Activity / Upcoming Milestones. Stable section identifiers are defined in `src/features/dashboard/sections.ts`. Sections remain independent so future academic-path configuration can select relevant modules and metrics without changing their identity. There is no path selection, persistence, reordering, or assumption that every user is pursuing tenure.

Workspace cards are descriptive navigation, not academic categories. The sidebar and Workspaces use `src/components/shared/navigation.ts` as their source of truth. Only destinations with workspace metadata receive cards; currently this is Record Library. Dashboard does not link redundantly to itself. Cards support a description, icon, route, optional accent and future status, and reuse shared interactive hover, focus, density and theme styles. No speculative modules exist.

Statistic cards are separate noninteractive summaries. They support verified nonnegative safe-integer counts (including a genuine zero), caller-supplied status breakdowns, and optional progress. Progress requires a finite percentage between 0 and 100 and a meaningful label. Loading/unavailable states suppress stale data. Counts never imply dossier completion.

The only live Dashboard data remains the server-verified profile name. Library-wide record/document totals are unavailable through the existing bounded pagination API. Outstanding requirements and progress lack a defined checklist. These four cards explicitly explain the unavailable summaries rather than displaying zero, invented percentages, or misleading empty results. Recent Activity and Upcoming Milestones similarly explain that their data sources are not connected, rather than asserting that no events or deadlines exist. No record/attachment reads, aggregation endpoints, schema changes, indexes, services, or dependencies were added.

The Stage 3A category grid and introductory guidance have been replaced by this hierarchy. All eight categories remain unchanged within Record Library, including validated `/library?category=<identifier>` navigation and server-side filtering. Add Academic Record retains `/library?action=create` and opens the existing form without writing data. Open Record Library retains `/library`. Validated navigation resets stale editor/search/pagination state; session, ownership, active-account and attachment protections are unchanged.

Cards and grids adapt to available workspace width, including collapsed sidebar and mobile drawer, and inherit Light/Dark/System themes, Comfortable/Compact density and reduced-motion behavior. No deployment configuration or infrastructure changes are required. Future real metrics need reliable summaries and explicit completion criteria before being populated.

## V2-J.2c current foundation (supersedes the unconnected Stage 3B baseline above)

Dashboard now uses the approved V2 header, streamed Total/Active account-wide counts via the existing `readLibrarySummary` aggregates, four Quick Access links and paired widget regions. Academic Track Progress is an explicit planned state without fabricated progress. Open Tasks uses the existing selected-workspace requirement API for one bounded page and labels its subset honestly; no global task/event KPI or milestone aggregation is claimed. Tasks remain read-only links through Requirements & Tasks.

The requested active-only recently-updated query needs an absent `status`/`updatedAt` composite index; that data/modal-row portion is paused pending approval rather than querying the wrong sort or modifying Firebase. The unavailable recent widget links to Library. See the [assessment and index gate](design/dossierhub-v2-dashboard-assessment.md) and [future track/verification note](architecture/academic-tracks-and-verification.md). Existing shell/sidebar, canonical record ownership, task schemas, storage and security rules are unchanged.

## V2-J.2e refinement

The recent-record pause is superseded by an authorized fixed-five active-record helper and shared Library preview rows. The repository includes the required recent index and two native-event aggregate indexes; deployment is separately authorized, never automatic. Missing indexes degrade to unavailable widgets rather than empty/zero values. Upcoming Events is a third account-wide KPI sourced from two owner-filtered aggregates using the browser's validated timezone, not a loaded Calendar page. See the [final query/index definitions and deployment prerequisite](design/dossierhub-v2-dashboard-refinement-assessment.md#v2-j2e-implementation-status).

Task titles now navigate to validated workspace/requirement/task targets in the existing Requirements editor. Dates/status/priority are independently aligned; urgency comes from date-only comparisons with local today. The task preview still reads at most one requirement page and labels incomplete coverage. Neutral Track Builder illustration, balanced cards and compact shortcuts follow the approved mockup without fictional progress or new track features. The shared header/sidebar, record ownership, attachment lifecycle and client-deny rules are unchanged.

## V2-J.2f polish and activation status

Task rows now use distinct title/context, fixed-width concise calendar date/urgency, status and priority areas. At intermediate widths the lower pair stacks to preserve readable columns; mobile keeps dates beside titles and badges beneath. View All Records and Manage Tasks reuse the shared primary-button styling and existing routes. Retrieval failures expose only a safe index-prerequisite, permission or generic retrieval classification; authentication/account exceptions still follow existing handling. A failed aggregate is unavailable, never a fabricated zero.

The owner authorized only the three V2-J.2e indexes for project `dossierhub-6a2e3`, default Firestore database. Definitions match the implementation. **No indexes were deployed or independently inspected in V2-J.2f:** this execution environment's configured Google credential file is an empty JSON object, and no authenticated Firebase cloud connector is available. Existing equivalents, live database identity, readiness and both live Dashboard integrations remain unverified. Missing indexes are a plausible cause of the screenshot, not a confirmed diagnosis. No security rules, documents, environment variables or other resources were changed.

Shortest browser activation procedure (authorized project owner):

1. Open Firebase Console → `dossierhub-6a2e3` → Firestore Database → confirm `(default)` → Indexes. Inspect existing equivalents first; reuse Enabled equivalents without recreating them.
2. Create only missing **Collection** scope indexes below, preserving all other indexes. Console may append the document-name field automatically; verify its direction.

   | Collection        | Ordered fields                                  |
   | ----------------- | ----------------------------------------------- |
   | `academicRecords` | `status ASC`, `updatedAt DESC`, `__name__ DESC` |
   | `calendarEvents`  | `ownerUid ASC`, `allDay ASC`, `startsAt ASC`    |
   | `calendarEvents`  | `ownerUid ASC`, `allDay ASC`, `startDate ASC`   |

3. Record each actual state: Building, Enabled/Ready, or Failed. Wait for Enabled before judging live widgets. Do not use a whole-file Firebase deployment: it could include unrelated definitions.
4. Sign into the feature Preview with an authorized existing account. Read-only: compare the five newest **active** records by updated timestamp against Library; open/close a recent record to verify the shared modal. Compare Upcoming Events with native Calendar event starts using the documented timed/all-day 30-day boundaries and viewer timezone. Multi-day documents count once; record-date projections do not count; deleted native events are absent. Do not create data to force a zero; verify zero only if the existing account/window has none.
5. If either widget remains unavailable, use the safe diagnostic to distinguish query prerequisites from permissions/retrieval errors, inspect authorized server logs, and report the precise cause before changing queries or permissions. Successful index creation alone does not prove live integration.

Local verification: 78 focused tests across six Dashboard/Requirements files, TypeScript, targeted ESLint/Prettier, whitespace checks, and isolated Chromium checks at 1920/1280/768/375px across Light/Dark and Comfortable/Compact. Browser checks use synthetic local fixtures, not live Firebase or Preview. No full suite or Production build.

## V2-J.2g recent-record presentation

Recently Updated Records now uses aligned **Record | Category | Last Updated** columns with subdued headers, consistent minimum-height rows, existing icons/category badges, and single-line title truncation with full-title tooltips and accessible text. Institution is omitted only from this preview; canonical data, Library and modal presentation are unchanged. The description reads “Your most recently updated academic records.” The blue View All Records button and shared modal/navigation/focus behavior are preserved.

The layout responds to the card's available width: above 560px, all columns remain on one line with shared header/row column sizes; narrower cards place the title above a category/date line. It retains theme/density tokens and keyboard focus styling. Last Updated still uses `record.updatedAt` through the existing locale/timezone-aware compact `LocalTimestamp`; the active-only descending query and five-record limit are unchanged. No query, index, security-rule, KPI, task or other widget behavior changes accompany this stage.

The owner reports that the indexes were manually activated and the three KPIs and recent-record retrieval now work in Preview. This is user-confirmed operational status, not a new independent cloud inspection. Local validation covers focused recent-preview/Dashboard tests, targeted static checks and isolated responsive browser checks at 1920/1280/768/375px with Light/Dark and Comfortable/Compact, including differing institutions, long titles/categories, column alignment, uniform rows and existing modal navigation.
