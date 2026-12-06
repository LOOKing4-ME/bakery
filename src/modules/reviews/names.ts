const MAX = 20;

/**
 * The name shown with a public review: the given name and only the initial of the other ("Сараа Б."). Works for both
 * "Сараа Батболд" and the Mongolian "Б. Сараа" order. The full name is never shown publicly.
 */
export function shortName(full: string): string {
  const parts = full.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return "Захиалагч";
  const isInitial = (p: string) => p.replace(/\.$/, "").length === 1;
  const [given, other] = parts.length > 1 && isInitial(parts[0]) ? [parts[1], parts[0]] : [parts[0], parts[1]];
  const name = given.slice(0, MAX);
  if (!other) return name;
  return `${name.slice(0, MAX - 3)} ${other.charAt(0).toUpperCase()}.`;
}
