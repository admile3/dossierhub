"use client";
import { useLayoutEffect, useRef, useState } from "react";
import { useGuardedHistory } from "./guarded-history";
import type { Confirmation } from "./confirmation";
let activeEditors = 0;
export const hasActivePanelDraft = () => activeEditors > 0;
const navigationEvent = "dossierhub:guarded-navigation";
/** Shared with non-link context changes. False means a draft owns the continuation. */
export function requestPanelNavigation(proceed: () => void) {
  return window.dispatchEvent(
    new CustomEvent(navigationEvent, { cancelable: true, detail: proceed }),
  );
}
export type DraftGuard = (proceed: () => void) => void;
export function usePanelDraft<T>({
  initial,
  validate,
  save,
  onClose,
  externalHistory = false,
  externalBusy = false,
  externalDirty = false,
  leaveDescription,
  saveAvailable = true,
}: {
  initial: T;
  validate: (draft: T) => T;
  save: (draft: T) => Promise<void>;
  onClose: () => void;
  /** A contextual URL controller may own Back/Forward and delegate to requestLeave. */
  externalHistory?: boolean;
  /** Other editor-owned writes, such as confirmed deletion, share in-flight guards. */
  externalBusy?: boolean;
  /** Non-JSON draft resources, such as local files or unfinished recovery. */
  externalDirty?: boolean;
  leaveDescription?: string;
  /** Omit Save & Exit when another dirty resource has no compatible save operation. */
  saveAvailable?: boolean;
}) {
  const [draft, setDraft] = useState(() => structuredClone(initial));
  const [busy, setBusy] = useState(false),
    [error, setError] = useState("");
  const [saved, setSaved] = useState(false),
    [confirmation, setConfirmation] = useState<Confirmation>();
  const submitting = useRef(false);
  const pendingExit = useRef<(() => void) | null>(null);
  const approvedLeave = useRef(false);
  const originURL = useRef("");
  useLayoutEffect(() => {
    originURL.current = location.pathname + location.search;
  }, []);
  useLayoutEffect(() => {
    approvedLeave.current = false;
  });
  const [baseline, setBaseline] = useState(() => JSON.stringify(initial));
  const dirty = externalDirty || JSON.stringify(draft) !== baseline;
  useLayoutEffect(() => {
    activeEditors++;
    return () => {
      activeEditors--;
    };
  }, []);
  function requestLeave(proceed: () => void = onClose, saveFirst = false) {
    if (submitting.current || externalBusy || pendingExit.current) return;
    if (!dirty && !saveFirst) return proceed();
    pendingExit.current = proceed;
    const finish = () => {
      const intent = pendingExit.current;
      pendingExit.current = null;
      setConfirmation(undefined);
      approvedLeave.current = true;
      intent?.();
    };
    const saveAndFinish = async () => {
      if (submitting.current || !pendingExit.current) return;
      setConfirmation((old) =>
        old ? { ...old, busy: true, error: undefined } : old,
      );
      if (await submit()) finish();
      else setConfirmation((old) => (old ? { ...old, busy: false } : old));
    };
    setConfirmation({
      kind: "unsaved",
      title: "Save your changes?",
      description:
        leaveDescription ??
        "Keep editing, discard your unsaved changes, or save before leaving.",
      confirmLabel: "Discard Changes",
      cancelLabel: "Keep Editing",
      onCancel: () => {
        if (submitting.current) return;
        pendingExit.current = null;
        setConfirmation(undefined);
      },
      onConfirm: () => {
        if (!submitting.current) finish();
      },
      onSave: saveAvailable ? saveAndFinish : undefined,
    });
    if (saveFirst && saveAvailable) void saveAndFinish();
  }
  useGuardedHistory(
    (url) => {
      onClose();
      const destination = new URL(url, location.href);
      if (destination.pathname + destination.search !== originURL.current)
        window.location.assign(destination.href);
    },
    (resume) => {
      if (submitting.current || externalBusy) return false;
      if (!dirty) return true;
      requestLeave(() => {
        resume?.();
        onClose();
      });
      return false;
    },
    true,
    !externalHistory,
  );
  useLayoutEffect(() => {
    const unload = (event: BeforeUnloadEvent) => {
      if (
        !approvedLeave.current &&
        (dirty || submitting.current || externalBusy)
      ) {
        event.preventDefault();
        event.returnValue = "";
      }
    };
    const contextual = (event: Event) => {
      if (!dirty && !submitting.current && !externalBusy) return;
      event.preventDefault();
      requestLeave(() => {
        onClose();
        (event as CustomEvent<() => void>).detail();
      });
    };
    const link = (event: MouseEvent) => {
      const anchor = (event.target as Element)?.closest?.("a[href]");
      if (
        !(anchor instanceof HTMLAnchorElement) ||
        anchor.target === "_blank" ||
        anchor.hasAttribute("download") ||
        event.ctrlKey ||
        event.metaKey ||
        event.shiftKey ||
        event.altKey
      )
        return;
      const next = new URL(anchor.href);
      if (
        next.pathname === location.pathname &&
        next.search === location.search
      )
        return;
      if (!dirty && !submitting.current && !externalBusy) return;
      event.preventDefault();
      event.stopImmediatePropagation();
      requestLeave(() => {
        onClose();
        window.location.assign(next.href);
      });
    };
    window.addEventListener("beforeunload", unload);
    window.addEventListener(navigationEvent, contextual);
    document.addEventListener("click", link, true);
    return () => {
      window.removeEventListener("beforeunload", unload);
      window.removeEventListener(navigationEvent, contextual);
      document.removeEventListener("click", link, true);
    };
  });
  async function submit(): Promise<boolean> {
    if (submitting.current || externalBusy) return false;
    let value: T;
    try {
      value = validate(draft);
    } catch (error) {
      const message =
        error instanceof Error ? error.message : "Check the fields.";
      setError(message);
      setConfirmation((old) =>
        old
          ? {
              ...old,
              error: `${message} Choose Keep Editing to correct the draft.`,
              busy: false,
            }
          : old,
      );
      return false;
    }
    submitting.current = true;
    setBusy(true);
    setError("");
    try {
      await save(value);
      setDraft(value);
      setBaseline(JSON.stringify(value));
      setSaved(true);
      return true;
    } catch (error) {
      const message =
        error instanceof Error
          ? error.message
          : "Unable to save. Your draft is retained.";
      setError(message);
      setConfirmation((old) =>
        old
          ? {
              ...old,
              error: `${message} Your draft is retained. Retry Save & Exit or keep editing.`,
              busy: false,
            }
          : old,
      );
      return false;
    } finally {
      submitting.current = false;
      setBusy(false);
    }
  }
  return {
    draft,
    setDraft,
    dirty,
    busy: busy || externalBusy,
    error,
    saved,
    confirmation,
    requestLeave,
    saveAndLeave: (proceed: () => void = onClose) =>
      requestLeave(proceed, true),
    submit,
    reset: () => {
      if (!submitting.current) {
        setDraft(structuredClone(initial));
        setBaseline(JSON.stringify(initial));
        setError("");
        setSaved(false);
      }
    },
  };
}
