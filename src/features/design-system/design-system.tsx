"use client";
import { useId, useRef, useState, type ReactNode } from "react";
import {
  BookOpen,
  CheckCircle2,
  GraduationCap,
  ListChecks,
  Plus,
  Search,
  Target,
} from "lucide-react";
import { AuthenticatedShell } from "@/components/shared/authenticated-shell";
import { PageHeader } from "@/components/shared/page-header";
import {
  Badge,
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
  RecordCategoryBadge,
  RecordStatusBadge,
} from "@/features/library/record-detail";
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
  },
  {
    id: "service",
    title: "Sample committee service",
    category: "service",
    status: "active",
  },
  {
    id: "archived",
    title: "Sample archived research",
    category: "research",
    status: "archived",
  },
] as const;
function Section({
  id,
  title,
  description,
  children,
}: {
  id: string;
  title: string;
  description?: string;
  children: ReactNode;
}) {
  return (
    <section
      id={id}
      className="surface-card showcase-section"
      aria-labelledby={`${id}-heading`}
    >
      <header>
        <h2 id={`${id}-heading`}>{title}</h2>
        {description && <p className="muted-text text-sm">{description}</p>}
      </header>
      {children}
    </section>
  );
}
export function DesignSystem() {
  const id = useId();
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
    [percent, setPercent] = useState(60),
    [selected, setSelected] = useState("publication"),
    [panel, setPanel] = useState(false);
  const [modal, setModal] = useState(false),
    [notes, setNotes] = useState(""),
    [savedNotes, setSavedNotes] = useState(""),
    [confirmation, setConfirmation] = useState<Confirmation>();
  const modalTrigger = useRef<HTMLElement | null>(null);
  const panelTrigger = useRef<HTMLButtonElement | null>(null);
  const selectedItem = samples.find((item) => item.id === selected)!;
  const filtered = samples.filter(
    (item) =>
      (visibility === "All" || item.status === visibility.toLowerCase()) &&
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
      <div className="showcase">
        <PageHeader
          title="V2 UI Kit & Design System"
          description="Shared components, patterns, and layouts for DossierHub."
        >
          <Badge tone="info">Interactive playground</Badge>
        </PageHeader>
        <p className="showcase-notice">
          Development / Preview only. All names, counts and actions below are
          local samples. No Firebase data is loaded or changed. Sidebar
          destinations and sign out are simulations; appearance preferences use
          your existing browser settings.
        </p>
        <nav className="showcase-index" aria-label="UI kit sections">
          {[
            "Foundations",
            "Buttons",
            "Forms",
            "Navigation",
            "Indicators",
            "Statistics",
            "Lists",
            "Modals",
            "Layouts",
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
                  density: event.target.value as typeof preferences.density,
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
              <div className="showcase-inline" aria-label="Sample Lucide icons">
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
              {["tight", "inline", "grid", "stack", "section"].map((token) => (
                <div className="showcase-spacing" key={token}>
                  <code>--space-{token}</code>
                  <span style={{ width: `var(--space-${token})` }} />
                </div>
              ))}
              <p className="muted-text text-sm">
                Shared radius, quiet borders, subtle shadow. Compact changes
                spacing, not touch targets.
              </p>
            </div>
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
                  modalTrigger.current = document.activeElement as HTMLElement;
                  setModal(true);
                  setConfirmation({
                    title: "Remove sample item?",
                    description: "This demonstration cannot delete real data.",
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
                <p id="sample-title-error" role="alert" className="auth-error">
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
              <button className="button" type="submit">
                Submit sample form
              </button>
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
          id="kit-statistics"
          title="Statistic cards"
          description="The existing StatisticCard component, including honest loading and unavailable states."
        >
          <div className="dashboard-statistic-grid">
            <StatisticCard
              data={{
                id: "sample-record-total",
                title: "Sample records",
                icon: BookOpen,
                value: samples.length,
                unavailableReason: "Sample unavailable",
              }}
            />
            <StatisticCard
              data={{
                id: "sample-task-complete",
                title: "Sample task completion",
                icon: ListChecks,
                value: checked ? 1 : 0,
                completionPercentage: checked ? 100 : 0,
                progressLabel: "Sample task",
                unavailableReason: "Sample unavailable",
              }}
            />
            <StatisticCard
              data={{
                id: "sample-loading",
                title: "Loading example",
                icon: Target,
                dataState: "loading",
                unavailableReason: "Not loaded",
              }}
            />
            <StatisticCard
              data={{
                id: "sample-unavailable",
                title: "Unavailable example",
                icon: Target,
                dataState: "unavailable",
                unavailableReason: "No sample source connected.",
              }}
            />
          </div>
        </Section>
        <Section
          id="kit-lists"
          title="Search toolbar & expandable directory"
          description="Search, visibility filters and selection use only the three local sample records."
        >
          <form
            className="ui-toolbar"
            onSubmit={(event) => {
              event.preventDefault();
              report(`${filtered.length} local sample results`);
            }}
          >
            <SearchField
              label="Search sample records"
              value={search}
              onChange={setSearch}
              placeholder="Search samples…"
            />
            <div className="form-field">
              <label htmlFor={`${id}-visibility`}>Sample status filter</label>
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
            <button className="button button-secondary" type="submit">
              Search samples
            </button>
            <button
              className="button button-text"
              type="button"
              onClick={() => {
                setSearch("");
                setVisibility("All");
              }}
            >
              Reset filters
            </button>
          </form>
          <ExpandableGroup
            title="Sample academic records"
            description={`${filtered.length} matching local samples`}
          >
            {filtered.length ? (
              filtered.map((item) => (
                <SelectableRow
                  key={item.id}
                  title={item.title}
                  description="Local sample · Academic Record"
                  icon={<BookOpen size={20} />}
                  selected={selected === item.id}
                  onSelect={() => {
                    setSelected(item.id);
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
          id="kit-modals"
          title="Shared modal & confirmations"
          description="RecordModal supplies native isolation, one body scroller, focus handling and a stable footer."
        >
          <button
            className="button"
            onClick={() => {
              modalTrigger.current = document.activeElement as HTMLElement;
              setModal(true);
            }}
          >
            Open sample modal
          </button>
          <p className="muted-text text-sm">
            Edit local notes to exercise guarded dismissal. The modal never
            requests a real record.
          </p>
        </Section>
        <Section
          id="kit-layouts"
          title="Contextual working layout"
          description="WorkspaceFrame and WorkingPanel are visual primitives. Requirements & Tasks has not been restructured in this stage."
        >
          <div className="showcase-working-layout">
            <WorkspaceFrame
              panel={
                panel ? (
                  <WorkingPanel
                    title={selectedItem.title}
                    eyebrow="LOCAL SAMPLE"
                    onClose={() => setPanel(false)}
                    onAfterClose={() => panelTrigger.current?.focus()}
                    footer={
                      <button
                        className="button button-secondary"
                        onClick={() => setPanel(false)}
                      >
                        Close sample panel
                      </button>
                    }
                  >
                    <div className="showcase-stack">
                      <div className="showcase-inline">
                        <RecordCategoryBadge category={selectedItem.category} />
                        <RecordStatusBadge status={selectedItem.status} />
                      </div>
                      <p>
                        A nonmodal context for the selected sample. Main content
                        remains available on wide screens.
                      </p>
                      <ProgressIndicator
                        value={percent}
                        label="Panel sample progress"
                        tone="success"
                      />
                      {Array.from({ length: 10 }, (_, index) => (
                        <section key={index}>
                          <h3>Sample section {index + 1}</h3>
                          <p className="muted-text">
                            This deliberately repeated sample content
                            demonstrates the single scrolling panel body. The
                            header and footer stay available.
                          </p>
                        </section>
                      ))}
                    </div>
                  </WorkingPanel>
                ) : undefined
              }
            >
              <div className="showcase-stack">
                <h3>Sample main workspace</h3>
                <p className="muted-text">
                  The panel starts beside this heading, not below its toolbar or
                  list. On narrow screens it becomes the working view; closing
                  returns here without losing state.
                </p>
                <button
                  ref={panelTrigger}
                  className="button"
                  onClick={() => setPanel(true)}
                >
                  Open selected working panel
                </button>
                <ExpandableGroup title="Local sample directory">
                  {samples.map((item) => (
                    <SelectableRow
                      key={item.id}
                      title={item.title}
                      selected={selected === item.id}
                      onSelect={() => setSelected(item.id)}
                      icon={<BookOpen size={20} />}
                    >
                      <RecordStatusBadge status={item.status} />
                    </SelectableRow>
                  ))}
                </ExpandableGroup>
              </div>
            </WorkspaceFrame>
          </div>
        </Section>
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
                <button
                  className="button button-secondary"
                  onClick={closeModal}
                >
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
      </div>
    </AuthenticatedShell>
  );
}
