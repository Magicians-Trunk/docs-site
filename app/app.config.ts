import { defineAppConfig } from '#imports';

/** A focused link's ring: the full primary colour, 2px off its edge, as the shared layer's controls. */
const RING = 'focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary';

export default defineAppConfig({
  ui: {
    /** A page's columns may narrow below their content, so a long line scrolls in its own box. */
    page: { slots: { left: 'min-w-0', center: 'min-w-0', right: 'min-w-0' } },
    /** Titles wrap rather than end in an ellipsis, so every one reads in full. */
    contentNavigation: {
      slots: {
        linkTitle: 'text-clip text-start',
        link: 'focus-visible:before:outline-2 focus-visible:before:outline-primary',
      },
    },
    contentToc: { slots: { link: RING, trigger: RING } },
    contentSurround: { slots: { link: RING } },
  },
});
