import { describe, expect, it } from "vitest";
import { checkSlug, suggestSlug } from "./slug";

describe("checkSlug", () => {
  it.each(["sweet-cake", "abc", "bakery-2026", "a".repeat(40)])("accepts %s", (slug) => {
    expect(checkSlug(slug)).toEqual({ ok: true, value: slug });
  });

  it("lowercases and trims", () => {
    expect(checkSlug("  Sweet-Cake ")).toEqual({ ok: true, value: "sweet-cake" });
  });

  it.each([
    ["ab", "too short"],
    ["a".repeat(41), "too long"],
    ["sweet cake", "space"],
    ["сайхан", "cyrillic"],
    ["-cake", "leading dash"],
    ["cake-", "trailing dash"],
    ["sweet--cake", "double dash"],
    ["cake_shop", "underscore"],
  ])("rejects %s (%s)", (slug) => {
    expect(checkSlug(slug)).toEqual({ ok: false, error: "INVALID_SLUG" });
  });

  it.each(["admin", "api", "dashboard", "login", "register", "Admin"])("reserves %s", (slug) => {
    expect(checkSlug(slug)).toEqual({ ok: false, error: "SLUG_RESERVED" });
  });
});

describe("suggestSlug", () => {
  it.each([
    ["Сайхан Бялуу", "saikhan-byaluu"],
    ["Өглөөний Талх", "ugluunii-talkh"],
    ["Sweet Cake!!", "sweet-cake"],
    ["  Цэцэг  & Чихэр ", "tsetseg-chikher"],
    ["Ёо Юу Яа Шш Щ Ү Ө Ж", "yoo-yuu-yaa-shsh-shch-u-u-j"],
  ])("%s -> %s", (name, slug) => {
    expect(suggestSlug(name)).toBe(slug);
  });

  it("returns a valid slug or empty string", () => {
    expect(suggestSlug("!!")).toBe("");
    expect(suggestSlug("Б".repeat(60)).length).toBeLessThanOrEqual(40);
    expect(checkSlug(suggestSlug("Б".repeat(60))).ok).toBe(true);
  });
});
