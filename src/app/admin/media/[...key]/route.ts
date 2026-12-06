import { imageStore, isImageKey } from "@/lib/images/store";
import { getCurrentUser } from "@/modules/identity";

/**
 * Admin-only view of any stored image, hidden ones included, so an admin can decide whether to
 * show a hidden image again. Never cached.
 */
export async function GET(_req: Request, { params }: { params: Promise<{ key: string[] }> }) {
  const user = await getCurrentUser();
  if (!user?.roles.includes("admin")) return new Response("Not found", { status: 404 });

  const key = (await params).key.join("/");
  if (!isImageKey(key)) return new Response("Not found", { status: 404 });
  const bytes = await imageStore().read(key);
  if (!bytes) return new Response("Not found", { status: 404 });

  return new Response(new Uint8Array(bytes), {
    headers: { "Content-Type": "image/webp", "Cache-Control": "private, no-store", "X-Content-Type-Options": "nosniff" },
  });
}
