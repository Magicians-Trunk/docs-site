import { describe, expect, it } from 'vite-plus/test';
import { linkSays } from './link-says.ts';

describe('a link’s tooltip', () => {
  it('says that it opens the page, or the page at the heading it links', () => {
    expect(linkSays(undefined)).toBe('Opens the page it names');
    expect(linkSays(false)).toBe('Opens the page it names');
    expect(linkSays(true)).toBe('Opens the page at the heading it names');
  });
});
