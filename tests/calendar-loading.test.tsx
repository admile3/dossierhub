// @vitest-environment jsdom
import { afterEach, expect, it, vi } from "vitest";
import { act, cleanup, renderHook, waitFor } from "@testing-library/react";
import { useCalendarData } from "@/features/calendar/use-calendar-data";
import type { CalendarPage } from "@/schemas/calendar";
const page = (nextCursor: string | null, scanned = 1): CalendarPage => ({
  entries: [],
  nextCursor,
  scanned,
});
const response = (value: unknown, ok = true) => ({
  ok,
  json: async () => value,
});
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});
it("automatically completes many bounded pages, deduplicating concurrent load calls", async () => {
  let release!: (value: ReturnType<typeof response>) => void;
  const fetcher = vi.fn().mockImplementationOnce(
    () =>
      new Promise((resolve) => {
        release = resolve;
      }),
  );
  for (let i = 0; i < 5; i++)
    fetcher.mockResolvedValueOnce(
      response(page(i === 4 ? null : `page-${i + 2}`)),
    );
  vi.stubGlobal("fetch", fetcher);
  const { result } = renderHook(() =>
    useCalendarData<CalendarPage>("/api/calendar", "month=2026-10", true),
  );
  let first!: Promise<CalendarPage | undefined>,
    second!: Promise<CalendarPage | undefined>;
  act(() => {
    first = result.current.load();
    second = result.current.load();
  });
  expect(first).toBe(second);
  expect(fetcher).toHaveBeenCalledTimes(1);
  await act(async () => release(response(page("page-1"))));
  await waitFor(() => expect(result.current.complete).toBe(true));
  expect(result.current.pages).toHaveLength(6);
  expect(fetcher).toHaveBeenCalledTimes(6);
});
it("retains a complete snapshot through failed refresh pages and replaces it only after retry completes", async () => {
  const fetcher = vi.fn().mockResolvedValueOnce(response(page(null, 99)));
  vi.stubGlobal("fetch", fetcher);
  const { result } = renderHook(() =>
    useCalendarData<CalendarPage>("/api/calendar", "month=2026-10", true),
  );
  await waitFor(() => expect(result.current.complete).toBe(true));
  fetcher
    .mockResolvedValueOnce(response(page("second", 1)))
    .mockResolvedValueOnce(response({ error: "Network failure" }, false));
  await act(async () => {
    await result.current.load(undefined, true);
  });
  expect(result.current.complete).toBe(false);
  expect(result.current.error).toBe("Network failure");
  expect(result.current.pages.map((value) => value.scanned)).toEqual([99, 1]);
  fetcher.mockResolvedValueOnce(response(page(null, 2)));
  await act(async () => {
    await result.current.load("second");
  });
  expect(result.current.complete).toBe(true);
  expect(result.current.pages.map((value) => value.scanned)).toEqual([1, 2]);
});
it("preserves old data on an initial refresh failure and stops repeated continuation tokens", async () => {
  const fetcher = vi.fn().mockResolvedValueOnce(response(page(null, 99)));
  vi.stubGlobal("fetch", fetcher);
  const { result } = renderHook(() =>
    useCalendarData<CalendarPage>("/api/calendar", "month=2026-10", true),
  );
  await waitFor(() => expect(result.current.complete).toBe(true));
  fetcher.mockResolvedValueOnce(response({ error: "Unavailable" }, false));
  await act(async () => {
    await result.current.load(undefined, true);
  });
  expect(result.current.pages[0].scanned).toBe(99);
  expect(result.current.error).toBe("Unavailable");
  fetcher.mockResolvedValue(response(page("same")));
  await act(async () => {
    await result.current.load(undefined, true);
  });
  expect(result.current.error).toContain("Retry");
  expect(result.current.complete).toBe(false);
  expect(fetcher).toHaveBeenCalledTimes(4);
});
it("cancels stale month responses, reuses complete cached months and never publishes a disabled source error", async () => {
  let release!: (value: ReturnType<typeof response>) => void;
  const fetcher = vi
    .fn()
    .mockImplementationOnce(
      () =>
        new Promise((resolve) => {
          release = resolve;
        }),
    )
    .mockResolvedValue(response(page(null, 2)));
  vi.stubGlobal("fetch", fetcher);
  const { result, rerender } = renderHook(
    ({ month, enabled }) =>
      useCalendarData<CalendarPage>("/api/calendar", `month=${month}`, enabled),
    { initialProps: { month: "2026-10", enabled: true } },
  );
  rerender({ month: "2026-11", enabled: true });
  await waitFor(() => expect(result.current.complete).toBe(true));
  await act(async () => release(response(page(null, 999))));
  expect(result.current.pages[0].scanned).toBe(2);
  rerender({ month: "2026-10", enabled: true });
  await waitFor(() => expect(result.current.complete).toBe(true));
  expect(fetcher).toHaveBeenCalledTimes(3);
  rerender({ month: "2026-11", enabled: true });
  expect(result.current.pages[0].scanned).toBe(2);
  expect(fetcher).toHaveBeenCalledTimes(3);
  rerender({ month: "2026-11", enabled: false });
  expect(result.current.pages).toEqual([]);
  expect(result.current.error).toBe("");
});
