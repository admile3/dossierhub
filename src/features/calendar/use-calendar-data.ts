"use client";
import { useCallback, useEffect, useRef, useState } from "react";
import type { CalendarPage } from "@/schemas/calendar";
import type {
  NativeEventSummary,
  NativeEventPage,
} from "@/schemas/calendar-event";
export async function calendarRequest<T>(
  url: string,
  options?: RequestInit,
): Promise<T> {
  const response = await fetch(url, {
    cache: "no-store",
    credentials: "same-origin",
    ...options,
  });
  const data = await response.json();
  if (!response.ok)
    throw Error(data.error ?? "The calendar request could not finish.");
  return data as T;
}
export function useCalendarData<T extends CalendarPage | NativeEventPage>(
  endpoint: string,
  parameters: string,
  enabled: boolean,
) {
  const cache = useRef(new Map<string, { pages: T[]; at: number }>());
  const [snapshots, setSnapshots] = useState(
    new Map<string, { pages: T[]; at: number }>(),
  );
  const [state, setState] = useState({
    key: "",
    loading: false,
    error: "",
    progress: "",
  });
  const request = useRef<AbortController | null>(null);
  const key = `${endpoint}?${parameters}`;
  const cached = snapshots.get(key);
  const pages = enabled ? (cached?.pages ?? []) : [];
  const load = useCallback(
    async (cursor?: string, reset = false) => {
      if (!enabled) return;
      request.current?.abort();
      const controller = new AbortController();
      request.current = controller;
      setState({
        key,
        loading: true,
        error: "",
        progress: cursor ? "Checking more records…" : "Loading…",
      });
      try {
        const page = await calendarRequest<T>(
          key + (cursor ? `&cursor=${encodeURIComponent(cursor)}` : ""),
          { signal: controller.signal },
        );
        if (controller.signal.aborted) return;
        const previous =
          reset || !cursor ? [] : (cache.current.get(key)?.pages ?? []);
        const count =
          "entries" in page ? page.entries.length : page.events.length;
        const checked = "scanned" in page ? page.scanned : page.inspected;
        cache.current.delete(key);
        cache.current.set(key, { pages: [...previous, page], at: Date.now() });
        while (cache.current.size > 6)
          cache.current.delete(cache.current.keys().next().value!);
        setSnapshots(new Map(cache.current));
        setState({
          key,
          loading: false,
          error: "",
          progress: cursor
            ? `Checked ${checked} more records; ${count ? `${count} matching entries returned.` : "no additional dates found in this window."}`
            : "",
        });
        return page;
      } catch (error) {
        if (!controller.signal.aborted)
          setState({
            key,
            loading: false,
            error:
              error instanceof Error ? error.message : "Unable to load dates.",
            progress: "",
          });
      }
    },
    [key, enabled],
  );
  useEffect(() => {
    if (
      enabled &&
      (!cache.current.has(key) ||
        Date.now() - cache.current.get(key)!.at > 300000)
    )
      void load();
    return () => request.current?.abort();
  }, [key, enabled, load]);
  function updateNative(event: NativeEventSummary | null, id: string) {
    const current = cache.current.get(key);
    cache.current.clear();
    if (current) {
      const next = current.pages.map((page) =>
        "events" in page
          ? { ...page, events: page.events.filter((value) => value.id !== id) }
          : page,
      );
      if (event && next[0] && "events" in next[0])
        next[0] = { ...next[0], events: [...next[0].events, event] };
      cache.current.set(key, {
        ...current,
        pages: next as T[],
        at: Date.now(),
      });
    }
    setSnapshots(new Map(cache.current));
  }
  return {
    pages,
    load,
    updateNative,
    loading: enabled && (state.key === key ? state.loading : !cached),
    error: state.key === key ? state.error : "",
    progress: state.key === key ? state.progress : "",
  };
}
