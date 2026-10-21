"use client";
import { useCallback, useSyncExternalStore } from "react";
import { useGuardedHistory } from "@/features/library/modal-history";
export const notifyCalendar = () =>
  window.dispatchEvent(new Event("dossierhub:calendar-navigation"));
const subscribe = (callback: () => void) => {
  window.addEventListener("dossierhub:calendar-navigation", callback);
  return () =>
    window.removeEventListener("dossierhub:calendar-navigation", callback);
};
const snapshot = () =>
  window.location.pathname + window.location.search + window.location.hash;
export function useCalendarNavigation(canLeave: () => boolean) {
  const url = useSyncExternalStore(subscribe, snapshot, () => "");
  const { write, sync } = useGuardedHistory(notifyCalendar, canLeave);
  const changed = useCallback(() => {
    sync();
    notifyCalendar();
  }, [sync]);
  const navigate = useCallback(
    (changes: Record<string, string | null>, replace = false) => {
      if (!canLeave()) return false;
      const next = new URL(window.location.href);
      for (const [key, value] of Object.entries(changes)) {
        if (value === null || value === "") next.searchParams.delete(key);
        else next.searchParams.set(key, value);
      }
      write(
        next.pathname + next.search + next.hash,
        replace ? "replace" : "push",
      );
      changed();
      return true;
    },
    [write, changed, canLeave],
  );
  return { url, navigate, changed };
}
