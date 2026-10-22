"use client";
import { useEffect, useId, useRef, useState } from "react";
import { Check, Search, BookOpen, Paperclip } from "lucide-react";
import type { AcademicRecord, RecordPage } from "@/schemas/record";
import {
  RecordCategoryBadge,
  RecordStatusBadge,
} from "@/features/library/record-detail";
import type { Attachment } from "@/schemas/attachment";
import {
  type AvailableReference,
  type ItemReference,
  type ReferenceResolution,
} from "@/schemas/reference";

type AttachmentPage = { attachments: Attachment[]; nextCursor: string | null };
async function readJson<T>(url: string, options?: RequestInit): Promise<T> {
  const response = await fetch(url, {
    credentials: "same-origin",
    cache: "no-store",
    ...options,
  });
  const body = await response.json();
  if (!response.ok)
    throw new Error(body.error ?? "Unable to load reference choices.");
  return body as T;
}
export function ReferencePicker({
  onSelect,
  onCancel,
  allowDocuments = true,
  multi,
  contextLabel = "event",
}: {
  contextLabel?: "event" | "requirement";
  onSelect?: (reference: ItemReference, summary: AvailableReference) => void;
  onCancel?: () => void;
  allowDocuments?: boolean;
  multi?: {
    linkedIds: string[];
    onConfirm: (records: AvailableReference[]) => void;
  };
}) {
  const id = useId();
  const [selected, setSelected] = useState(new Map<string, AcademicRecord>());
  const [confirming, setConfirming] = useState(false);
  const remaining = Math.max(0, 20 - new Set(multi?.linkedIds).size);
  const [page, setPage] = useState<RecordPage>({
    records: [],
    nextCursor: null,
  });
  const [keyword, setKeyword] = useState("");
  const [status, setStatus] = useState<"active" | "archived">("active");
  const [applied, setApplied] = useState({
    keyword: "",
    status: "active" as "active" | "archived",
  });
  const [documentsFor, setDocumentsFor] = useState<AcademicRecord | null>(null);
  const [documents, setDocuments] = useState<AttachmentPage>({
    attachments: [],
    nextCursor: null,
  });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const generation = useRef(0);
  const mounted = useRef(false);
  const heading = useRef<HTMLHeadingElement>(null);
  const picking = useRef(false);
  useEffect(() => {
    const controller = new AbortController();
    mounted.current = true;
    const current = ++generation.current;
    readJson<RecordPage>("/api/academic-records?status=active&sort=date-desc", {
      signal: controller.signal,
    })
      .then((result) => {
        if (!controller.signal.aborted && current === generation.current)
          setPage(result);
      })
      .catch((error) => {
        if (!controller.signal.aborted && current === generation.current)
          setError(
            error instanceof Error ? error.message : "Unable to load records.",
          );
      })
      .finally(() => {
        if (!controller.signal.aborted && current === generation.current)
          setLoading(false);
      });
    return () => {
      mounted.current = false;
      controller.abort();
    };
  }, []);
  useEffect(() => {
    heading.current?.focus();
    heading.current?.scrollIntoView({ block: "nearest" });
  }, [documentsFor]);
  useEffect(() => {
    // A final pagination page can remove the activated More button. Restore a
    // useful focus point without pulling focus away from another active control.
    if (!loading && document.activeElement === document.body) {
      heading.current?.focus();
      heading.current?.scrollIntoView({ block: "nearest" });
    }
  }, [loading, page, documents]);
  async function run(action: () => Promise<void>) {
    if (picking.current) return;
    picking.current = true;
    setLoading(true);
    setError("");
    setNotice("");
    try {
      await action();
    } catch (error) {
      if (mounted.current)
        setError(
          error instanceof Error
            ? error.message
            : "Unable to load reference choices.",
        );
    } finally {
      picking.current = false;
      if (mounted.current) setLoading(false);
    }
  }
  async function records(cursor?: string) {
    const filters = cursor ? applied : { keyword: keyword.trim(), status };
    if (filters.keyword.length > 300) {
      setError("Use a search term of at most 300 characters.");
      return;
    }
    await run(async () => {
      const current = ++generation.current;
      const params = new URLSearchParams({
        status: filters.status,
        sort: "date-desc",
        keyword: filters.keyword,
      });
      if (cursor) params.set("cursor", cursor);
      const result = await readJson<RecordPage>(
        `/api/academic-records?${params}`,
      );
      if (mounted.current && current === generation.current) {
        setPage((previous) =>
          multi && cursor
            ? {
                ...result,
                records: [
                  ...new Map(
                    [...previous.records, ...result.records].map((record) => [
                      record.id,
                      record,
                    ]),
                  ).values(),
                ],
              }
            : result,
        );
        setApplied(filters);
      }
    });
  }
  async function attachments(record: AcademicRecord, cursor?: string) {
    await run(async () => {
      const result = await readJson<AttachmentPage>(
        `/api/academic-records/${record.id}/attachments${cursor ? `?cursor=${cursor}` : ""}`,
      );
      if (mounted.current) {
        setDocumentsFor(record);
        setDocuments(result);
      }
    });
  }
  async function select(ref: ItemReference) {
    await run(async () => {
      const result = await readJson<ReferenceResolution>(
        "/api/references/resolve",
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(ref),
        },
      );
      if (!mounted.current) return;
      if (result.availability === "unavailable") {
        setNotice(
          "That item is no longer available. Refresh the choices and select another item.",
        );
        return;
      }
      onSelect?.(result.ref, result);
    });
  }
  function toggle(record: AcademicRecord) {
    setSelected((previous) => {
      const next = new Map(previous);
      if (next.has(record.id)) next.delete(record.id);
      else if (next.size < remaining) next.set(record.id, record);
      return next;
    });
  }
  async function confirmSelection() {
    if (!multi || !selected.size || picking.current) return;
    setConfirming(true);
    await run(async () => {
      const resolved: AvailableReference[] = [];
      for (const record of selected.values()) {
        const result = await readJson<ReferenceResolution>(
          "/api/references/resolve",
          {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ type: "academicRecord", id: record.id }),
          },
        );
        if (!mounted.current) return;
        if (
          result.availability !== "available" ||
          result.ref.type !== "academicRecord" ||
          result.ref.id !== record.id
        ) {
          setNotice(
            `“${record.title}” is no longer available. Deselect it and try again.`,
          );
          return;
        }
        resolved.push(result);
      }
      if (mounted.current) multi.onConfirm(resolved);
    });
    if (mounted.current) setConfirming(false);
  }
  if (multi)
    return (
      <div className="entity-picker" aria-busy={loading}>
        <header className="entity-picker-header">
          <h2
            id="calendar-record-picker-heading"
            className="record-title"
            tabIndex={-1}
          >
            Choose a record
          </h2>
          <p className="muted-text">
            Search and select academic records to link to this {contextLabel}.
          </p>
        </header>
        <form
          className="entity-picker-search"
          onSubmit={(event) => {
            event.preventDefault();
            void records();
          }}
        >
          <fieldset disabled={loading}>
            <legend className="sr-only">Record search</legend>
            <div className="form-field">
              <label htmlFor={`${id}-search`}>Search records</label>
              <div className="entity-search-input">
                <Search size={18} aria-hidden="true" />
                <input
                  id={`${id}-search`}
                  type="search"
                  placeholder="Search by title or keyword…"
                  maxLength={300}
                  value={keyword}
                  onChange={(event) => setKeyword(event.target.value)}
                />
              </div>
            </div>
            <div className="form-field">
              <label htmlFor={`${id}-status`}>Status</label>
              <select
                id={`${id}-status`}
                value={status}
                onChange={(event) =>
                  setStatus(event.target.value as typeof status)
                }
              >
                <option value="active">Active</option>
                <option value="archived">Archived</option>
              </select>
            </div>
            <button type="submit" className="button button-secondary">
              Search
            </button>
          </fieldset>
        </form>
        <div className="entity-picker-results">
          <p className="muted-text text-sm">
            {page.nextCursor
              ? "More records are available. Load more or refine your search."
              : page.records.length
                ? `Showing ${page.records.length} ${applied.status} records${applied.keyword ? " matching your search" : ""}.`
                : ""}{" "}
            {multi.linkedIds.length > 0 &&
              "Already linked records cannot be selected again."}
          </p>
          {error && (
            <div role="alert" className="auth-error">
              <p>{error}</p>
              <button
                type="button"
                className="button button-secondary"
                disabled={loading}
                onClick={() => void records()}
              >
                Retry records
              </button>
            </div>
          )}
          <p role="status" className="muted-text text-sm">
            {loading
              ? confirming
                ? "Checking selected records…"
                : "Loading records…"
              : notice}
          </p>
          {!loading && !error && !page.records.length && (
            <p>
              {page.nextCursor
                ? "No matches on this page. Continue searching below."
                : "No records found. Try another search or status."}
            </p>
          )}
          <ul className="entity-picker-list" aria-label="Record choices">
            {page.records.map((record) => {
              const linked = multi.linkedIds.includes(record.id),
                chosen = selected.has(record.id);
              return (
                <li
                  key={record.id}
                  className={`entity-picker-row${chosen ? " is-selected" : ""}`}
                >
                  <span className="entity-icon" aria-hidden="true">
                    <BookOpen size={24} />
                  </span>
                  <div className="entity-picker-copy">
                    <strong title={record.title}>{record.title}</strong>
                    <p className="muted-text text-sm">Academic Record</p>
                    <span className="record-badges">
                      <RecordCategoryBadge category={record.category} />
                      <RecordStatusBadge status={record.status} />
                    </span>
                  </div>
                  <button
                    type="button"
                    className="button button-secondary"
                    aria-label={`${linked ? "Already linked" : chosen ? "Deselect" : "Select"} record ${record.title}`}
                    aria-pressed={chosen || linked}
                    disabled={
                      loading ||
                      linked ||
                      (!chosen && selected.size >= remaining)
                    }
                    onClick={() => toggle(record)}
                  >
                    {linked ? (
                      "Linked"
                    ) : chosen ? (
                      <>
                        <Check size={16} aria-hidden="true" />
                        Selected
                      </>
                    ) : (
                      "Select"
                    )}
                  </button>
                </li>
              );
            })}
          </ul>
          {page.nextCursor && (
            <button
              type="button"
              className="button button-secondary"
              disabled={loading}
              onClick={() => void records(page.nextCursor!)}
            >
              {applied.keyword ? "Continue search" : "More records"}
            </button>
          )}
        </div>
        <footer className="record-modal-footer entity-picker-footer">
          <button
            type="button"
            className="button button-secondary"
            onClick={onCancel}
          >
            Cancel
          </button>
          <div>
            <span role="status" className="muted-text text-sm">
              {selected.size} selected · {remaining - selected.size} remaining
            </span>
            <button
              type="button"
              className="button"
              disabled={!selected.size || loading}
              onClick={() => void confirmSelection()}
            >
              {confirming
                ? "Linking…"
                : selected.size === 1
                  ? "Link Selected Record"
                  : "Link Selected Records"}
            </button>
          </div>
        </footer>
      </div>
    );
  return (
    <section
      className="reference-picker surface-card grid min-w-0 ui-grid"
      aria-labelledby={`${id}-title`}
      aria-busy={loading}
    >
      <div className="flex flex-wrap items-center justify-between ui-inline">
        <h3
          ref={heading}
          tabIndex={-1}
          id={`${id}-title`}
          className="text-lg font-semibold"
        >
          {documentsFor
            ? `Supporting documents for ${documentsFor.title}`
            : allowDocuments
              ? "Choose a record or supporting document"
              : "Choose an academic record"}
        </h3>
        {onCancel && (
          <button
            type="button"
            className="button button-secondary"
            onClick={onCancel}
          >
            Cancel picker
          </button>
        )}
      </div>
      <p className="muted-text text-sm">
        Account-wide choices. Workspace selection does not restrict access or
        create an association.
      </p>
      {!documentsFor ? (
        <>
          <form
            className="grid ui-grid"
            onSubmit={(event) => {
              event.preventDefault();
              void records();
            }}
          >
            <fieldset
              disabled={loading}
              className="grid reference-picker-filters ui-grid"
            >
              <legend className="sr-only">Reference search</legend>
              <div className="form-field">
                <label htmlFor={`${id}-search`}>
                  Search records for a reference
                </label>
                <input
                  id={`${id}-search`}
                  type="search"
                  maxLength={300}
                  value={keyword}
                  onChange={(event) => setKeyword(event.target.value)}
                />
              </div>
              <div className="form-field">
                <label htmlFor={`${id}-status`}>Record status</label>
                <select
                  id={`${id}-status`}
                  value={status}
                  onChange={(event) =>
                    setStatus(event.target.value as typeof status)
                  }
                >
                  <option value="active">Active</option>
                  <option value="archived">Archived</option>
                </select>
              </div>
              <div className="self-end">
                <button type="submit" className="button">
                  Search / Browse records
                </button>
              </div>
            </fieldset>
          </form>
          <p className="muted-text text-sm">
            Up to 25 choices from your {applied.status} records.
            {applied.keyword
              ? ` Search: “${applied.keyword}”. ${page.scanned ?? 0} candidates inspected in this segment.`
              : ""}{" "}
            {page.nextCursor
              ? "More records remain. Continue to see later choices; these are not complete results."
              : "End of this traversal reached; earlier segments may have other choices."}
          </p>
          {!loading && !error && page.records.length === 0 && (
            <p>
              {page.nextCursor
                ? "No matches in this segment. Continue to search remaining records."
                : "No records in this result set. Try another search or status."}
            </p>
          )}
          <ul className="grid ui-grid">
            {page.records.map((record) => (
              <li key={record.id} className="reference-choice">
                <div className="min-w-0">
                  <span className="reference-inline font-semibold">
                    <BookOpen aria-hidden="true" size={18} />
                    {record.title}
                  </span>
                  <p className="muted-text text-sm">{record.status}</p>
                </div>
                <div className="flex flex-wrap ui-tight">
                  <button
                    type="button"
                    className="button button-secondary"
                    disabled={loading}
                    onClick={() =>
                      void select({ type: "academicRecord", id: record.id })
                    }
                  >
                    Select record
                    <span className="sr-only"> {record.title}</span>
                  </button>
                  {allowDocuments && (
                    <button
                      type="button"
                      className="button button-secondary"
                      disabled={loading}
                      onClick={() => void attachments(record)}
                    >
                      Supporting documents
                      <span className="sr-only"> for {record.title}</span>
                    </button>
                  )}
                </div>
              </li>
            ))}
          </ul>
          {page.nextCursor && (
            <button
              type="button"
              className="button button-secondary"
              disabled={loading}
              onClick={() => void records(page.nextCursor!)}
            >
              {applied.keyword ? "Continue reference search" : "More records"}
            </button>
          )}
        </>
      ) : (
        <>
          <div className="flex flex-wrap ui-inline">
            <button
              type="button"
              className="button button-secondary"
              disabled={loading}
              onClick={() => setDocumentsFor(null)}
            >
              Back to records
            </button>
            <button
              type="button"
              className="button button-secondary"
              disabled={loading}
              onClick={() => void attachments(documentsFor)}
            >
              Refresh document choices
            </button>
          </div>
          <p className="muted-text text-sm">
            Only ready supporting documents can be selected. No file is opened
            or downloaded.
          </p>
          {!loading && !error && documents.attachments.length === 0 && (
            <p>
              {documents.nextCursor
                ? "No visible documents in this batch. Continue to browse."
                : "No documents in this loaded set."}
            </p>
          )}
          <ul className="grid ui-grid">
            {documents.attachments.map((item) => (
              <li key={item.id} className="reference-choice">
                <span className="reference-inline">
                  <Paperclip size={18} aria-hidden="true" />
                  {item.displayName}
                </span>
                <button
                  type="button"
                  className="button button-secondary"
                  disabled={loading || item.state !== "ready"}
                  onClick={() =>
                    void select({
                      type: "supportingDocument",
                      recordId: documentsFor.id,
                      id: item.id,
                    })
                  }
                >
                  {item.state === "ready" ? "Select document" : "Unavailable"}
                  <span className="sr-only"> {item.displayName}</span>
                </button>
              </li>
            ))}
          </ul>
          {documents.nextCursor && (
            <button
              type="button"
              className="button button-secondary"
              disabled={loading}
              onClick={() =>
                void attachments(documentsFor, documents.nextCursor!)
              }
            >
              More document choices
            </button>
          )}
        </>
      )}
      <p role="status" className="text-sm">
        {loading ? "Loading reference choices…" : notice}
      </p>
      {error && (
        <div role="alert" className="auth-error">
          <p>{error}</p>
          <button
            type="button"
            className="button button-secondary ui-space-top-sm"
            disabled={loading}
            onClick={() =>
              documentsFor ? void attachments(documentsFor) : void records()
            }
          >
            Retry reference choices
          </button>
        </div>
      )}
    </section>
  );
}
