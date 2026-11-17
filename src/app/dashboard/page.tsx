import { requireRole } from "@/modules/identity";

export default async function DashboardPage() {
  const user = await requireRole("baker");
  return (
    <>
      <h1 className="text-2xl font-semibold">Боовчны самбар</h1>
      <p className="mt-2 text-stone-600">Сайн байна уу, {user.name}.</p>
    </>
  );
}
