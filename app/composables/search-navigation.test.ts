import { describe, expect, it } from 'vite-plus/test';
import { searchNavigationOf } from './search-navigation.ts';

describe('searchNavigationOf', () => {
  it('lists a page that leads a group as its first child, and a heading’s group with its pages only', () => {
    expect(
      searchNavigationOf([
        {
          title: 'Ref',
          path: '/ref',
          children: [
            { title: 'First', path: '/ref/first' },
            {
              title: 'Classes',
              path: '/ref#classes',
              heading: true,
              children: [{ title: 'A', path: '/ref/classes/a' }],
            },
          ],
        },
      ]),
    ).toEqual([
      {
        title: 'Ref',
        path: '/ref',
        children: [
          { title: 'Ref', path: '/ref' },
          { title: 'First', path: '/ref/first' },
          {
            title: 'Classes',
            path: '/ref#classes',
            children: [{ title: 'A', path: '/ref/classes/a' }],
          },
        ],
      },
    ]);
  });
});
