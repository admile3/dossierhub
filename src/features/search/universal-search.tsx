"use client";
import Link from "next/link";
import { useCallback, useEffect, useId, useRef, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { Search, BookOpen, ArrowRight, Hash } from "lucide-react";
import { recordCategories, type AcademicRecord } from "@/schemas/record";
import {
  RecordCategoryBadge,
  RecordStatusBadge,
} from "@/features/library/record-detail";
import { tagSearchToken, type SearchPage } from "@/schemas/search";
import type { GlobalTag } from "@/schemas/tag";

export function UniversalSearch() {
  const parameters = useSearchParams();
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
      <header className="search-module-header">
        <div className="search-heading-icon">
          <Search size={26} aria-hidden="true" />
        </div>
        <div>
          <p className="muted-text text-sm">Your academic account</p>
          <h1>Search</h1>
          <p className="muted-text">
            Find records across your library, independent of your selected
            workspace.
          </p>
        </div>
      </header>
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
              aria-describedby={`${id}-help`}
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
          <p id={`${id}-help`} className="muted-text text-sm">
            Use #Psych102 or #&quot;Public Engagement&quot;. Multiple tags
            require every tag; other text matches a phrase.
          </p>
        </div>
        <div className="search-filters">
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
        </div>
      </form>
      <section
        className="search-results"
        aria-labelledby="search-results-heading"
        aria-busy={loading}
      >
        <h2 id="search-results-heading">
          {initial.get("q")?.trim()
            ? "Search results"
            : "Explore your Record Library"}
        </h2>
        <p role="status" className="muted-text text-sm">
          {loading
            ? "Searching your records…"
            : latest?.unresolvedTags.length
              ? "No records were searched because a registered tag could not be resolved."
              : pages.length
                ? `${count} result${count === 1 ? "" : "s"} loaded · ${scanned} candidate records checked. ${latest?.nextCursor ? "More records remain to search." : "End of traversal for these filters."}`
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
          <div className="surface-card search-empty">
            <BookOpen aria-hidden="true" />
            <h3>Your work, easier to find</h3>
            <p>
              Search record titles, descriptions, contributors, venues,
              categories, dates and tag names. Start with a phrase or a
              registered #tag.
            </p>
            <Link className="text-link" href="/library">
              Open Record Library
            </Link>
          </div>
        ) : (
          !loading &&
          !error &&
          !count && (
            <div className="surface-card search-empty">
              <Search aria-hidden="true" />
              <h3>No matches in the records checked</h3>
              <p>
                {latest?.nextCursor
                  ? "Continue searching: additional records have not been checked yet."
                  : "Try a shorter phrase, another category, or include archived records."}
              </p>
            </div>
          )
        )}
        {pages.map(
          (page, index) =>
            page.results.length > 0 && (
              <div key={index} className="search-result-batch">
                <p className="muted-text text-sm">
                  Batch {index + 1} ·{" "}
                  {page.phase === "active" ? "Active" : "Archived"} records
                </p>
                <ul>
                  {page.results.map((result) => (
                    <li key={`${result.type}-${result.id}`}>
                      <Link className="search-result-row" href={result.href}>
                        <BookOpen size={22} aria-hidden="true" />
                        <div className="search-result-content">
                          <div className="search-result-title">
                            <h3>{result.title}</h3>
                            <RecordCategoryBadge category={result.category} />
                            <RecordStatusBadge
                              status={result.status as AcademicRecord["status"]}
                            />
                          </div>
                          {result.context && (
                            <p className="muted-text text-sm">
                              {result.context}
                            </p>
                          )}
                          {result.tags.length > 0 && (
                            <ul
                              className="record-chips"
                              aria-label="Registered tags"
                            >
                              {result.tags.map((tag) => (
                                <li key={tag.id}>
                                  {tag.name}
                                  {tag.status === "archived"
                                    ? " (archived)"
                                    : ""}
                                </li>
                              ))}
                            </ul>
                          )}
                        </div>
                        <ArrowRight size={18} aria-hidden="true" />
                      </Link>
                    </li>
                  ))}
                </ul>
              </div>
            ),
        )}
        {!!count && (
          <p className="muted-text text-sm">
            Matches are prioritized within each loaded batch, not ranked across
            your entire account.
          </p>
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
      </section>
    </div>
  );
}
