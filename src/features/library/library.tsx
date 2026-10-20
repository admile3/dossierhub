"use client";
import { CopyReferenceLink } from "@/features/references/copy-reference-link";
import { OpenReference } from "@/features/references/open-reference";
import type { LibraryReferenceTarget } from "@/schemas/reference";
import { Attachments } from "@/features/attachments/attachments";
import { useEffect, useRef, useState } from "react";
import {
  recordCategories,
  type AcademicRecord,
  type RecordPage,
} from "@/schemas/record";
import { RecordForm } from "./record-form";
import type { RecordCategory } from "./navigation";
import type { LibrarySort } from "./query";

export function Library({
  initialPage,
  initialCategory = "",
  initialCreate = false,
  initialTarget = null,
  invalidTarget = false,
}: {
  initialPage: RecordPage;
  initialCategory?: RecordCategory | "";
  initialCreate?: boolean;
  initialTarget?: LibraryReferenceTarget | null;
  invalidTarget?: boolean;
}) {
  const [page, setPage] = useState(initialPage);
  const [status, setStatus] = useState<"active" | "archived">(
    initialTarget?.record?.status ?? "active",
  );
  const [cursor, setCursor] = useState<string | null>(null);
  const [history, setHistory] = useState<(string | null)[]>([]);
  const [keyword, setKeyword] = useState("");
  const [category, setCategory] = useState<string>(initialCategory);
  const [sort, setSort] = useState<LibrarySort>("date-desc");
  const [applied, setApplied] = useState<{
    category: string;
    keyword: string;
    sort: LibrarySort;
  }>({
    category: initialCategory,
    keyword: "",
    sort: "date-desc",
  });
  const [editor, setEditor] = useState<AcademicRecord | "new" | null>(
    initialCreate ? "new" : null,
  );
  const [detail, setDetail] = useState<AcademicRecord | null>(
    initialTarget?.record ?? null,
  );
  const [targetMessage, setTargetMessage] = useState(
    invalidTarget
      ? "This item link is invalid. Open an item from your library instead."
      : initialTarget?.resolution.availability === "unavailable"
        ? "The linked item is unavailable. It may have been deleted, may not be ready, or may not be accessible to this account."
        : "",
  );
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
    filters = applied,
  ) {
    const params = new URLSearchParams({
      status: targetStatus,
      sort: filters.sort,
    });
    if (filters.category) params.set("category", filters.category);
    if (filters.keyword) params.set("keyword", filters.keyword);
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
    filters = applied,
  ) {
    setBusy(true);
    setError("");
    setNotice("");
    setTargetMessage("");
    try {
      await load(targetStatus, targetCursor, filters);
      setApplied(filters);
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
    setTargetMessage("");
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
      "Record saved. Its details are shown above. The list follows your applied library filters.",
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
  const records = page.records;
  return (
    <div className="ui-section grid min-w-0 grid-cols-1 ui-stack">
      {targetMessage && (
        <p role="status" className="surface-card muted-text">
          {targetMessage}
        </p>
      )}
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
          <dl className="record-detail ui-space-top grid min-w-0 grid-cols-1 ui-inline">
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
          {detail.status === "archived" && (
            <p className="muted-text ui-space-top text-sm">
              This record is archived. Its supporting documents are preserved.
            </p>
          )}
          <div className="ui-space-top">
            <CopyReferenceLink
              reference={{ type: "academicRecord", id: detail.id }}
              title={detail.title}
            />
          </div>
          <Attachments
            key={detail.id}
            recordId={detail.id}
            targetId={
              initialTarget?.record?.id === detail.id &&
              initialTarget.resolution.ref.type === "supportingDocument"
                ? initialTarget.resolution.ref.id
                : undefined
            }
          />

          <button
            className="button button-secondary ui-space-top"
            onClick={() => setDetail(null)}
          >
            Close record
          </button>
        </section>
      )}
      <div className="flex flex-wrap items-center justify-between ui-grid">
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
      <OpenReference />
      <form
        onSubmit={(event) => {
          event.preventDefault();
          void navigate(status, null, [], {
            category,
            keyword: keyword.trim(),
            sort,
          });
        }}
      >
        <fieldset
          disabled={busy || !!editor}
          className="grid min-w-0 grid-cols-1 ui-grid sm:grid-cols-2 lg:grid-cols-4"
        >
          <legend className="sr-only">Library search and filters</legend>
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
            <label htmlFor="library-search">Search your library</label>
            <input
              id="library-search"
              type="search"
              value={keyword}
              maxLength={300}
              onChange={(event) => setKeyword(event.target.value)}
            />
          </div>
          <div className="form-field">
            <label htmlFor="library-category">Category</label>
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
            <label htmlFor="library-sort">Sort records</label>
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
          <div className="flex flex-wrap ui-inline sm:col-span-2 lg:col-span-4">
            <button className="button" type="submit">
              Search / Apply filters
            </button>
            <button
              className="button button-secondary"
              type="button"
              onClick={() => {
                setKeyword("");
                setCategory("");
                setSort("date-desc");
                void navigate(status, null, [], {
                  keyword: "",
                  category: "",
                  sort: "date-desc",
                });
              }}
            >
              Clear search and filters
            </button>
          </div>
        </fieldset>
      </form>
      <p id="library-scope" className="muted-text text-sm" aria-live="polite">
        {applied.keyword
          ? `Search segment ${history.length + 1}: ${records.length} matches from ${page.scanned ?? 0} inspected records. `
          : `Page ${history.length + 1}: up to 25 records. `}
        Applied to your entire {status} library
        {applied.category
          ? ` · ${recordCategories[applied.category as keyof typeof recordCategories]}`
          : ""}
        {applied.keyword ? ` · Search: “${applied.keyword}”` : ""}.
        {applied.keyword &&
          (page.nextCursor
            ? " More records remain to be searched. Continue search to find later matches; these are not complete results."
            : " End of this search traversal reached. Previous segments may contain other matches.")}
        {applied.sort === "title" &&
          " Title sorting uses case-sensitive Unicode order."}{" "}
        Search and filter changes take effect when you choose Search / Apply
        filters. Status changes apply immediately.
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
              {applied.keyword && (page.nextCursor || history.length > 0)
                ? "No matches in this search segment"
                : applied.keyword || applied.category
                  ? "No matching records"
                  : !cursor
                    ? status === "active"
                      ? "No active records yet"
                      : "No archived records"
                    : "No more records"}
            </h3>
            <p className="muted-text mt-2">
              {page.nextCursor && applied.keyword
                ? "More records remain. Choose Continue search to keep searching your library."
                : applied.keyword || applied.category
                  ? "Try a different search or category. Earlier search segments may contain matches."
                  : !cursor && status === "active"
                    ? "Add your first academic accomplishment to begin your library."
                    : "Try another view or return to a previous page."}
            </p>
          </div>
        ) : (
          <ul className="grid min-w-0 grid-cols-1 ui-grid">
            {records.map((record) => (
              <li key={record.id} className="surface-card">
                <div className="flex flex-wrap items-start justify-between ui-grid">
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
                    className="flex flex-wrap ui-tight"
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
      <nav className="flex flex-wrap ui-inline" aria-label="Record pages">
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
          {applied.keyword ? "Previous search segment" : "Previous page"}
        </button>
        <button
          className="button button-secondary"
          disabled={busy || !!editor || !page.nextCursor}
          onClick={() =>
            void navigate(status, page.nextCursor, [...history, cursor])
          }
        >
          {applied.keyword ? "Continue search" : "Next page"}
        </button>
      </nav>
    </div>
  );
}
