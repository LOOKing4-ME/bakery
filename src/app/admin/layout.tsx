import { requireRole } from "@/modules/identity";

export default async function AdminLayout({ children }: { children: React.ReactNode }) {
  await requireRole("admin");
  return <div className="mx-auto max-w-5xl px-4 py-12">{children}</div>;
}
