import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

const css = readFileSync("src/app/globals.css", "utf8");
const color = Object.fromEntries([...css.matchAll(/--color-([\w-]+):\s*(#[0-9a-f]{6});/gi)].map((m) => [m[1], m[2]]));

function luminance(hex: string) {
  const [r, g, b] = [1, 3, 5].map((i) => {
    const c = Number.parseInt(hex.slice(i, i + 2), 16) / 255;
    return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}
function contrast(a: string, b: string) {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (hi + 0.05) / (lo + 0.05);
}

// SPEC-site-design.md Success Criteria 4: text and buttons stay readable.
describe("design tokens", () => {
  const pairs: [text: string, ground: string][] = [
    ...["page", "surface", "tint", "field"].flatMap((g): [string, string][] => [
      ["ink", g],
      ["muted", g],
      ["brand", g],
      ["danger", g],
    ]),
    ["surface", "brand"],
    ["surface", "brand-deep"],
    ["surface", "danger"],
    ["brand-deep", "caramel"],
    ["danger", "danger-soft"],
    ["success", "success-soft"],
    ["warn", "warn-soft"],
  ];
  it.each(pairs)("%s on %s is at least 4.5:1", (text, ground) => {
    expect(color[text]).toBeDefined();
    expect(color[ground]).toBeDefined();
    expect(contrast(color[text], color[ground])).toBeGreaterThanOrEqual(4.5);
  });
});
