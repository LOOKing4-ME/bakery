import Link from "next/link";

export default function NotFound() {
  return (
    <main className="mx-auto flex min-h-screen max-w-sm flex-col justify-center px-4 py-12 text-center">
      <p className="text-sm font-medium text-amber-800">404</p>
      <h1 className="mt-2 text-2xl font-semibold">Хуудас олдсонгүй</h1>
      <p className="mt-3 text-stone-600">Хаяг буруу эсвэл энэ дэлгүүр одоогоор нээлттэй биш байна.</p>
      <Link href="/" className="mt-6 font-medium text-amber-800">
        Нүүр хуудас руу буцах
      </Link>
    </main>
  );
}
