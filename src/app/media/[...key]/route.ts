import { imageStore, isImageKey } from "@/lib/images/store";
import { isImageHidden } from "@/modules/storefront";

/**
 * Serves processed upload images. Images an admin hid answer 404, so the cache window is kept short
 * (5 minutes) rather than "immutable": a hidden image drops out of browser and CDN caches quickly.
 */
export async function GET(_req: Request, { params }: { params: Promise<{ key: string[] }> }) {
  const { key: parts } = await params;
  const key = parts.join("/");
  if (!isImageKey(key) || (await isImageHidden(key))) return new Response("Not found", { status: 404 });

  const bytes = await imageStore().read(key);
  if (!bytes) return new Response("Not found", { status: 404 });

  return new Response(new Uint8Array(bytes), {
    headers: {
      "Content-Type": "image/webp",
      "Cache-Control": "public, max-age=300",
      "X-Content-Type-Options": "nosniff",
    },
  });
}
