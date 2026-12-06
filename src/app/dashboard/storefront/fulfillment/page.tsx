import { PageHeader } from "@/components/ui/page-header";
import { requireRole } from "@/modules/identity";
import { getFulfillment } from "@/modules/storefront";
import { FulfillmentForm } from "./fulfillment-form";

export const metadata = { title: "Хүргэлт ба урьдчилгаа" };

export default async function FulfillmentPage() {
  const user = await requireRole("baker");
  const f = await getFulfillment(user.bakeryId!);

  return (
    <div>
      <PageHeader title="Хүргэлт ба урьдчилгаа" back={{ href: "/dashboard/storefront", label: "Дэлгүүрийн хуудас руу буцах" }} />
      <p className="mb-5 mt-1 text-[15px] text-muted">Үйлчлүүлэгч захиалгаа хэрхэн авах (дор хаяж нэгийг асаана), урьдчилгаа хэдэн хувь байхыг тохируулна.</p>
      <FulfillmentForm
        defaults={{
          pickupEnabled: f.pickup.enabled,
          address: f.pickup.address,
          deliveryEnabled: f.delivery.enabled,
          deliveryFee: f.delivery.fee,
          deliveryDistricts: f.delivery.districts,
          depositPercent: f.depositPercent,
        }}
      />
    </div>
  );
}
