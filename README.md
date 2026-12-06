# Fediseer GUI (fork)

This is a hard fork of [Fediseer/FediseerGUI](https://github.com/Fediseer/FediseerGUI), maintained by
[unruffled](https://github.com/unruffled3118) (unruffled@duck.com). The original project was created by
[@rikudou@lemmings.world](https://lemmyverse.link/u/rikudou@lemmings.world). The fork starts at upstream
`v0.20.0` and does not take upstream changes after it. See [Fork status](#fork-status).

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

- Table action buttons sit in one row, right aligned, with the destructive action last.
- Destructive actions are outline buttons with colours that clear 4.5:1 contrast in both themes.
- The tooltip and modal close icons are keyboard reachable, and the close icon has an accessible name.
- Wide tables scroll inside their card instead of clipping.

Tooling and versions:

- Angular 19 with ng-bootstrap 18 and `@jsverse/transloco`.
- ESLint with angular-eslint 19 covers the TypeScript and the templates, and `yarn lint` runs it.
- Unit tests cover the cache primitives and the page-list transitions.

Other fixes:

- Pagination on the safelisted instances page survives a filter change.
- The Mastodon "Reject media" option sends `reject_media`.
- The Docker entrypoint reads `FEDISEER_DEFAULT_CENSURE_LIST_FILTER_INSTANCES` and no longer appends
  duplicate assignments on restart.
- Component subscriptions are torn down when the component is destroyed.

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
- a `v*` tag publishes the version tags, for example `:0.21.1`, `:0.21` and `:0`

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
| FEDISEER_APP_VERSION | The current version of the Fediseer GUI. | 0.21.1, from [environment.ts](src/environments/environment.ts) |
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
git tag -a v0.21.1 -m "0.21.1"
git push origin v0.21.1
```

The tag is what publishes the versioned container images. Write the notes with a GitHub Release from the
same tag.

The tags inherited from upstream (`v0.20.0` and below) stay local and are not pushed: they describe
upstream releases, and each one would queue a container build.

## Sessions and storage

Account names, language and filter preferences are stored in localStorage. API keys and the
Mastodon access token are stored in sessionStorage, so closing the browser session logs you out
and a new tab starts anonymous. The Lemmy password is kept in memory only for the current page.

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
