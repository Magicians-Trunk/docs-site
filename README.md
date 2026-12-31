# @magicians/docs-site

A Nuxt layer that makes a docs site from compiled Markdown. It reads the pages where a compile writes them, and never copies them. Each page shows in the reader frame of GrimSpec's Help, with the site's search, the site's pages in Pages, and the page's headings in On this page. Links to the pages before and after it end the page. grimspec.com and magicianstrunk.org use it.

The layer extends [@magicians/ui](https://github.com/Magicians-Trunk/ui), so the site has The Magicians Trunk's look.

## Install @magicians/docs-site

The layer installs [@magicians/ui](https://magicianstrunk.org/ui) with it. Two dependencies of @magicians/ui, esbuild and vue-demi, run a build script when they install. pnpm runs a dependency's build script only when your project allows it, and can stop the install otherwise.

First, allow the two builds. Add these lines to the `pnpm-workspace.yaml` in your project's root, and make the file if your project has none:

```
allowBuilds:
  esbuild: true
  vue-demi: true
```

Then install the package:

```
pnpm add @magicians/docs-site
```

Your site also needs `nuxt` and `vue`.

## Concepts

This page uses these terms:

* Book - a set of compiled pages. A book starts from its entry files, and takes in each page that they link in their own folder and below. Its pages come in the order of the compile.
* Entry file - a file that a book starts from, such as a `README.md` that holds a table of contents.
* Split book - a book whose files each become several pages, one for each heading at the shallowest level that a file uses more than once. A README that holds a whole guide is a split book.
* Origin - the site's own address. A link in a page to that address goes to the page on the site.

## Make a docs site

1. Install the package.
2. Make a Nuxt app whose `nuxt.config.ts` extends the layer, and names the site's books in `runtimeConfig.docs`:

```
import type { DocsConfig } from '@magicians/docs-site/shared/docs.ts';

const docs: DocsConfig = {
  origin: 'https://docs.example.com',
  books: {
    '': { root: '../docs', entries: ['README.md'], split: false },
  },
};

export default defineNuxtConfig({
  extends: ['@magicians/docs-site'],
  runtimeConfig: { docs },
});
```

3. Run `nuxt dev` to see the site. A page reloads when you save its file.
4. Run `nuxt generate` to make the site for a static host. It writes every page that the navigation links, and the one file that search loads. When a link on the site leads to no page or heading, it writes nothing, and names each such link and its page. When `books` is empty, or the site sets no `runtimeConfig.docs`, it writes nothing, and says which. It leaves out an entry file that is missing. When no page is at `/`, it stops, and says how to put one there, or names the missing entry files of the book at the top of the site. It doesn't stop there when the site sets `nitro.prerender.failOnError` to `false`.

A site imports each module of the layer by its path, such as [`DocsConfig`](https://magicianstrunk.org/docs-site/reference/api/shared/docs/interfaces/DocsConfig) from `@magicians/docs-site/shared/docs.ts`. The [reference](https://magicianstrunk.org/docs-site/reference/api) gives each module, from its TSDoc.

Each key of `books` is the path that the book's pages are under on the site. An empty key puts the book at the top of the site. Each book has these settings:

* `root` - the folder of the book's files. Its relative links resolve inside it.
* `entries` - the files that the book starts from, relative to `root`, in order.
* `split` - whether each file of the book becomes several pages, one for each heading. A list of file names, relative to `root`, splits only those files.
* `whole` - the split files that one more page holds whole. Each key is a file, relative to `root`. Its value is the `path` of that page under the book's own, and its `title`. The page is the last of the file's pages. `nuxt generate` stops when a file that `split` or `whole` names makes no such page.
* `package` - the folder of the package that the book documents, as the site installs it. Each page of the book then shows the version in the `package.json` there. A book without this setting shows no version, and neither does one whose folder has no `package.json`.
* `front` - the file whose page is at the book's own path, where that isn't a `README.md`.
* `leaveOut` - a folder of `root` that the paths of its pages leave out. With `docs`, the page of `docs/install.md` is at `install` under the book's path. `nuxt generate` stops when two pages are then at one path, and names both.

The site takes its name from the title of its first page. Set `title` beside `books` in `runtimeConfig.docs` to give it another.

A site can keep the pages that a reader opens in tabs, with `tabs: true` beside `books`. See Tabs, in How the pages show.

A site can draw its first page itself, with a page of its own for `/` and `ownFront: true` beside `books`. That page then has no On this page, and takes its room. Where the page stays drawn while another tab shows, `useKeptFocus` gives the focus to the page that it opens, and on the way back to the control that had it.

That first page can bring panels of its own. Give the site an `app.vue` that draws the layer's `DocsFrame`, with the panels in `front-panels` and what fills them in the `front-panel` slot. A visitor folds and moves them as in any window of @magicians/ui.

A site that ships an app can list the app's releases, with `releases` beside `books` in `runtimeConfig.docs`. It has these settings:

* `repository` - the GitHub repository whose GitHub Releases hold the app, as `owner/name`. An app with no public repository leaves it out, and the page then says that there is no published release.
* `page` - the path of the page of the site that the releases follow.
* `cask` - the Homebrew cask that installs the app, when there is one.

`nuxt generate` reads the releases from GitHub, so the site shows each new release once it is made again. It stops when GitHub does not list them, and when `page` is no page of the site.

A site can serve files that are no page of it, such as the static build of an app. Name them with `served` beside `books` in `runtimeConfig.docs`. Each key is the path of the files on the site, and its value is the folder that holds them:

```
served: { '/app/demo/': '/path/to/the/build' },
```

The path starts and ends with a slash. A relative folder resolves from the folder that the command runs in, as a book's `root` does. A link to it opens the folder's `index.html` as a full page load. The link keeps the slash, and can add a query or an anchor. The navigation and search leave the path out. `nuxt generate` stops when the folder has no `index.html`, and when a page of the site is at the path or under it. It also stops when the path has an empty, `.` or `..` part, and when the site's own files are there, such as at `/api/`. A link to any other path that is no page still stops it.

A site can show the reference of a package that The Magicians Trunk publishes, though the npm package holds none. The clone step runs with jiti, since Node runs no TypeScript from `node_modules`. So add `jiti` to the site's own `devDependencies` first. Then run the step in the site's folder before `nuxt generate`:

```
jiti ./node_modules/@magicians/docs-site/clones/main.ts scriv-tools
```

It takes the names of packages that the site installs. It clones each package into `clones/`, at the tag of the installed version, and writes its reference there. It stops when the tag is not at the commit that npm's provenance names for that version. It also stops when another workflow than `.github/workflows/release.yml` built it. With `--build <package>`, it also builds the clone of that package. Give the book the folder that `referenceFolder` names, from `@magicians/docs-site/clones/clones.ts`.

## How the pages show

* Paths - a page's path on the site is its path in the book, with no `.md`. It keeps the case of its file, so `GUIDE.md` is at `/GUIDE`. A `README.md` stands for its folder.
* Addresses - each page opens by its own address on a static host, with or without a slash at its end.
* Frame - each page shows in the reader frame that GrimSpec's Help shows its pages in (see: @magicians/ui, MagiciansReader). The title bar holds the site's name, which links to the first page, search, and the light or dark switch. On this page is a panel beside the page, and lists its headings.
* Version - the title bar shows the version of the package that the page documents, after the site's name. The package's name comes before the version, unless the site's first page documents the same package. A machine reads the version from the page's HTML, in `<meta name="docsearch:version">`.
* Search engines - each page names its full address, from `origin`, as its canonical address. `nuxt generate` writes `sitemap.xml`, which lists the address of each page. A page that holds a split file whole names the address of the file's first page, and the sitemap leaves it out.
* Search - search finds each page, and each heading on a page. It leaves out a page that holds a split file whole, since the file's other pages have its text. It loads what it looks through once, the first time the reader opens it, so no page carries it. When the load fails, search says so, and the next open tries again.
* Tabs - on a site that sets `tabs`, each open page has a tab, and the page's address brings its tab in front. The first page's tab is always the first, and never closes. A page that opens from the first page gets a tab beside it. From any other page, the next page takes the place of the page in front, as a document does in GrimSpec. A page that is open already only shows, where the reader left it. The tabs last for the browser session. Without JavaScript, each page shows with its own tab beside the first one's, and its links work.
* Pages - the site's pages show as GrimSpec's binder shows a project. Each section is folded until the reader opens it. The folds stay as the reader left them, from page to page and after a reload, for the browser session. A page opens the sections that hold it.
* Keys - Pages takes the tree's keys (see: @magicians/ui, useTreeKeys). Up and Down move the focus through the rows, and Return or Space opens the page. On a Mac, Option-Up and Option-Down go to the first and last row, and Home and End scroll Pages to its top and bottom and leave the focus where it is. On any other system, Home and End go to the first and last row. Right unfolds a section, or goes into one that is open already. Left folds a section, or goes up to the section that holds the row. A name's first letters, typed, go to its row. On a Mac, Option with Right or Left unfolds or folds a section and everything in it. On any other system, * unfolds every section beside the row.
* Titles - a page's title is its top heading. A page with none takes the title that its table of contents lists it by.
* Links - a link to another page of the site goes to that page. In `nuxt dev`, a link to a file that the site does not show stays as its text. `nuxt generate` stops on such a link.
* Headings - each heading links to itself, with the anchor that GitHub gives it.
* Code - each code block takes the colours of the language that it names. A block that names none takes the colours of the language that it reads as.
* Safety - each page holds only the HTML that GitHub allows. Markup in a page, such as `<Install>`, shows as its text.
* Releases - on a site that lists them, the page that `releases` names ends with them. First come the latest release's downloads, one button for each computer that it has a package for, and every file of the release. With a cask, the command that installs it comes next. Then comes what changed in each release, newest first, from its notes on GitHub, with a link to the release's own page. A pre-release offers its downloads only while there is no release. Their headings follow the page's own in On this page.
* Colours - the site is light or dark as the reader's system is, until the reader chooses.
* Icons - the icons ship with the pages, so the site fetches nothing from an icon service.

## Develop @magicians/docs-site

Run each check in the package folder. To lint the code, run this command:

```
vp run lint
```

To check the types, run this command:

```
vp run typecheck
```

To run the tests, run this command. The tests need 100% coverage.

```
vp run test
```

To build the layer in its test host, as a site builds it, run the command below. The host has one book of made-up pages, so the build renders them and checks their links.

```
vp run build
```

To find unused files, exports and dependencies, run this command:

```
vp run knip
```

To make the reference in the package, run `vp run docs:reference`. It writes the reference from the TSDoc of each module into `docs/reference/api`.

## License

Apache-2.0. See [LICENSE](https://github.com/Magicians-Trunk/docs-site/blob/main/LICENSE).
