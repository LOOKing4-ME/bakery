import Link from "next/link";
import { redirect } from "next/navigation";
import { requireUser } from "@/modules/identity";
import { OpenBakeryForm } from "./open-bakery-form";

export const metadata = { title: "Бэйкери нээх" };

export default async function NewBakeryPage() {
  const user = await requireUser();
  if (user.bakeryId) redirect("/dashboard");
  return (
    <div className="px-2 pt-6">
      <OpenBakeryForm
        defaultPhone={user.phone ?? ""}
        back={
          <Link href="/profile" data-back="" aria-label="Профайл руу буцах" className="flex size-11 shrink-0 items-center justify-center rounded-full border border-line bg-field">
            <svg aria-hidden viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
              <path d="M15 5l-7 7 7 7" />
            </svg>
          </Link>
        }
      />
    </div>
  );
}
