/** The visitor's colour choice (SPEC-design-v2.md). Kept in a cookie, never in the database. */
export const THEME_COOKIE = "theme";

export type Theme = "light" | "dark";

/** A saved choice, or null to follow the device. Anything else in the cookie is ignored. */
export function readTheme(value: string | undefined): Theme | null {
  return value === "light" || value === "dark" ? value : null;
}
