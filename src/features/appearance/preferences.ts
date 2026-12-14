export const appearanceStorageKey = "dossierhub.appearance";
export const colorThemes = ["light", "dark", "system"] as const;
export const displayDensities = ["comfortable", "compact"] as const;
export type AppearancePreferences = {
  theme: (typeof colorThemes)[number];
  density: (typeof displayDensities)[number];
};
export function normalizeAppearance(value: unknown): AppearancePreferences {
  const input =
    value && typeof value === "object"
      ? (value as Partial<AppearancePreferences>)
      : {};
  return {
    theme: colorThemes.includes(input.theme!) ? input.theme! : "system",
    density: displayDensities.includes(input.density!)
      ? input.density!
      : "comfortable",
  };
}

// Runs before the authorized shell paints. Only whitelisted strings become attributes;
// CSS implements System, so OS changes require no reload or JavaScript media listener.
export const appearanceBootstrapScript = `(()=>{let p={};try{p=JSON.parse(localStorage.getItem(${JSON.stringify(appearanceStorageKey)})||"{}")}catch{}const d=document.documentElement.dataset;d.theme=${JSON.stringify(colorThemes)}.includes(p?.theme)?p.theme:"system";d.density=${JSON.stringify(displayDensities)}.includes(p?.density)?p.density:"comfortable";})();`;
