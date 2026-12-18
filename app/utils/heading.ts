/**
 * Brings the heading a link's `#` names into view, in whatever box scrolls it. The page scrolls in
 * the reader's page, not in the window, so the window's own scroll would do nothing.
 */
export function showHeading(hash: string): void {
  document.getElementById(decodeURIComponent(hash.slice(1)))?.scrollIntoView();
}
