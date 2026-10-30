"use client";
import Link from "next/link";
import { useEffect, useRef } from "react";
import { BookOpen, ChevronRight } from "lucide-react";
import { PanelEmptyState } from "@/components/shared/panel-section";
import {
  RecordCategoryBadge,
  LocalTimestamp,
} from "@/features/library/record-detail";
import { Library, type RecordPreviewHandle } from "@/features/library/library";
import type { AcademicRecord } from "@/schemas/record";
import { referenceHref } from "@/schemas/reference";
export function RecentRecords({
  records,
  loading = false,
  unavailableReason = "Open Record Library or revisit Dashboard to retry.",
}: {
  records: AcademicRecord[] | null;
  loading?: boolean;
  unavailableReason?: string;
}) {
  const preview = useRef<RecordPreviewHandle>(null);
  useEffect(() => {
    if (!loading) preview.current?.restoreFromURL();
  }, [loading]);
  return (
    <section
      className="surface-card ui-stack"
      aria-labelledby="dashboard-recent-title"
    >
      <header className="dashboard-widget-header">
        <h2 id="dashboard-recent-title">Recently Updated Records</h2>
        <Link className="button button-primary" href="/library">
          View All Records
        </Link>
      </header>
      <p className="muted-text text-sm">
        Your five most recently updated active academic records.
      </p>
      {loading ? (
        <p role="status">Loading recent records…</p>
      ) : records === null ? (
        <PanelEmptyState
          title="Recent records unavailable"
          description={unavailableReason}
        />
      ) : !records.length ? (
        <PanelEmptyState
          title="No active records yet"
          description="Add an academic record to begin."
        />
      ) : (
        <ul className="dashboard-recent-list">
          {records.map((record) => (
            <li key={record.id}>
              <a
                className="dashboard-recent-link"
                href={referenceHref({ type: "academicRecord", id: record.id })}
                onClick={(event) => {
                  if (
                    event.button ||
                    event.metaKey ||
                    event.ctrlKey ||
                    event.shiftKey ||
                    event.altKey
                  )
                    return;
                  event.preventDefault();
                  event.currentTarget.focus();
                  preview.current?.open(record.id);
                }}
              >
                <BookOpen size={20} aria-hidden="true" />
                <div className="min-w-0">
                  <strong>{record.title}</strong>
                  {record.organization && (
                    <p className="muted-text text-sm">{record.organization}</p>
                  )}
                </div>
                <RecordCategoryBadge category={record.category} />
                <span className="muted-text text-sm">
                  <LocalTimestamp value={record.updatedAt} compact />
                </span>
                <ChevronRight size={16} aria-hidden="true" />
              </a>
            </li>
          ))}
        </ul>
      )}
      {!loading && (
        <Library
          initialPage={{ records: [], nextCursor: null }}
          previewOnly
          previewRef={preview}
        />
      )}
    </section>
  );
}
