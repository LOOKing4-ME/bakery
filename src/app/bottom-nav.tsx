import { getCurrentUser } from "@/modules/identity";
import { BottomNavItems } from "./bottom-nav-items";

/** The app's floating bottom navigation, on every page. */
export async function BottomNav() {
  const user = await getCurrentUser();
  return (
    <nav aria-label="Үндсэн цэс" data-nav-tabs="" className="glass-bar fixed inset-x-5 bottom-[max(1.5rem,env(safe-area-inset-bottom))] z-40 mx-auto h-16 max-w-md rounded-full p-1.5">
      <BottomNavItems signedIn={Boolean(user)} isBaker={Boolean(user?.roles.includes("baker"))} />
    </nav>
  );
}
