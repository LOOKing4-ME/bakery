import { getCurrentUser } from "@/modules/identity";
import { unreadCount } from "@/modules/notifications";
import { BottomNavItems } from "./bottom-nav-items";

/** The app's bottom navigation, on every page. One indexed count when signed in. */
export async function BottomNav() {
  const user = await getCurrentUser();
  const unread = user ? await unreadCount(user.id) : 0;
  return (
    <nav aria-label="Үндсэн цэс" className="fixed inset-x-0 bottom-0 z-40 px-4 pb-[max(0.75rem,env(safe-area-inset-bottom))]">
      <div className="mx-auto max-w-md rounded-full bg-stone-100/95 p-1.5 shadow-[0_8px_30px_rgba(0,0,0,0.12)] ring-1 ring-stone-200 backdrop-blur">
        <BottomNavItems signedIn={Boolean(user)} unread={unread} />
      </div>
    </nav>
  );
}
