"use client";
import { useSyncExternalStore } from "react";
const key = "dossierhub.tracks.overview-collapsed",
  event = "dossierhub:track-overview-preference";
let fallback: boolean | undefined;
function read() {
  if (fallback !== undefined) return fallback;
  try {
    return localStorage.getItem(key) === "true";
  } catch {
    return false;
  }
}
function subscribe(notify: () => void) {
  const storage = (e: StorageEvent) => {
    if (e.key === key || e.key === null) {
      fallback = undefined;
      notify();
    }
  };
  window.addEventListener("storage", storage);
  window.addEventListener(event, notify);
  return () => {
    window.removeEventListener("storage", storage);
    window.removeEventListener(event, notify);
  };
}
export function useTrackOverviewPreference() {
  const collapsed = useSyncExternalStore(subscribe, read, () => false);
  return [
    collapsed,
    (value: boolean) => {
      fallback = value;
      try {
        localStorage.setItem(key, String(value));
      } catch {
        /* Private browsing still keeps the current session preference. */
      }
      window.dispatchEvent(new Event(event));
    },
  ] as const;
}
