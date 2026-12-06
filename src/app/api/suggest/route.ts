import { suggestBakeries } from "@/modules/storefront";

// The home search box's suggestions (SPEC-design-v2.md): public data only, at most four rows.
export async function GET(request: Request) {
  const q = new URL(request.url).searchParams.get("q") ?? "";
  return Response.json(await suggestBakeries(q), { headers: { "Cache-Control": "no-store" } });
}
