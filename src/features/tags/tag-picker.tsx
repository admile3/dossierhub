"use client";
import { useEffect, useId, useRef, useState } from "react";
import { Plus, X } from "lucide-react";
import type { TagLabel, TagPage } from "@/schemas/tag";
import { normalizeTagName, tagNameSchema } from "@/schemas/tag";
export function TagPicker({
  value,
  onChange,
  label = "Tags",
  disabled = false,
  allowCreate = true,
  includeArchived = false,
  multiple = true,
  onBusyChange,
  creationHint,
  displayPrefix = "",
  onCreated,
  onCreate,
  stagedIds = [],
}: {
  value: TagLabel[];
  onChange: (tags: TagLabel[]) => void;
  label?: string;
  disabled?: boolean;
  allowCreate?: boolean;
  includeArchived?: boolean;
  multiple?: boolean;
  onBusyChange?: (busy: boolean) => void;
  creationHint?: string;
  displayPrefix?: string;
  onCreated?: () => void;
  /** Optional draft-only creation; persistence remains owned by the containing editor. */
  onCreate?: (name: string) => TagLabel | Promise<TagLabel>;
  stagedIds?: string[];
}) {
  const draftCreation = !!onCreate;
  const id = useId(),
    input = useRef<HTMLInputElement>(null);
  const [search, setSearch] = useState("");
  const [page, setPage] = useState<TagPage | null>(null);
  const [open, setOpen] = useState(false),
    [active, setActive] = useState(0);
  const [loading, setLoading] = useState(false),
    [creating, setCreating] = useState(false);
  const [error, setError] = useState("");
  useEffect(() => {
    if (!open || disabled) return;
    const abort = new AbortController();
    const timer = setTimeout(() => {
      setLoading(true);
      setError("");
      setPage(null);
      const params = new URLSearchParams({
        q: search.trim(),
        status: includeArchived || draftCreation ? "all" : "active",
      });
      void fetch(`/api/tags?${params}`, {
        credentials: "same-origin",
        cache: "no-store",
        signal: abort.signal,
      })
        .then(async (response) => {
          const data = await response.json();
          if (!response.ok) throw Error(data.error ?? "Unable to load tags.");
          if (!abort.signal.aborted) {
            setPage(data);
            setActive(0);
          }
        })
        .catch((error) => {
          if (!abort.signal.aborted)
            setError(
              error instanceof Error ? error.message : "Unable to load tags.",
            );
        })
        .finally(() => {
          if (!abort.signal.aborted) setLoading(false);
        });
    }, 250);
    return () => {
      clearTimeout(timer);
      abort.abort();
    };
  }, [search, open, disabled, includeArchived, draftCreation]);
  const options = (page?.tags ?? []).filter(
    (tag) =>
      (includeArchived || tag.status === "active") &&
      !value.some((selected) => selected.id === tag.id),
  );
  const name = tagNameSchema.safeParse(search);
  const equivalent = name.success ? normalizeTagName(name.data) : "";
  const canCreate = !!(
    allowCreate &&
    page &&
    !loading &&
    name.success &&
    !value.some(
      (tag) =>
        normalizeTagName(tagNameSchema.safeParse(tag.name).data ?? tag.name) ===
        equivalent,
    ) &&
    !page.tags.some((tag) => tag.normalizedName === equivalent)
  );
  const activeId = open
    ? options[active]
      ? `${id}-${options[active].id}`
      : canCreate && onCreate && active === options.length
        ? `${id}-create`
        : undefined
    : undefined;
  useEffect(() => {
    if (activeId)
      document.getElementById(activeId)?.scrollIntoView?.({ block: "nearest" });
  }, [activeId]);
  function select(tag: TagLabel, afterCreate = false) {
    if ((disabled || creating) && !afterCreate) return;
    if (multiple && value.length >= 30) {
      setError("Choose at most 30 tags.");
      return;
    }
    onChange(multiple ? [...value, tag] : [tag]);
    setSearch("");
    setPage(null);
    setOpen(false);
    input.current?.focus();
  }
  async function create() {
    if (!name.success || creating || disabled || !canCreate) return;
    if (multiple && value.length >= 30) {
      setError("Choose at most 30 tags.");
      return;
    }
    setCreating(true);
    onBusyChange?.(true);
    setError("");
    try {
      let tag: TagLabel;
      if (onCreate) tag = await onCreate(name.data);
      else {
        const response = await fetch("/api/tags", {
          method: "POST",
          credentials: "same-origin",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ name: name.data }),
        });
        tag = await response.json();
        if (!response.ok)
          throw Error(
            (tag as { error?: string }).error ?? "Unable to create tag.",
          );
      }
      if (!value.some((selected) => selected.id === tag.id)) select(tag, true);
      onCreated?.();
    } catch (error) {
      setError(
        error instanceof Error ? error.message : "Unable to create tag.",
      );
    } finally {
      setCreating(false);
      onBusyChange?.(false);
      input.current?.focus();
    }
  }
  return (
    <div
      className="form-field tag-picker"
      onBlur={(event) => {
        if (!event.currentTarget.contains(event.relatedTarget as Node))
          setOpen(false);
      }}
    >
      <label htmlFor={id}>{label}</label>
      {value.length > 0 && (
        <ul
          className="record-chips tag-selected"
          aria-label={`Selected ${label.toLowerCase()}`}
        >
          {value.map((tag) => (
            <li key={tag.id}>
              {displayPrefix}
              {tag.name}
              {stagedIds.includes(tag.id) ? (
                <small> (new)</small>
              ) : (
                tag.status !== "active" && <small> ({tag.status})</small>
              )}
              <button
                type="button"
                aria-label={`Remove tag ${tag.name}`}
                disabled={disabled || creating}
                onClick={() => {
                  onChange(value.filter((item) => item.id !== tag.id));
                  input.current?.focus();
                }}
              >
                <X size={14} aria-hidden="true" />
              </button>
            </li>
          ))}
        </ul>
      )}
      <input
        id={id}
        ref={input}
        role="combobox"
        aria-autocomplete="list"
        aria-expanded={open}
        aria-controls={`${id}-options`}
        aria-activedescendant={activeId}
        autoComplete="off"
        maxLength={64}
        placeholder="Find a tag…"
        value={search}
        disabled={disabled || creating}
        onFocus={() => setOpen(true)}
        onChange={(event) => {
          setSearch(
            displayPrefix === "#"
              ? event.target.value.replace(/^#+/, "")
              : event.target.value,
          );
          setPage(null);
          setOpen(true);
          setActive(0);
        }}
        onKeyDown={(event) => {
          if (event.key === "Escape" && open) {
            event.preventDefault();
            event.stopPropagation();
            setOpen(false);
          }
          if (["ArrowDown", "ArrowUp"].includes(event.key)) {
            event.preventDefault();
            setOpen(true);
            setActive((index) =>
              Math.max(
                0,
                Math.min(
                  options.length - 1 + (canCreate ? 1 : 0),
                  index + (event.key === "ArrowDown" ? 1 : -1),
                ),
              ),
            );
          }
          if (event.key === "Enter") {
            event.preventDefault();
            if (open && options[active]) select(options[active]);
            else if (open && canCreate && active === options.length)
              void create();
          }
        }}
      />
      {open && (
        <div className="tag-suggestions">
          <ul id={`${id}-options`} role="listbox" aria-label="Matching tags">
            {options.map((tag, index) => (
              <li
                key={tag.id}
                id={`${id}-${tag.id}`}
                role="option"
                aria-selected={index === active}
                onMouseDown={(event) => event.preventDefault()}
                onClick={() => select(tag)}
              >
                {displayPrefix}
                {tag.name}
                {tag.status === "archived" ? " (archived)" : ""}
              </li>
            ))}
            {canCreate && onCreate && (
              <li
                id={`${id}-create`}
                role="option"
                aria-selected={active === options.length}
                aria-disabled={creating || value.length >= 30}
                onMouseDown={(event) => event.preventDefault()}
                onClick={() => {
                  if (!creating && value.length < 30) void create();
                }}
              >
                <Plus size={16} aria-hidden="true" />
                Create “{name.success ? name.data : ""}”
              </li>
            )}
          </ul>
          <p className="muted-text text-sm" role="status">
            {creating
              ? "Creating tag…"
              : loading || (!page && !error)
                ? "Finding tags…"
                : options.length
                  ? "Use arrow keys and Enter to select."
                  : page?.tags.some(
                        (tag) =>
                          tag.normalizedName === equivalent &&
                          tag.status === "archived",
                      )
                    ? "That tag is archived. Restore it in Manage tags."
                    : "No matching tags."}
            {page?.nextCursor ? " Refine your search to find more tags." : ""}
          </p>
          {canCreate && !onCreate && (
            <button
              type="button"
              className="button button-secondary"
              disabled={creating || value.length >= 30}
              onMouseDown={(event) => event.preventDefault()}
              onClick={() => void create()}
            >
              <Plus size={16} aria-hidden="true" />
              Create “{displayPrefix}
              {name.data}”
            </button>
          )}
        </div>
      )}
      {error && (
        <p role="alert" className="auth-error text-sm">
          {error}
        </p>
      )}
      {allowCreate && (
        <p className="muted-text text-sm">
          {creationHint ??
            "Choose up to 30 reusable tags. Creating a tag does not save this record."}
        </p>
      )}
    </div>
  );
}
