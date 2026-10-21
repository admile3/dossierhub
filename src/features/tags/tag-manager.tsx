"use client";
import Link from "next/link";
import { useCallback, useEffect, useRef, useState } from "react";
import { useToast } from "@/components/shared/toast-provider";
import { tagNameSchema, type GlobalTag, type TagPage } from "@/schemas/tag";
export function TagManager() {
  const toast = useToast();
  const focusAfterCancel = useRef<string | null>(null);
  const focusRenameInput = useCallback((input: HTMLInputElement | null) => {
    input?.focus();
    input?.select();
  }, []);
  const [q, setQ] = useState(""),
    [search, setSearch] = useState("");
  const [status, setStatus] = useState("all"),
    [name, setName] = useState("");
  const [page, setPage] = useState<TagPage | null>(null),
    [error, setError] = useState("");
  const [busy, setBusy] = useState(false),
    [loading, setLoading] = useState(true);
  const [editing, setEditing] = useState<GlobalTag | null>(null),
    [rename, setRename] = useState("");
  function cancelRename() {
    if (busy) return;
    focusAfterCancel.current = editing?.id ?? null;
    setEditing(null);
  }
  const load = useCallback(
    async (cursor?: string, signal?: AbortSignal) => {
      const params = new URLSearchParams({ q: search, status });
      if (cursor) params.set("cursor", cursor);
      const response = await fetch(`/api/tags?${params}`, {
        cache: "no-store",
        credentials: "same-origin",
        signal,
      });
      const result = await response.json();
      if (!response.ok) throw Error(result.error ?? "Unable to load tags.");
      return result as TagPage;
    },
    [search, status],
  );
  useEffect(() => {
    const abort = new AbortController();
    void load(undefined, abort.signal)
      .then((result) => {
        if (!abort.signal.aborted) setPage(result);
      })
      .catch((error) => {
        if (!abort.signal.aborted) setError(error.message);
      })
      .finally(() => {
        if (!abort.signal.aborted) setLoading(false);
      });
    return () => abort.abort();
  }, [load]);
  async function mutate(body: unknown, tag?: GlobalTag, message = "Tag saved") {
    setBusy(true);
    setError("");
    let saved = false;
    try {
      const response = await fetch(tag ? `/api/tags/${tag.id}` : "/api/tags", {
        method: tag ? "PATCH" : "POST",
        credentials: "same-origin",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      });
      const result = await response.json();
      if (!response.ok) throw Error(result.error ?? "Unable to save tag.");
      saved = true;
      toast.success(message);
      if (!tag) setName("");
      setEditing(null);
      setPage(await load());
    } catch (error) {
      const message = saved
        ? "Tag saved, but the list could not refresh."
        : error instanceof Error
          ? error.message
          : "Unable to save tag.";
      setError(message);
      toast.error(message);
    } finally {
      setBusy(false);
    }
  }
  return (
    <div className="grid ui-grid">
      <header className="module-header">
        <div>
          <p className="module-eyebrow">Record Library</p>
          <h1 className="font-serif text-3xl font-semibold">Manage tags</h1>
          <p className="muted-text">
            Reusable across your account. Renaming preserves assignments;
            archiving keeps existing references.
          </p>
        </div>
        <Link className="button button-secondary" href="/library">
          Back to Record Library
        </Link>
      </header>
      <section className="surface-card">
        <form
          className="tag-management-controls"
          onSubmit={(event) => {
            event.preventDefault();
            const parsed = tagNameSchema.safeParse(name);
            if (!parsed.success) {
              setError(parsed.error.issues[0].message);
              return;
            }
            void mutate(
              { name: parsed.data },
              undefined,
              "Tag created or reused",
            );
          }}
        >
          <div className="form-field">
            <label htmlFor="new-tag">New tag name</label>
            <input
              id="new-tag"
              value={name}
              onChange={(event) => setName(event.target.value)}
              maxLength={64}
              required
              disabled={busy || loading}
            />
          </div>
          <button className="button" disabled={busy || loading}>
            Create tag
          </button>
        </form>
      </section>
      <section className="surface-card">
        <form
          className="tag-management-controls"
          onSubmit={(event) => {
            event.preventDefault();
            if (q.trim() !== search) {
              setLoading(true);
              setError("");
              setPage(null);
              setEditing(null);
              setSearch(q.trim());
            }
          }}
        >
          <div className="form-field">
            <label htmlFor="tag-search">Find tags by name</label>
            <input
              id="tag-search"
              type="search"
              value={q}
              onChange={(event) => setQ(event.target.value)}
              maxLength={64}
              disabled={busy || loading}
            />
          </div>
          <div className="form-field">
            <label htmlFor="tag-status">Status</label>
            <select
              id="tag-status"
              value={status}
              disabled={busy || loading}
              onChange={(event) => {
                setLoading(true);
                setError("");
                setPage(null);
                setEditing(null);
                setStatus(event.target.value);
              }}
            >
              <option value="all">All</option>
              <option value="active">Active</option>
              <option value="archived">Archived</option>
            </select>
          </div>
          <button
            className="button button-secondary"
            disabled={busy || loading}
          >
            Search
          </button>
        </form>
        <p role="status" aria-live="polite">
          {busy ? "Saving tag…" : loading ? "Loading tags…" : ""}
        </p>
        {error && (
          <p role="alert" className="auth-error">
            {error}
          </p>
        )}
        <ul className="tag-management-list">
          {page?.tags.map((tag) => (
            <li key={tag.id}>
              <div>
                <strong>{tag.name}</strong>{" "}
                <span className={`record-badge record-status-${tag.status}`}>
                  {tag.status === "active" ? "Active" : "Archived"}
                </span>
              </div>
              {editing?.id === tag.id ? (
                <form
                  className="tag-management-controls tag-rename-controls"
                  onKeyDown={(event) => {
                    if (event.key === "Escape" && !busy) {
                      event.preventDefault();
                      event.stopPropagation();
                      cancelRename();
                    }
                  }}
                  onSubmit={(event) => {
                    event.preventDefault();
                    const parsed = tagNameSchema.safeParse(rename);
                    if (!parsed.success) {
                      setError(parsed.error.issues[0].message);
                      return;
                    }
                    void mutate({ name: parsed.data }, tag);
                  }}
                >
                  <div className="form-field">
                    <label className="sr-only" htmlFor="rename-tag">
                      Rename tag
                    </label>
                    <input
                      id="rename-tag"
                      ref={focusRenameInput}
                      value={rename}
                      maxLength={64}
                      required
                      disabled={busy}
                      onChange={(event) => setRename(event.target.value)}
                    />
                  </div>
                  <button className="button" disabled={busy}>
                    Save name
                  </button>
                  <button
                    className="button button-secondary"
                    type="button"
                    disabled={busy}
                    onClick={cancelRename}
                  >
                    Cancel
                  </button>
                </form>
              ) : (
                <div className="flex flex-wrap ui-inline">
                  <button
                    className="button button-secondary"
                    disabled={busy || loading}
                    ref={(button) => {
                      if (button && focusAfterCancel.current === tag.id) {
                        button.focus();
                        focusAfterCancel.current = null;
                      }
                    }}
                    onClick={() => {
                      setEditing(tag);
                      setRename(tag.name);
                    }}
                  >
                    Rename<span className="sr-only"> {tag.name}</span>
                  </button>
                  <button
                    className="button button-secondary"
                    disabled={busy || loading}
                    onClick={() =>
                      void mutate(
                        {
                          status:
                            tag.status === "active" ? "archived" : "active",
                        },
                        tag,
                        tag.status === "active"
                          ? "Tag archived"
                          : "Tag restored",
                      )
                    }
                  >
                    {tag.status === "active" ? "Archive" : "Restore"}
                    <span className="sr-only"> {tag.name}</span>
                  </button>
                </div>
              )}
            </li>
          ))}
        </ul>
        {page && !page.tags.length && (
          <p className="muted-text">No tags match this view.</p>
        )}
        {page?.nextCursor && (
          <button
            className="button button-secondary"
            disabled={busy || loading}
            onClick={() => {
              setLoading(true);
              void load(page.nextCursor!)
                .then((result) =>
                  setPage((previous) => ({
                    ...result,
                    tags: [...(previous?.tags ?? []), ...result.tags],
                  })),
                )
                .catch((error) => setError(error.message))
                .finally(() => setLoading(false));
            }}
          >
            Load more tags
          </button>
        )}
      </section>
    </div>
  );
}
