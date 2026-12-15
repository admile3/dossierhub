"use client";
import { workspaceTypes } from "@/schemas/academic-workspace";
import Link from "next/link";
import { useState, useRef } from "react";
import { destinations } from "@/components/shared/navigation";
import { WorkspaceCreate } from "../workspaces/workspace-create";
import {
  useAcademicWorkspaces,
  workspaceRequest,
  workspaceMutation,
} from "../workspaces/workspace-context";
import { steps, type Progress } from "@/schemas/getting-started";
import { ArrowRight, Check } from "lucide-react";

const descriptions = {
  dashboard: "See upcoming dates, open tasks and recent work at a glance.",
  library: "Save a paper, class or service activity with its supporting files.",
  "academic-tracks":
    "Map a long-term goal into milestones and update your progress.",
  requirements: "List what your committee expects, then break it into tasks.",
  calendar: "Schedule a meeting or keep a review deadline in sight.",
  search: "Find a record, task or event by keyword.",
  "academic-workspaces":
    "Switch goals and reuse records without making extra copies.",
};
const paths = {
  phd_defense: {
    example:
      "Imagine you’re beginning your doctoral journey. As you complete coursework, present at conferences and publish research, document your accomplishments and supporting materials in your Record Library. Map out milestones from qualifying exams to your dissertation defense, track program requirements and manage upcoming deadlines so you always know where you stand and what comes next.",
    modules: {
      dashboard: "Check what’s due before your next committee meeting.",
      library: "Keep a conference presentation and its slides together.",
      "academic-tracks":
        "Plan milestones from proposal approval through your defense.",
      requirements:
        "Break dissertation submission into tasks like formatting the manuscript and collecting signatures.",
      calendar: "Add your proposal meeting and defense date.",
      search: "Find a presentation by its title or topic.",
      "academic-workspaces":
        "Reuse a publication later in your tenure workspace.",
    },
    action: "Plan my defense milestones",
    suggestion:
      "Start with your next committee meeting. What needs to happen before then?",
  },
  tenure: {
    example:
      "Imagine your tenure review is three years away. As you publish research, teach courses and serve on committees, document each accomplishment and its supporting evidence in your Record Library. Connect those records to your tenure requirements, track your progress and identify areas that need attention while there’s still time to address them.",
    modules: {
      dashboard: "See upcoming review dates and recent evidence.",
      library: "Document teaching, research and service with supporting files.",
      "academic-tracks":
        "Map out annual reviews and your final dossier deadline.",
      requirements:
        "Add a teaching portfolio requirement and a task to request peer feedback.",
      calendar: "Schedule a classroom observation or your annual review.",
      search: "Look up a course or publication when assembling your dossier.",
      "academic-workspaces":
        "Bring a publication from your doctoral work into tenure review.",
    },
    action: "Plan my tenure milestones",
    suggestion:
      "Start small. Add a course you taught and attach a peer observation letter when you have one.",
  },
};
const titles = [
  "Welcome to DossierHub",
  "What are you working toward?",
  "How it fits together",
  "Where would you like to start?",
];
const firstRecord = "/library?action=create";
const save = (progress: Progress) =>
  workspaceRequest("/api/getting-started", workspaceMutation({ progress }));
export function GettingStarted({ automatic = false }: { automatic?: boolean }) {
  const context = useAcademicWorkspaces();
  const [step, setStep] = useState(0);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [uncertain, setUncertain] = useState(false);
  const heading = useRef<HTMLHeadingElement>(null);
  const selected = context?.selected;
  const [choice, setChoice] = useState<keyof typeof paths>();
  const [draft, setDraft] = useState<{
    type: keyof typeof paths;
    name: string;
  }>();
  const pending =
    !selected && !uncertain && context?.workspaces.length === 0
      ? draft
      : undefined;
  const path = selected?.type ?? choice;
  const guide = path ? paths[path] : null;
  function go(n: number) {
    setStep(n);
    setError("");
    requestAnimationFrame(() => heading.current?.focus());
  }
  async function finish(url: string, skip = false) {
    if (busy) return;
    setBusy(true);
    try {
      if (automatic) await save(skip ? "done" : []);
      window.location.assign(url);
    } catch {
      setBusy(false);
      setError("Couldn’t save your progress. Please try again.");
    }
  }
  if (!context || context.loading)
    return <p role="status">Loading your workspace…</p>;
  if (context.error)
    return (
      <p role="alert">
        {context.error}{" "}
        <Link className="text-link" href="/academic-workspaces">
          Manage workspaces
        </Link>
      </p>
    );
  return (
    <article className="guide">
      <div className="guide-top">
        <span>Getting started · {step + 1} of 4</span>
        <button
          className="text-link"
          disabled={busy}
          onClick={() =>
            finish(selected ? "/dashboard" : "/academic-workspaces", true)
          }
        >
          {automatic ? "Skip guide" : "Close guide"}
        </button>
      </div>
      <div className={step === 0 ? "guide-photo" : ""}>
        <h1 ref={heading} tabIndex={-1}>
          {step === 3 && pending ? "Review your workspace" : titles[step]}
        </h1>
        {step === 0 && (
          <p>
            From your first conference talk to your tenure review, keep the work
            you’ve done and the evidence to back it up in one place.
          </p>
        )}
      </div>
      {step === 0 && (
        <p>
          Start with one goal. We’ll show you how to turn it into a plan and
          where to put the work you’ve already done.
        </p>
      )}
      <div hidden={step !== 1}>
        <p>
          A workspace keeps the records, deadlines and tasks for one goal
          together.
        </p>
        {selected ? (
          <p>
            Current workspace · <strong>{selected.name}</strong> (
            {workspaceTypes[selected.type]}).{" "}
            <Link href="/academic-workspaces" className="text-link">
              Switch or create a workspace
            </Link>
          </p>
        ) : uncertain || context.workspaces.length > 0 ? (
          <Link className="text-link" href="/academic-workspaces">
            Choose a workspace in Manage workspaces
          </Link>
        ) : (
          <WorkspaceCreate
            disabled={busy}
            focusCreate={false}
            onPathChange={setChoice}
            onError={setError}
            draftOnly
            onCreate={async (input) => {
              setDraft(input);
              go(2);
            }}
          />
        )}
      </div>
      {step === 2 && (
        <>
          <p className="guide-example">
            <strong className="block">DossierHub in practice</strong>
            {guide?.example ??
              "Start with a goal, break it into tasks and collect evidence as you go. For example, schedule a conference talk and save the slides with your presentation record."}
          </p>
          <ul>
            {destinations.map(({ id, label, icon: Icon }) => (
              <li key={id}>
                <Icon aria-hidden size={21} />
                <div>
                  <strong>{label}</strong>
                  <p>{(guide?.modules ?? descriptions)[id]}</p>
                </div>
              </li>
            ))}
          </ul>
        </>
      )}
      {step === 3 && pending && (
        <div className="guide-actions">
          <p>
            Path · <strong>{workspaceTypes[pending.type]}</strong>
          </p>
          <p style={{ overflowWrap: "anywhere" }}>
            Name · <strong>{pending.name}</strong>
          </p>
          <p>
            Nothing has been saved yet. Once created, the workspace path can’t
            be changed.
          </p>
          <button
            className="button"
            disabled={busy}
            onClick={async () => {
              if (busy) return;
              setBusy(true);
              setError("");
              try {
                const result = await workspaceRequest<{ id: string }>(
                  "/api/academic-workspaces",
                  workspaceMutation(pending, "POST"),
                );
                await context.select(result.id);
                go(3);
              } catch {
                setUncertain(true);
                setError(
                  "We couldn’t confirm setup. Check Manage workspaces before creating another workspace.",
                );
              } finally {
                setBusy(false);
              }
            }}
          >
            {busy ? "Saving…" : "Create workspace"}
          </button>
          <button className="text-link" disabled={busy} onClick={() => go(1)}>
            Edit path or name
          </button>
        </div>
      )}
      {step === 3 && !pending && (
        <div className="guide-actions">
          {guide && <p>{guide.suggestion}</p>}
          {(selected
            ? [
                [firstRecord, "Add my first academic record"],
                [
                  "/academic-tracks",
                  guide?.action ?? "Set up an academic track",
                ],
                [
                  path === "tenure" ? "/requirements" : "/calendar",
                  path === "tenure"
                    ? "Organize my review requirements"
                    : "Schedule a committee meeting",
                ],
                ["/dashboard", "Explore my dashboard"],
              ]
            : [["/academic-workspaces", "Set up my workspace"]]
          ).map(([url, label], i) => (
            <button
              key={url}
              className={
                i ? "button button-secondary" : "button button-primary"
              }
              disabled={busy}
              onClick={() => finish(url)}
            >
              {label}
            </button>
          ))}
        </div>
      )}
      {error && <p role="alert">{error}</p>}
      <footer>
        {step > 0 && (
          <button
            className="text-link"
            disabled={busy}
            onClick={() => go(step - 1)}
          >
            Back
          </button>
        )}
        {step < 3 &&
          !(
            step === 1 &&
            choice &&
            !selected &&
            !uncertain &&
            context.workspaces.length === 0
          ) && (
            <button
              className="button button-primary"
              disabled={busy}
              onClick={() => go(step + 1)}
            >
              {step === 0
                ? "Let’s get started"
                : step === 1 && !selected
                  ? "Explore first"
                  : "Continue"}{" "}
              <ArrowRight size={16} aria-hidden />
            </button>
          )}
      </footer>
    </article>
  );
}
const links = {
  record: [firstRecord, "Add a record"],
  track: ["/academic-tracks", "Create a track"],
  requirement: ["/requirements", "Add a requirement"],
  date: ["/calendar", "Schedule a date"],
};
export function StarterList({ initial }: { initial: Progress }) {
  const [progress, setProgress] = useState(initial);
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);
  if (!Array.isArray(progress)) return null;
  async function change(value: Progress) {
    setBusy(true);
    setFailed(false);
    try {
      await save(value);
      setProgress(value);
    } catch {
      setFailed(true);
    } finally {
      setBusy(false);
    }
  }
  return (
    <section className="starter-list">
      <div className="guide-top">
        <h2>Getting started</h2>
        <button
          className="text-link"
          disabled={busy}
          onClick={() => change("done")}
        >
          Dismiss
        </button>
      </div>
      <p>Check things off as you go.</p>
      <div className="starter-items">
        <span>
          <Check size={16} aria-hidden />
          Workspace created
        </span>
        {steps.map((key) => {
          const checked = progress.includes(key);
          return (
            <span key={key}>
              <input
                type="checkbox"
                aria-label={"Mark complete: " + links[key][1]}
                checked={checked}
                disabled={busy}
                onChange={() => {
                  const next = checked
                    ? progress.filter((k) => k !== key)
                    : [...progress, key];
                  void change(next.length === steps.length ? "done" : next);
                }}
              />
              <Link className="text-link" href={links[key][0]}>
                {links[key][1]}
              </Link>
            </span>
          );
        })}
      </div>
      {failed && (
        <p role="alert">Couldn’t save the checklist. Please try again.</p>
      )}
    </section>
  );
}
