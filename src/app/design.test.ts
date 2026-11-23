import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

const files = (dir: string): string[] =>
  readdirSync(dir, { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? files(join(dir, e.name)) : [join(dir, e.name).replaceAll("\\", "/")]));

// SPEC-site-design.md Success Criteria 2. The admin keeps its old look until admin-design.
const sources = [...files("src/app"), ...files("src/components")].filter((f) => /\.tsx?$/.test(f) && !f.includes(".test.") && !f.startsWith("src/app/admin/"));

const PALETTE =
  /\b(?:slate|gray|zinc|neutral|stone|red|orange|amber|yellow|lime|green|emerald|teal|cyan|sky|blue|indigo|violet|purple|fuchsia|pink|rose)-\d{2,3}\b/g;
const HEX = /["'\[:]#(?:[0-9a-f]{3}|[0-9a-f]{6})\b/gi;

describe("pages outside the admin", () => {
  it("are all looked at", () => {
    expect(sources.length).toBeGreaterThan(60);
  });
  it.each([
    ["Tailwind's own palette", PALETTE],
    ["hex colors", HEX],
  ])("use the design tokens, not %s", (_, pattern) => {
    const found = sources.flatMap((f) => (readFileSync(f, "utf8").match(pattern) ?? []).map((m) => `${f}: ${m}`));
    expect(found).toEqual([]);
  });
});
