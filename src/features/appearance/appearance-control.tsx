"use client";
import { useEffect, useId, useRef, useState } from "react";
import { Palette, Settings, X } from "lucide-react";
import { keepDialogFocus } from "@/components/shared/dialog-focus";
import {
  colorThemes,
  displayDensities,
  type AppearancePreferences,
} from "./preferences";
import {
  setAppearancePreferences,
  useAppearancePreferences,
} from "./use-appearance";

export function AppearanceControl({
  sidebar = false,
  settings = false,
}: {
  sidebar?: boolean;
  settings?: boolean;
}) {
  const label = settings ? "Settings" : "Appearance";
  const Icon = settings ? Settings : Palette;
  const preferences = useAppearancePreferences();
  const panel = useRef<HTMLDialogElement>(null);
  const id = useId();
  useEffect(() => {
    const desktop = window.matchMedia("(min-width: 768px)");
    function closeWhenHidden() {
      if (desktop.matches !== sidebar) panel.current?.close();
    }
    desktop.addEventListener("change", closeWhenHidden);
    return () => desktop.removeEventListener("change", closeWhenHidden);
  }, [sidebar]);
  const [temporary, setTemporary] = useState(false);
  function update(value: Partial<AppearancePreferences>) {
    setTemporary(!setAppearancePreferences(value));
  }
  return (
    <>
      <button
        type="button"
        className="button appearance-trigger workspace-nav-item"
        title={label}
        aria-haspopup="dialog"
        aria-controls={id}
        onClick={() => panel.current?.showModal()}
      >
        <Icon aria-hidden="true" size={20} />
        <span className={sidebar ? "workspace-label" : undefined}>{label}</span>
      </button>
      <dialog
        ref={panel}
        id={id}
        className={
          settings ? "appearance-dialog settings-dialog" : "appearance-dialog"
        }
        aria-labelledby={`${id}-title`}
        onKeyDown={keepDialogFocus}
      >
        <header className="appearance-panel-header">
          <h2 id={`${id}-title`} className="text-xl font-semibold">
            {label}
          </h2>
          <button
            type="button"
            className="workspace-icon-button"
            aria-label={settings ? "Close settings" : "Close appearance"}
            onClick={() => panel.current?.close()}
          >
            <X aria-hidden="true" size={20} />
          </button>
        </header>
        <fieldset className="appearance-options theme-options">
          <legend>Color theme</legend>
          {colorThemes.map((theme) => (
            <label key={theme} className="appearance-option">
              <input
                type="radio"
                name={`${id}-theme`}
                value={theme}
                checked={preferences.theme === theme}
                onChange={() => update({ theme })}
              />
              {settings && (
                <span
                  className="theme-sample"
                  data-sample={theme}
                  aria-hidden="true"
                >
                  <i />
                  <i />
                  <i />
                </span>
              )}
              <span>{theme[0].toUpperCase() + theme.slice(1)}</span>
            </label>
          ))}
        </fieldset>
        <p className="muted-text text-sm">
          System follows your device’s light or dark appearance.
        </p>
        <fieldset className="appearance-options density-options">
          <legend>Display density</legend>
          {displayDensities.map((density) => (
            <label key={density} className="appearance-option">
              <input
                type="radio"
                name={`${id}-density`}
                value={density}
                checked={preferences.density === density}
                onChange={() => update({ density })}
              />
              {settings && (
                <span
                  className="density-sample"
                  data-sample={density}
                  aria-hidden="true"
                >
                  <i />
                  <i />
                  <i />
                </span>
              )}
              <span>{density[0].toUpperCase() + density.slice(1)}</span>
            </label>
          ))}
        </fieldset>
        <p className="muted-text text-sm" role="status">
          {temporary
            ? "Changes apply for this visit. Browser storage is unavailable."
            : "Preferences are saved in this browser."}
        </p>
        <footer className="appearance-panel-footer">
          <button
            type="button"
            className="appearance-done"
            onClick={() => panel.current?.close()}
          >
            Done
          </button>
        </footer>
      </dialog>
    </>
  );
}
