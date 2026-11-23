import { PageHeader } from "@/components/ui/page-header";
import { redirect } from "next/navigation";
import { BANKS, getOwnedBakery, requireRole } from "@/modules/identity";
import { ProfileForm } from "./profile-form";

export const metadata = { title: "Бэйкерийн мэдээлэл" };

export default async function BakeryProfilePage() {
  const user = await requireRole("baker");
  const bakery = await getOwnedBakery(user.id);
  if (!bakery) redirect("/dashboard/bakery/new");

  return (
    <div>
      <PageHeader title="Бэйкерийн мэдээлэл" back={{ href: "/dashboard", label: "Самбар руу буцах" }} />
      <p className="mb-5 mt-1 text-[15px] text-muted">
        Бүх талбарыг бөглөсний дараа админ шалгаж таны дэлгүүрийг нээнэ. Дансны дугаарыг шифрлэж хадгална.
      </p>
      <ProfileForm
        banks={Object.entries(BANKS)}
        defaults={{
          address: bakery.address ?? "",
          legalType: bakery.legalType ?? "",
          registerNo: bakery.registerNo ?? "",
          bank: bakery.bank ?? "",
          accountHolder: bakery.accountHolder ?? "",
          accountLast4: bakery.accountLast4,
        }}
      />
    </div>
  );
}
