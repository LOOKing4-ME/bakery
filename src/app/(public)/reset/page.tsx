import type { Metadata } from "next";
import Link from "next/link";
import { AuthCard } from "../auth-ui";
import { ResetForm } from "./reset-form";

// The token is in the URL; never leak it to other sites through the Referer header.
export const metadata: Metadata = { title: "Шинэ нууц үг", referrer: "no-referrer" };

export default async function ResetPage({ searchParams }: { searchParams: Promise<{ token?: string }> }) {
  const { token } = await searchParams;
  return (
    <AuthCard title="Шинэ нууц үг">
      {token ? (
        <ResetForm token={token} />
      ) : (
        <p className="text-stone-600">
          Холбоос дутуу байна.{" "}
          <Link href="/forgot" className="font-medium text-amber-800">
            Шинээр хүсэлт гаргах
          </Link>
        </p>
      )}
    </AuthCard>
  );
}
