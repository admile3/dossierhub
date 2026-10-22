"use client";
import { useEffect, useId, useRef, type ReactNode } from "react";
import { X } from "lucide-react";
/** Visual slots only: callers retain selection, authorization, drafts and navigation. */
export function WorkspaceFrame({
  children,
  panel,
}: {
  children: ReactNode;
  panel?: ReactNode;
}) {
  return (
    <div className="workspace-frame-container">
      <div className={`ui-workspace-frame${panel ? " has-panel" : ""}`}>
        <div className="workspace-frame-main">{children}</div>
        {panel}
      </div>
    </div>
  );
}
export function WorkingPanel({
  title,
  eyebrow,
  children,
  footer,
  onClose,
  onAfterClose,
}: {
  title: string;
  eyebrow?: string;
  children: ReactNode;
  footer?: ReactNode;
  onClose: () => void;
  onAfterClose: () => void;
}) {
  const id = useId(),
    heading = useRef<HTMLHeadingElement>(null);
  const restore = useRef(onAfterClose);
  useEffect(() => {
    const restoreFocus = restore.current;
    heading.current?.focus({ preventScroll: true });
    return () => {
      restoreFocus();
    };
  }, []);
  return (
    <aside className="ui-working-panel" aria-labelledby={id}>
      <header>
        {eyebrow && <p className="ui-eyebrow">{eyebrow}</p>}
        <div className="ui-panel-title">
          <h2 id={id} ref={heading} tabIndex={-1}>
            {title}
          </h2>
          <button
            type="button"
            className="workspace-icon-button"
            aria-label="Close working panel"
            onClick={onClose}
          >
            <X size={18} aria-hidden="true" />
          </button>
        </div>
      </header>
      <div className="working-panel-body">{children}</div>
      {footer && <footer>{footer}</footer>}
    </aside>
  );
}
