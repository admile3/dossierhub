"use client";
import { useState } from "react";
import { X } from "lucide-react";
import { dashboardSectionIds } from "./sections";

export function GettingStarted() {
  const [visible, setVisible] = useState(true);
  if (!visible) return null;
  return (
    <section
      id={dashboardSectionIds.gettingStarted}
      className="surface-card dashboard-guidance"
      aria-labelledby={`${dashboardSectionIds.gettingStarted}-title`}
    >
      <div>
        <h2
          id={`${dashboardSectionIds.gettingStarted}-title`}
          className="text-xl font-semibold"
        >
          Build your academic record, one accomplishment at a time
        </h2>
        <ol className="dashboard-guidance-steps muted-text text-sm">
          <li>Add a record with its category and accomplishment date.</li>
          <li>Open the record to attach supporting documents and evidence.</li>
          <li>
            Use your Record Library to find, update, or archive accomplishments.
          </li>
        </ol>
      </div>
      <button
        type="button"
        className="workspace-icon-button"
        aria-label="Dismiss getting started"
        title="Dismiss getting started"
        onClick={() => {
          setVisible(false);
          document
            .getElementById(`${dashboardSectionIds.categories}-title`)
            ?.focus();
        }}
      >
        <X size={20} aria-hidden="true" />
      </button>
    </section>
  );
}
