import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { cakeReady, listChoices } from "@/modules/cake-builder";
import { getCurrentUser } from "@/modules/identity";
import { getBakeryForViewer } from "@/modules/storefront";
import { Builder } from "./builder";

export const metadata: Metadata = { title: "Өөрийн торт бүтээх" };

type Props = { params: Promise<{ slug: string }> };

/** «Өөрийн торт бүтээх»: only where it is open; the owner sees their own as a preview (SPEC-cake-builder.md). */
export default async function CakeBuilderPage({ params }: Props) {
  const { slug } = await params;
  const viewer = await getCurrentUser();
  const found = await getBakeryForViewer(slug, viewer && { bakeryId: viewer.bakeryId, isAdmin: viewer.roles.includes("admin") });
  if (!found || !(await cakeReady(found.bakery.id))) notFound();
  const rows = (await listChoices(found.bakery.id)).filter((r) => r.active);
  return (
    <main className="mx-auto max-w-md px-6 pt-6">
      <Builder slug={found.bakery.slug} rows={rows} signedIn={Boolean(viewer)} />
    </main>
  );
}
