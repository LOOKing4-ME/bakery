import Link from "next/link";
import { getCurrentUser } from "@/modules/identity";
import { unreadCount } from "@/modules/notifications";

/** The bell at the top of the home page (SPEC-design-v2.md): opens /notifications, shows how many are unread. */
export async function NotificationBell() {
  const user = await getCurrentUser();
  const unread = user ? await unreadCount(user.id) : 0;
  const href = user ? "/notifications" : `/login?next=${encodeURIComponent("/notifications")}`;
  return (
    <Link
      href={href}
      data-testid="nav-notifications"
      aria-label={unread > 0 ? `Мэдэгдэл, ${unread} уншаагүй` : "Мэдэгдэл"}
      className="press relative flex size-[52px] shrink-0 items-center justify-center rounded-full border border-line bg-field text-ink"
    >
      <svg
        viewBox="0 0 24 24"
        width="22"
        height="22"
        aria-hidden
        fill="none"
        stroke="currentColor"
        strokeWidth="2"
        strokeLinecap="round"
        strokeLinejoin="round"
      >
        <path d="M6 16.5V11a6 6 0 0 1 12 0v5.5l1.5 1.5h-15z" />
        <path d="M10 20.5a2 2 0 0 0 4 0" />
      </svg>
      {unread > 0 && (
        // The design shows a small dot; the number is in the link's name (and here for tests and screen readers).
        <span data-testid="unread-notifications" className="absolute right-3.5 top-[13px] size-2 rounded-full bg-brand">
          <span className="sr-only">{unread > 9 ? "9+" : unread}</span>
        </span>
      )}
    </Link>
  );
}
