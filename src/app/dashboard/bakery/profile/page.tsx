import Link from "next/link";
import { redirect } from "next/navigation";
import { BANKS, getOwnedBakery, requireRole } from "@/modules/identity";
import { ProfileForm } from "./profile-form";

export const metadata = { title: "Бэйкерийн мэдээлэл" };

export default async function BakeryProfilePage() {
  const user = await requireRole("baker");
  const bakery = await getOwnedBakery(user.id);
  if (!bakery) redirect("/dashboard/bakery/new");

  return (
    <div className="mx-auto max-w-md">
      <Link href="/dashboard" className="text-sm text-stone-500 hover:text-stone-800">
        ← Самбар
      </Link>
      <h1 className="mt-4 text-2xl font-semibold">Бэйкерийн мэдээлэл</h1>
      <p className="mt-2 mb-6 text-stone-600">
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
