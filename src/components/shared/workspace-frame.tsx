"use client";
import {
  useEffect,
  useId,
  useRef,
  useState,
  useSyncExternalStore,
  type CSSProperties,
  type ReactNode,
} from "react";
import { X } from "lucide-react";
/** Visual slots only: callers retain selection, authorization, drafts and navigation. */
const panelWidthKey = "dossierhub.working-panel-width";
const widthChanged = "dossierhub:working-panel-width";
const subscribeWidth = (notify: () => void) => {
  window.addEventListener(widthChanged, notify);
  window.addEventListener("storage", notify);
  return () => {
    window.removeEventListener(widthChanged, notify);
    window.removeEventListener("storage", notify);
  };
};
const readWidth = () => {
  try {
    const value = Number(localStorage.getItem(panelWidthKey));
    return Number.isFinite(value) && value > 0 ? value : null;
  } catch {
    return null;
  }
};
/** Optional layout-only resizing. Content, drafts and dismissal remain caller-owned. */
export function WorkspaceFrame({
  children,
  panel,
  resizable = false,
  defaultPanelWidth,
}: {
  children: ReactNode;
  panel?: ReactNode;
  resizable?: boolean;
  defaultPanelWidth?: number;
}) {
  const container = useRef<HTMLDivElement>(null);
  const drag = useRef<{ x: number; width: number } | null>(null);
  const [dragging, setDragging] = useState(false);
  const savedWidth = useSyncExternalStore(
    subscribeWidth,
    readWidth,
    () => null,
  );
  const [sessionWidth, setSessionWidth] = useState<number | null>(null);
  const preferred = sessionWidth ?? savedWidth;
  const [bounds, setBounds] = useState({
    minimum: 384,
    maximum: 384,
    desktop: false,
  });
  const instructions = useId();
  useEffect(() => {
    if (!resizable) return;
    const element = container.current;
    if (!element) return;
    const measure = () => {
      const width = element.getBoundingClientRect().width;
      const minimum =
        24 *
        (parseFloat(getComputedStyle(document.documentElement).fontSize) || 16);
      const frame = element.firstElementChild as HTMLElement;
      const gap = parseFloat(getComputedStyle(frame).columnGap) || 0;
      setBounds({
        minimum,
        maximum: Math.max(minimum, Math.min(720, width - gap - 480)),
        desktop: width >= 960,
      });
    };
    measure();
    if (typeof ResizeObserver === "undefined") {
      window.addEventListener("resize", measure);
      return () => window.removeEventListener("resize", measure);
    }
    const observer = new ResizeObserver(measure);
    observer.observe(element);
    return () => observer.disconnect();
  }, [resizable]);
  const width = Math.min(
    bounds.maximum,
    Math.max(bounds.minimum, preferred ?? defaultPanelWidth ?? bounds.minimum),
  );
  const resize = (value: number) => {
    const next = Math.min(bounds.maximum, Math.max(bounds.minimum, value));
    setSessionWidth(next);
    try {
      localStorage.setItem(panelWidthKey, String(next));
      window.dispatchEvent(new Event(widthChanged));
    } catch {
      /* Local persistence is optional. */
    }
  };
  const stop = () => {
    drag.current = null;
    setDragging(false);
  };
  const canResize = resizable && !!panel && bounds.desktop;
  useEffect(() => {
    window.addEventListener("blur", stop);
    return () => {
      window.removeEventListener("blur", stop);
      stop();
    };
  }, [canResize]);
  return (
    <div className="workspace-frame-container" ref={container}>
      <div
        className={`ui-workspace-frame${panel ? " has-panel" : ""}${resizable ? " is-resizable" : ""}${dragging && canResize ? " is-resizing" : ""}`}
        style={
          canResize
            ? ({ "--working-panel-width": `${width}px` } as CSSProperties)
            : undefined
        }
      >
        <div className="workspace-frame-main">{children}</div>
        {panel}
        {canResize && (
          <>
            <p id={instructions} className="sr-only">
              Drag left to widen the panel or right to narrow it. Left and Right
              Arrow resize; Shift uses larger steps. Home or double-click
              resets; End uses maximum width.
            </p>
            <div
              className="working-panel-resizer"
              role="separator"
              aria-orientation="vertical"
              tabIndex={0}
              aria-label="Resize working panel"
              aria-describedby={instructions}
              aria-valuemin={Math.round(bounds.minimum)}
              aria-valuemax={Math.round(bounds.maximum)}
              aria-valuenow={Math.round(width)}
              aria-valuetext={`${Math.round(width)} pixels`}
              onDoubleClick={() => resize(bounds.minimum)}
              onKeyDown={(event) => {
                const step = event.shiftKey ? 64 : 16;
                const next =
                  event.key === "ArrowLeft"
                    ? width + step
                    : event.key === "ArrowRight"
                      ? width - step
                      : event.key === "Home"
                        ? bounds.minimum
                        : event.key === "End"
                          ? bounds.maximum
                          : null;
                if (next !== null) {
                  event.preventDefault();
                  resize(next);
                }
              }}
              onPointerDown={(event) => {
                if (event.button !== 0) return;
                event.preventDefault();
                event.currentTarget.focus();
                event.currentTarget.setPointerCapture(event.pointerId);
                drag.current = { x: event.clientX, width };
                setDragging(true);
              }}
              onPointerMove={(event) => {
                if (drag.current)
                  resize(drag.current.width + drag.current.x - event.clientX);
              }}
              onPointerUp={stop}
              onPointerCancel={stop}
              onLostPointerCapture={stop}
            />
          </>
        )}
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
  autoFocus = true,
  closeDisabled = false,
  backAction,
}: {
  title: string;
  eyebrow?: string;
  children: ReactNode;
  footer?: ReactNode;
  onClose: () => void;
  onAfterClose: () => void;
  autoFocus?: boolean;
  closeDisabled?: boolean;
  backAction?: ReactNode;
}) {
  const id = useId(),
    heading = useRef<HTMLHeadingElement>(null);
  const restore = useRef(onAfterClose);
  useEffect(() => {
    const restoreFocus = restore.current;

    return () => {
      restoreFocus();
    };
  }, []);
  useEffect(() => {
    if (autoFocus) heading.current?.focus({ preventScroll: true });
  }, [autoFocus]);
  return (
    <aside className="ui-working-panel" aria-labelledby={id}>
      <header>
        {backAction}
        {eyebrow && <p className="ui-eyebrow">{eyebrow}</p>}
        <div className="ui-panel-title">
          <h2 id={id} ref={heading} tabIndex={-1}>
            {title}
          </h2>
          <button
            type="button"
            className="workspace-icon-button"
            aria-label="Close working panel"
            disabled={closeDisabled}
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
