import { imageStore, isImageKey } from "@/lib/images/store";
import { canViewOrderImage } from "@/modules/custom-order";
import { getCurrentUser } from "@/modules/identity";

const notFound = () => new Response("Not found", { status: 404, headers: { "Cache-Control": "private, no-store" } });

/**
 * Private order photos (reference images and chat). Only the order's customer, its bakery owner and
 * admins get them; everyone else, signed in or not, sees the same 404 as for a missing key.
 * Never cached by shared caches: access can change and the photos are personal.
 */
export async function GET(_req: Request, { params }: { params: Promise<{ key: string[] }> }) {
  const key = (await params).key.join("/");
  if (!isImageKey(key)) return notFound();
  if (!(await canViewOrderImage(await getCurrentUser(), key))) return notFound();

  const bytes = await imageStore("private").read(key);
  if (!bytes) return notFound();
  return new Response(new Uint8Array(bytes), {
    headers: { "Content-Type": "image/webp", "Cache-Control": "private, no-store", "X-Content-Type-Options": "nosniff" },
  });
}
