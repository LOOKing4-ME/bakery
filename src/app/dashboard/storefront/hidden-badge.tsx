/** Stand-in for an image an admin hid: the file answers 404, so the owner sees why instead. */
export function HiddenBadge({ className = "" }: { className?: string }) {
  return (
    <span
      data-testid="hidden-badge"
      className={`flex items-center justify-center bg-red-50 p-1 text-center text-xs font-medium text-red-800 ${className}`}
    >
      Админ нуусан
    </span>
  );
}
