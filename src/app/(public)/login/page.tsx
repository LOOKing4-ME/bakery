import Link from "next/link";
import { redirect } from "next/navigation";
import { getCurrentUser } from "@/modules/identity";
import { AuthCard } from "../auth-ui";
import { LoginForm } from "./login-form";

export const metadata = { title: "Нэвтрэх" };

export default async function LoginPage({
  searchParams,
}: {
  searchParams: Promise<{ next?: string; reset?: string }>;
}) {
  if (await getCurrentUser()) redirect("/");
  const { next, reset } = await searchParams;
  return (
    <AuthCard title="Нэвтрэх">
      {reset && (
        <p role="status" data-testid="reset-done" className="mb-4 rounded-2xl bg-success-soft px-3 py-2 text-sm text-success">
          Нууц үг шинэчлэгдлээ. Шинэ нууц үгээрээ нэвтэрнэ үү.
        </p>
      )}
      <LoginForm next={next} />
      <p className="mt-4 text-center text-sm">
        <Link href="/forgot" className="inline-flex min-h-11 items-center font-bold text-brand">
          Нууц үгээ мартсан уу?
        </Link>
      </p>
      <p className="mt-6 text-center text-sm text-muted">
        Бүртгэлгүй юу?{" "}
        <Link
          href={next ? `/register?next=${encodeURIComponent(next)}` : "/register"}
          className="font-bold text-brand"
        >
          Бүртгүүлэх
        </Link>
      </p>
    </AuthCard>
  );
}
