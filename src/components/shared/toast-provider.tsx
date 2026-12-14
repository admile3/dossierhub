"use client";
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from "react";
import { createPortal } from "react-dom";
import { CheckCircle2, Info, CircleAlert, X } from "lucide-react";

type ToastType = "success" | "info" | "error";
type Toast = {
  id: number;
  type: ToastType;
  message: string;
  description?: string;
  closing: boolean;
};
type Notify = (message: string, description?: string) => void;
type ToastAPI = { success: Notify; info: Notify; error: Notify };
// Standalone views remain renderable; the application root always supplies the host.
const noop: Notify = () => {};
const ToastContext = createContext<ToastAPI>({
  success: noop,
  info: noop,
  error: noop,
});
export function useToast() {
  return useContext(ToastContext);
}

export function ToastProvider({ children }: { children: ReactNode }) {
  const [toast, setToast] = useState<Toast | null>(null);
  const [target, setTarget] = useState<HTMLElement | null>(null);
  const [paused, setPaused] = useState(false);
  const sequence = useRef(0);
  const returnFocus = useRef<HTMLElement | null>(null);
  const notify = useCallback(
    (type: ToastType, message: string, description?: string) => {
      if (!message.trim()) return;
      const next: Toast = {
        id: ++sequence.current,
        type,
        message: message.trim(),
        description,
        closing: false,
      };
      const active = document.activeElement as HTMLElement | null;
      const focusedToast = Boolean(active?.closest("[data-toast-viewport]"));
      if (!focusedToast) returnFocus.current = active;
      else if (type !== "error" && returnFocus.current?.isConnected)
        returnFocus.current.focus({ preventScroll: true });
      setPaused(focusedToast && type === "error");
      setToast((current) =>
        current &&
        !current.closing &&
        current.type === type &&
        current.message === next.message &&
        current.description === description
          ? current
          : next,
      );
    },
    [],
  );
  const api = useMemo<ToastAPI>(
    () => ({
      success: (message, description) =>
        notify("success", message, description),
      info: (message, description) => notify("info", message, description),
      error: (message, description) => notify("error", message, description),
    }),
    [notify],
  );
  const dismiss = useCallback((id: number) => {
    if (
      (document.activeElement as HTMLElement | null)?.closest(
        "[data-toast-viewport]",
      )
    ) {
      const previous = returnFocus.current;
      if (previous?.isConnected && !previous.hasAttribute("disabled"))
        previous.focus({ preventScroll: true });
      else
        document
          .querySelector<HTMLElement>("dialog[open] button:not([disabled])")
          ?.focus({ preventScroll: true });
    }
    setToast((current) =>
      current?.id === id ? { ...current, closing: true } : current,
    );
  }, []);
  useEffect(() => {
    if (!toast || paused) return;
    const timer = window.setTimeout(
      () =>
        toast.closing
          ? setToast((current) => (current?.id === toast.id ? null : current))
          : dismiss(toast.id),
      toast.closing ? 150 : toast.type === "error" ? 5000 : 2000,
    );
    return () => window.clearTimeout(timer);
  }, [toast, paused, dismiss]);
  useEffect(() => {
    function locate() {
      const dialogs =
        document.querySelectorAll<HTMLDialogElement>("dialog[open]");
      setTarget(
        (document.activeElement?.closest(
          "dialog[open]",
        ) as HTMLElement | null) ??
          dialogs.item(dialogs.length - 1) ??
          document.querySelector<HTMLElement>(".academic-shell") ??
          document.body,
      );
    }
    locate();
    const observer = new MutationObserver(locate);
    observer.observe(document.body, {
      childList: true,
      subtree: true,
      attributes: true,
      attributeFilter: ["open"],
    });
    return () => observer.disconnect();
  }, []);
  return (
    <ToastContext.Provider value={api}>
      {children}
      {toast &&
        target &&
        createPortal(
          <ToastCard
            toast={toast}
            onDismiss={() => dismiss(toast.id)}
            onPause={setPaused}
          />,
          target,
        )}
    </ToastContext.Provider>
  );
}

function ToastCard({
  toast,
  onDismiss,
  onPause,
}: {
  toast: Toast;
  onDismiss: () => void;
  onPause: (value: boolean) => void;
}) {
  const viewport = useRef<HTMLDivElement>(null);
  const [announcement, setAnnouncement] = useState<{
    id: number;
    text: string;
  } | null>(null);
  useEffect(() => {
    const element = viewport.current!;
    // A modal transition can detach the previous portal target before the
    // MutationObserver moves this notification into the new active dialog.
    if (element.isConnected) element.showPopover?.();
    return () => {
      try {
        element.hidePopover?.();
      } catch {
        /* Detached or already hidden. */
      }
    };
  }, []);
  useEffect(() => {
    const frame = requestAnimationFrame(() =>
      setAnnouncement({
        id: toast.id,
        text: [toast.message, toast.description].filter(Boolean).join(". "),
      }),
    );
    return () => cancelAnimationFrame(frame);
  }, [toast.id, toast.message, toast.description]);
  const Icon =
    toast.type === "success"
      ? CheckCircle2
      : toast.type === "error"
        ? CircleAlert
        : Info;
  return (
    <div
      ref={viewport}
      popover="manual"
      data-toast-viewport
      className={`toast-viewport toast-${toast.type}${toast.closing ? " toast-closing" : ""}`}
    >
      <div
        className="toast-card"
        role="region"
        aria-label={`${toast.type} notification`}
        onKeyDown={(event) => {
          if (event.key === "Escape" && toast.type === "error") {
            event.preventDefault();
            event.stopPropagation();
            onDismiss();
          }
        }}
        onMouseEnter={() => onPause(true)}
        onMouseLeave={() => onPause(false)}
        onFocusCapture={() => onPause(true)}
        onBlurCapture={(event) => {
          if (!event.currentTarget.contains(event.relatedTarget as Node))
            onPause(false);
        }}
      >
        <Icon size={21} aria-hidden="true" className="toast-icon" />
        <div className="toast-copy">
          <p className="toast-message">{toast.message}</p>
          {toast.description && (
            <p className="toast-description">{toast.description}</p>
          )}
        </div>
        {toast.type === "error" && (
          <button
            type="button"
            className="toast-dismiss"
            aria-label="Dismiss notification"
            disabled={toast.closing}
            onClick={onDismiss}
          >
            <X size={18} aria-hidden="true" />
          </button>
        )}
        <span
          className="sr-only"
          role={toast.type === "error" ? "alert" : "status"}
          aria-live={toast.type === "error" ? "assertive" : "polite"}
          aria-atomic="true"
        >
          {announcement?.id === toast.id ? announcement.text : ""}
        </span>
      </div>
    </div>
  );
}
