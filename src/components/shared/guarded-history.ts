"use client";
import { useCallback, useLayoutEffect, useRef } from "react";
/** Shared native-history guard. Preserve the existing index key for Library compatibility. */
export function useGuardedHistory(
  onNavigate: (url: string) => void,
  canLeave: (resume?: () => void) => boolean,
  ignoreSameDocument = false,
  enabled = true,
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
  useLayoutEffect(() => {
    callbacks.current = { onNavigate, canLeave };
  });
  useLayoutEffect(() => {
    if (!enabled) return;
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
  }, [enabled]);
  useLayoutEffect(() => {
    if (!enabled) return;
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
        ignoreSameDocument &&
        new URL(attempted).pathname === new URL(current.current.url).pathname &&
        new URL(attempted).search === new URL(current.current.url).search
      ) {
        current.current = {
          url: attempted,
          state: event.state,
          index:
            typeof nextIndex === "number" ? nextIndex : current.current.index,
        };
        return;
      }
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
  }, [ignoreSameDocument, enabled]);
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
