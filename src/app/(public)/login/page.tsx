import Link from "next/link";
import { redirect } from "next/navigation";
import { getCurrentUser } from "@/modules/identity";
import { AuthCard } from "../auth-ui";
import { LoginForm } from "./login-form";

export const metadata = { title: "Нэвтрэх" };

export default async function LoginPage({ searchParams }: { searchParams: Promise<{ next?: string }> }) {
  if (await getCurrentUser()) redirect("/");
  const { next } = await searchParams;
  return (
    <AuthCard title="Нэвтрэх">
      <LoginForm next={next} />
      <p className="mt-6 text-center text-sm text-stone-600">
        Бүртгэлгүй юу?{" "}
        <Link
          href={next ? `/register?next=${encodeURIComponent(next)}` : "/register"}
          className="font-medium text-amber-800"
        >
          Бүртгүүлэх
        </Link>
      </p>
    </AuthCard>
  );
}
