import { handleQPayCallback } from "@/modules/payments";

// QPay calls this when an invoice is paid (?invoice=<our id>&token=<QPAY_CALLBACK_SECRET>). The body is ignored:
// handleQPayCallback checks the invoice with QPay itself.
async function handle(req: Request): Promise<Response> {
  const url = new URL(req.url);
  const r = await handleQPayCallback(url.searchParams.get("invoice"), url.searchParams.get("token"));
  return new Response(r.body, { status: r.status, headers: { "Cache-Control": "no-store", "Content-Type": "text/plain; charset=utf-8" } });
}

export const GET = handle;
export const POST = handle;
