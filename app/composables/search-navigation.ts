import type { NavItem } from '../../shared/docs.ts';

/** A link as search reads it: a group lists the page that leads it as its own first child. */
function searchItemOf({ title, path, heading, children }: NavItem): NavItem {
  if (!children) {
    return { title, path };
  }
  const own = heading ? [] : [{ title, path }];
  return { title, path, children: [...own, ...searchNavigationOf(children)] };
}

/**
 * The navigation as Nuxt UI's search reads it, where a group lists the page that leads it as its own
 * first child. Search finds an item's pages only among its children, so without that a page that
 * leads a group, such as the home page, would never show in what search finds. A heading's group is
 * no page, so it lists only its pages.
 */
export function searchNavigationOf(items: NavItem[]): NavItem[] {
  return items.map(searchItemOf);
}
