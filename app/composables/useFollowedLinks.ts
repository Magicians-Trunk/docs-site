import { navigateTo } from '#imports';
import { leadsToServed } from '../../shared/docs.ts';

/**
 * What a click in the HTML of a page does. A link to a page of the site opens it in place, with no
 * new load of the site. Any other link opens as links do, and so does one to a path of `served`,
 * which the site serves and which is no page.
 */
export function useFollowedLinks(served: string[] | undefined) {
  return (event: MouseEvent) => {
    const link = event.composedPath().find((each) => each instanceof HTMLAnchorElement);
    const href = link?.getAttribute('href');
    if (
      !href?.startsWith('/') ||
      event.metaKey ||
      event.ctrlKey ||
      event.shiftKey ||
      event.altKey ||
      leadsToServed(served, href)
    ) {
      return;
    }
    event.preventDefault();
    void navigateTo(href);
  };
}
