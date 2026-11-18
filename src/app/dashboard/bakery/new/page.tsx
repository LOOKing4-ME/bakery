import { redirect } from "next/navigation";
import { requireUser } from "@/modules/identity";
import { OpenBakeryForm } from "./open-bakery-form";

export const metadata = { title: "Бэйкери нээх" };

export default async function NewBakeryPage() {
  const user = await requireUser();
  if (user.bakeryId) redirect("/dashboard");
  return (
    <div className="mx-auto max-w-md">
      <h1 className="text-2xl font-semibold">Бэйкери нээх</h1>
      <p className="mt-2 mb-6 text-stone-600">
        Эхлээд нэр, хаягаа сонгоно. Хаяг, данс зэрэг бусад мэдээллийг дараагийн алхамд бөглөнө.
      </p>
      <OpenBakeryForm defaultPhone={user.phone ?? ""} />
    </div>
  );
}
