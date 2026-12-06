import { requireUser } from "@/modules/identity";

// Any signed-in user may reach /dashboard (customers open a bakery here); baker-only pages call requireRole("baker").
export default async function DashboardLayout({ children }: { children: React.ReactNode }) {
  await requireUser();
  return <div className="mx-auto max-w-md px-4 pb-8 pt-3">{children}</div>;
}
