import Link from "next/link";
import { redirect } from "next/navigation";
import { getCurrentUser } from "@/modules/identity";
import { AuthCard } from "../auth-ui";
import { RegisterForm } from "./register-form";

export const metadata = { title: "Бүртгүүлэх" };

export default async function RegisterPage({ searchParams }: { searchParams: Promise<{ next?: string }> }) {
  if (await getCurrentUser()) redirect("/");
  const { next } = await searchParams;
  return (
    <AuthCard title="Бүртгүүлэх">
      <RegisterForm next={next} />
      <p className="mt-6 text-center text-sm text-stone-600">
        Бүртгэлтэй юу?{" "}
        <Link href={next ? `/login?next=${encodeURIComponent(next)}` : "/login"} className="font-medium text-amber-800">
          Нэвтрэх
        </Link>
      </p>
    </AuthCard>
  );
}
