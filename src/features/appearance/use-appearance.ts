"use client";
import { useEffect, useSyncExternalStore } from "react";
import {
  appearanceStorageKey,
  normalizeAppearance,
  type AppearancePreferences,
} from "./preferences";
const changeEvent = "dossierhub:appearance";
let sessionPreference: AppearancePreferences | undefined;
function readPreferences() {
  if (sessionPreference) return sessionPreference;
  try {
    return normalizeAppearance(
      JSON.parse(window.localStorage.getItem(appearanceStorageKey) ?? "null"),
    );
  } catch {
    return normalizeAppearance(null);
  }
}
function snapshot() {
  return JSON.stringify(readPreferences());
}
const serverSnapshot = () => JSON.stringify(normalizeAppearance(null));
function subscribe(notify: () => void) {
  function storageChanged(event: StorageEvent) {
    if (event.key === appearanceStorageKey || event.key === null) {
      sessionPreference = undefined;
      notify();
    }
  }
  window.addEventListener("storage", storageChanged);
  window.addEventListener(changeEvent, notify);
  return () => {
    window.removeEventListener("storage", storageChanged);
    window.removeEventListener(changeEvent, notify);
  };
}
function apply(preferences: AppearancePreferences) {
  document.documentElement.dataset.theme = preferences.theme;
  document.documentElement.dataset.density = preferences.density;
}
export function setAppearancePreferences(
  update: Partial<AppearancePreferences>,
) {
  const preferences = normalizeAppearance({ ...readPreferences(), ...update });
  sessionPreference = preferences;
  let persisted = true;
  try {
    window.localStorage.setItem(
      appearanceStorageKey,
      JSON.stringify(preferences),
    );
    sessionPreference = undefined;
  } catch {
    persisted = false;
  }
  apply(preferences);
  window.dispatchEvent(new Event(changeEvent));
  return persisted;
}
export function useAppearancePreferences() {
  const value = useSyncExternalStore(subscribe, snapshot, serverSnapshot);
  useEffect(() => {
    // Read browser state again on hydration; never overwrite the pre-paint
    // bootstrap with the server-only default snapshot.
    apply(readPreferences());
  }, [value]);
  return JSON.parse(value) as AppearancePreferences;
}
