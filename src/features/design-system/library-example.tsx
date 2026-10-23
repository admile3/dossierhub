"use client";
import { useState } from "react";
import { RecordDirectory } from "@/features/library/record-directory";
import { LibrarySummaryCards } from "@/features/library/library-summary";
import {
  WorkspaceFrame,
  WorkingPanel,
} from "@/components/shared/workspace-frame";
import { Tabs, SegmentedControl } from "@/components/shared/visual";
import { RecordContent } from "@/features/library/record-detail";
import { FileSelection } from "@/features/attachments/file-selection";
import type { AcademicRecord } from "@/schemas/record";
const record: AcademicRecord = {
  id: "S".repeat(20),
  ownerUid: "local-sample",
  schemaVersion: 1,
  category: "publication",
  status: "active",
  title: "Sample academic contribution",
  description:
    "Local sample only. No records or files are loaded from Firebase.",
  accomplishmentDate: "2026-10-01",
  startDate: "",
  endDate: "",
  organization: "Sample university",
  collaborators: [],
  tags: [],
  externalUrl: "",
  createdAt: "2026-10-01T12:00:00Z",
  updatedAt: "2026-10-01T12:00:00Z",
};
/** Production presentation components with local-only sample actions. */
export function LibraryExample() {
  const [view, setView] = useState("List");
  const [selected, setSelected] = useState(false);
  const [section, setSection] = useState("Details");
  const [files, setFiles] = useState<File[]>([]);
  const [active, setActive] = useState(true);
  const sample = {
    ...record,
    status: active ? ("active" as const) : ("archived" as const),
  };
  return (
    <section
      className="surface-card"
      aria-label="Record Library component examples"
    >
      <h2>Record Library workspace</h2>
      <p className="muted-text">
        Local presentation samples. Paperclip opens Attachments; file selection
        never uploads.
      </p>
      <LibrarySummaryCards summary={{ total: 1, active: active ? 1 : 0 }} />
      <SegmentedControl
        label="Sample record view"
        options={["List", "Cards"]}
        value={view}
        onChange={setView}
      />
      <WorkspaceFrame
        resizable
        panel={
          selected ? (
            <WorkingPanel
              title={sample.title}
              eyebrow="ACADEMIC RECORD"
              onClose={() => setSelected(false)}
              onAfterClose={() => {}}
              footer={
                <button
                  className="button button-secondary"
                  onClick={() => setSelected(false)}
                >
                  Close sample record
                </button>
              }
            >
              <Tabs
                label="Sample record sections"
                options={["Details", "Attachments", "Links", "Tags"]}
                value={section}
                onChange={setSection}
                panelId="sample-record-section"
              />
              <div
                id="sample-record-section"
                role="tabpanel"
                aria-label={section}
              >
                {section === "Details" ? (
                  <RecordContent record={sample} detailsOnly />
                ) : section === "Attachments" ? (
                  <FileSelection files={files} onChange={setFiles} />
                ) : (
                  <p className="muted-text">
                    No {section.toLowerCase()} assigned in this local sample.
                  </p>
                )}
              </div>
            </WorkingPanel>
          ) : undefined
        }
      >
        <RecordDirectory
          page={{
            records: [sample],
            nextCursor: null,
            evidencePresence: { [record.id]: true },
          }}
          view={view === "List" ? "list" : "cards"}
          disabled={false}
          selectedId={selected ? record.id : undefined}
          onView={() => {
            setSection("Details");
            setSelected(true);
          }}
          onAttachments={() => {
            setSection("Attachments");
            setSelected(true);
          }}
          onEdit={() => {
            setSection("Details");
            setSelected(true);
          }}
          onStatus={() => setActive((v) => !v)}
        />
      </WorkspaceFrame>
    </section>
  );
}
