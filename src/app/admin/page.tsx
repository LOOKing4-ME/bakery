import { requireRole } from "@/modules/identity";

export default async function AdminPage() {
  // Layouts don't re-run on client navigation between sibling pages, so each page guards itself too.
  const user = await requireRole("admin");
  return (
    <>
      <h1 className="text-2xl font-semibold">Админ</h1>
      <p className="mt-2 text-stone-600" data-testid="admin-greeting">
        {user.name} — бэйкерүүдийг одоохондоо CLI командаар удирдана.
      </p>
    </>
  );
}
