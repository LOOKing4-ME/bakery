import Link from "next/link";
import { requireRole } from "@/modules/identity";
import { getFulfillment } from "@/modules/storefront";
import { FulfillmentForm } from "./fulfillment-form";

export const metadata = { title: "Хүргэлт ба очиж авах" };

export default async function FulfillmentPage() {
  const user = await requireRole("baker");
  const f = await getFulfillment(user.bakeryId!);

  return (
    <div className="mx-auto max-w-xl">
      <Link href="/dashboard/storefront" className="text-sm text-stone-500 hover:text-stone-800">
        ← Дэлгүүрийн хуудас
      </Link>
      <h1 className="mt-4 text-2xl font-semibold">Хүргэлт ба очиж авах</h1>
      <p className="mt-2 mb-6 text-stone-600">Үйлчлүүлэгч захиалгаа хэрхэн авахыг сонгоно. Дор хаяж нэгийг асаана.</p>
      <FulfillmentForm
        defaults={{
          pickupEnabled: f.pickup.enabled,
          address: f.pickup.address,
          deliveryEnabled: f.delivery.enabled,
          deliveryFee: f.delivery.fee,
          deliveryDistricts: f.delivery.districts,
        }}
      />
    </div>
  );
}
