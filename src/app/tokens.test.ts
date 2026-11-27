import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

const css = readFileSync("src/app/globals.css", "utf8");

/** The --color-* values inside the first block that starts with `selector {`. */
function block(selector: string): Record<string, string> {
  const start = css.indexOf(`${selector} {`);
  expect(start, selector).toBeGreaterThanOrEqual(0);
  const body = css.slice(start, css.indexOf("}", start));
  return Object.fromEntries([...body.matchAll(/--color-([\w-]+):\s*(#[0-9a-f]{6});/gi)].map((m) => [m[1], m[2].toLowerCase()]));
}

const light = block("@theme");
const dark = block("html.dark");
const deviceDark = block("html:not(.light)");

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

// SPEC-design-v2.md Success Criteria 4: text and buttons stay readable, light and dark.
const pairs: [text: string, ground: string][] = [
  ...["page", "surface", "tint", "field"].flatMap((g): [string, string][] => [
    ["ink", g],
    ["muted", g],
    ["brand", g],
    ["danger", g],
  ]),
  ["on-brand", "brand"],
  ["on-brand", "brand-deep"],
  ["on-brand", "danger"],
  ["on-caramel", "caramel"],
  ["brand-deep", "surface"],
  ["danger", "danger-soft"],
  ["success", "success-soft"],
  ["warn", "warn-soft"],
];

describe.each([
  ["light", light],
  ["dark", dark],
])("%s tokens", (_, color) => {
  it.each(pairs)("%s on %s is at least 4.5:1", (text, ground) => {
    expect(color[text]).toBeDefined();
    expect(color[ground]).toBeDefined();
    expect(contrast(color[text], color[ground])).toBeGreaterThanOrEqual(4.5);
  });
});

describe("dark mode", () => {
  it("defines every colour the light mode has", () => {
    expect(Object.keys(dark).sort()).toEqual(Object.keys(light).sort());
  });
  it("looks the same whether chosen or taken from the device", () => {
    expect(deviceDark).toEqual(dark);
  });
});
