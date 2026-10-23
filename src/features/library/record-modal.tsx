"use client";
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  type ReactNode,
} from "react";
import {
  ConfirmationContent,
  type Confirmation,
} from "@/components/shared/confirmation";
import { X } from "lucide-react";
import { keepDialogFocus } from "@/components/shared/dialog-focus";

type ModalSurface = {
  titleId: string;
  eyebrow: string;
  className: string;
  closeLabel: string;
  onClose: () => void;
  content: ReactNode;
};
const ModalSurfaceContext = createContext<
  ((surface: ModalSurface | null) => void) | null
>(null);
/** A purpose-built picker can replace the visible surface without unmounting its editor. */
export function useModalSurface() {
  return useContext(ModalSurfaceContext);
}

export function RecordModal({
  titleId,
  onRequestClose,
  onAfterClose,
  message,
  children,
  footer,
  eyebrow = "ACADEMIC RECORD",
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
  const [surface, setSurface] = useState<ModalSurface | null>(null);
  const surfaceFocus = useRef<HTMLElement | null>(null);
  const activeSurface = !!surface;
  const dialog = useRef<HTMLDialogElement>(null);
  const restore = useRef(onAfterClose);
  const openingFocus = useRef<HTMLElement | null>(null);
  const unsavedAtOpen = useRef(confirmation?.kind === "unsaved");
  useLayoutEffect(() => {
    openingFocus.current = document.activeElement as HTMLElement;
  }, []);
  const confirmationFocus = useRef<HTMLElement | null>(null);
  const confirming = !!confirmation;
  useEffect(() => {
    if (activeSurface)
      dialog.current
        ?.querySelector<HTMLElement>(".record-modal-surface h2")
        ?.focus({ preventScroll: true });
    else if (surfaceFocus.current?.isConnected)
      surfaceFocus.current.focus({ preventScroll: true });
    else if (surfaceFocus.current)
      dialog.current
        ?.querySelector<HTMLElement>(`#${titleId}`)
        ?.focus({ preventScroll: true });
  }, [activeSurface, titleId]);
  const showSurface = useCallback((value: ModalSurface | null) => {
    if (value) surfaceFocus.current = document.activeElement as HTMLElement;
    setSurface(value);
  }, []);
  const requestClose = confirmation?.busy
    ? () => {}
    : (confirmation?.onCancel ?? surface?.onClose ?? onRequestClose);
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
    const returnTarget = unsavedAtOpen.current ? openingFocus.current : null;
    element.showModal();
    document.body.style.overflow = "hidden";
    return () => {
      element.close();
      document.body.style.overflow = previous;
      if (returnTarget?.isConnected && !returnTarget.hasAttribute("disabled"))
        returnTarget.focus({ preventScroll: true });
      restoreFocus();
    };
  }, []);
  useEffect(() => {
    dialog.current
      ?.querySelector<HTMLElement>(`#${titleId}`)
      ?.focus({ preventScroll: true });
  }, [titleId]);
  return (
    <ModalSurfaceContext.Provider value={showSurface}>
      <dialog
        ref={dialog}
        className={`record-modal ${surface?.className ?? className}${confirmation?.kind === "unsaved" ? " unsaved-confirmation-modal" : ""}`}
        aria-labelledby={
          confirmation
            ? "app-confirmation-title"
            : (surface?.titleId ?? titleId)
        }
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
          requestClose();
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
              requestClose();
          }
        }}
      >
        <div className="record-modal-bar">
          <span className="muted-text text-sm">
            {surface?.eyebrow ?? eyebrow}
          </span>
          <button
            type="button"
            className="workspace-icon-button"
            aria-label={surface?.closeLabel ?? closeLabel}
            disabled={confirmation?.busy}
            onClick={requestClose}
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
        {surface && (
          <div className="record-modal-surface" hidden={!!confirmation}>
            {surface.content}
          </div>
        )}
        <div className="record-modal-body" hidden={!!confirmation || !!surface}>
          {children}
        </div>
        {footer && !confirmation && !surface && (
          <footer className="record-modal-footer">{footer}</footer>
        )}
      </dialog>
    </ModalSurfaceContext.Provider>
  );
}
