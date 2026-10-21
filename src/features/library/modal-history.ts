"use client";
import { useCallback, useEffect, useRef } from "react";
import { parseLibraryNavigation, type LibraryNavigation } from "./navigation";
import type { ItemReference } from "@/schemas/reference";

export function navigationFromURL(url: string): LibraryNavigation {
  const parameters = new URL(url, "http://library.invalid").searchParams;
  const input: Record<string, string | string[]> = {};
  for (const key of parameters.keys()) {
    const values = parameters.getAll(key);
    input[key] = values.length > 1 ? values : values[0];
  }
  return parseLibraryNavigation(input);
}
export function modalURL(url: string, target: ItemReference | "create" | null) {
  const next = new URL(url, "http://library.invalid");
  next.searchParams.delete("record");
  next.searchParams.delete("attachment");
  if (next.searchParams.get("action") === "create")
    next.searchParams.delete("action");
  if (target === "create") next.searchParams.set("action", "create");
  else if (target) {
    next.searchParams.set(
      "record",
      target.type === "academicRecord" ? target.id : target.recordId,
    );
    if (target.type === "supportingDocument")
      next.searchParams.set("attachment", target.id);
  }
  return next.pathname + next.search + next.hash;
}
/** Next supports native History updates. Only modal parameters change; list state stays mounted. */
export function useGuardedHistory(
  onNavigate: (url: string) => void,
  canLeave: (resume?: () => void) => boolean,
) {
  const current = useRef({
    url: "",
    state: null as Record<string, unknown> | null,
    index: 0,
  });
  const reverting = useRef(false);
  // Keep the listener stable: a routing-driven render during popstate must not
  // remove it before that same event reaches the modal controller.
  const callbacks = useRef({ onNavigate, canLeave });
  useEffect(() => {
    callbacks.current = { onNavigate, canLeave };
  });
  useEffect(() => {
    const state = {
      ...window.history.state,
      dossierhubLibraryIndex: window.history.state?.dossierhubLibraryIndex ?? 0,
    };
    window.history.replaceState(state, "", window.location.href);
    current.current = {
      url: window.location.href,
      state,
      index: state.dossierhubLibraryIndex,
    };
  }, []);
  useEffect(() => {
    function pop(event: PopStateEvent) {
      if (reverting.current) {
        reverting.current = false;
        event.stopImmediatePropagation();
        return;
      }
      const nextIndex = event.state?.dossierhubLibraryIndex;
      const delta =
        typeof nextIndex === "number" ? nextIndex - current.current.index : 0;
      const attempted = window.location.href;
      if (
        !callbacks.current.canLeave(() => {
          if (delta) window.history.go(delta);
          else {
            window.history.pushState(event.state, "", attempted);
            current.current = {
              url: attempted,
              state: event.state,
              index: event.state?.dossierhubLibraryIndex ?? 0,
            };
            callbacks.current.onNavigate(attempted);
          }
        })
      ) {
        event.stopImmediatePropagation();
        const nextIndex = event.state?.dossierhubLibraryIndex;
        if (
          typeof nextIndex === "number" &&
          nextIndex !== current.current.index
        ) {
          reverting.current = true;
          window.history.go(current.current.index - nextIndex);
        } else
          window.history.pushState(
            current.current.state,
            "",
            current.current.url,
          );
        return;
      }
      current.current = {
        url: window.location.href,
        state: event.state,
        index: event.state?.dossierhubLibraryIndex ?? 0,
      };
      callbacks.current.onNavigate(window.location.href);
    }
    window.addEventListener("popstate", pop, true);
    return () => window.removeEventListener("popstate", pop, true);
  }, []);
  const sync = useCallback(() => {
    const state = window.history.state;
    current.current = {
      url: window.location.href,
      state,
      index: state?.dossierhubLibraryIndex ?? 0,
    };
  }, []);
  const write = useCallback(
    (next: string, mode: "push" | "replace" = "push") => {
      if (
        next ===
        window.location.pathname + window.location.search + window.location.hash
      )
        return;
      const index =
        (window.history.state?.dossierhubLibraryIndex ??
          current.current.index) + (mode === "push" ? 1 : 0);
      const state = { ...window.history.state, dossierhubLibraryIndex: index };
      // Let Next's supported native-History patch synchronize useSearchParams.
      // Passing its private marker bypasses that synchronization.
      delete state.__NA;
      delete state._N;
      window.history[mode === "push" ? "pushState" : "replaceState"](
        state,
        "",
        next,
      );
      sync();
    },
    [sync],
  );
  return { write, sync };
}

export function useModalHistory(
  onNavigate: (navigation: LibraryNavigation) => void,
  canLeave: () => boolean,
) {
  const { write } = useGuardedHistory(
    (url) => onNavigate(navigationFromURL(url)),
    canLeave,
  );
  return useCallback(
    (
      target: ItemReference | "create" | null,
      mode: "push" | "replace" = "push",
    ) => {
      write(modalURL(window.location.href, target), mode);
    },
    [write],
  );
}
