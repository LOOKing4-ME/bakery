import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { cakeReady, listChoices } from "@/modules/cake-builder";
import { earliestDate } from "@/modules/custom-order";
import { getCurrentUser } from "@/modules/identity";
import { DISTRICTS, getBakeryForViewer, getFulfillment, getStorefrontProfile } from "@/modules/storefront";
import { Builder } from "./builder";

export const metadata: Metadata = { title: "Өөрийн торт бүтээх" };

type Props = { params: Promise<{ slug: string }> };

const DAY_MS = 86_400_000;

/** «Өөрийн торт бүтээх»: only where it is open; the owner sees their own as a preview (SPEC-cake-builder.md). */
export default async function CakeBuilderPage({ params }: Props) {
  const { slug } = await params;
  const viewer = await getCurrentUser();
  const found = await getBakeryForViewer(slug, viewer && { bakeryId: viewer.bakeryId, isAdmin: viewer.roles.includes("admin") });
  if (!found || !(await cakeReady(found.bakery.id))) notFound();
  const [choices, handover, profile] = await Promise.all([listChoices(found.bakery.id), getFulfillment(found.bakery.id), getStorefrontProfile(found.bakery.id)]);
  const first = earliestDate(new Date(), profile.minLeadDays).getTime();
  return (
    <main className="mx-auto max-w-md px-6 pt-6">
      <Builder
        slug={found.bakery.slug}
        rows={choices.filter((r) => r.active)}
        signedIn={Boolean(viewer)}
        when={{
          bakery: found.bakery.name,
          leadDays: profile.minLeadDays,
          days: Array.from({ length: 14 }, (_, i) => new Date(first + i * DAY_MS).toISOString().slice(0, 10)),
          pickup: handover.pickup.enabled,
          districts: handover.delivery.enabled ? handover.delivery.districts.map((d) => ({ code: d, label: DISTRICTS[d] })) : [],
        }}
      />
    </main>
  );
}
