"use client";
import { useEffect, useRef, type ReactNode } from "react";
import { MoreHorizontal } from "lucide-react";

/** Native disclosure with ordinary keyboard-focusable actions, not an ARIA menu. */
export function AttachmentMore({
  title,
  children,
}: {
  title: string;
  children: ReactNode;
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
    <details ref={ref} className="attachment-more">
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
