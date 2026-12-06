/**
 * A path on this site: starts with one "/", is not protocol-relative ("//host", "/\host"), and has no control
 * characters or spaces that a browser or a header could read differently. Anything else must never be a redirect target.
 */
export function isInternalPath(href: string): boolean {
  if (!href.startsWith("/")) return false;
  if (href.startsWith("//") || href.startsWith("/\\")) return false;
  return !/[\u0000-\u001f\u007f\s\\]/.test(href);
}

/** The link to store or follow: the path itself, or the home page. */
export const safeHref = (href: string) => (isInternalPath(href) ? href : "/");
