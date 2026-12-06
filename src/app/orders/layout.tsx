import { requireUser } from "@/modules/identity";

export default async function OrdersLayout({ children }: { children: React.ReactNode }) {
  await requireUser();
  return (
    <main className="mx-auto max-w-md px-4 pb-8 pt-3">{children}</main>
  );
}
