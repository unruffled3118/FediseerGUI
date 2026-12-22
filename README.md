# Fediseer GUI (fork)

This is a hard fork of [Fediseer/FediseerGUI](https://github.com/Fediseer/FediseerGUI), maintained by
[unruffled](https://github.com/unruffled3118) (unruffled@duck.com). The original project was created by
[@rikudou@lemmings.world](https://lemmyverse.link/u/rikudou@lemmings.world). The fork starts at upstream
`v0.20.0` and does not take upstream changes after it. See [Fork status](#fork-status).

## Screenshots

Taken from a development build at 1440x900, browsing anonymously as `lemmy.dbzer0.com`.
The signed-in pages are not shown because they need an account.

| Home, light | Home, dark |
| --- | --- |
| ![The home page in light mode](docs/screenshots/home-light.png) | ![The home page in dark mode](docs/screenshots/home-dark.png) |

| Safelisted instances, light | Safelisted instances, dark |
| --- | --- |
| ![The safelisted instances table in light mode](docs/screenshots/instances-light.png) | ![The safelisted instances table in dark mode](docs/screenshots/instances-dark.png) |

| Instance detail | Action log |
| --- | --- |
| ![The instance detail page](docs/screenshots/instance-detail-light.png) | ![The action log](docs/screenshots/action-log-light.png) |

| FAQ | Badges |
| --- | --- |
| ![The FAQ page](docs/screenshots/faq-light.png) | ![The badges page](docs/screenshots/badges-light.png) |

## Fork changes

Everything since upstream `v0.20.0`, grouped by area.

Security and storage:

- API keys and the Mastodon access token moved out of localStorage into sessionStorage. See
  [Sessions and storage](#sessions-and-storage).
- Censure and hesitation cache entries are removed when they are invalidated.

Request count and caching:

- The safelist is fetched once and kept in localStorage for an hour, rather than by every page that shows a
  domain dropdown.
- The censure and hesitation list pages fetch one page and carry a pager, instead of paging through
  everything to render a single screen.
- The action log filter renders immediately instead of waiting for two suggestion lists.
- Reason suggestions sample a bounded set of censures instead of paging through every record.
- Pages that only need instance names ask the api for `domains=true` instead of downloading full records.
- The synchronize preview builds its three views in one round of requests instead of three.
- The sidebar search uses `whitelist?domains=true` instead of downloading `/all_instances`.

Interface:

- The shell is AdminLTE 4.10.4 with Bootstrap 5.3, which is what ng-bootstrap 18 was written for.
  AdminLTE 3.2.0 and Bootstrap 4 are gone, and the built stylesheet drops from 1310 kB to 370 kB.
- A light and dark toggle sits in the header. It follows the operating system until the reader picks a
  side, and a short script in index.html paints the stored choice before Angular boots, so the first
  frame is never the wrong colour.
- Bootstrap Icons 1.13.2 replaces Font Awesome 5.15.4. The vendored fonts drop from 2.9 MB to 314 kB,
  and Bootstrap Icons needs only the woff and woff2 files.
- Table action buttons sit in one row, right aligned, with the destructive action last.
- Destructive actions are outline buttons with colours that clear 4.5:1 contrast in both themes.
- The tooltip and modal close icons are keyboard reachable, and the close icon has an accessible name.
- Wide tables scroll inside their card instead of clipping.
- Every table keeps its rows inside `<thead>` and `<tbody>`. Bootstrap's cell rule is written as
  `table > rowgroup > row > cell`, and Angular appends rows to the table element without a row group,
  so a table without one loses its cell padding and paints its row rule in fragments.
- The loader sits in the content flow and names what it is fetching ("Loading lemmy.world...") instead
  of floating over the page title as a bare spinner.

Reliability:

- Requests give up after 30 seconds, so a hung connection cannot leave a page loading forever.
- A dead connection gets a message a reader can act on. The error body there is a ProgressEvent rather
  than the api's `{message: ...}`, which used to surface as "The request failed with status 0".
- One outage fails every request on a page, so identical error toasts collapse into one.
- The instance detail page no longer throws when one of its eight requests fails, which used to skip
  the line that stops the loader.

Api and data:

- PyLova instances are treated as Lemmy everywhere the code keyed off the literal string `lemmy`:
  the synchronize menu item, the censure and hesitation hints, the api key reset instructions and the
  instance logo.
- Platform handling follows what each server actually implements. Lemmy gets the synchronize page:
  it uses `/api/v3` on 0.19 and `/api/v4` on 1.0, where the blocked list is paginated and each changed
  domain is blocked or unblocked with its own call. PyLova and PieFed keep the site icon, the
  profile link path and the logo, but no longer offer synchronization, because their `/api/v3`
  compatibility routes are read-only.
- The suspicious instances page left the sidebar. Fediverse Observer was shut down, the endpoint now
  answers with an empty list and a Deprecation header, and a direct link to the old page explains that.
- The action log fetches one page of 20 reports instead of two pages of 10. Same rows, one request.

Pages:

- An FAQ page reads `/faq`, which keys answers by ISO 639-3 code, so English, German and Greek get
  their own text and the other languages ask for English. The markdown subset is rendered by a small
  local helper rather than a new dependency, and text is escaped before any markup is added.
- A badges page hands out markdown for the guarantee and endorsement badges with a copy button. The
  guarantee badge has one form, because only the endorsement badge implements the icon only style.

Tooling and versions:

- Angular 19 with ng-bootstrap 18 and `@jsverse/transloco`.
- ESLint with angular-eslint 19 covers the TypeScript and the templates, and `yarn lint` runs it.
- Unit tests cover the cache primitives, the page-list transitions, the response helper and the api
  service.
- The vendor stylesheets are listed in `angular.json` instead of being pulled in by Sass `@import`,
  because `@import` is deprecated and goes away in Dart Sass 3.
- Client hydration is enabled in production builds only. `ng serve` answers with a client rendered
  page, so hydration has nothing to attach to there and logs NG0505 on every load.

Other fixes:

- Editing a censure or hesitation targets the domain you censured or hesitated on, not your
  own instance.
- A multi-page safelist, censure or hesitation fetch that fails on a later page reports the
  failure instead of returning and caching a partial list.
- A failed endorsed or guaranteed instance lookup aborts the censured and hesitated lists
  instead of querying with an empty list, and Mastodon sync reports how many blocklist changes
  applied before a failure.
- The synchronize preview survives a failed fetch and can be retried.
- Pending spinners clear after failed cancellations, an empty action log page, a failed move
  between lists and a failed tag suggestion fetch.
- The instance detail page reads the censures visibility from the right field, and the
  solicitations table no longer reads through a missing instance record.
- Pagination on the safelisted instances page survives a filter change.
- The Mastodon "Reject media" option sends `reject_media`.
- The Docker entrypoint reads `FEDISEER_DEFAULT_CENSURE_LIST_FILTER_INSTANCES` and no longer appends
  duplicate assignments on restart.
- Component subscriptions are torn down when the component is destroyed.
- The Glossary link and the four other links on the home card work. Those translation values pass
  `{route: [...]}` objects, and ngx-transloco-markup renders them only through a link renderer, so this
  fork ships a small local one that sets a real href and keeps ordinary clicks inside the router.
- Dark mode stops painting buttons sky blue. Body links stay at 7.65:1 and button text returns to
  white at 4.50:1, and the rule now skips buttons, nav links, dropdown items and pagination.
- Table links no longer carry a leading or trailing space inside the anchor. Angular turns the newline
  in a template into one space, which showed up in the cell and inside the underline on hover.

## Requirements

Node `^18.19.1`, `^20.11.1` or `>=22.0.0`, which is what Angular 19 supports, and yarn for the lockfile.

## Running

- clone this fork:
  - `git clone https://github.com/unruffled3118/FediseerGUI.git`
- edit [environment.ts](src/environments/environment.ts) to your liking
  - change the maintainer to your own handle if you deploy your own copy
- `yarn install`
  - to install dependencies
- `yarn build`
  - to build the app
- `yarn lint`
  - to check the code and the templates against the lint rules
- `yarn test`
  - to run the unit tests (Karma opens Chrome; use `yarn test --watch=false --browsers=ChromeHeadless`
    for a single headless run)
- copy contents of `dist/FediseerGUI/browser` to your favorite webserver
- configure your webserver to route all pages to `index.html`

> You can build the app using a single docker command:
> `docker run --rm -v $(pwd):/app -w /app -u $(id -u):$(id -g) node:20 bash -c 'yarn install && yarn build'`

## Running with server side rendering

- edit [environment.ts](src/environments/environment.ts) to your liking
  - change the maintainer to your own handle if you deploy your own copy
- `yarn install`
  - to install dependencies
- `yarn build:ssr`
  - to build the app, both client and server
- copy contents of `dist/FediseerGUI` to your server
- `node dist/FediseerGUI/server/main.js`
  - runs the node express server (replace with real path to your dir)
- configure your reverse proxy to route to localhost:4000

## Running using Docker

This fork publishes its own image as
[`ghcr.io/unruffled3118/fediseer-gui`](https://github.com/unruffled3118/FediseerGUI/pkgs/container/fediseer-gui).
The workflow in `.github/workflows/docker.yaml` publishes `ghcr.io/<repository owner>/fediseer-gui`:

- a push to `master` publishes `:dev`
- a `v*` tag publishes the version tags, for example `:0.22.4`, `:0.22` and `:0`, and moves `:latest`

Upstream publishes its own image as [`ghcr.io/fediseer/fediseer-gui`](https://ghcr.io/fediseer/fediseer-gui),
which does not contain this fork's changes. See [Releasing](#releasing) for how the tags are produced.

Configuration is done using environment variables.

| Environment variable | Description | Default value |
| --- | --- | --- |
| FEDISEER_API_URL | The URL of the Fediseer api. | https://fediseer.com/api |
| FEDISEER_API_VERSION | The api version of the Fediseer api. | v1 |
| FEDISEER_APP_NAME | The internal app name used. | FediseerGUI |
| FEDISEER_APP_MAINTAINER | A maintainer identifier used in the footer and the Client-Agent header. Required when running the Docker image. | unruffled@duck.com |
| FEDISEER_MAINTAINER_URL | The link used for the maintainer name in the footer. | https://github.com/unruffled3118 |
| FEDISEER_DEFAULT_CENSURE_LIST_FILTER_INSTANCES | The default instances to use in the censure list filters. List them as comma separated values, for example `lemmings.world,lemmy.dbzer0.com`. The special value `__all__` means all guaranteed instances. | `__all__` |
| FEDISEER_SOURCE_CODE_LINK | The URL to the source code repository. | https://github.com/unruffled3118/FediseerGUI |
| FEDISEER_APP_VERSION | The current version of the Fediseer GUI. | 0.22.4, from [environment.ts](src/environments/environment.ts) |
| FEDISEER_ENABLE_SSR | Set to any value to enable server-side rendering. | `none` |
| FEDISEER_DONATE_LINK | The link to the donation page, can be anything. | https://liberapay.com/Fediseer/ |

The app is running on port 80 inside the container.

```sh
docker run -d --name fediseer-gui -p 8080:80 \
  -e FEDISEER_APP_MAINTAINER=you@example.com \
  ghcr.io/unruffled3118/fediseer-gui:dev
```

`FEDISEER_APP_MAINTAINER` has no default on purpose. The entrypoint refuses to start without it, so a
deployment cannot end up advertising the wrong maintainer.

## Releasing

The version lives in four places and they move together in one commit:

- `package.json`, the `version` field
- `src/environments/environment.ts`, the `appVersion` fallback
- `src/environments/environment.development.ts`, which reports the same number with a `-dev` suffix so a
  development build cannot be mistaken for a release
- this file, in the defaults table above and the tag commands below

Tag the release commit and push that tag on its own:

```sh
git tag -a v0.22.4 -m "0.22.4"
git push origin v0.22.4
```

The tag is what publishes the versioned container images. Write the notes with a GitHub Release from the
same tag.

The tags inherited from upstream (`v0.20.0` and below) stay local and are not pushed: they describe
upstream releases, and each one would queue a container build.

## Sessions and storage

Account names, language and filter preferences are stored in localStorage. API keys and the
Mastodon access token are stored in sessionStorage, so closing the browser session logs you out
and a new tab starts anonymous. The Lemmy password is kept in memory only for the current page.

The login form has a "keep me signed in on this browser" checkbox for readers who would rather not
paste the key again. Ticking it writes the key to localStorage as well, under
`account_keys_persistent` and `instance_persistent`, so a new tab or a restart starts signed in.
Unticking it on a later login deletes both. The default is unticked, because a key in localStorage is
readable by any script on the origin, while a key in sessionStorage disappears with the tab.

If you used a version before this fork, the old localStorage `instance` entry and account keys are
migrated into sessionStorage and removed from localStorage on first load.

## Fork status

This is a hard fork. It starts from `Fediseer/FediseerGUI` at tag `v0.20.0` and does not merge upstream
changes, so the `upstream` remote has been removed. Fixes made upstream after that tag are not included
here.

The upstream history stays in the log below `v0.20.0`, because the licence requires keeping the original
copyright notice. Everything from `v0.20.0` upwards is this fork's own work, listed in
[Fork changes](#fork-changes).

Re-adding upstream is possible but deliberate rather than routine:

```sh
git remote add upstream https://github.com/Fediseer/FediseerGUI.git
git fetch upstream
```

`serverless.yml` is gone. It described upstream's AWS deployment, depended on a custom resource Lambda in
their AWS account, and declared no functions, so it could not deploy anything outside that account. It
is still readable in the history below `v0.20.0` (`git show v0.20.0:serverless.yml`) if you ever want the
CloudFront stack back.

## Attribution and license

Fediseer GUI was created by Dominik Chrástecký ([@rikudou@lemmings.world](https://lemmyverse.link/u/rikudou@lemmings.world))
and is released under the MIT license. This fork is maintained by
[unruffled](https://github.com/unruffled3118) (unruffled@duck.com) and keeps the original
copyright notice. See [LICENSE](LICENSE) and [NOTICE.md](NOTICE.md).
