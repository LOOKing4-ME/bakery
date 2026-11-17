import { requireUser } from "@/modules/identity";

// Any signed-in user may reach /dashboard (customers open a bakery here); baker-only pages call requireRole("baker").
export default async function DashboardLayout({ children }: { children: React.ReactNode }) {
  await requireUser();
  return <div className="mx-auto max-w-3xl px-4 py-12">{children}</div>;
}
