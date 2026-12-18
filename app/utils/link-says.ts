/** What a link to a page of the site does, as its tooltip, which never repeats the page's title. */
const OPENS_PAGE = 'Opens the page it names';
/** What a link to a heading on a page of the site does, as its tooltip. */
const OPENS_HEADING = 'Opens the page at the heading it names';

/** The tooltip of a link to a page of the site, or to a heading on one. */
export function linkSays(toHeading: boolean | undefined) {
  return toHeading ? OPENS_HEADING : OPENS_PAGE;
}
