"use client";
import { useEffect, useRef, type ReactNode } from "react";
import {
  ConfirmationContent,
  type Confirmation,
} from "@/components/shared/confirmation";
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
  confirmation,
  className = "",
}: {
  titleId: string;
  onRequestClose: () => void;
  onAfterClose: () => void;
  message: string;
  children: ReactNode;
  footer?: ReactNode;
  eyebrow?: string;
  closeLabel?: string;
  confirmation?: Confirmation;
  className?: string;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const restore = useRef(onAfterClose);
  const confirmationFocus = useRef<HTMLElement | null>(null);
  const confirming = !!confirmation;
  useEffect(() => {
    if (confirming) {
      // Last editor focus is retained while its body is hidden.
      dialog.current
        ?.querySelector<HTMLButtonElement>(".app-confirmation button")
        ?.focus();
    } else if (confirmationFocus.current?.isConnected) {
      confirmationFocus.current.focus({ preventScroll: true });
    }
  }, [confirming]);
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
      className={`record-modal ${className}`}
      aria-labelledby={confirmation ? "app-confirmation-title" : titleId}
      aria-describedby={
        confirmation ? "app-confirmation-description" : undefined
      }
      onFocusCapture={(event) => {
        if (!confirmation)
          confirmationFocus.current = event.target as HTMLElement;
      }}
      onKeyDown={keepDialogFocus}
      onCancel={(event) => {
        event.preventDefault();
        (confirmation?.onCancel ?? onRequestClose)();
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
            (confirmation?.onCancel ?? onRequestClose)();
        }
      }}
    >
      <div className="record-modal-bar">
        <span className="muted-text text-sm">{eyebrow}</span>
        <button
          type="button"
          className="workspace-icon-button"
          aria-label={closeLabel}
          onClick={confirmation?.onCancel ?? onRequestClose}
        >
          <X size={20} aria-hidden="true" />
        </button>
      </div>
      {message && (
        <p role="status" className="auth-error ui-message">
          {message}
        </p>
      )}
      {confirmation && (
        <div className="record-modal-body">
          <ConfirmationContent value={confirmation} />
        </div>
      )}
      <div className="record-modal-body" hidden={!!confirmation}>
        {children}
      </div>
      {footer && !confirmation && (
        <footer className="record-modal-footer">{footer}</footer>
      )}
    </dialog>
  );
}
