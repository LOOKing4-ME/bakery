import { mkdtemp, readdir, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { LocalDiskImageStore, imageUrl, isImageKey } from "./store";

let dir: string;
let store: LocalDiskImageStore;

beforeEach(async () => {
  dir = await mkdtemp(path.join(tmpdir(), "images-"));
  store = new LocalDiskImageStore(dir);
});
afterEach(() => rm(dir, { recursive: true, force: true }));

describe("LocalDiskImageStore", () => {
  it("stores under a random key and reads it back", async () => {
    const key = await store.put(Buffer.from("webp-bytes"));
    expect(isImageKey(key)).toBe(true);
    expect((await store.read(key))?.toString()).toBe("webp-bytes");
    expect(imageUrl(key)).toBe(`/media/${key}`);
    expect(await store.put(Buffer.from("x"))).not.toBe(key);
  });

  it("deletes, and tolerates deleting twice", async () => {
    const key = await store.put(Buffer.from("x"));
    await store.delete(key);
    await store.delete(key);
    expect(await store.read(key)).toBeNull();
    expect(await readdir(dir)).toEqual([]);
  });

  it("refuses keys that could escape the folder or name other files", async () => {
    await writeFile(path.join(path.dirname(dir), "outside.webp"), "secret");
    for (const key of ["../outside.webp", "..\\outside.webp", "/etc/passwd", "a.webp", "x".repeat(22) + ".png", ""]) {
      expect(await store.read(key)).toBeNull();
    }
    await rm(path.join(path.dirname(dir), "outside.webp"), { force: true });
  });
});
