import sharp from "sharp";
import { describe, expect, it } from "vitest";
import { MAX_EDGE_PX, MAX_UPLOAD_BYTES, detectImageType, processUpload } from "./process";

const solid = (width: number, height: number) =>
  sharp({ create: { width, height, channels: 3, background: "#c08040" } });

/** A JPEG carrying EXIF with a recognisable owner tag and GPS coordinates. */
async function jpegWithExif() {
  return solid(40, 30)
    .jpeg()
    .withExif({
      IFD0: { Artist: "SECRET-OWNER-TAG" },
      IFD3: { GPSLatitudeRef: "N", GPSLatitude: "47/1 55/1 0/1", GPSLongitudeRef: "E", GPSLongitude: "106/1 55/1 0/1" },
    })
    .toBuffer();
}

describe("detectImageType", () => {
  it("recognises JPEG, PNG and WebP by their first bytes", async () => {
    expect(detectImageType(await solid(2, 2).jpeg().toBuffer())).toBe("jpeg");
    expect(detectImageType(await solid(2, 2).png().toBuffer())).toBe("png");
    expect(detectImageType(await solid(2, 2).webp().toBuffer())).toBe("webp");
  });

  it("rejects everything else, whatever it claims to be", async () => {
    expect(detectImageType(new TextEncoder().encode("<svg xmlns='http://www.w3.org/2000/svg'/>"))).toBeNull();
    expect(detectImageType(new TextEncoder().encode("%PDF-1.7"))).toBeNull();
    expect(detectImageType(await solid(2, 2).gif().toBuffer())).toBeNull();
    expect(detectImageType(new Uint8Array([0xff, 0xd8]))).toBeNull();
  });
});

describe("processUpload", () => {
  it("re-encodes to WebP and drops EXIF, including GPS", async () => {
    const input = await jpegWithExif();
    expect((await sharp(input).metadata()).exif).toBeDefined(); // the fixture really has EXIF

    const r = await processUpload(input);
    if (!r.ok) throw new Error(r.error);
    const meta = await sharp(r.value.bytes).metadata();
    expect(meta.format).toBe("webp");
    expect(meta.exif).toBeUndefined();
    expect(r.value.bytes.includes(Buffer.from("SECRET-OWNER-TAG"))).toBe(false);
  });

  it(`shrinks the long edge to ${MAX_EDGE_PX}px and never enlarges`, async () => {
    const big = await processUpload(await solid(4000, 1000).png().toBuffer());
    if (!big.ok) throw new Error(big.error);
    expect([big.value.width, big.value.height]).toEqual([MAX_EDGE_PX, 400]);

    const small = await processUpload(await solid(300, 200).png().toBuffer());
    if (!small.ok) throw new Error(small.error);
    expect([small.value.width, small.value.height]).toEqual([300, 200]);
  });

  it("refuses empty, oversized, non-image and corrupt input", async () => {
    expect(await processUpload(new Uint8Array())).toEqual({ ok: false, error: "EMPTY" });
    const huge = new Uint8Array(MAX_UPLOAD_BYTES + 1);
    huge.set([0xff, 0xd8, 0xff]);
    expect(await processUpload(huge)).toEqual({ ok: false, error: "TOO_LARGE" });
    expect(await processUpload(new TextEncoder().encode("hello"))).toEqual({ ok: false, error: "NOT_AN_IMAGE" });
    const corrupt = new Uint8Array(200);
    corrupt.set([0xff, 0xd8, 0xff, 0xe0]);
    expect(await processUpload(corrupt)).toEqual({ ok: false, error: "UNREADABLE" });
  });
});
