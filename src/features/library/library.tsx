"use client";
import { useEffect, useRef, useState } from "react";
import {
  recordCategories,
  type AcademicRecord,
  type RecordPage,
} from "@/schemas/record";
import { RecordForm } from "./record-form";
import { selectRecords, type LibrarySort } from "./query";

export function Library({ initialPage }: { initialPage: RecordPage }) {
  const [page, setPage] = useState(initialPage);
  const [status, setStatus] = useState<"active" | "archived">("active");
  const [cursor, setCursor] = useState<string | null>(null);
  const [history, setHistory] = useState<(string | null)[]>([]);
  const [keyword, setKeyword] = useState("");
  const [category, setCategory] = useState("");
  const [sort, setSort] = useState<LibrarySort>("date-desc");
  const [editor, setEditor] = useState<AcademicRecord | "new" | null>(null);
  const [detail, setDetail] = useState<AcademicRecord | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const heading = useRef<HTMLHeadingElement>(null);
  useEffect(() => {
    if (editor || detail) heading.current?.focus();
  }, [editor, detail]);
  async function load(
    targetStatus = status,
    targetCursor: string | null = cursor,
  ) {
    const params = new URLSearchParams({ status: targetStatus });
    if (targetCursor) params.set("cursor", targetCursor);
    const response = await fetch(`/api/academic-records?${params}`, {
      credentials: "same-origin",
      cache: "no-store",
    });
    const result = await response.json();
    if (!response.ok)
      throw new Error(result.error ?? "Unable to load your records.");
    setPage(result);
    return result as RecordPage;
  }
  async function navigate(
    targetStatus: typeof status,
    targetCursor: string | null,
    targetHistory: typeof history,
  ) {
    setBusy(true);
    setError("");
    setNotice("");
    try {
      await load(targetStatus, targetCursor);
      setStatus(targetStatus);
      setCursor(targetCursor);
      setHistory(targetHistory);
      setDetail(null);
    } catch (error) {
      setError(
        error instanceof Error ? error.message : "Unable to load your records.",
      );
    } finally {
      setBusy(false);
    }
  }
  async function view(record: AcademicRecord, edit: boolean) {
    setBusy(true);
    setError("");
    setNotice("");
    try {
      const response = await fetch(`/api/academic-records/${record.id}`, {
        cache: "no-store",
        credentials: "same-origin",
      });
      const result = await response.json();
      if (!response.ok)
        throw new Error(result.error ?? "Unable to open record.");
      if (edit) {
        setEditor(result);
        setDetail(null);
      } else setDetail(result);
    } catch (error) {
      setError(
        error instanceof Error ? error.message : "Unable to open record.",
      );
    } finally {
      setBusy(false);
    }
  }
  async function changeStatus(record: AcademicRecord) {
    setBusy(true);
    setError("");
    setNotice("");
    try {
      const target = record.status === "active" ? "archived" : "active";
      const response = await fetch(`/api/academic-records/${record.id}`, {
        method: "PATCH",
        credentials: "same-origin",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ status: target }),
      });
      const result = await response.json();
      if (!response.ok)
        throw new Error(result.error ?? "Unable to change record status.");
      setDetail(null);
      await load();
      setNotice(
        target === "archived"
          ? "Record archived. You can restore it in the archived view."
          : "Record restored to the active library.",
      );
    } catch (error) {
      setError(
        error instanceof Error
          ? error.message
          : "Unable to change record status.",
      );
    } finally {
      setBusy(false);
    }
  }
  async function saved(id: string) {
    const targetStatus = editor === "new" ? "active" : status;
    setEditor(null);
    setDetail(null);
    setBusy(true);
    setError("");
    setNotice(
      "Record saved. Its details are shown above. Search and sorting apply only to the current page.",
    );
    try {
      await load(targetStatus, null);
      setStatus(targetStatus);
      setCursor(null);
      setHistory([]);
      const response = await fetch(`/api/academic-records/${id}`, {
        cache: "no-store",
        credentials: "same-origin",
      });
      if (!response.ok) throw new Error("Unable to refresh record details.");
      setDetail(await response.json());
    } catch {
      setError(
        "Your record was saved, but the list could not refresh. Reload the page to try again.",
      );
    } finally {
      setBusy(false);
    }
  }
  const records = selectRecords(page.records, keyword, category, sort);
  return (
    <div className="mt-8 grid min-w-0 grid-cols-1 gap-6">
      {editor && (
        <div>
          <h2 tabIndex={-1} ref={heading} className="sr-only">
            Record editor
          </h2>
          <RecordForm
            key={editor === "new" ? "new" : editor.id}
            record={editor === "new" ? undefined : editor}
            onSaved={saved}
            onCancel={() => setEditor(null)}
          />
        </div>
      )}
      {detail && (
        <section
          className="surface-card"
          aria-labelledby="record-detail-heading"
        >
          <h2
            ref={heading}
            tabIndex={-1}
            id="record-detail-heading"
            className="text-xl font-semibold break-words"
          >
            {detail.title}
          </h2>
          <dl className="record-detail mt-4 grid min-w-0 grid-cols-1 gap-3">
            <div>
              <dt>Category</dt>
              <dd>{recordCategories[detail.category]}</dd>
            </div>
            <div>
              <dt>Status</dt>
              <dd>{detail.status}</dd>
            </div>
            <div>
              <dt>Accomplishment date</dt>
              <dd>{detail.accomplishmentDate}</dd>
            </div>
            {detail.startDate && (
              <div>
                <dt>Start date</dt>
                <dd>{detail.startDate}</dd>
              </div>
            )}
            {detail.endDate && (
              <div>
                <dt>End date</dt>
                <dd>{detail.endDate}</dd>
              </div>
            )}
            {detail.description && (
              <div>
                <dt>Description</dt>
                <dd className="whitespace-pre-wrap break-words">
                  {detail.description}
                </dd>
              </div>
            )}
            {detail.organization && (
              <div>
                <dt>Organization / venue</dt>
                <dd>{detail.organization}</dd>
              </div>
            )}
            {detail.collaborators.length > 0 && (
              <div>
                <dt>Contributors</dt>
                <dd>{detail.collaborators.join(", ")}</dd>
              </div>
            )}
            {detail.tags.length > 0 && (
              <div>
                <dt>Tags</dt>
                <dd>{detail.tags.join(", ")}</dd>
              </div>
            )}
            {detail.externalUrl && (
              <div>
                <dt>External reference</dt>
                <dd>
                  <a
                    className="text-link break-all"
                    href={detail.externalUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                  >
                    {detail.externalUrl}
                  </a>
                </dd>
              </div>
            )}
            <div>
              <dt>Created (UTC)</dt>
              <dd>{detail.createdAt}</dd>
            </div>
            <div>
              <dt>Updated (UTC)</dt>
              <dd>{detail.updatedAt}</dd>
            </div>
          </dl>
          <button
            className="button button-secondary mt-4"
            onClick={() => setDetail(null)}
          >
            Close record
          </button>
        </section>
      )}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <h2 className="text-xl font-semibold">Your records</h2>
        <button
          className="button"
          disabled={busy || !!editor}
          onClick={() => {
            setEditor("new");
            setDetail(null);
            setError("");
            setNotice("");
          }}
        >
          Add Record
        </button>
      </div>
      <fieldset
        disabled={busy || !!editor}
        className="grid min-w-0 grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4"
      >
        <legend className="sr-only">Library filters</legend>
        <div className="form-field">
          <label htmlFor="library-status">View</label>
          <select
            id="library-status"
            value={status}
            onChange={(event) =>
              void navigate(event.target.value as typeof status, null, [])
            }
          >
            <option value="active">Active records</option>
            <option value="archived">Archived records</option>
          </select>
        </div>
        <div className="form-field">
          <label htmlFor="library-search">Search this page</label>
          <input
            id="library-search"
            type="search"
            value={keyword}
            maxLength={300}
            onChange={(event) => setKeyword(event.target.value)}
          />
        </div>
        <div className="form-field">
          <label htmlFor="library-category">Category on this page</label>
          <select
            id="library-category"
            value={category}
            onChange={(event) => setCategory(event.target.value)}
          >
            <option value="">All categories</option>
            {Object.entries(recordCategories).map(([id, label]) => (
              <option key={id} value={id}>
                {label}
              </option>
            ))}
          </select>
        </div>
        <div className="form-field">
          <label htmlFor="library-sort">Sort this page</label>
          <select
            id="library-sort"
            value={sort}
            onChange={(event) => setSort(event.target.value as LibrarySort)}
          >
            <option value="date-desc">Date: newest first</option>
            <option value="date-asc">Date: oldest first</option>
            <option value="title">Title: A–Z</option>
          </select>
        </div>
      </fieldset>
      <p id="library-scope" className="muted-text text-sm">
        Page {history.length + 1}: up to 25 {status} records. Search, category
        filters, and sorting apply only to this page, not your entire library.
        Pages use stable record ID order.
      </p>
      <div role="status" aria-live="polite" className="text-sm">
        {busy ? "Updating your library…" : notice}
      </div>
      {error && (
        <div role="alert" className="auth-error">
          <p>{error}</p>
          <button
            className="button button-secondary mt-2"
            disabled={busy}
            onClick={() => void navigate(status, cursor, history)}
          >
            Retry loading records
          </button>
        </div>
      )}
      <section
        aria-label="Academic records"
        aria-busy={busy}
        aria-describedby="library-scope"
      >
        {records.length === 0 ? (
          <div className="surface-card">
            <h3 className="font-semibold">
              {page.records.length === 0 && !cursor
                ? status === "active"
                  ? "No active records yet"
                  : "No archived records"
                : "No matching records on this page"}
            </h3>
            <p className="muted-text mt-2">
              {page.records.length === 0 && !cursor
                ? status === "active"
                  ? "Add your first academic accomplishment to begin your library."
                  : "Archived records will appear here and can be restored."
                : "Try another search or category, or move to another page."}
            </p>
          </div>
        ) : (
          <ul className="grid min-w-0 grid-cols-1 gap-4">
            {records.map((record) => (
              <li key={record.id} className="surface-card">
                <div className="flex flex-wrap items-start justify-between gap-4">
                  <div className="min-w-0">
                    <h3 className="text-lg font-semibold break-words">
                      {record.title}
                    </h3>
                    <p className="muted-text mt-1 text-sm">
                      {recordCategories[record.category]} ·{" "}
                      <time dateTime={record.accomplishmentDate}>
                        {record.accomplishmentDate}
                      </time>
                    </p>
                    {record.organization && (
                      <p className="mt-2 break-words">{record.organization}</p>
                    )}
                  </div>
                  <div
                    className="flex flex-wrap gap-2"
                    aria-label={`Actions for ${record.title}`}
                  >
                    <button
                      className="button button-secondary"
                      disabled={busy || !!editor}
                      onClick={() => void view(record, false)}
                    >
                      View<span className="sr-only"> {record.title}</span>
                    </button>
                    <button
                      className="button button-secondary"
                      disabled={busy || !!editor}
                      onClick={() => void view(record, true)}
                    >
                      Edit<span className="sr-only"> {record.title}</span>
                    </button>
                    <button
                      className="button button-secondary"
                      disabled={busy || !!editor}
                      onClick={() => void changeStatus(record)}
                    >
                      {record.status === "active" ? "Archive" : "Restore"}
                      <span className="sr-only"> {record.title}</span>
                    </button>
                  </div>
                </div>
              </li>
            ))}
          </ul>
        )}
      </section>
      <nav className="flex flex-wrap gap-3" aria-label="Record pages">
        <button
          className="button button-secondary"
          disabled={busy || !!editor || !history.length}
          onClick={() =>
            void navigate(
              status,
              history[history.length - 1],
              history.slice(0, -1),
            )
          }
        >
          Previous page
        </button>
        <button
          className="button button-secondary"
          disabled={busy || !!editor || !page.nextCursor}
          onClick={() =>
            void navigate(status, page.nextCursor, [...history, cursor])
          }
        >
          Next page
        </button>
      </nav>
    </div>
  );
}
