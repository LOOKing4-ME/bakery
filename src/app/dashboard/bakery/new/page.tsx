import { redirect } from "next/navigation";
import { PageHeader } from "@/components/ui/page-header";
import { requireUser } from "@/modules/identity";
import { OpenBakeryForm } from "./open-bakery-form";

export const metadata = { title: "Бэйкери нээх" };

export default async function NewBakeryPage() {
  const user = await requireUser();
  if (user.bakeryId) redirect("/dashboard");
  return (
    <>
      <PageHeader title="Бэйкери нээх" back={{ href: "/profile", label: "Профайл руу буцах" }} />
      <p className="mb-6 mt-2 text-muted">Эхлээд нэр, хаягаа сонгоно. Хаяг, данс зэрэг бусад мэдээллийг дараагийн алхамд бөглөнө.</p>
      <OpenBakeryForm defaultPhone={user.phone ?? ""} />
    </>
  );
}
