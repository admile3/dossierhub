"use client";
import {
  useEffect,
  useId,
  useRef,
  useState,
  useSyncExternalStore,
  type ReactNode,
} from "react";
import {
  BookOpen,
  UserRound,
  Settings,
  CheckCircle2,
  GraduationCap,
  ListChecks,
  List,
  CalendarDays,
  Plus,
  Search,
} from "lucide-react";
import { SidebarItem } from "@/components/shared/sidebar-item";
import { destinations } from "@/components/shared/navigation";
import { TaskRow } from "@/components/shared/task-row";
import { ActionMore } from "@/components/shared/action-more";
import { SampleTaskEditor, type SampleTask } from "./task-example";
import { requestPanelNavigation } from "@/components/shared/use-panel-draft";
import { LibraryExample } from "./library-example";
import { MenuExample } from "./menu-example";
import { DraftExample } from "./draft-example";
import { AuthenticatedShell } from "@/components/shared/authenticated-shell";
import { HeaderExamples } from "./header-examples";
import { PageHeader } from "@/components/shared/page-header";
import {
  Badge,
  DirectoryToolbar,
  ExpandableGroup,
  ProgressIndicator,
  SearchField,
  SegmentedControl,
  SelectableRow,
  Tabs,
} from "@/components/shared/visual";
import {
  WorkspaceFrame,
  WorkingPanel,
} from "@/components/shared/workspace-frame";
import { useToast } from "@/components/shared/toast-provider";
import { RecordModal } from "@/features/library/record-modal";
import {
  readableDate,
  RecordCategoryBadge,
  RecordStatusBadge,
} from "@/features/library/record-detail";
import { recordCategories } from "@/schemas/record";
import { StatisticCard } from "@/features/dashboard/statistic-card";
import {
  colorThemes,
  displayDensities,
} from "@/features/appearance/preferences";
import {
  setAppearancePreferences,
  useAppearancePreferences,
} from "@/features/appearance/use-appearance";
import type { Confirmation } from "@/components/shared/confirmation";
const samples = [
  {
    id: "publication",
    title: "Sample published article",
    category: "publication",
    status: "active",
    date: "2026-10-21",
  },
  {
    id: "service",
    title: "Sample committee service",
    category: "service",
    status: "active",
    date: "2026-10-28",
  },
  {
    id: "archived",
    title: "Sample archived research",
    category: "research",
    status: "archived",
    date: "2026-11-03",
  },
] as const;
function Section({
  id,
  title,
  description,
  actions,
  children,
}: {
  id: string;
  title: string;
  description?: string;
  actions?: ReactNode;
  children: ReactNode;
}) {
  return (
    <section
      id={id}
      className="surface-card showcase-section"
      aria-labelledby={`${id}-heading`}
    >
      <header className="showcase-section-heading">
        <div>
          <h2 id={`${id}-heading`}>{title}</h2>
          {description && <p className="muted-text text-sm">{description}</p>}
        </div>
        {actions}
      </header>
      {children}
    </section>
  );
}
const desktopQuery = "(min-width: 1280px)";
const subscribeDesktop = (notify: () => void) => {
  const query = window.matchMedia(desktopQuery);
  query.addEventListener("change", notify);
  return () => query.removeEventListener("change", notify);
};
const desktopSnapshot = () => window.matchMedia(desktopQuery).matches;
export function DesignSystem() {
  const id = useId();
  const [previewDestination, setPreviewDestination] = useState("/dashboard");
  const toast = useToast(),
    preferences = useAppearancePreferences();
  const [path, setPath] = useState("/dashboard"),
    [workspace, setWorkspace] = useState("Sample Tenure");
  const [clicks, setClicks] = useState(0),
    [pending, setPending] = useState(false),
    [feedback, setFeedback] = useState("");
  const [name, setName] = useState(""),
    [priority, setPriority] = useState("normal"),
    [checked, setChecked] = useState(false),
    [enabled, setEnabled] = useState(true),
    [pathType, setPathType] = useState("tenure"),
    [date, setDate] = useState(""),
    [formError, setFormError] = useState("");
  const [tab, setTab] = useState("Overview"),
    [visibility, setVisibility] = useState("All"),
    [search, setSearch] = useState(""),
    [category, setCategory] = useState("all"),
    [percent, setPercent] = useState(60),
    [selected, setSelected] = useState("publication"),
    [panelChoice, setPanelChoice] = useState<boolean | null>(null);
  const desktop = useSyncExternalStore(
    subscribeDesktop,
    desktopSnapshot,
    () => false,
  );
  const panel = panelChoice ?? desktop;
  const [view, setView] = useState("List");
  const [sampleDataState, setSampleDataState] = useState<
    "ready" | "loading" | "unavailable"
  >("ready");
  const [example, setExample] = useState("requirement");
  const [reviewChecks, setReviewChecks] = useState([true, false]);
  const [editingTask, setEditingTask] = useState<number | null>(null);
  const [returningSampleTask, setReturningSampleTask] = useState(false);
  const [taskEdits, setTaskEdits] = useState<
    Partial<Record<number, SampleTask>>
  >({});
  const localTasks: SampleTask[] = [
    "Draft manuscript for Article 1",
    "Submit Article 1 to journal",
    "Publish Article 1",
  ].map((title, index) => ({
    title,
    description: "Local sample notes; never saved to Firebase.",
    date: ["2026-09-15", "2026-10-30", "2026-12-15"][index],
    priority: index === 0 ? "high" : index === 1 ? "normal" : "low",
    status: index === 2 ? "not_started" : "in_progress",
    ...taskEdits[index],
    complete: index === 0 ? checked : reviewChecks[index - 1],
  }));
  function toggleSampleTask(index: number, complete: boolean) {
    if (index === 0) setChecked(complete);
    else
      setReviewChecks((old) =>
        old.map((value, i) => (i === index - 1 ? complete : value)),
      );
  }
  function openSampleTask(index: number) {
    const proceed = () => {
      sampleTaskReturn.current = index;
      setReturningSampleTask(true);
      setEditingTask(index);
    };
    if (requestPanelNavigation(proceed)) proceed();
  }

  const [completedOpen, setCompletedOpen] = useState(false);
  const sampleTaskReturn = useRef<number | null>(null);
  useEffect(() => {
    if (editingTask !== null || sampleTaskReturn.current === null) return;
    const target = sampleTaskReturn.current;
    if ((target === 0 ? checked : reviewChecks[target - 1]) && !completedOpen) {
      setCompletedOpen(true);
      return;
    }
    document
      .getElementById(`sample-task-${target}`)
      ?.querySelector<HTMLButtonElement>(".shared-task-title")
      ?.focus({ preventScroll: true });
    sampleTaskReturn.current = null;
  }, [editingTask, completedOpen, checked, reviewChecks]);
  const completed = Number(checked) + reviewChecks.filter(Boolean).length;
  const completion = Math.round((completed / 3) * 100);
  const [modal, setModal] = useState(false),
    [notes, setNotes] = useState(""),
    [savedNotes, setSavedNotes] = useState(""),
    [confirmation, setConfirmation] = useState<Confirmation>();
  const modalTrigger = useRef<HTMLElement | null>(null);
  const panelTrigger = useRef<HTMLButtonElement | null>(null);
  const restorePanelFocus = useRef(false);
  const panelOrigin = useRef<HTMLElement | null>(null);
  const selectedItem = samples.find((item) => item.id === selected)!;
  const filtered = samples.filter(
    (item) =>
      (visibility === "All" || item.status === visibility.toLowerCase()) &&
      (category === "all" || item.category === category) &&
      item.title.toLowerCase().includes(search.toLowerCase()),
  );
  function report(message: string) {
    setFeedback(message);
    toast.info(message);
  }
  function closeModal() {
    if (notes === savedNotes) {
      setModal(false);
      return;
    }
    setConfirmation({
      kind: "unsaved",
      title: "Discard sample changes?",
      description: "Only these local demonstration notes will be discarded.",
      cancelLabel: "Keep Editing",
      confirmLabel: "Discard Changes",
      onCancel: () => setConfirmation(undefined),
      onConfirm: () => {
        setNotes(savedNotes);
        setConfirmation(undefined);
        setModal(false);
      },
    });
  }
  function openPanel(itemId = selected, kind = "record") {
    const proceed = () => {
      restorePanelFocus.current = false;
      sampleTaskReturn.current = null;
      setReturningSampleTask(false);
      setEditingTask(null);
      panelOrigin.current = document.activeElement as HTMLElement;
      setExample(kind);
      setSelected(itemId);
      setPanelChoice(true);
    };
    if (requestPanelNavigation(proceed)) proceed();
  }
  function closePanel() {
    const proceed = () => {
      restorePanelFocus.current = true;
      setEditingTask(null);
      setPanelChoice(false);
    };
    if (requestPanelNavigation(proceed)) proceed();
  }
  const workingPanel = panel ? (
    editingTask !== null ? (
      <SampleTaskEditor
        key={editingTask}
        initial={localTasks[editingTask]}
        onClose={() => setEditingTask(null)}
        onDismiss={() => {
          restorePanelFocus.current = true;
          setEditingTask(null);
          setPanelChoice(false);
        }}
        onSave={(value) => {
          setTaskEdits((old) => ({ ...old, [editingTask]: value }));
          toggleSampleTask(editingTask, value.complete);
          setEditingTask(null);
        }}
      />
    ) : (
      <WorkingPanel
        key={selected}
        title={
          example === "requirement"
            ? "Publish three peer-reviewed articles"
            : selectedItem.title
        }
        eyebrow={
          example === "requirement"
            ? "REQUIREMENT · LOCAL SAMPLE"
            : "SAMPLE RECORD"
        }
        autoFocus={panelChoice === true && !returningSampleTask}
        onClose={closePanel}
        onAfterClose={() => {
          if (restorePanelFocus.current) {
            if (panelOrigin.current?.isConnected) panelOrigin.current.focus();
            else panelTrigger.current?.focus();
          }
        }}
        footer={
          <>
            <button className="button button-secondary" onClick={closePanel}>
              Close sample panel
            </button>
            <button
              className="button"
              onClick={() => {
                modalTrigger.current = document.activeElement as HTMLElement;
                setModal(true);
              }}
            >
              Inspect sample notes
            </button>
          </>
        }
      >
        <div className="showcase-stack">
          <div className="showcase-inline">
            {example === "requirement" ? (
              <>
                <Badge tone="info">In Progress</Badge>
                <Badge>Research &amp; Creative Activity</Badge>
                <Badge tone="danger">High Priority</Badge>
              </>
            ) : (
              <>
                <RecordCategoryBadge category={selectedItem.category} />
                <RecordStatusBadge status={selectedItem.status} />
              </>
            )}
          </div>
          <section>
            <h3>
              {example === "requirement" ? "Description" : "Academic context"}
            </h3>
            <p className="muted-text">
              {example === "requirement"
                ? "Publish three peer-reviewed journal articles during the review period. Demonstrate sustained, high-quality scholarly work in your discipline. This is a local sample, not an institutional requirement."
                : selectedItem.category === "publication"
                  ? "A local example of a peer-reviewed contribution, organized for academic review and evidence collection."
                  : selectedItem.category === "service"
                    ? "A local example of committee service and academic leadership, retained alongside related contributions."
                    : "An archived sample contribution, preserved for historical review rather than removed from the library."}
            </p>
          </section>
          <section>
            <h3>Sample task progress</h3>
            <ProgressIndicator
              value={completion}
              label="Panel sample progress"
              tone="success"
            />
            <p className="muted-text text-sm">
              {completed} of 3 local checklist tasks complete. This does not
              imply academic fulfillment.
            </p>
          </section>
          <section>
            <h3>Tasks (3)</h3>
            {(() => {
              const row = (task: SampleTask, index: number) => (
                <TaskRow
                  key={index}
                  id={`sample-task-${index}`}
                  title={task.title}
                  metadata={task.date ? readableDate(task.date) : undefined}
                  complete={task.complete}
                  onToggle={() => toggleSampleTask(index, !task.complete)}
                  onOpen={() => openSampleTask(index)}
                  priority={
                    <Badge
                      tone={task.priority === "high" ? "danger" : "neutral"}
                    >
                      <span
                        className={
                          task.priority === "low" ? "muted-text" : undefined
                        }
                      >
                        {task.priority === "high"
                          ? "High"
                          : task.priority === "low"
                            ? "Low"
                            : "Normal"}{" "}
                        priority
                      </span>
                    </Badge>
                  }
                  status={
                    <Badge
                      tone={
                        task.complete
                          ? "success"
                          : task.status === "in_progress"
                            ? "info"
                            : "neutral"
                      }
                    >
                      {task.complete
                        ? "Complete"
                        : task.status === "in_progress"
                          ? "In progress"
                          : "Not started"}
                    </Badge>
                  }
                  actions={
                    <ActionMore title={task.title}>
                      <button
                        className="button button-secondary"
                        onClick={() => openSampleTask(index)}
                      >
                        Edit sample task
                      </button>
                    </ActionMore>
                  }
                />
              );
              return (
                <>
                  <div className="showcase-task-list">
                    {localTasks.map(
                      (task, index) => !task.complete && row(task, index),
                    )}
                  </div>
                  <details
                    className="showcase-completed"
                    open={completedOpen}
                    onToggle={(event) =>
                      setCompletedOpen(event.currentTarget.open)
                    }
                  >
                    <summary>
                      Completed tasks (
                      {localTasks.filter((task) => task.complete).length})
                    </summary>
                    <div className="showcase-task-list">
                      {localTasks.map(
                        (task, index) => task.complete && row(task, index),
                      )}
                    </div>
                  </details>
                </>
              );
            })()}
          </section>
          <section>
            <h3>Linked academic records</h3>
            <p className="muted-text text-sm">
              Selection changes only this local preview; no relationship is
              saved.
            </p>
            {samples.map((item) => (
              <SelectableRow
                key={item.id}
                title={item.title}
                selected={selected === item.id}
                onSelect={() => openPanel(item.id)}
                icon={<BookOpen size={20} />}
              >
                <RecordCategoryBadge category={item.category} />
                <RecordStatusBadge status={item.status} />
              </SelectableRow>
            ))}
          </section>
          <section>
            <h3>Additional information</h3>
            <dl className="showcase-panel-metadata">
              <div>
                <dt>Accomplishment date</dt>
                <dd>{readableDate(selectedItem.date)}</dd>
              </div>
              <div>
                <dt>Academic path</dt>
                <dd>{pathType === "tenure" ? "Tenure" : "PhD Defense"}</dd>
              </div>
              <div>
                <dt>Priority</dt>
                <dd>{priority}</dd>
              </div>
              <div>
                <dt>Owner</dt>
                <dd>Local demonstration only</dd>
              </div>
            </dl>
          </section>
          <section>
            <h3>Review notes</h3>
            <p className="muted-text">
              Compare the contribution with the intended academic objective,
              identify evidence still needed, and retain a clear description of
              its context. All examples in this panel are local demonstration
              content, not institutional requirements or real records.
            </p>
          </section>
        </div>
      </WorkingPanel>
    )
  ) : undefined;
  return (
    <AuthenticatedShell
      demonstration={{
        pathname: path,
        onNavigate: (href) => {
          setPath(href);
          report(`Sample navigation: ${href}. You are still in the UI kit.`);
        },
        workspaceControl: (
          <div className="showcase-workspace academic-workspace-switcher">
            <button
              className="button academic-workspace-trigger"
              title={workspace}
              onClick={() => {
                const next =
                  workspace === "Sample Tenure"
                    ? "Sample PhD Defense"
                    : "Sample Tenure";
                setWorkspace(next);
                report(`Selected ${next}`);
              }}
            >
              <GraduationCap size={20} aria-hidden="true" />
              <span className="workspace-label">{workspace}</span>
            </button>
          </div>
        ),
        onSignOut: () =>
          report("Sample sign out only. Your real session is unchanged."),
      }}
    >
      <div className="showcase-frame">
        <WorkspaceFrame panel={workingPanel} resizable>
          <div className="showcase">
            <PageHeader
              appearance="plain"
              title="V2 UI Kit & Design System"
              description="Shared components, patterns, and layouts for DossierHub."
            >
              <div className="showcase-inline">
                <Badge tone="info">Interactive playground</Badge>
                <button
                  ref={panelTrigger}
                  className="button button-secondary"
                  onClick={() =>
                    panel ? closePanel() : openPanel(selected, example)
                  }
                >
                  {panel ? "Hide working panel" : "Open selected working panel"}
                </button>
              </div>
            </PageHeader>
            <p className="showcase-notice">
              Local samples only. No Firebase data or real account actions.
              Theme and density use your existing browser preferences.{" "}
            </p>
            <Section
              id="kit-headers"
              title="Page Headers & Module Toolbars"
              description="Shared identity, optional navigation and compact contextual utilities. Examples are local and follow the current density."
            >
              <HeaderExamples />
            </Section>
            <Section
              id="kit-context"
              title="Contextual working layout"
              description="Select an example to inspect it in the adjacent working panel. All content is local."
            >
              <SelectableRow
                title="Publish three peer-reviewed articles"
                description="Research & Creative Activity · 3 tasks · 3 sample records"
                selected={panel && example === "requirement"}
                onSelect={() => openPanel(selected, "requirement")}
                icon={<ListChecks size={20} />}
              >
                <Badge tone="info">In Progress</Badge>
              </SelectableRow>
              <SelectableRow
                title="Sample academic record example"
                description={selectedItem.title}
                selected={panel && example === "record"}
                onSelect={() => openPanel()}
                icon={<BookOpen size={20} />}
              >
                <RecordStatusBadge status={selectedItem.status} />
              </SelectableRow>
            </Section>
            <Section
              id="kit-sidebar"
              title="Navigation & Sidebar"
              description="The shared rows below show expanded and collapsed presentation. Hover or Tab to inspect interactive states. Use the surrounding shell for real drawer, collapse, Profile and Settings demonstrations."
            >
              <div className="sidebar-preview-grid">
                {[false, true].map((compact) => (
                  <div
                    key={String(compact)}
                    className="sidebar-preview"
                    data-collapsed={compact}
                    role="group"
                    aria-label={
                      compact
                        ? "Collapsed sidebar preview"
                        : "Expanded sidebar preview"
                    }
                  >
                    <div className="workspace-brand">
                      <GraduationCap size={24} aria-hidden="true" />
                      <span className="workspace-label">DossierHub</span>
                    </div>
                    <div className="workspace-navigation-items">
                      {destinations.map((item) => (
                        <SidebarItem
                          key={item.id}
                          {...item}
                          demonstration
                          active={previewDestination === item.href}
                          onClick={(event) => {
                            event.preventDefault();
                            setPreviewDestination(item.href);
                          }}
                        />
                      ))}
                    </div>
                    <div className="workspace-account">
                      {[
                        { label: "Profile", icon: UserRound },
                        { label: "Settings", icon: Settings },
                      ].map(({ label, icon: Icon }) => (
                        <button
                          key={label}
                          type="button"
                          className="workspace-nav-item"
                          title={label}
                          onClick={() => setPreviewDestination(label)}
                        >
                          <Icon size={20} aria-hidden="true" />
                          <span className="workspace-label">{label}</span>
                        </button>
                      ))}
                    </div>
                  </div>
                ))}
              </div>
              <p role="status" className="muted-text text-sm">
                Local preview selection: {previewDestination}. No navigation or
                account changes.
              </p>
            </Section>
            <details className="showcase-guide">
              <summary>Playground controls & component index</summary>{" "}
              <nav className="showcase-index" aria-label="UI kit sections">
                {[
                  "Sidebar",
                  "Headers",
                  "Foundations",
                  "Buttons",
                  "Forms",
                  "Navigation",
                  "Indicators",
                  "Statistics",
                  "Lists",
                  "Modals",
                  "Layouts",
                  "Menus",
                ].map((label) => (
                  <a key={label} href={`#kit-${label.toLowerCase()}`}>
                    {label}
                  </a>
                ))}
              </nav>
              <div className="showcase-preferences">
                <div className="form-field">
                  <label htmlFor={`${id}-theme`}>Color theme</label>
                  <select
                    id={`${id}-theme`}
                    value={preferences.theme}
                    onChange={(event) =>
                      setAppearancePreferences({
                        theme: event.target.value as typeof preferences.theme,
                      })
                    }
                  >
                    {colorThemes.map((value) => (
                      <option key={value}>{value}</option>
                    ))}
                  </select>
                </div>
                <div className="form-field">
                  <label htmlFor={`${id}-density`}>Display density</label>
                  <select
                    id={`${id}-density`}
                    value={preferences.density}
                    onChange={(event) =>
                      setAppearancePreferences({
                        density: event.target
                          .value as typeof preferences.density,
                      })
                    }
                  >
                    {displayDensities.map((value) => (
                      <option key={value}>{value}</option>
                    ))}
                  </select>
                </div>
                <span className="muted-text text-sm">
                  Changes also apply to the application on this browser.
                </span>
              </div>
            </details>
            <Section
              id="kit-foundations"
              title="Foundations"
              description="Existing tokens, serif headings, interface typography, Lucide icons and density-aware spacing."
            >
              <div className="showcase-foundations">
                <div className="showcase-stack">
                  <p className="ui-eyebrow">TYPOGRAPHY</p>
                  <p className="showcase-type-title">Academic workspace</p>
                  <h3>Section heading</h3>
                  <p>Clear, readable academic information.</p>
                  <small className="muted-text">
                    Supporting text and metadata remain readable.
                  </small>
                  <div
                    className="showcase-inline"
                    aria-label="Sample Lucide icons"
                  >
                    <BookOpen aria-label="Record" />
                    <GraduationCap aria-label="Academic workspace" />
                    <ListChecks aria-label="Tasks" />
                    <Search aria-label="Search" />
                    <CheckCircle2 aria-label="Complete" />
                  </div>
                </div>
                <div className="showcase-swatches">
                  {[
                    "primary",
                    "navigation-active",
                    "background",
                    "surface",
                    "foreground",
                    "muted",
                    "border",
                    "success",
                    "warning",
                    "danger",
                  ].map((token) => (
                    <div key={token}>
                      <span style={{ background: `var(--${token})` }} />
                      <code>--{token}</code>
                    </div>
                  ))}
                </div>
                <div className="showcase-stack">
                  <h3>Spacing & surfaces</h3>
                  {["tight", "inline", "grid", "stack", "section"].map(
                    (token) => (
                      <div className="showcase-spacing" key={token}>
                        <code>--space-{token}</code>
                        <span style={{ width: `var(--space-${token})` }} />
                      </div>
                    ),
                  )}
                  <p className="muted-text text-sm">
                    Shared radius, quiet borders, subtle shadow. Compact changes
                    spacing, not touch targets.
                  </p>
                </div>
              </div>
            </Section>
            <Section
              id="kit-statistics"
              title="Statistic cards"
              description="Shared icon, value and progress hierarchy. Counts come from the local samples."
              actions={
                <div className="form-field">
                  <label htmlFor={`${id}-data-state`}>Sample data state</label>
                  <select
                    id={`${id}-data-state`}
                    value={sampleDataState}
                    onChange={(event) =>
                      setSampleDataState(
                        event.target.value as typeof sampleDataState,
                      )
                    }
                  >
                    <option value="ready">Ready</option>
                    <option value="loading">Loading</option>
                    <option value="unavailable">Unavailable</option>
                  </select>
                </div>
              }
            >
              <div className="dashboard-statistic-grid">
                <StatisticCard
                  data={{
                    dataState: sampleDataState,
                    id: "sample-task-complete",
                    title: "Sample tasks complete",
                    icon: ListChecks,
                    value: completed,
                    supportingText: "of 3 local checklist tasks",
                    completionPercentage: completion,
                    progressLabel: "Sample checklist completion",
                    progressPresentation: "circular",
                    unavailableReason: "Sample unavailable",
                  }}
                />
                <StatisticCard
                  data={{
                    dataState: sampleDataState,
                    id: "sample-record-total",
                    title: "Sample records",
                    icon: BookOpen,
                    value: samples.length,
                    statusBreakdown: [
                      {
                        label: "Active",
                        count: samples.filter(
                          (item) => item.status === "active",
                        ).length,
                      },
                      {
                        label: "Archived",
                        count: samples.filter(
                          (item) => item.status === "archived",
                        ).length,
                      },
                    ],
                    unavailableReason: "Sample unavailable",
                  }}
                />
                <StatisticCard
                  data={{
                    dataState: sampleDataState,
                    id: "sample-task-total",
                    title: "Sample tasks",
                    icon: ListChecks,
                    value: 3,
                    completionPercentage: completion,
                    progressLabel: "Tasks complete",
                    unavailableReason: "Sample unavailable",
                  }}
                />
                <StatisticCard
                  data={{
                    dataState: sampleDataState,
                    id: "sample-active-total",
                    title: "Active sample records",
                    icon: CheckCircle2,
                    value: samples.filter((item) => item.status === "active")
                      .length,
                    supportingText: "Ready for local inspection",
                    unavailableReason: "Sample unavailable",
                  }}
                />
              </div>
            </Section>
            <div className="showcase-grid">
              <Section
                id="kit-buttons"
                title="Buttons"
                description="Native actions using the application's shared button styles."
              >
                <div className="showcase-inline">
                  <button
                    className="button"
                    onClick={() => {
                      setClicks(clicks + 1);
                      report(`Sample primary action ${clicks + 1}`);
                    }}
                  >
                    <Plus size={18} aria-hidden="true" />
                    Primary action
                  </button>
                  <button
                    className="button button-secondary"
                    onClick={() => report("Sample secondary action")}
                  >
                    Secondary
                  </button>
                  <button
                    className="button button-text"
                    onClick={() => report("Sample text action")}
                  >
                    Text action
                  </button>
                  <button
                    className="button button-danger"
                    onClick={() => {
                      modalTrigger.current =
                        document.activeElement as HTMLElement;
                      setModal(true);
                      setConfirmation({
                        title: "Remove sample item?",
                        description:
                          "This demonstration cannot delete real data.",
                        confirmLabel: "Remove Sample",
                        cancelLabel: "Cancel",
                        onCancel: () => {
                          setConfirmation(undefined);
                          setModal(false);
                        },
                        onConfirm: () => {
                          report("Sample removal confirmed. No data changed.");
                          setConfirmation(undefined);
                          setModal(false);
                        },
                      });
                    }}
                  >
                    Destructive
                  </button>
                  <button className="button" disabled>
                    Disabled
                  </button>
                  <button
                    className="workspace-icon-button"
                    aria-label="Add sample item"
                    title="Add sample item"
                    onClick={() => report("Sample icon action")}
                  >
                    <Plus size={20} aria-hidden="true" />
                  </button>
                </div>
                <div className="showcase-inline">
                  <button
                    className="button"
                    disabled={pending}
                    aria-busy={pending}
                    onClick={() => setPending(true)}
                  >
                    {pending
                      ? "Sample operation pending…"
                      : "Simulate pending action"}
                  </button>
                  {pending && (
                    <button
                      className="button button-secondary"
                      onClick={() => {
                        setPending(false);
                        report("Sample operation finished");
                      }}
                    >
                      Finish sample operation
                    </button>
                  )}
                </div>
                <p role="status" className="muted-text text-sm">
                  {feedback || "Click an action to see local feedback."}
                </p>
              </Section>
              <Section
                id="kit-forms"
                title="Inputs & controls"
                description="Labeled native fields, validation, selection and toggles."
              >
                <form
                  className="showcase-stack"
                  onSubmit={(event) => {
                    event.preventDefault();
                    if (!name.trim()) {
                      setFormError("Enter a sample title.");
                      return;
                    }
                    setFormError("");
                    report(`Sample form submitted: ${name.trim()}`);
                  }}
                  noValidate
                >
                  <label className="form-field">
                    <span>Sample title</span>
                    <input
                      value={name}
                      maxLength={100}
                      onChange={(event) => setName(event.target.value)}
                      aria-invalid={!!formError}
                      aria-describedby={
                        formError ? "sample-title-error" : undefined
                      }
                    />
                  </label>
                  {formError && (
                    <p
                      id="sample-title-error"
                      role="alert"
                      className="auth-error"
                    >
                      {formError}
                    </p>
                  )}
                  <div className="showcase-fields">
                    <div className="form-field">
                      <label htmlFor={`${id}-priority`}>Sample priority</label>
                      <select
                        id={`${id}-priority`}
                        value={priority}
                        onChange={(event) => setPriority(event.target.value)}
                      >
                        <option value="normal">Normal</option>
                        <option value="high">High</option>
                        <option value="low">Low</option>
                      </select>
                    </div>
                    <label className="form-field">
                      <span>Sample target date</span>
                      <input
                        type="date"
                        value={date}
                        onChange={(event) => setDate(event.target.value)}
                      />
                    </label>
                  </div>
                  <label className="ui-choice">
                    <input
                      type="checkbox"
                      checked={checked}
                      onChange={(event) => setChecked(event.target.checked)}
                    />
                    Sample task complete
                  </label>
                  <label className="ui-choice">
                    <input
                      type="checkbox"
                      role="switch"
                      checked={enabled}
                      onChange={(event) => setEnabled(event.target.checked)}
                    />
                    Show supporting information
                  </label>
                  <fieldset>
                    <legend className="muted-text text-sm">
                      Sample academic path
                    </legend>
                    <div className="showcase-inline">
                      {["tenure", "defense"].map((value) => (
                        <label key={value} className="ui-choice">
                          <input
                            type="radio"
                            name="sample-path"
                            checked={pathType === value}
                            onChange={() => setPathType(value)}
                          />
                          {value === "tenure" ? "Tenure" : "PhD Defense"}
                        </label>
                      ))}
                    </div>
                  </fieldset>
                  {enabled && (
                    <p className="muted-text text-sm">
                      Selected: {priority} priority,{" "}
                      {pathType === "tenure" ? "Tenure" : "PhD Defense"}
                      {date ? `, ${date}` : ""}.
                    </p>
                  )}
                  <div className="showcase-inline">
                    <button className="button" type="submit">
                      Submit sample form
                    </button>
                  </div>
                </form>
              </Section>
            </div>
            <Section
              id="kit-navigation"
              title="Tabs & segmented controls"
              description="Arrow keys, Home/End, controlled selection and real view changes."
            >
              <Tabs
                label="Sample views"
                options={["Overview", "Components", "Layout"]}
                value={tab}
                onChange={setTab}
                panelId="sample-view"
              />
              <section
                id="sample-view"
                role="tabpanel"
                aria-label={`${tab} sample view`}
                tabIndex={0}
              >
                <h3>{tab}</h3>
                <p className="muted-text">
                  {tab === "Overview"
                    ? "A compact overview using actual shared components."
                    : tab === "Components"
                      ? "Try buttons, fields, badges and progress controls above and below."
                      : "The layout section demonstrates a contextual working panel with independent scrolling."}
                </p>
              </section>
              <SegmentedControl
                label="Sample record visibility"
                options={["All", "Active", "Archived"]}
                value={visibility}
                onChange={setVisibility}
              />
              <p className="muted-text text-sm">
                The directory below now shows {visibility.toLowerCase()} sample
                records.
              </p>
            </Section>
            <Section
              id="kit-indicators"
              title="Badges & progress"
              description="Actual record badges and explicit semantic states. Sample progress is independent of real academic fulfillment."
            >
              <div className="showcase-inline">
                <Badge>Not started</Badge>
                <Badge tone="info">In progress</Badge>
                <Badge tone="success">Complete</Badge>
                <Badge tone="warning">Attention</Badge>
                <Badge tone="danger">High priority</Badge>
                <RecordCategoryBadge category="publication" />
                <RecordCategoryBadge category="service" />
                <RecordStatusBadge status="active" />
                <RecordStatusBadge status="archived" />
              </div>
              <label className="form-field">
                <span>Sample progress percentage: {percent}%</span>
                <input
                  type="range"
                  min={0}
                  max={100}
                  value={percent}
                  onChange={(event) => setPercent(Number(event.target.value))}
                />
              </label>
              <div className="showcase-progress">
                <ProgressIndicator
                  value={percent}
                  label="Sample task progress"
                  tone="success"
                />
                <ProgressIndicator
                  value={percent}
                  label="Sample circular progress"
                  circular
                />
                <ProgressIndicator
                  value={null}
                  label="Unavailable sample progress"
                />
              </div>
            </Section>
            <Section
              id="kit-lists"
              title="Search toolbar & expandable directory"
              description="Search, visibility filters and selection use only the three local sample records."
            >
              <DirectoryToolbar
                label="Sample record directory"
                search={
                  <SearchField
                    label="Search sample records"
                    value={search}
                    onChange={setSearch}
                    placeholder="Search samples…"
                  />
                }
                filters={
                  <>
                    <div className="form-field">
                      <label htmlFor={`${id}-visibility`}>Status</label>
                      <select
                        id={`${id}-visibility`}
                        value={visibility}
                        onChange={(event) => setVisibility(event.target.value)}
                      >
                        {["All", "Active", "Archived"].map((value) => (
                          <option key={value}>{value}</option>
                        ))}
                      </select>
                    </div>
                    <div className="form-field">
                      <label htmlFor={`${id}-category`}>Category</label>
                      <select
                        id={`${id}-category`}
                        value={category}
                        onChange={(event) => setCategory(event.target.value)}
                      >
                        <option value="all">All categories</option>
                        {[...new Set(samples.map((item) => item.category))].map(
                          (value) => (
                            <option key={value} value={value}>
                              {recordCategories[value]}
                            </option>
                          ),
                        )}
                      </select>
                    </div>
                  </>
                }
                viewControl={
                  <SegmentedControl
                    label="Sample directory view"
                    options={["List", "Timeline"]}
                    icons={{
                      List: <List size={16} />,
                      Timeline: <CalendarDays size={16} />,
                    }}
                    value={view}
                    onChange={setView}
                  />
                }
              />
              <p className="muted-text text-sm" role="status">
                {filtered.length} matching local samples · {view} view
              </p>
              <ExpandableGroup
                title={
                  view === "Timeline"
                    ? "Sample accomplishment timeline"
                    : "Sample academic records"
                }
                description={`${filtered.length} matching local samples`}
              >
                {filtered.length ? (
                  filtered.map((item) => (
                    <SelectableRow
                      key={item.id}
                      title={item.title}
                      description={
                        view === "Timeline"
                          ? readableDate(item.date)
                          : "Local sample · Academic Record"
                      }
                      icon={<BookOpen size={20} />}
                      selected={selected === item.id}
                      onSelect={() => {
                        openPanel(item.id);
                        report(`Selected ${item.title}`);
                      }}
                    >
                      <RecordCategoryBadge category={item.category} />
                      <RecordStatusBadge status={item.status} />
                    </SelectableRow>
                  ))
                ) : (
                  <div className="showcase-empty">
                    <Search size={28} aria-hidden="true" />
                    <h3>No matching sample records</h3>
                    <p className="muted-text">
                      Clear the search or change visibility to see the samples.
                    </p>
                  </div>
                )}
              </ExpandableGroup>
            </Section>
            <Section
              id="kit-editing"
              title="Shared working-panel editing"
              description="Local drafts, staged relationships, validation and guarded save/cancel use the actual shared lifecycle."
            >
              <DraftExample />
            </Section>
            <Section
              id="kit-modals"
              title="Shared modal & confirmations"
              description="RecordModal supplies native isolation, one body scroller, focus handling and a stable footer."
            >
              <div className="showcase-inline">
                {" "}
                <button
                  className="button"
                  onClick={() => {
                    modalTrigger.current =
                      document.activeElement as HTMLElement;
                    setModal(true);
                  }}
                >
                  Open sample modal
                </button>
              </div>
              <p className="muted-text text-sm">
                Edit local notes to exercise guarded dismissal. The modal never
                requests a real record.
              </p>
            </Section>
            <Section
              id="kit-layouts"
              title="Contextual layout"
              description="The page itself demonstrates sidebar + workspace + working panel."
            >
              <p className="muted-text text-sm">
                Select a sample row to inspect its context. The main workspace
                and panel scroll independently. Close and reopen the panel from
                the page header; narrow screens show one working view at a time.
                Actual Requirements & Tasks remains unchanged.
              </p>
            </Section>
          </div>
        </WorkspaceFrame>
      </div>
      <LibraryExample />
      <MenuExample />
      {modal && (
        <RecordModal
          titleId="sample-modal-title"
          eyebrow="LOCAL SAMPLE"
          className="showcase-modal"
          onRequestClose={closeModal}
          onAfterClose={() => modalTrigger.current?.focus()}
          message=""
          confirmation={confirmation}
          footer={
            <>
              <button className="button button-secondary" onClick={closeModal}>
                Close sample modal
              </button>
              <button
                className="button"
                onClick={() => {
                  setSavedNotes(notes);
                  report("Sample notes saved in local component state only");
                  setModal(false);
                }}
              >
                Save sample notes
              </button>
            </>
          }
        >
          <h2 id="sample-modal-title" className="record-title" tabIndex={-1}>
            Sample academic record
          </h2>
          <div className="showcase-stack">
            <div className="showcase-inline">
              <RecordCategoryBadge category="publication" />
              <RecordStatusBadge status="active" />
            </div>
            <label className="form-field">
              <span>Sample notes</span>
              <textarea
                rows={4}
                maxLength={500}
                value={notes}
                onChange={(event) => setNotes(event.target.value)}
              />
            </label>
            <p className="muted-text">
              Unsaved sample notes trigger a discard confirmation on Close,
              Escape or backdrop dismissal.
            </p>
          </div>
        </RecordModal>
      )}
    </AuthenticatedShell>
  );
}
