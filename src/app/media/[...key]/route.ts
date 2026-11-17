import { imageStore, isImageKey } from "@/lib/images/store";

/** Serves processed upload images. Keys are random, so the content never changes: cache forever. */
export async function GET(_req: Request, { params }: { params: Promise<{ key: string[] }> }) {
  const { key: parts } = await params;
  const key = parts.join("/");
  if (!isImageKey(key)) return new Response("Not found", { status: 404 });

  const bytes = await imageStore().read(key);
  if (!bytes) return new Response("Not found", { status: 404 });

  return new Response(new Uint8Array(bytes), {
    headers: {
      "Content-Type": "image/webp",
      "Cache-Control": "public, max-age=31536000, immutable",
      "X-Content-Type-Options": "nosniff",
    },
  });
}
