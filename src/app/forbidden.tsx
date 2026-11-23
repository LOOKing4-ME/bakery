import Link from "next/link";
import { buttonClass } from "@/components/ui/styles";

export default function Forbidden() {
  return (
    <main className="mx-auto flex min-h-screen max-w-sm flex-col justify-center px-4 py-12 text-center">
      <p className="text-sm font-extrabold text-brand">403</p>
      <h1 className="mt-2 text-2xl font-extrabold">Хандах эрхгүй байна</h1>
      <p className="mt-3 text-muted">Энэ хуудсыг үзэх эрх таны бүртгэлд байхгүй.</p>
      <Link href="/" className={buttonClass("primary", "mt-6")}>
        Нүүр хуудас руу буцах
      </Link>
    </main>
  );
}
