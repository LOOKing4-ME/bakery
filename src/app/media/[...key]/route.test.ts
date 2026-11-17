import { describe, expect, it } from "vitest";
import { imageStore } from "@/lib/images/store";
import { GET } from "./route";

const call = (key: string) => GET(new Request(`http://test/media/${key}`), { params: Promise.resolve({ key: key.split("/") }) });

describe("GET /media/[...key]", () => {
  it("serves a stored image with safe, long-lived caching", async () => {
    const key = await imageStore().put(Buffer.from("fake-webp"));
    const res = await call(key);
    expect(res.status).toBe(200);
    expect(res.headers.get("content-type")).toBe("image/webp");
    expect(res.headers.get("cache-control")).toContain("immutable");
    expect(res.headers.get("x-content-type-options")).toBe("nosniff");
    expect(Buffer.from(await res.arrayBuffer()).toString()).toBe("fake-webp");
    await imageStore().delete(key);
  });

  it("is 404 for unknown keys and anything that is not a key", async () => {
    for (const key of ["AAAAAAAAAAAAAAAAAAAAAA.webp", "../../.env", "..%2F.env", "x.webp", "a/b.webp"]) {
      expect((await call(key)).status).toBe(404);
    }
  });
});
