"use client";
import { useEffect, useRef, type ReactNode } from "react";
import { MoreHorizontal } from "lucide-react";

/** Native disclosure with ordinary keyboard-focusable actions, not an ARIA menu. */
export function ActionMore({
  title,
  children,
  viewportAware = false,
}: {
  title: string;
  children: ReactNode;
  /** Opt in when actions can approach a contextual workspace's lower edge. */
  viewportAware?: boolean;
}) {
  const ref = useRef<HTMLDetailsElement>(null);
  useEffect(() => {
    function outside(event: PointerEvent) {
      if (!ref.current?.contains(event.target as Node))
        ref.current?.removeAttribute("open");
    }
    function escape(event: KeyboardEvent) {
      if (
        event.key === "Escape" &&
        ref.current?.open &&
        ref.current.contains(document.activeElement)
      ) {
        event.preventDefault();
        ref.current.removeAttribute("open");
        ref.current.querySelector("summary")?.focus();
      }
    }
    document.addEventListener("pointerdown", outside);
    document.addEventListener("keydown", escape);
    return () => {
      document.removeEventListener("pointerdown", outside);
      document.removeEventListener("keydown", escape);
    };
  }, []);
  return (
    <details
      ref={ref}
      className="attachment-more"
      onToggle={(event) => {
        const details = event.currentTarget;
        if (!viewportAware || !details.open) return;
        const actions = details.querySelector<HTMLElement>(
            ".attachment-more-actions",
          ),
          trigger = details.querySelector("summary");
        if (!actions || !trigger) return;
        const boundary = details
            .closest(".workspace-frame-main")
            ?.getBoundingClientRect(),
          rect = trigger.getBoundingClientRect();
        const bottom = Math.min(
          window.innerHeight,
          boundary?.bottom ?? window.innerHeight,
        );
        details.dataset.menuPlacement =
          rect.bottom + actions.getBoundingClientRect().height + 8 > bottom
            ? "up"
            : "down";
      }}
    >
      <summary
        aria-label={`More actions for ${title}`}
        title={`More actions for ${title}`}
      >
        <MoreHorizontal size={20} aria-hidden="true" />
      </summary>
      <div className="attachment-more-actions">{children}</div>
    </details>
  );
}
