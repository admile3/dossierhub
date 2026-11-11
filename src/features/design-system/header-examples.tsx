"use client";
import { useId, useState } from "react";
import { ChevronLeft, ChevronRight, Plus, RefreshCw } from "lucide-react";
import {
  PageHeader,
  ModuleToolbar,
  PageBreadcrumbs,
} from "@/components/shared/page-header";
import { Tabs, SearchField } from "@/components/shared/visual";
import { useAppearancePreferences } from "@/features/appearance/use-appearance";
import { monthLabel, moveMonth, localToday } from "@/features/calendar/dates";
/** Local controls only; no module data, sessions or API requests. */
export function HeaderExamples() {
  const id = useId(),
    preferences = useAppearancePreferences();
  const [month, setMonth] = useState("2026-10"),
    [source, setSource] = useState("All sample dates"),
    [tab, setTab] = useState("Overview"),
    [query, setQuery] = useState(""),
    [status, setStatus] = useState("All"),
    [notice, setNotice] = useState("No sample action yet.");
  return (
    <div className="ui-stack grid">
      <p className="muted-text text-sm">
        Current density: {preferences.density}. Use Display density above to
        compare Comfortable and Compact; these examples use the same shared
        components and spacing tokens.
      </p>
      <div className="surface-card">
        <PageHeader
          headingLevel={3}
          title="Sample Calendar"
          eyebrow="Academic scheduling"
          breadcrumbs={
            <PageBreadcrumbs
              label="Sample Calendar breadcrumb"
              items={[
                { label: "Sample home", href: "#kit-headers" },
                { label: "Calendar" },
              ]}
            />
          }
          description="A local example of identity, date navigation and contextual utilities."
          navigation={
            <ModuleToolbar
              label="Sample Calendar navigation"
              actions={
                <>
                  <span className="module-view-indicator">Month</span>
                  <button
                    className="button button-secondary"
                    onClick={() =>
                      setNotice("Sample calendar refreshed locally.")
                    }
                  >
                    <RefreshCw size={16} aria-hidden="true" /> Refresh sample
                  </button>
                </>
              }
            >
              <div className="ui-inline flex">
                <button
                  className="button button-secondary"
                  onClick={() => setMonth(localToday(new Date()).slice(0, 7))}
                >
                  Sample Today
                </button>
                <button
                  className="button button-secondary"
                  aria-label="Previous sample month"
                  onClick={() => setMonth(moveMonth(month, -1))}
                >
                  <ChevronLeft size={16} aria-hidden="true" />
                </button>
                <button
                  className="button button-secondary"
                  aria-label="Next sample month"
                  onClick={() => setMonth(moveMonth(month, 1))}
                >
                  <ChevronRight size={16} aria-hidden="true" />
                </button>
              </div>
              <h2>{monthLabel(month)}</h2>
            </ModuleToolbar>
          }
          utilities={
            <ModuleToolbar label="Sample Calendar utilities">
              <div className="form-field">
                <label htmlFor={`${id}-source`}>Show</label>
                <select
                  id={`${id}-source`}
                  value={source}
                  onChange={(event) => setSource(event.target.value)}
                >
                  <option>All sample dates</option>
                  <option>Sample appointments</option>
                </select>
              </div>
              <span className="muted-text text-sm">{source}</span>
            </ModuleToolbar>
          }
        >
          <button
            className="button"
            onClick={() =>
              setNotice("Sample Add Event only; no event created.")
            }
          >
            <Plus size={16} aria-hidden="true" /> Sample Add Event
          </button>
        </PageHeader>
      </div>
      <div className="surface-card">
        <PageHeader
          headingLevel={3}
          title="Sample Requirements & Tasks"
          eyebrow="Academic progress"
          description="A local example of breadcrumbs, tabs, search and filters."
          breadcrumbs={
            <PageBreadcrumbs
              label="Sample requirements breadcrumb"
              items={[
                { label: "Sample home", href: "#kit-headers" },
                { label: "Requirements & Tasks" },
                { label: "Sample Tenure" },
              ]}
            />
          }
          navigation={
            <Tabs
              label="Sample header views"
              options={["Overview", "Requirements", "Tasks"]}
              value={tab}
              onChange={setTab}
              panelId={`${id}-panel`}
            />
          }
          utilities={
            <ModuleToolbar label="Sample requirements utilities">
              <SearchField
                label="Search sample requirements"
                value={query}
                onChange={setQuery}
                placeholder="Search local samples…"
              />
              <div className="form-field">
                <label htmlFor={`${id}-status`}>
                  Sample requirement status
                </label>
                <select
                  id={`${id}-status`}
                  value={status}
                  onChange={(event) => setStatus(event.target.value)}
                >
                  <option>All</option>
                  <option>Active</option>
                </select>
              </div>
            </ModuleToolbar>
          }
        >
          <button
            className="button"
            onClick={() =>
              setNotice("Sample Add Requirement only; no requirement created.")
            }
          >
            <Plus size={16} aria-hidden="true" /> Sample Add Requirement
          </button>
          <button
            className="button button-secondary"
            onClick={() => setNotice("This is a local shared header example.")}
          >
            About this example
          </button>
        </PageHeader>
        <p
          id={`${id}-panel`}
          role="tabpanel"
          aria-label={tab}
          className="muted-text ui-space-top-sm"
        >
          {tab} · {status}
          {query ? ` · Search: ${query}` : ""} · Local preview only.
        </p>
      </div>
      <p role="status">{notice}</p>
    </div>
  );
}
