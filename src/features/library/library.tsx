"use client";
import Link from "next/link";
import { Pencil } from "lucide-react";
import { TagPicker } from "@/features/tags/tag-picker";
import type { TagLabel } from "@/schemas/tag";
import { useToast } from "@/components/shared/toast-provider";
import { RecordDirectory } from "./record-directory";
import { CopyReferenceLink } from "@/features/references/copy-reference-link";
import { LibraryHeader } from "./library-header";
import { LibrarySummaryCards, type LibrarySummary } from "./library-summary";
import { RecordModal } from "./record-modal";
import { useModalHistory, navigationFromURL } from "./modal-history";
import type { LibraryNavigation } from "./navigation";
import type { LibraryReferenceTarget } from "@/schemas/reference";
import { Attachments } from "@/features/attachments/attachments";
import {
  useCallback,
  useEffect,
  useImperativeHandle,
  useRef,
  useState,
  type Ref,
} from "react";
import {
  recordCategories,
  type AcademicRecord,
  type RecordPage,
} from "@/schemas/record";
import { LocalTimestamp, RecordBadges, RecordContent } from "./record-detail";
import { RecordForm } from "./record-form";
import type { RecordCategory } from "./navigation";
import type { LibrarySort } from "./query";

export type RecordPreviewHandle = {
  open: (id: string) => void;
  restoreFromURL: () => void;
};

export function Library({
  initialPage,
  initialSummary = null,
  initialCategory = "",
  initialCreate = false,
  initialTarget = null,
  invalidTarget = false,
  previewOnly = false,
  previewRef,
  onPreviewNavigation,
  previewRefreshNotice = "Record saved. Search again to refresh result summaries.",
}: {
  initialPage: RecordPage;
  initialSummary?: LibrarySummary | null;
  initialCategory?: RecordCategory | "";
  initialCreate?: boolean;
  initialTarget?: LibraryReferenceTarget | null;
  invalidTarget?: boolean;
  previewOnly?: boolean;
  previewRef?: Ref<RecordPreviewHandle>;
  onPreviewNavigation?: () => void;
  previewRefreshNotice?: string;
}) {
  const toast = useToast();
  const [summary, setSummary] = useState(initialSummary);
  const [targetAttachment, setTargetAttachment] = useState(
    initialTarget?.resolution.ref.type === "supportingDocument"
      ? initialTarget.resolution.ref.id
      : undefined,
  );
  const [modalMessage, setModalMessage] = useState("");
  const formState = useRef({ dirty: false, busy: false });
  const attachmentState = useRef({ dirty: false, busy: false });
  const returnFocus = useRef<HTMLElement | null>(null);
  const previewScroll = useRef(0);
  const request = useRef<AbortController | null>(null);
  const onFormState = useCallback(
    (state: { dirty: boolean; busy: boolean }) => {
      const wasBusy = formState.current.busy;
      formState.current = state;
      if (wasBusy && !state.busy)
        setModalMessage((previous) =>
          previous.startsWith("Please wait for the current") ? "" : previous,
        );
    },
    [],
  );
  const onAttachmentState = useCallback(
    (state: { dirty: boolean; busy: boolean }) => {
      const wasBusy = attachmentState.current.busy;
      attachmentState.current = state;
      if (wasBusy && !state.busy)
        setModalMessage((previous) =>
          previous.startsWith("Please wait for the current") ? "" : previous,
        );
    },
    [],
  );
  const canLeave = useCallback(() => {
    if (formState.current.busy || attachmentState.current.busy) {
      setModalMessage(
        "Please wait for the current save or document operation to finish.",
      );
      return false;
    }
    if (
      (formState.current.dirty || attachmentState.current.dirty) &&
      !window.confirm("Discard unsaved changes and selected files?")
    )
      return false;
    return true;
  }, []);
  const [page, setPage] = useState(initialPage);
  const [status, setStatus] = useState<"active" | "archived">(
    initialTarget?.record?.status ?? "active",
  );
  const [cursor, setCursor] = useState<string | null>(null);
  const [history, setHistory] = useState<(string | null)[]>([]);
  const [keyword, setKeyword] = useState("");
  const [category, setCategory] = useState<string>(initialCategory);
  const [sort, setSort] = useState<LibrarySort>("date-desc");
  const [tagFilter, setTagFilter] = useState<TagLabel[]>([]);
  const [applied, setApplied] = useState<{
    category: string;
    tag: string;
    keyword: string;
    sort: LibrarySort;
  }>({
    category: initialCategory,
    tag: "",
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
  const restoreFocus = useCallback(() => {
    const target = returnFocus.current;
    if (target?.isConnected && !target.hasAttribute("disabled"))
      target.focus({ preventScroll: previewOnly });
    else
      document
        .querySelector<HTMLElement>(".library-module-header button")
        ?.focus();
    if (previewOnly) {
      if (!target?.isConnected)
        document
          .querySelector<HTMLElement>(
            "[data-record-preview-focus], .search-input-row input",
          )
          ?.focus({ preventScroll: true });
      window.scrollTo({ top: previewScroll.current, behavior: "instant" });
    }
  }, [previewOnly]);
  async function historyNavigation(navigation: LibraryNavigation) {
    request.current?.abort();
    setEditor(null);
    setDetail(null);
    setBusy(false);
    setTargetAttachment(undefined);
    setModalMessage("");
    setTargetMessage(
      navigation.invalidTarget
        ? "This item link is invalid. Open a record from the directory instead."
        : "",
    );
    if (navigation.create && !previewOnly) setEditor("new");
    else if (navigation.target)
      await view(
        {
          id:
            navigation.target.type === "academicRecord"
              ? navigation.target.id
              : navigation.target.recordId,
        },
        false,
        false,
        navigation.target.type === "supportingDocument"
          ? navigation.target.id
          : undefined,
      );
  }
  const writeHistory = useModalHistory(historyNavigation, canLeave);
  const writeModalURL = (
    target: Parameters<typeof writeHistory>[0],
    mode?: "push" | "replace",
  ) => {
    writeHistory(target, mode);
    onPreviewNavigation?.();
  };
  useImperativeHandle(previewRef, () => ({
    open(id) {
      if (!canLeave()) return;
      previewScroll.current = window.scrollY;
      void view({ id }, false);
    },
    restoreFromURL() {
      if (!canLeave()) return;
      previewScroll.current = window.scrollY;
      void historyNavigation(navigationFromURL(window.location.href));
    },
  }));
  function closeModal() {
    if (!canLeave()) return;
    request.current?.abort();
    setBusy(false);
    setEditor(null);
    setDetail(null);
    setTargetAttachment(undefined);
    setModalMessage("");
    if (previewOnly) {
      setError("");
      setTargetMessage("");
    }
    writeModalURL(null, "replace");
  }
  useEffect(() => {
    const beforeUnload = (event: BeforeUnloadEvent) => {
      if (
        formState.current.dirty ||
        formState.current.busy ||
        attachmentState.current.dirty ||
        attachmentState.current.busy
      ) {
        event.preventDefault();
        event.returnValue = "";
      }
    };
    window.addEventListener("beforeunload", beforeUnload);
    return () => {
      window.removeEventListener("beforeunload", beforeUnload);
      request.current?.abort();
    };
  }, []);
  async function refreshSummary() {
    if (!initialSummary) return;
    try {
      const response = await fetch("/api/academic-records/summary", {
        cache: "no-store",
        credentials: "same-origin",
      });
      const result = await response.json();
      if (
        !response.ok ||
        ![result.total, result.active].every(
          (value) =>
            value === null || (Number.isSafeInteger(value) && value >= 0),
        )
      )
        throw new Error();
      setSummary(result);
    } catch {
      setSummary({ total: null, active: null });
    }
  }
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
    if (filters.tag) params.set("tag", filters.tag);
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
  async function view(
    record: Pick<AcademicRecord, "id">,
    edit: boolean,
    updateURL = true,
    attachmentId?: string,
  ) {
    if (updateURL) returnFocus.current = document.activeElement as HTMLElement;
    request.current?.abort();
    const controller = new AbortController();
    request.current = controller;
    setModalMessage("");
    setBusy(true);
    setError("");
    setNotice("");
    setTargetMessage("");
    try {
      const response = await fetch(`/api/academic-records/${record.id}`, {
        cache: "no-store",
        credentials: "same-origin",
        signal: controller.signal,
      });
      const result = await response.json();
      if (controller.signal.aborted) return;
      if (!response.ok)
        throw new Error(result.error ?? "Unable to open record.");
      setTargetAttachment(attachmentId);
      if (updateURL) writeModalURL({ type: "academicRecord", id: record.id });
      if (edit) {
        setEditor(result);
        setDetail(null);
      } else setDetail(result);
    } catch (error) {
      if (!controller.signal.aborted)
        setError(
          error instanceof Error ? error.message : "Unable to open record.",
        );
    } finally {
      if (!controller.signal.aborted) setBusy(false);
    }
  }
  async function changeStatus(record: AcademicRecord) {
    let changed = false;
    const target = record.status === "active" ? "archived" : "active";
    setBusy(true);
    setError("");
    setNotice("");
    try {
      const response = await fetch(`/api/academic-records/${record.id}`, {
        method: "PATCH",
        credentials: "same-origin",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ status: target }),
      });
      const result = await response.json();
      if (!response.ok)
        throw new Error(result.error ?? "Unable to change record status.");
      changed = true;
      toast.success(
        target === "archived" ? "Record archived" : "Record restored",
      );
      setDetail(null);
      await load();
      document
        .getElementById("library-records-heading")
        ?.focus({ preventScroll: true });
      void refreshSummary();
      setNotice(
        target === "archived"
          ? "Record archived. You can restore it in the archived view."
          : "Record restored to the active library.",
      );
    } catch (error) {
      toast.error(
        changed
          ? target === "archived"
            ? "Record archived, but refresh failed"
            : "Record restored, but refresh failed"
          : target === "archived"
            ? "Unable to archive record"
            : "Unable to restore record",
      );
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
    setBusy(true);
    setError("");
    setNotice(
      previewOnly
        ? "Record saved. Refreshing details…"
        : "Record saved. Refreshing your library…",
    );
    try {
      if (!previewOnly) await load(targetStatus, null);
      setStatus(targetStatus);
      setCursor(null);
      setHistory([]);
      const response = await fetch(`/api/academic-records/${id}`, {
        cache: "no-store",
        credentials: "same-origin",
      });
      if (!response.ok) throw new Error("Unable to refresh record details.");
      const record = await response.json();
      setNotice(
        previewOnly
          ? previewRefreshNotice
          : "Record saved. Your library has been refreshed.",
      );
      setEditor(null);
      setDetail(record);
      setTargetAttachment(undefined);
      writeModalURL({ type: "academicRecord", id }, "replace");
      if (!previewOnly) void refreshSummary();
    } catch {
      toast.error(
        previewOnly
          ? "Record saved, but details could not refresh"
          : "Record saved, but library refresh failed",
      );
      setNotice("");
      setModalMessage(
        previewOnly
          ? "Your record was saved, but details could not refresh. Use Open saved record below or reload the page."
          : "Your record was saved, but the library could not refresh. Use Open saved record below or reload the library.",
      );
      setError(
        previewOnly
          ? "Your record was saved, but details could not refresh. Reload the page to try again."
          : "Your record was saved, but the list could not refresh. Reload the page to try again.",
      );
    } finally {
      setBusy(false);
    }
  }
  const previewRecordId =
    detail?.id ?? (editor && editor !== "new" ? editor.id : null);
  const records = page.records;
  return (
    <div
      className={
        previewOnly
          ? "record-preview-host"
          : "ui-section grid min-w-0 grid-cols-1 ui-stack"
      }
    >
      {previewOnly && (
        <>
          {busy && !detail && !editor && (
            <p role="status" className="muted-text">
              Opening record…
            </p>
          )}
          {error && (
            <p role="alert" className="auth-error">
              {error}
            </p>
          )}
          {notice && !detail && !editor && (
            <p role="status" className="muted-text text-sm">
              {notice}
            </p>
          )}
          {(error || targetMessage) && !detail && !editor && (
            <button className="button button-secondary" onClick={closeModal}>
              Dismiss record message
            </button>
          )}
        </>
      )}
      {targetMessage && !detail && !editor && (
        <p role="status" className="surface-card muted-text">
          {targetMessage}
        </p>
      )}
      {!previewOnly && (
        <>
          <LibraryHeader
            disabled={busy}
            onCreate={() => {
              returnFocus.current = document.activeElement as HTMLElement;
              setEditor("new");
              setDetail(null);
              setError("");
              setNotice("");
              setModalMessage("");
              writeModalURL("create");
            }}
          />
          <LibrarySummaryCards summary={summary} />
          <form
            className="surface-card library-filter-card"
            aria-label="Library search"
            onSubmit={(event) => {
              event.preventDefault();
              void navigate(status, null, [], {
                category,
                tag: tagFilter[0]?.id ?? "",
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
                    void navigate(
                      event.target.value as typeof status,
                      null,
                      [],
                      {
                        category,
                        tag: tagFilter[0]?.id ?? "",
                        keyword: keyword.trim(),
                        sort,
                      },
                    )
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
                  onChange={(event) => {
                    setCategory(event.target.value);
                    void navigate(status, null, [], {
                      category: event.target.value,
                      tag: tagFilter[0]?.id ?? "",
                      keyword: keyword.trim(),
                      sort,
                    });
                  }}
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
                  onChange={(event) => {
                    const next = event.target.value as LibrarySort;
                    setSort(next);
                    void navigate(status, null, [], {
                      category,
                      tag: tagFilter[0]?.id ?? "",
                      keyword: keyword.trim(),
                      sort: next,
                    });
                  }}
                >
                  <option value="date-desc">Date: newest first</option>
                  <option value="date-asc">Date: oldest first</option>
                  <option value="title">Title: A–Z</option>
                </select>
              </div>
              <TagPicker
                disabled={busy || !!editor}
                label="Filter by tag"
                value={tagFilter}
                allowCreate={false}
                includeArchived
                multiple={false}
                onChange={(tags) => {
                  setTagFilter(tags);
                  void navigate(status, null, [], {
                    category,
                    keyword: keyword.trim(),
                    sort,
                    tag: tags[0]?.id ?? "",
                  });
                }}
              />
              <div className="flex flex-wrap ui-inline sm:col-span-2 lg:col-span-4">
                <button className="button" type="submit">
                  Search
                </button>
                <button
                  className="button button-secondary"
                  type="button"
                  onClick={() => {
                    setTagFilter([]);
                    setKeyword("");
                    setCategory("");
                    setSort("date-desc");
                    void navigate(status, null, [], {
                      keyword: "",
                      tag: "",
                      category: "",
                      sort: "date-desc",
                    });
                  }}
                >
                  Clear filters
                </button>
                <Link href="/library/tags" className="button button-secondary">
                  Manage tags
                </Link>
              </div>
            </fieldset>
          </form>
          <p
            id="library-scope"
            className="muted-text text-sm"
            aria-live="polite"
          >
            {applied.keyword
              ? `Search segment ${history.length + 1} · ${records.length} matches · ${page.scanned ?? 0} candidates checked. ${page.nextCursor ? "More records remain to search." : "End of traversal; earlier segments may contain other matches."}`
              : `Page ${history.length + 1} · ${records.length} records${page.nextCursor ? " · More records available" : " · End of results"}`}
            {applied.sort === "title" && " · Case-sensitive title order"}
          </p>
          <div
            role="status"
            aria-live="polite"
            className="text-sm library-status"
          >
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
            className="surface-card library-directory"
            aria-label="Academic records"
            aria-busy={busy}
            aria-describedby="library-scope"
          >
            <h2
              id="library-records-heading"
              className="library-directory-heading"
              tabIndex={-1}
            >
              Your records
            </h2>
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
              <RecordDirectory
                page={page}
                disabled={busy || !!editor}
                onView={(record) => void view(record, false)}
                onEdit={(record) => void view(record, true)}
                onStatus={(record) => void changeStatus(record)}
              />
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
        </>
      )}
      {(editor || detail) && (
        <RecordModal
          className="library-record-modal"
          titleId={editor ? "record-form-heading" : "record-detail-heading"}
          onRequestClose={closeModal}
          onAfterClose={restoreFocus}
          message={modalMessage}
          footer={
            <>
              {!editor && detail ? (
                <div className="record-footer-timestamps">
                  <span>
                    Created: <LocalTimestamp value={detail.createdAt} compact />
                  </span>
                  <span>
                    Updated: <LocalTimestamp value={detail.updatedAt} compact />
                  </span>
                </div>
              ) : (
                <span className="muted-text text-sm">
                  Review your changes before closing.
                </span>
              )}
              <div className="record-footer-actions">
                <button
                  className="button button-secondary"
                  onClick={closeModal}
                >
                  {editor ? "Close editor" : "Close"}
                </button>
                {previewOnly && previewRecordId && (
                  <Link
                    className="button"
                    href={`/library?record=${previewRecordId}`}
                    onClick={(event) => {
                      if (!canLeave()) event.preventDefault();
                    }}
                  >
                    Open in Record Library
                  </Link>
                )}
              </div>
            </>
          }
        >
          {editor ? (
            <RecordForm
              key={editor === "new" ? "new" : editor.id}
              record={editor === "new" ? undefined : editor}
              onSaved={saved}
              onCancel={closeModal}
              onStateChange={onFormState}
            />
          ) : (
            detail && (
              <section
                aria-labelledby="record-detail-heading"
                className="record-modal-detail"
              >
                <header className="record-detail-header">
                  <div className="record-title-group">
                    <h2
                      tabIndex={-1}
                      id="record-detail-heading"
                      className="record-title"
                    >
                      {detail.title}
                    </h2>
                    <RecordBadges record={detail} />
                  </div>
                  <div className="record-detail-actions">
                    <button
                      className="button"
                      disabled={busy}
                      onClick={() => {
                        if (!canLeave()) return;
                        setEditor(detail);
                        setDetail(null);
                        setModalMessage("");
                      }}
                    >
                      <Pencil size={19} aria-hidden="true" /> Edit record
                    </button>
                    <CopyReferenceLink
                      reference={{ type: "academicRecord", id: detail.id }}
                      title={detail.title}
                    />
                  </div>
                </header>
                {targetMessage && (
                  <p role="status" className="muted-text ui-message">
                    {targetMessage}
                  </p>
                )}
                <RecordContent record={detail} />
                <Attachments
                  key={detail.id}
                  recordId={detail.id}
                  targetId={targetAttachment}
                  onStateChange={onAttachmentState}
                />
              </section>
            )
          )}
        </RecordModal>
      )}
    </div>
  );
}
