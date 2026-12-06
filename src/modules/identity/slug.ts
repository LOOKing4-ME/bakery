import { type Result, err, ok } from "@/lib/result";

const SLUG_RE = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
const MIN = 3;
const MAX = 40;

/** Words that are, or may become, top-level routes or confusing shop names. */
const RESERVED = new Set([
  "admin", "api", "app", "about", "b", "bakery", "dashboard", "forgot", "help", "login", "logout",
  "new", "privacy", "register", "reset", "settings", "static", "support", "terms", "www",
]);

export type SlugError = "INVALID_SLUG" | "SLUG_RESERVED";

/** Shop address `/b/<slug>`: 3–40 chars, lowercase latin letters, digits, single dashes. */
export function checkSlug(input: string): Result<string, SlugError> {
  const slug = input.trim().toLowerCase();
  if (slug.length < MIN || slug.length > MAX || !SLUG_RE.test(slug)) return err("INVALID_SLUG");
  if (RESERVED.has(slug)) return err("SLUG_RESERVED");
  return ok(slug);
}

// Mongolian Cyrillic → Latin, close to common everyday spelling.
const TRANSLIT: Record<string, string> = {
  а: "a", б: "b", в: "v", г: "g", д: "d", е: "e", ё: "yo", ж: "j", з: "z", и: "i", й: "i",
  к: "k", л: "l", м: "m", н: "n", о: "o", ө: "u", п: "p", р: "r", с: "s", т: "t", у: "u",
  ү: "u", ф: "f", х: "kh", ц: "ts", ч: "ch", ш: "sh", щ: "shch", ъ: "", ы: "y", ь: "",
  э: "e", ю: "yu", я: "ya",
};

/** Suggests a slug from a shop name (transliterated). May be empty; always passes the format check otherwise. */
export function suggestSlug(name: string): string {
  const latin = [...name.toLowerCase()].map((ch) => TRANSLIT[ch] ?? ch).join("");
  return latin
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, MAX)
    .replace(/-+$/g, "");
}
