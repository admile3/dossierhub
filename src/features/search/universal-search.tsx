"use client";
import {
  ModuleToolbar,
  PageHeader,
  PageBreadcrumbs,
} from "@/components/shared/page-header";
import { useCallback, useEffect, useId, useRef, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { Search, Eye, Hash, BookOpen } from "lucide-react";
import { recordCategories } from "@/schemas/record";
import {
  RecordCategoryBadge,
  RecordStatusBadge,
} from "@/features/library/record-detail";
import { tagSearchToken, type SearchPage } from "@/schemas/search";
import { PanelEmptyState } from "@/components/shared/panel-section";
import type { GlobalTag } from "@/schemas/tag";
import { Library, type RecordPreviewHandle } from "@/features/library/library";

export function UniversalSearch() {
  const url = useSearchParams();
  const parameters = new URLSearchParams(url.toString());
  for (const key of ["record", "attachment", "action"]) parameters.delete(key);
  return (
    <SearchPanel
      key={parameters.toString()}
      parameters={parameters.toString()}
    />
  );
}
function SearchPanel({ parameters }: { parameters: string }) {
  const router = useRouter(),
    initial = new URLSearchParams(parameters),
    input = useRef<HTMLInputElement>(null),
    id = useId();
  const preview = useRef<RecordPreviewHandle>(null);
  useEffect(() => {
    preview.current?.restoreFromURL();
  }, []);
  const [q, setQ] = useState(initial.get("q") ?? ""),
    [category, setCategory] = useState(initial.get("category") ?? ""),
    [status, setStatus] = useState(initial.get("status") ?? "active");
  const [pages, setPages] = useState<SearchPage[]>([]),
    [loading, setLoading] = useState(!!initial.get("q")?.trim()),
    [error, setError] = useState("");
  const [suggestions, setSuggestions] = useState<GlobalTag[]>([]),
    [suggestOpen, setSuggestOpen] = useState(false),
    [active, setActive] = useState(0),
    [suggestError, setSuggestError] = useState("");
  // Suggestions complete the last unquoted #token. Quoted/escaped names remain supported on submit.
  const suffix = q.match(/(?:^|\s)#([^\s"#]*)$/u),
    prefix = suffix?.[1];
  useEffect(() => {
    if (prefix === undefined || !suggestOpen) return;
    const abort = new AbortController(),
      timer = setTimeout(() => {
        const params = new URLSearchParams({ q: prefix, status: "all" });
        void fetch(`/api/tags?${params}`, {
          cache: "no-store",
          credentials: "same-origin",
          signal: abort.signal,
        })
          .then(async (response) => {
            const data = await response.json();
            if (!response.ok)
              throw Error(
                "Tag suggestions unavailable. You can still submit the exact tag name.",
              );
            if (!abort.signal.aborted) {
              setSuggestions(data.tags);
              setActive(0);
              setSuggestError("");
            }
          })
          .catch((error) => {
            if (!abort.signal.aborted) {
              setSuggestions([]);
              setSuggestError(error.message);
            }
          });
      }, 250);
    return () => {
      clearTimeout(timer);
      abort.abort();
    };
  }, [prefix, suggestOpen]);
  const request = useCallback(
    async (cursor?: string, signal?: AbortSignal) => {
      const params = new URLSearchParams(parameters);
      if (cursor) params.set("cursor", cursor);
      const response = await fetch(`/api/search?${params}`, {
        cache: "no-store",
        credentials: "same-origin",
        signal,
      });
      const page = await response.json();
      if (!response.ok)
        throw Error(page.error ?? "Search is temporarily unavailable.");
      return page as SearchPage;
    },
    [parameters],
  );
  useEffect(() => {
    if (!new URLSearchParams(parameters).get("q")?.trim()) return;
    const abort = new AbortController();
    void request(undefined, abort.signal)
      .then((page) => {
        if (!abort.signal.aborted) setPages([page]);
      })
      .catch((error) => {
        if (!abort.signal.aborted) setError(error.message);
      })
      .finally(() => {
        if (!abort.signal.aborted) setLoading(false);
      });
    return () => abort.abort();
  }, [parameters, request]);
  function submit(nextCategory = category, nextStatus = status) {
    setSuggestOpen(false);
    const params = new URLSearchParams();
    if (q.trim()) params.set("q", q.trim());
    if (nextCategory) params.set("category", nextCategory);
    if (nextStatus !== "active") params.set("status", nextStatus);
    if (params.toString() === parameters) {
      void load();
      return;
    }
    router.push(`/search${params.size ? `?${params}` : ""}`);
  }
  async function load(cursor?: string) {
    setLoading(true);
    setError("");
    try {
      const page = await request(cursor);
      setPages((previous) => (cursor ? [...previous, page] : [page]));
    } catch (error) {
      setError(error instanceof Error ? error.message : "Unable to search.");
    } finally {
      setLoading(false);
    }
  }
  function select(tag: GlobalTag) {
    setQ(q.replace(/#[^\s"#]*$/u, tagSearchToken(tag.name)) + " ");
    setSuggestOpen(false);
    input.current?.focus();
  }
  const latest = pages.at(-1),
    count = pages.reduce((sum, page) => sum + page.results.length, 0),
    scanned = pages.reduce((sum, page) => sum + page.scanned, 0);
  const activeId =
    suggestOpen && suggestions[active]
      ? `${id}-${suggestions[active].id}`
      : undefined;
  useEffect(() => {
    if (activeId)
      document.getElementById(activeId)?.scrollIntoView?.({ block: "nearest" });
  }, [activeId]);
  return (
    <div className="universal-search ui-stack">
      <PageHeader
        title="Universal Search"
        eyebrow="Academic discovery"
        description="Search your account-wide academic records by text and registered tags."
        breadcrumbs={
          <PageBreadcrumbs
            items={[
              { label: "Home", href: "/dashboard" },
              { label: "Universal Search" },
            ]}
          />
        }
      />
      <form
        className="surface-card search-query-panel"
        aria-label="Universal search"
        onSubmit={(event) => {
          event.preventDefault();
          submit();
        }}
      >
        <div
          className="form-field search-main-field"
          onBlur={(event) => {
            if (!event.currentTarget.contains(event.relatedTarget as Node))
              setSuggestOpen(false);
          }}
        >
          <label htmlFor={id}>Search records or use #tag</label>
          <div className="search-input-row">
            <input
              ref={input}
              id={id}
              role="combobox"
              aria-autocomplete="list"
              aria-expanded={suggestOpen && prefix !== undefined}
              aria-controls={`${id}-suggestions`}
              aria-activedescendant={activeId}
              aria-describedby={`${id}-help ${id}-scope`}
              value={q}
              maxLength={300}
              autoComplete="off"
              placeholder="Title, contributor, venue, or #tag…"
              onChange={(event) => {
                setQ(event.target.value);
                setSuggestions([]);
                setSuggestError("");
                setActive(0);
                setSuggestOpen(true);
              }}
              onKeyDown={(event) => {
                if (event.key === "Escape" && suggestOpen) {
                  event.preventDefault();
                  setSuggestOpen(false);
                }
                if (
                  suggestOpen &&
                  prefix !== undefined &&
                  ["ArrowDown", "ArrowUp"].includes(event.key)
                ) {
                  event.preventDefault();
                  setActive((value) =>
                    Math.max(
                      0,
                      Math.min(
                        suggestions.length - 1,
                        value + (event.key === "ArrowDown" ? 1 : -1),
                      ),
                    ),
                  );
                }
                if (event.key === "Enter" && activeId) {
                  event.preventDefault();
                  select(suggestions[active]);
                }
              }}
            />
            <button className="button" type="submit" disabled={loading}>
              <Search size={18} aria-hidden="true" />
              Search
            </button>
          </div>
          {suggestOpen && prefix !== undefined && (
            <div
              className="tag-suggestions"
              onKeyDown={(event) => {
                if (event.key === "Escape") setSuggestOpen(false);
              }}
            >
              <ul
                role="listbox"
                id={`${id}-suggestions`}
                aria-label="Registered tag suggestions"
              >
                {suggestions.map((tag, index) => (
                  <li
                    role="option"
                    id={`${id}-${tag.id}`}
                    aria-selected={index === active}
                    key={tag.id}
                    onMouseDown={(event) => event.preventDefault()}
                    onClick={() => select(tag)}
                  >
                    {tag.name}
                    {tag.status === "archived" ? " (archived)" : ""}
                  </li>
                ))}
              </ul>
              <p className="muted-text text-sm" role="status">
                {suggestError ||
                  "Select a registered tag, or submit its exact name. Refine the prefix to see other tags."}
              </p>
            </div>
          )}
        </div>
        <ModuleToolbar label="Search filters">
          <div className="form-field">
            <label htmlFor={`${id}-category`}>Category</label>
            <select
              id={`${id}-category`}
              value={category}
              disabled={loading}
              onChange={(event) => {
                setCategory(event.target.value);
                submit(event.target.value, status);
              }}
            >
              <option value="">All categories</option>
              {Object.entries(recordCategories).map(([key, label]) => (
                <option value={key} key={key}>
                  {label}
                </option>
              ))}
            </select>
          </div>
          <div className="form-field">
            <label htmlFor={`${id}-status`}>Record status</label>
            <select
              id={`${id}-status`}
              value={status}
              disabled={loading}
              onChange={(event) => {
                setStatus(event.target.value);
                submit(category, event.target.value);
              }}
            >
              <option value="active">Active</option>
              <option value="archived">Archived</option>
              <option value="all">All · active first</option>
            </select>
          </div>
          {(q || category || status !== "active") && (
            <button
              className="button button-secondary search-reset"
              type="button"
              disabled={loading}
              onClick={() => {
                setQ("");
                setCategory("");
                setStatus("active");
                setSuggestOpen(false);
                if (parameters) router.push("/search");
              }}
            >
              Clear search
            </button>
          )}
        </ModuleToolbar>
        <div className="search-guidance">
          <p id={`${id}-help`} className="muted-text text-sm">
            Use a text phrase or exact #tag name. Multiple tags narrow results
            together.
          </p>
          <p id={`${id}-scope`} className="muted-text text-sm">
            Academic records only. Requirements, tasks, calendar events, and
            attachment names or contents are not currently searchable.
          </p>
        </div>
      </form>
      <section
        className="search-results"
        aria-labelledby="search-results-heading"
        aria-busy={loading}
      >
        <h2 id="search-results-heading">
          {initial.get("q")?.trim() ? "Search results" : "Ready to search"}
        </h2>
        <p role="status" aria-live="polite" className="muted-text text-sm">
          {loading
            ? count
              ? `Searching more records… ${count} loaded result${count === 1 ? " remains" : "s remain"} available.`
              : "Searching your records…"
            : error
              ? count
                ? `${count} loaded result${count === 1 ? "" : "s"} retained. Search could not finish; retry the request.`
                : "Search could not finish. Retry the request."
              : latest?.unresolvedTags.length
                ? "No records were searched because a registered tag could not be resolved."
                : pages.length
                  ? `${count} loaded result${count === 1 ? "" : "s"}. ${latest?.nextCursor ? "More records remain — continue searching to see additional matches." : "Search complete for the selected filters."}`
                  : ""}
        </p>
        {error && (
          <div role="alert" className="auth-error surface-card">
            <p>{error}</p>
            <button
              className="button button-secondary"
              disabled={loading}
              onClick={() => void load(latest?.nextCursor ?? undefined)}
            >
              Retry search
            </button>
          </div>
        )}
        {latest?.unresolvedTags.length ? (
          <div className="surface-card search-empty">
            <Hash aria-hidden="true" />
            <h3>Registered tag not found</h3>
            <p>
              No tag matches{" "}
              {latest.unresolvedTags.map((name) => `“${name}”`).join(", ")}.
              Check its current name or choose a suggestion. Legacy labels do
              not resolve as registered tags.
            </p>
          </div>
        ) : !initial.get("q")?.trim() ? (
          <PanelEmptyState
            title="Find an academic record"
            description="Search existing academic records by a phrase or registered tag."
          />
        ) : (
          !loading &&
          !error &&
          !count && (
            <div className="surface-card search-empty">
              <Search aria-hidden="true" />
              <h3>
                {latest?.nextCursor
                  ? "No matches in the records checked"
                  : "No matching records"}
              </h3>
              <p>
                {latest?.nextCursor
                  ? "Continue searching: additional records have not been checked yet."
                  : "Try a shorter phrase, another category, or include archived records."}
              </p>
            </div>
          )
        )}
        {!!count && (
          <div className="surface-card search-directory">
            <table className="record-directory-table search-directory-table">
              <caption className="sr-only">Search results</caption>
              <thead>
                <tr>
                  <th scope="col">Record</th>
                  <th scope="col">Category</th>
                  <th scope="col">Tags</th>
                  <th scope="col">Status</th>
                  <th scope="col">Action</th>
                </tr>
              </thead>
              <tbody>
                {pages
                  .flatMap((page) => page.results)
                  .map((result) => (
                    <tr
                      key={`${result.type}-${result.id}`}
                      className="search-directory-row"
                    >
                      <th scope="row" className="search-record-cell">
                        <div className="search-result-identity">
                          <BookOpen size={18} aria-hidden="true" />
                          <a
                            className="library-record-title"
                            href={result.href}
                            onClick={(event) => {
                              if (
                                event.button !== 0 ||
                                event.metaKey ||
                                event.ctrlKey ||
                                event.shiftKey ||
                                event.altKey
                              )
                                return;
                              event.preventDefault();
                              preview.current?.open(result.id);
                            }}
                          >
                            {result.title}
                          </a>
                        </div>
                        {result.context && (
                          <p className="muted-text text-sm">{result.context}</p>
                        )}
                      </th>
                      <td data-label="Category">
                        <RecordCategoryBadge category={result.category} />
                      </td>
                      <td data-label="Tags">
                        {result.tags.length ? (
                          <ul
                            className="record-chips"
                            aria-label="Registered tags"
                          >
                            {result.tags.map((tag) => (
                              <li key={tag.id}>
                                {tag.name}
                                {tag.status === "archived" ? " (archived)" : ""}
                              </li>
                            ))}
                          </ul>
                        ) : (
                          <span className="muted-text text-sm">
                            None assigned
                          </span>
                        )}
                      </td>
                      <td data-label="Status">
                        <RecordStatusBadge status={result.status} />
                      </td>
                      <td data-label="Action">
                        <button
                          className="button button-secondary directory-icon-button"
                          aria-label={`View ${result.title}`}
                          title={`View ${result.title}`}
                          onClick={(event) => {
                            event.currentTarget.focus({ preventScroll: true });
                            preview.current?.open(result.id);
                          }}
                        >
                          <Eye size={18} aria-hidden="true" />
                        </button>
                      </td>
                    </tr>
                  ))}
              </tbody>
            </table>
          </div>
        )}
        <div className="search-result-footer">
          {!!pages.length && !latest?.unresolvedTags.length && !error && (
            <details className="search-coverage">
              <summary>Search coverage</summary>
              <p>
                {scanned} candidate records checked. Matches are prioritized
                within each retrieved segment, not globally ranked.{" "}
                {latest?.nextCursor
                  ? "Additional records remain unchecked."
                  : "The selected filters have been fully traversed."}
              </p>
            </details>
          )}
          {latest?.nextCursor && (
            <button
              className="button button-secondary"
              disabled={loading}
              onClick={() => void load(latest.nextCursor!)}
            >
              Continue search
            </button>
          )}
        </div>
      </section>
      <Library
        initialPage={{ records: [], nextCursor: null }}
        previewOnly
        previewRef={preview}
      />
    </div>
  );
}
