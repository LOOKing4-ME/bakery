/** Stand-in for an image an admin hid: the file answers 404, so the owner sees why instead. */
export function HiddenBadge({ className = "" }: { className?: string }) {
  return (
    <span
      data-testid="hidden-badge"
      className={`flex items-center justify-center bg-danger-soft p-1 text-center text-xs font-bold text-danger ${className}`}
    >
      Админ нуусан
    </span>
  );
}
