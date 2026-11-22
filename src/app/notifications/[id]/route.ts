import { redirect } from "next/navigation";
import { requireUser } from "@/modules/identity";
import { openNotification } from "@/modules/notifications";

/** Tapping a notification: marks it read and goes to its page. Someone else's (or no such) notification is 404. */
export async function GET(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  const user = await requireUser();
  const href = await openNotification(user.id, (await params).id);
  if (!href) return new Response("Not found", { status: 404, headers: { "Cache-Control": "no-store" } });
  redirect(href); // an internal path only (openNotification checks it)
}
