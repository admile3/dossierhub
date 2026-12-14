"use client";
import Link from "next/link";
import { useCallback, useEffect, useRef, useState } from "react";
import { Plus, Tag } from "lucide-react";
import {
  PageHeader,
  PageBreadcrumbs,
  ModuleToolbar,
} from "@/components/shared/page-header";
import { WorkspaceFrame } from "@/components/shared/workspace-frame";
import { PanelEmptyState } from "@/components/shared/panel-section";
import type { DraftGuard } from "@/components/shared/use-panel-draft";
import { useToast } from "@/components/shared/toast-provider";
import { type GlobalTag, type TagPage } from "@/schemas/tag";
import { TagEditor } from "./tag-editor";
import { ActionMore } from "@/components/shared/action-more";

export function TagManager() {
  const toast = useToast();
  const [q, setQ] = useState(""),
    [search, setSearch] = useState("");
  const [status, setStatus] = useState("all");
  const [page, setPage] = useState<TagPage | null>(null),
    [error, setError] = useState("");
  const [busy, setBusy] = useState(false),
    [loading, setLoading] = useState(true);
  const [editorBusy, setEditorBusy] = useState(false);
  const [editor, setEditor] = useState<{
    tag: GlobalTag | null;
    key: number;
  } | null>(null);
  const [selected, setSelected] = useState<string>();
  const guard = useRef<DraftGuard | null>(null);
  const trigger = useRef<HTMLElement | null>(null);
  const add = useRef<HTMLButtonElement>(null);
  const operation = useRef(false);
  const editorKey = useRef(0);
  const disabled = busy || loading || editorBusy;
  const setGuard = useCallback((value: DraftGuard | null) => {
    guard.current = value;
  }, []);
  function leave(proceed: () => void) {
    if (operation.current) return;
    if (guard.current) guard.current(proceed);
    else proceed();
  }
  function open(tag: GlobalTag | null, source: HTMLElement) {
    if (editor && editor.tag?.id === tag?.id) return;
    leave(() => {
      trigger.current = source;
      setSelected(tag?.id);
      setEditor({ tag, key: ++editorKey.current });
    });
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
  async function refresh() {
    try {
      setPage(await load());
    } catch {
      setPage(null);
      setError("Tag saved, but the list could not refresh.");
      toast.error("Tag saved, but the list could not refresh.");
    }
  }
  async function write(body: unknown, tag?: GlobalTag): Promise<GlobalTag> {
    const response = await fetch(tag ? `/api/tags/${tag.id}` : "/api/tags", {
      method: tag ? "PATCH" : "POST",
      credentials: "same-origin",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    });
    const result = await response.json();
    if (!response.ok) throw Error(result.error ?? "Unable to save tag.");
    return result;
  }
  async function save(name: string, tag?: GlobalTag) {
    setError("");
    try {
      const saved = await write({ name }, tag);
      setSelected(saved.id);
      toast.success(tag ? "Tag saved" : "Tag created or reused");
      await refresh();
      return saved;
    } catch (error) {
      toast.error(
        error instanceof Error ? error.message : "Unable to save tag.",
      );
      throw error;
    }
  }
  function changeStatus(tag: GlobalTag) {
    leave(() => {
      if (operation.current) return;
      operation.current = true;
      setBusy(true);
      setError("");
      void write(
        { status: tag.status === "active" ? "archived" : "active" },
        tag,
      )
        .then(async () => {
          setEditor(null);
          setSelected(undefined);
          toast.success(
            tag.status === "active" ? "Tag archived" : "Tag restored",
          );
          await refresh();
        })
        .catch((error) => {
          setError(error.message);
          toast.error(error.message);
        })
        .finally(() => {
          operation.current = false;
          setBusy(false);
        });
    });
  }
  function filter(nextSearch: string, nextStatus: string) {
    leave(() => {
      setEditor(null);
      setSelected(undefined);
      setPage(null);
      setError("");
      setLoading(true);
      setSearch(nextSearch);
      setStatus(nextStatus);
    });
  }
  return (
    <div className="tags-workspace">
      <WorkspaceFrame
        resizable
        panel={
          editor ? (
            <TagEditor
              key={editor.key}
              tag={editor.tag}
              onSave={save}
              onClose={() => {
                setEditor(null);
                setSelected(undefined);
              }}
              onAfterClose={() => {
                if (guard.current) return;
                if (trigger.current?.isConnected) trigger.current.focus();
                else add.current?.focus();
              }}
              onGuard={setGuard}
              onBusyChange={setEditorBusy}
              externalBusy={busy}
            />
          ) : undefined
        }
      >
        <div className="grid ui-stack">
          <PageHeader
            title="Global Tags"
            eyebrow="ACCOUNT ORGANIZATION"
            description="Reusable labels across your account. Rename without changing assignments; archive without removing existing references."
            breadcrumbs={
              <PageBreadcrumbs
                items={[
                  { label: "Home", href: "/dashboard" },
                  { label: "Record Library", href: "/library" },
                  { label: "Global Tags" },
                ]}
              />
            }
          >
            <button
              ref={add}
              className="button"
              disabled={disabled}
              onClick={(event) => open(null, event.currentTarget)}
            >
              <Plus size={16} aria-hidden="true" /> Add Tag
            </button>
            <Link className="button button-secondary" href="/library">
              Back to Record Library
            </Link>
          </PageHeader>
          <form
            className="surface-card tag-search-toolbar"
            onSubmit={(event) => {
              event.preventDefault();
              if (q.trim() !== search) filter(q.trim(), status);
            }}
          >
            <ModuleToolbar label="Tag directory controls">
              <div className="form-field">
                <label htmlFor="tag-search">Find tags by name</label>
                <input
                  id="tag-search"
                  type="search"
                  value={q}
                  maxLength={64}
                  disabled={disabled}
                  onChange={(event) => setQ(event.target.value)}
                />
              </div>
              <div className="form-field">
                <label htmlFor="tag-status">Status</label>
                <select
                  id="tag-status"
                  value={status}
                  disabled={disabled}
                  onChange={(event) => filter(search, event.target.value)}
                >
                  <option value="all">All</option>
                  <option value="active">Active</option>
                  <option value="archived">Archived</option>
                </select>
              </div>
              <button className="button button-secondary" disabled={disabled}>
                Search
              </button>
            </ModuleToolbar>
            <p className="muted-text text-sm">
              Search matches the beginning of a tag name.
            </p>
          </form>
          <section
            className="surface-card"
            aria-label="Tag directory"
            aria-busy={disabled}
          >
            <h2 className="text-lg font-semibold">Your tags</h2>
            <p role="status" aria-live="polite" className="muted-text text-sm">
              {busy || editorBusy
                ? "Saving tag…"
                : loading
                  ? "Loading tags…"
                  : page
                    ? `${page.tags.length} tags loaded${page.nextCursor ? " · More available" : " · End of results"}`
                    : ""}
            </p>
            {error && (
              <p role="alert" className="auth-error">
                {error}
              </p>
            )}
            {error && !page && (
              <button
                className="button button-secondary"
                disabled={disabled}
                onClick={() => {
                  setLoading(true);
                  setError("");
                  void load()
                    .then(setPage)
                    .catch((error) => setError(error.message))
                    .finally(() => setLoading(false));
                }}
              >
                Retry loading tags
              </button>
            )}
            <ul className="tag-management-list">
              {page?.tags.map((tag) => (
                <li
                  key={tag.id}
                  className={
                    selected === tag.id ? "tag-directory-selected" : undefined
                  }
                >
                  <button
                    className="tag-directory-name text-link"
                    disabled={disabled}
                    onClick={(event) => open(tag, event.currentTarget)}
                    aria-label={`Edit tag ${tag.name}`}
                    aria-current={selected === tag.id ? "true" : undefined}
                  >
                    <Tag size={18} aria-hidden="true" />
                    <span>{tag.name}</span>
                  </button>
                  <span className={`record-badge record-status-${tag.status}`}>
                    {tag.status === "active" ? "Active" : "Archived"}
                  </span>
                  <div className="flex flex-wrap ui-inline">
                    <button
                      className="button button-secondary"
                      disabled={disabled}
                      onClick={(event) => open(tag, event.currentTarget)}
                    >
                      Rename<span className="sr-only"> {tag.name}</span>
                    </button>
                    <ActionMore title={tag.name}>
                      <button
                        className="button button-secondary"
                        disabled={disabled}
                        onClick={(event) => {
                          const disclosure =
                            event.currentTarget.closest("details");
                          disclosure?.removeAttribute("open");
                          disclosure?.querySelector("summary")?.focus();
                          changeStatus(tag);
                        }}
                      >
                        {tag.status === "active" ? "Archive" : "Restore"}
                        <span className="sr-only"> {tag.name}</span>
                      </button>
                    </ActionMore>
                  </div>
                </li>
              ))}
            </ul>
            {page && !page.tags.length && (
              <PanelEmptyState
                title="No tags match this view."
                description={
                  search || status !== "all"
                    ? "Try another name prefix or status filter."
                    : "Add a tag to start organizing your academic work."
                }
              />
            )}
            {page?.nextCursor && (
              <button
                className="button button-secondary"
                disabled={disabled}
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
      </WorkspaceFrame>
    </div>
  );
}
