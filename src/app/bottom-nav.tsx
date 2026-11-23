import { getCurrentUser } from "@/modules/identity";
import { unreadCount } from "@/modules/notifications";
import { BottomNavItems } from "./bottom-nav-items";

/** The app's bottom navigation, on every page. One indexed count when signed in. */
export async function BottomNav() {
  const user = await getCurrentUser();
  const unread = user ? await unreadCount(user.id) : 0;
  return (
    <nav aria-label="Үндсэн цэс" data-nav-tabs="" className="fixed inset-x-0 bottom-0 z-40">
      <div className="mx-auto max-w-md rounded-t-[1.75rem] bg-tint px-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] pt-2.5 shadow-bar">
        <BottomNavItems signedIn={Boolean(user)} unread={unread} />
      </div>
    </nav>
  );
}
