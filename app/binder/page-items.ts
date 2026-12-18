/** The site's navigation as the rows of Pages, GrimSpec's binder tree. */
import type { NavItem } from '../../shared/docs.ts';

/**
 * A link of the navigation as a row of the tree: its path is its id, as no two share one. A row a
 * heading leads links to that heading.
 */
export type PageItem = Pick<NavItem, 'title' | 'path' | 'heading'> & {
  id: string;
  children: PageItem[];
};

/** The navigation's links as the tree's items. */
export function pageItemsOf(items: NavItem[]): PageItem[] {
  return items.map(({ title, path, heading, children = [] }) => ({
    id: path,
    title,
    path,
    heading,
    children: pageItemsOf(children),
  }));
}

/** The items that hold the item `id`, the top one first, or nothing when the tree has no such item. */
export function holdersOf(items: PageItem[], id: string): PageItem[] | undefined {
  for (const item of items) {
    if (item.id === id) {
      return [];
    }
    const below = holdersOf(item.children, id);
    if (below) {
      return [item, ...below];
    }
  }
  return undefined;
}

/** The item `id`, wherever it is in the tree, or nothing when the tree has no such item. */
export function itemAt(items: PageItem[], id: string): PageItem | undefined {
  for (const item of items) {
    const found = item.id === id ? item : itemAt(item.children, id);
    if (found) {
      return found;
    }
  }
  return undefined;
}
