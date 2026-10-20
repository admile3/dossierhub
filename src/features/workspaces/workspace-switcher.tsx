"use client";
import Link from "next/link";
import { useEffect, useId, useRef, useState } from "react";
import { usePathname } from "next/navigation";
import { BriefcaseBusiness, Check, Plus } from "lucide-react";
import { useAcademicWorkspaces } from "./workspace-context";

/** Native popover supplies top-layer rendering, outside dismissal and Escape. */
export function WorkspaceSwitcher({
  sidebar = false,
  onNavigate,
}: {
  sidebar?: boolean;
  onNavigate?: () => void;
}) {
  const context = useAcademicWorkspaces();
  const panel = useRef<HTMLDivElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  const id = useId();
  const pathname = usePathname();
  const [open, setOpen] = useState(false);
  const [notice, setNotice] = useState("");
  function close() {
    panel.current?.hidePopover();
  }
  useEffect(() => {
    panel.current?.hidePopover();
  }, [pathname]);
  useEffect(() => {
    const dismiss = () => panel.current?.hidePopover();
    window.addEventListener("resize", dismiss);
    // The popover uses fixed coordinates and must not drift from its anchor.
    const scrolled = (event: Event) => {
      if (event.target instanceof Node && panel.current?.contains(event.target))
        return;
      dismiss();
    };
    window.addEventListener("scroll", scrolled, true);
    return () => {
      window.removeEventListener("resize", dismiss);
      window.removeEventListener("scroll", scrolled, true);
    };
  }, []);
  // A retry or final pagination page can remove the focused action. Keep
  // keyboard focus in the open menu instead of dropping it onto the page.
  useEffect(() => {
    const popup = panel.current;
    if (
      popup?.matches(":popover-open") &&
      !popup.contains(document.activeElement)
    ) {
      popup.scrollTop = 0;
      popup
        .querySelector<HTMLElement>('[role^="menuitem"]:not(:disabled)')
        ?.focus({ preventScroll: true });
    }
  }, [context?.busy, context?.workspaces, context?.error]);
  if (!context) return null;
  const title = context.loading
    ? "Loading workspaces…"
    : context.error
      ? "Workspace unavailable"
      : (context.selected?.name ??
        (context.workspaces.length
          ? "Choose workspace"
          : "Create a workspace"));
  const choices =
    context.selected &&
    !context.workspaces.some((item) => item.id === context.selected!.id)
      ? [context.selected, ...context.workspaces]
      : context.workspaces;
  function toggle() {
    if (panel.current?.matches(":popover-open")) {
      close();
      return;
    }
    const anchor = trigger.current!.getBoundingClientRect();
    const width = Math.min(304, window.innerWidth - 16);
    const left = Math.max(
      8,
      Math.min(
        sidebar && anchor.width < 100 ? anchor.right + 8 : anchor.left,
        window.innerWidth - width - 8,
      ),
    );
    const below = window.innerHeight - anchor.bottom - 16;
    const height = Math.min(360, below >= 180 ? below : anchor.top - 16);
    Object.assign(panel.current!.style, {
      width: `${width}px`,
      left: `${left}px`,
      top: `${Math.max(8, below >= 180 ? anchor.bottom + 8 : anchor.top - height - 8)}px`,
      maxHeight: `${Math.max(120, height)}px`,
    });
    panel.current?.showPopover();
    focusControl(
      panel.current?.querySelector<HTMLElement>(
        '[aria-checked="true"]:not(:disabled)',
      ) ??
        panel.current?.querySelector<HTMLElement>(
          '[role^="menuitem"]:not(:disabled)',
        ),
    );
  }
  function focusControl(item?: HTMLElement | null) {
    if (!item || !panel.current) return;
    item.focus({ preventScroll: true });
    // Scroll only the popup, never its drawer/sidebar or the underlying page.
    const itemBounds = item.getBoundingClientRect();
    const bounds = panel.current.getBoundingClientRect();
    if (itemBounds.top < bounds.top + 8)
      panel.current.scrollTop += itemBounds.top - bounds.top - 8;
    else if (itemBounds.bottom > bounds.bottom - 8)
      panel.current.scrollTop += itemBounds.bottom - bounds.bottom + 8;
  }
  function focusItem(direction: number, edge?: "first" | "last") {
    const items = [
      ...panel.current!.querySelectorAll<HTMLElement>(
        '[role^="menuitem"]:not(:disabled)',
      ),
    ];
    const current = items.indexOf(document.activeElement as HTMLElement);
    const index =
      edge === "first"
        ? 0
        : edge === "last"
          ? items.length - 1
          : (current + direction + items.length) % items.length;
    focusControl(items[index]);
  }
  return (
    <div className="academic-workspace-switcher">
      <button
        ref={trigger}
        type="button"
        className="button button-secondary academic-workspace-trigger"
        aria-label={`Academic workspace: ${title}`}
        title={`Academic workspace: ${title}`}
        aria-haspopup="menu"
        aria-expanded={open}
        aria-controls={id}
        onClick={toggle}
        onKeyDown={(event) => {
          if (event.key === "ArrowDown" || event.key === "ArrowUp") {
            event.preventDefault();
            if (!panel.current?.matches(":popover-open")) toggle();
            else focusItem(0, event.key === "ArrowDown" ? "first" : "last");
          }
        }}
      >
        <BriefcaseBusiness size={20} aria-hidden="true" />
        <span className={sidebar ? "workspace-label" : undefined}>{title}</span>
      </button>
      <div
        ref={panel}
        id={id}
        popover="auto"
        role="menu"
        aria-label="Academic workspaces"
        className="workspace-dropdown"
        onToggle={(event) => setOpen(event.newState === "open")}
        onKeyDown={(event) => {
          if (["ArrowDown", "ArrowUp", "Home", "End"].includes(event.key)) {
            event.preventDefault();
            focusItem(
              event.key === "ArrowUp" ? -1 : 1,
              event.key === "Home"
                ? "first"
                : event.key === "End"
                  ? "last"
                  : undefined,
            );
          } else if (event.key === "Escape") {
            event.preventDefault();
            event.stopPropagation();
            close();
            trigger.current?.focus();
          } else if (event.key === "Tab") {
            event.preventDefault();
            close();
            if (event.shiftKey) trigger.current?.focus();
            else
              trigger.current
                ?.closest("aside, dialog")
                ?.querySelector<HTMLElement>("nav a[href]")
                ?.focus();
          }
        }}
      >
        <p className="workspace-dropdown-caption">Academic workspaces</p>
        {context.loading && (
          <p className="muted-text text-sm">Loading workspaces…</p>
        )}
        {!context.error &&
          choices.map((item) => (
            <button
              key={item.id}
              type="button"
              role="menuitemradio"
              tabIndex={-1}
              aria-checked={context.selected?.id === item.id}
              disabled={context.busy}
              className="workspace-dropdown-item"
              onClick={() => {
                close();
                trigger.current?.focus();
                setNotice("");
                void context
                  .select(item.id)
                  .then(() => setNotice(`Selected ${item.name}.`))
                  .catch(() => {});
              }}
            >
              <span>{item.name}</span>
              {context.selected?.id === item.id && (
                <Check aria-hidden="true" size={18} />
              )}
            </button>
          ))}
        {!context.loading && !context.error && choices.length === 0 && (
          <p className="muted-text text-sm">No active workspaces yet.</p>
        )}
        {context.nextCursor && (
          <button
            type="button"
            role="menuitem"
            tabIndex={-1}
            className="workspace-dropdown-item"
            disabled={context.busy}
            onClick={() => void context.loadMore()}
          >
            Load more workspaces
          </button>
        )}
        {context.error && <p className="muted-text text-sm">{context.error}</p>}
        {context.error && (
          <button
            type="button"
            role="menuitem"
            tabIndex={-1}
            className="workspace-dropdown-item"
            disabled={context.busy}
            onClick={() => void context.refresh().catch(() => {})}
          >
            Retry loading workspaces
          </button>
        )}
        <Link
          role="menuitem"
          tabIndex={-1}
          className="workspace-dropdown-item workspace-dropdown-create"
          href="/academic-workspaces?action=create#workspace-create-title"
          prefetch={false}
          onClick={() => {
            close();
            onNavigate?.();
            if (pathname === "/academic-workspaces") {
              const heading = document.getElementById("workspace-create-title");
              heading?.focus();
              heading?.scrollIntoView({ block: "start" });
            }
          }}
        >
          <Plus aria-hidden="true" size={18} />
          Create New Workspace
        </Link>
      </div>
      <p className="sr-only" role="status">
        {context.busy ? "Saving or loading workspaces…" : notice}
      </p>
      {context.error && (
        <p className="sr-only" role="alert">
          {context.error}
        </p>
      )}
    </div>
  );
}
