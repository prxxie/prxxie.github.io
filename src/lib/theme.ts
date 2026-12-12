export type Theme = "light" | "dark";

/**
 * Resolves the theme for a page load (US-FND-003): a stored "light"/"dark"
 * wins, anything else (null, or an unknown value) falls back to the system
 * preference.
 */
export function resolveTheme(stored: string | null, prefersDark: boolean): Theme {
  if (stored === "light" || stored === "dark") return stored;
  return prefersDark ? "dark" : "light";
}
