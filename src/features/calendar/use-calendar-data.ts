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
type Snapshot<T> = {
  pages: T[];
  at: number;
  complete: boolean;
  working?: T[];
  stale?: T[];
};
export function useCalendarData<T extends CalendarPage | NativeEventPage>(
  endpoint: string,
  parameters: string,
  enabled: boolean,
) {
  const cache = useRef(new Map<string, Snapshot<T>>());
  const [snapshots, setSnapshots] = useState(new Map<string, Snapshot<T>>());
  const [state, setState] = useState({ key: "", loading: false, error: "" });
  const request = useRef<{
    key: string;
    controller: AbortController;
    promise: Promise<T | undefined>;
  } | null>(null);
  const key = `${endpoint}?${parameters}`;
  const cached = snapshots.get(key);
  const load = useCallback(
    (cursor?: string, reset = false): Promise<T | undefined> => {
      if (!enabled) return Promise.resolve(undefined);
      if (
        request.current?.key === key &&
        !request.current.controller.signal.aborted
      )
        return request.current.promise;
      request.current?.controller.abort();
      const controller = new AbortController();
      const run = async () => {
        setState({ key, loading: true, error: "" });
        const previous = cache.current.get(key);
        // Refresh keeps the old display until its first successful replacement;
        // a failed first request leaves all valid cached entries intact.
        let accumulated: T[] =
          cursor && !reset
            ? [...(previous?.working ?? previous?.pages ?? [])]
            : [];
        const stale = cursor && !reset ? previous?.stale : previous?.pages;
        let next = cursor;
        const seen = new Set<string>();
        try {
          while (true) {
            if (next) {
              if (seen.has(next))
                throw Error(
                  "Calendar loading stopped. Retry to finish this month.",
                );
              seen.add(next);
            }
            const page = await calendarRequest<T>(
              key + (next ? `&cursor=${encodeURIComponent(next)}` : ""),
              { signal: controller.signal },
            );
            if (controller.signal.aborted) return;
            accumulated = [...accumulated, page];
            cache.current.delete(key);
            cache.current.set(key, {
              pages:
                page.nextCursor && stale
                  ? [...stale, ...accumulated]
                  : accumulated,
              working: accumulated,
              stale: page.nextCursor ? stale : undefined,
              at: Date.now(),
              complete: !page.nextCursor,
            });
            while (cache.current.size > 6)
              cache.current.delete(cache.current.keys().next().value!);
            setSnapshots(new Map(cache.current));
            if (!page.nextCursor) {
              setState({ key, loading: false, error: "" });
              return page;
            }
            next = page.nextCursor;
          }
        } catch (error) {
          if (!controller.signal.aborted)
            setState({
              key,
              loading: false,
              error:
                error instanceof Error
                  ? error.message
                  : "Unable to load calendar entries.",
            });
        } finally {
          if (request.current?.controller === controller)
            request.current = null;
        }
      };
      const promise = run();
      request.current = { key, controller, promise };
      return promise;
    },
    [key, enabled],
  );
  useEffect(() => {
    const current = cache.current.get(key);
    if (enabled && (!current?.complete || Date.now() - current.at > 300000))
      void load(
        current?.complete
          ? undefined
          : (current?.pages.at(-1)?.nextCursor ?? undefined),
      );
    return () => request.current?.controller.abort();
  }, [key, enabled, load]);
  function updateNative(event: NativeEventSummary | null, id: string) {
    const current = cache.current.get(key);
    cache.current.clear();
    if (current) {
      const pages = current.pages.map((page) =>
        "events" in page
          ? { ...page, events: page.events.filter((value) => value.id !== id) }
          : page,
      );
      if (event && pages[0] && "events" in pages[0])
        pages[0] = { ...pages[0], events: [...pages[0].events, event] };
      cache.current.set(key, { ...current, pages: pages as T[] });
    }
    setSnapshots(new Map(cache.current));
  }
  return {
    pages: enabled ? (cached?.pages ?? []) : [],
    load,
    updateNative,
    complete: enabled && !!cached?.complete,
    loading: enabled && (state.key === key ? state.loading : !cached?.complete),
    error: enabled && state.key === key ? state.error : "",
  };
}
