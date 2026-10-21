"use client";
import { useCallback, useEffect, useState } from "react";
import { useGuardedHistory } from "@/features/library/modal-history";
export const notifyCalendar = () =>
  window.dispatchEvent(new Event("dossierhub:calendar-navigation"));
export function useCalendarNavigation(
  canLeave: (resume?: () => void) => boolean,
) {
  // Publish only accepted navigation. A blocked popstate temporarily changes
  // window.location before History restores it; rendering a confirmation must
  // not read that attempted URL and unmount the editor.
  const [url, setURL] = useState("");
  useEffect(() => {
    const update = () =>
      setURL(
        window.location.pathname +
          window.location.search +
          window.location.hash,
      );
    update();
    window.addEventListener("dossierhub:calendar-navigation", update);
    return () =>
      window.removeEventListener("dossierhub:calendar-navigation", update);
  }, []);
  const { write, sync } = useGuardedHistory(notifyCalendar, canLeave);
  const changed = useCallback(() => {
    sync();
    notifyCalendar();
  }, [sync]);
  const navigate = useCallback(
    (changes: Record<string, string | null>, replace = false) => {
      const apply = () => {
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
      };
      if (!canLeave(apply)) return false;
      apply();
      return true;
    },
    [write, changed, canLeave],
  );
  return { url, navigate, changed };
}
