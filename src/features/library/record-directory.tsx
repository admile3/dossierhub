"use client";
import { Eye, Pencil, Paperclip, CircleHelp, BookOpen } from "lucide-react";
import type { AcademicRecord, RecordPage } from "@/schemas/record";
import { CopyReferenceLink } from "@/features/references/copy-reference-link";
import { AttachmentMore } from "@/features/attachments/attachment-more";
import {
  RecordCategoryBadge,
  RecordStatusBadge,
  readableDate,
} from "./record-detail";
export function RecordDirectory({
  page,
  disabled,
  onView,
  onEdit,
  onStatus,
  onAttachments,
  selectedId,
  view = "list",
}: {
  page: RecordPage;
  view?: "list" | "cards";
  selectedId?: string;
  onAttachments?: (record: AcademicRecord) => void;
  disabled: boolean;
  onView: (record: AcademicRecord) => void;
  onEdit: (record: AcademicRecord) => void;
  onStatus: (record: AcademicRecord) => void;
}) {
  return (
    <table
      role="table"
      className={`record-directory-table record-directory-${view}`}
    >
      <caption className="sr-only">Academic records</caption>
      <thead role="rowgroup">
        <tr role="row">
          <th
            role="columnheader"
            scope="col"
            title="Paperclips mark verified available evidence. Missing indicators may mean availability is unknown."
          >
            Record
          </th>
          <th role="columnheader" scope="col">
            Category
          </th>
          <th role="columnheader" scope="col">
            Date
          </th>
          <th role="columnheader" scope="col">
            Status
          </th>
          <th
            role="columnheader"
            scope="col"
            className="directory-actions-heading"
          >
            Actions
          </th>
        </tr>
      </thead>
      <tbody role="rowgroup">
        {page.records.map((record) => (
          <tr
            role="row"
            key={record.id}
            className={selectedId === record.id ? "is-selected" : ""}
            aria-current={selectedId === record.id ? "true" : undefined}
          >
            <th role="rowheader" scope="row" className="directory-title-cell">
              <div className="directory-record-name">
                <BookOpen
                  size={20}
                  aria-hidden="true"
                  className="directory-record-icon"
                />
                <button
                  className="library-record-title"
                  title={record.title}
                  disabled={disabled}
                  onClick={() => onView(record)}
                >
                  {record.title}
                </button>
                {page.evidencePresence?.[record.id] === true && (
                  <button
                    type="button"
                    disabled={disabled}
                    onClick={() => (onAttachments ?? onView)(record)}
                    className="directory-evidence directory-evidence-button"
                    aria-label={`Open attachments for ${record.title}`}
                    title="Available supporting documents"
                  >
                    <Paperclip size={16} aria-hidden="true" />
                  </button>
                )}
                {page.evidencePresence?.[record.id] == null && (
                  <span
                    className="directory-evidence directory-evidence-unknown"
                    role="img"
                    aria-label="Supporting document availability not checked or unavailable"
                    title="Supporting document availability not checked or unavailable. Open the record to review documents."
                  >
                    <CircleHelp size={14} aria-hidden="true" />
                  </span>
                )}
              </div>
              {(view === "list" || record.organization) && (
                <p
                  className="muted-text directory-record-organization"
                  title={record.organization || undefined}
                  aria-hidden={!record.organization || undefined}
                >
                  {record.organization || "\u00a0"}
                </p>
              )}
              {view === "cards" && !!record.resolvedTags?.length && (
                <ul
                  className="record-chips directory-record-tags"
                  aria-label={`Tags for ${record.title}`}
                >
                  {record.resolvedTags.map((tag) => (
                    <li key={tag.id}>
                      {tag.name}
                      {tag.status === "archived" ? " (archived)" : ""}
                    </li>
                  ))}
                </ul>
              )}
            </th>
            <td role="cell" data-label="Category">
              <RecordCategoryBadge category={record.category} />
            </td>
            <td role="cell" data-label="Date">
              <time dateTime={record.accomplishmentDate}>
                {readableDate(record.accomplishmentDate)}
              </time>
            </td>
            <td role="cell" data-label="Status">
              <RecordStatusBadge status={record.status} />
            </td>
            <td role="cell" data-label="Actions">
              <div
                className="directory-actions"
                aria-label={`Actions for ${record.title}`}
              >
                <button
                  type="button"
                  className="button button-secondary directory-icon-button"
                  title={`View ${record.title}`}
                  aria-label={`View ${record.title}`}
                  disabled={disabled}
                  onClick={() => onView(record)}
                >
                  <Eye size={18} aria-hidden="true" />
                </button>
                <button
                  type="button"
                  className="button button-secondary directory-icon-button"
                  title={`Edit ${record.title}`}
                  aria-label={`Edit ${record.title}`}
                  disabled={disabled}
                  onClick={() => onEdit(record)}
                >
                  <Pencil size={18} aria-hidden="true" />
                </button>
                <CopyReferenceLink
                  reference={{ type: "academicRecord", id: record.id }}
                  title={record.title}
                  iconOnly
                  disabled={disabled}
                />
                <AttachmentMore title={record.title}>
                  <button
                    type="button"
                    className="button button-secondary"
                    disabled={disabled}
                    onClick={(event) => {
                      event.currentTarget
                        .closest("details")
                        ?.removeAttribute("open");
                      onStatus(record);
                    }}
                  >
                    {record.status === "active" ? "Archive" : "Restore"}
                    <span className="sr-only"> {record.title}</span>
                  </button>
                </AttachmentMore>
              </div>
            </td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}
