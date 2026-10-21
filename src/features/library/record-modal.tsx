"use client";
import { useEffect, useRef, type ReactNode } from "react";
import { X } from "lucide-react";
import { keepDialogFocus } from "@/components/shared/dialog-focus";

export function RecordModal({
  titleId,
  onRequestClose,
  onAfterClose,
  message,
  children,
  footer,
  eyebrow = "Record Library",
  closeLabel = "Close record dialog",
}: {
  titleId: string;
  onRequestClose: () => void;
  onAfterClose: () => void;
  message: string;
  children: ReactNode;
  footer?: ReactNode;
  eyebrow?: string;
  closeLabel?: string;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const restore = useRef(onAfterClose);
  useEffect(() => {
    const element = dialog.current!;
    const previous = document.body.style.overflow;
    const restoreFocus = restore.current;
    element.showModal();
    document.body.style.overflow = "hidden";
    return () => {
      element.close();
      document.body.style.overflow = previous;
      restoreFocus();
    };
  }, []);
  useEffect(() => {
    dialog.current
      ?.querySelector<HTMLElement>(`#${titleId}`)
      ?.focus({ preventScroll: true });
  }, [titleId]);
  return (
    <dialog
      ref={dialog}
      className="record-modal"
      aria-labelledby={titleId}
      onKeyDown={keepDialogFocus}
      onCancel={(event) => {
        event.preventDefault();
        onRequestClose();
      }}
      onClick={(event) => {
        if (event.target === event.currentTarget) {
          const r = event.currentTarget.getBoundingClientRect();
          if (
            event.clientX < r.left ||
            event.clientX > r.right ||
            event.clientY < r.top ||
            event.clientY > r.bottom
          )
            onRequestClose();
        }
      }}
    >
      <div className="record-modal-bar">
        <span className="muted-text text-sm">{eyebrow}</span>
        <button
          type="button"
          className="workspace-icon-button"
          aria-label={closeLabel}
          onClick={onRequestClose}
        >
          <X size={20} aria-hidden="true" />
        </button>
      </div>
      {message && (
        <p role="status" className="auth-error ui-message">
          {message}
        </p>
      )}
      <div className="record-modal-body">{children}</div>
      {footer && <footer className="record-modal-footer">{footer}</footer>}
    </dialog>
  );
}
