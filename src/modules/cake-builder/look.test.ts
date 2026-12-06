import { describe, expect, it } from "vitest";
import { STAGE, cakeLook, shade } from "./look";

const base = { shape: "round", grams: 2000, tiers: 2, inner: "#6b3a22", icing: "#f4b6c6", decorations: [], text: "", rot: 0, cut: false };

describe("cakeLook", () => {
  it("stacks the tiers smaller and higher, and keeps the cake on the stage", () => {
    for (const tiers of [1, 2, 3, 4, 5]) {
      const look = cakeLook({ ...base, tiers, grams: 8000, decorations: ["candle"] });
      expect(look.tiers).toHaveLength(tiers);
      for (let k = 1; k < tiers; k++) {
        expect(look.tiers[k].w).toBeLessThan(look.tiers[k - 1].w);
        expect(look.tiers[k].bodyTop).toBeLessThan(look.tiers[k - 1].bodyTop);
      }
      for (const t of look.tiers) {
        expect(t.left).toBeGreaterThanOrEqual(0);
        expect(t.left + t.w).toBeLessThanOrEqual(STAGE.w);
        expect(t.topTop).toBeGreaterThanOrEqual(0);
      }
      for (const d of look.decos) expect(d.y).toBeGreaterThanOrEqual(0);
    }
  });

  it("is wider for a heavier cake", () => {
    expect(cakeLook({ ...base, grams: 5000 }).tiers[0].w).toBeGreaterThan(cakeLook({ ...base, grams: 1000 }).tiers[0].w);
  });

  it("shows the flavour only in the cut, in its colour", () => {
    expect(cakeLook(base).tiers[0].faces).toBeNull();
    const cut = cakeLook({ ...base, cut: true }).tiers[0];
    expect(cut.faces?.layers).toContain(base.inner);
    expect(cut.rightW).toBeGreaterThan(0);
    // A heart is cut at its point, the walls start where the cut meets the outline.
    const heart = cakeLook({ ...base, shape: "heart", cut: true }).tiers[0];
    expect(heart.faces?.layers).toContain(base.inner);
    expect(heart.clip).toContain(`${(heart.w / 2).toFixed(1)}px ${(heart.eh / 2).toFixed(1)}px`);
    expect(cakeLook({ ...base, shape: "heart" }).tiers[0].clip).not.toContain(`${(heart.w / 2).toFixed(1)}px ${(heart.eh / 2).toFixed(1)}px`);
  });

  it("draws every decoration chosen, and the writing in a colour that reads on the icing", () => {
    const plain = cakeLook(base).decos.length;
    expect(plain).toBe(0);
    const one = cakeLook({ ...base, decorations: ["fruit"] }).decos.length;
    const two = cakeLook({ ...base, decorations: ["fruit", "pearl"] }).decos.length;
    expect(one).toBeGreaterThan(0);
    expect(two).toBeGreaterThan(one);
    expect(cakeLook({ ...base, text: "Мэнд" }).text?.color).toBe("#5a2a30");
    expect(cakeLook({ ...base, icing: "#5a3424", text: "Мэнд" }).text?.color).toBe("#fff8ee");
    expect(cakeLook({ ...base, text: "  " }).text).toBeNull();
  });

  it("draws a heart's side in its outline, with beads along its front and inside its box", () => {
    const t = cakeLook({ ...base, shape: "heart" }).tiers[0];
    expect(t.extrude).toBe(Math.ceil(t.bodyH / 2));
    expect(t.piping.length).toBeGreaterThan(3);
    for (const p of t.piping) {
      expect(p.x + 6).toBeGreaterThanOrEqual(t.left);
      expect(p.x + 6).toBeLessThanOrEqual(t.left + t.w);
      expect(p.y + 7).toBeGreaterThan(t.bottomTop + t.eh / 2 - 1); // the front half only
    }
    expect(cakeLook(base).tiers[0].extrude).toBe(0);
  });

  it("gives the shapes their own outline", () => {
    expect(cakeLook({ ...base, shape: "heart" }).tiers[0].clip).toMatch(/^polygon/);
    expect(cakeLook({ ...base, shape: "square" }).tiers[0].radius).toBe("18px");
    expect(cakeLook(base).tiers[0].radius).toBe("50%");
  });
});

describe("shade", () => {
  it("mixes toward black or white", () => {
    expect(shade("#808080", -0.5)).toBe("rgb(64,64,64)");
    expect(shade("#000000", 1)).toBe("rgb(255,255,255)");
  });
});
