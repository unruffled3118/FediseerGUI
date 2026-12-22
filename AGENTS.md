# FediseerGUI workspace rules

## Identity: unruffled3118

- GitHub account for this repo is `unruffled3118`. Switch with
  `gh auth switch --user unruffled3118` and confirm `gh api user --jq .login`
  answers `unruffled3118`.
- This checkout carries its own git identity: `user.name=unruffled`,
  `user.email=unruffled3118@users.noreply.github.com`. Confirm with
  `git var GIT_AUTHOR_IDENT`, which prints the identity a commit would use.
- `origin` is the SSH alias `github-unruffled3118:unruffled3118/FediseerGUI.git`,
  keyed by `~/.ssh/id_ed25519_unruffled3118`.

## Toolchain and checks

- Node runs through nvm and `yarn` lives in `~/.nvm/versions/node/v24.20.0/bin`,
  which is not on the default non-interactive PATH:
  `export PATH="$HOME/.nvm/versions/node/v24.20.0/bin:$PATH"`.
- Karma needs an explicit Chrome binary: `CHROME_BIN=/usr/sbin/chromium`.
- Before claiming done, run:
  - `yarn lint`
  - `CHROME_BIN=/usr/sbin/chromium yarn test --watch=false --browsers=ChromeHeadless`
  - `yarn build` when templates, styles or the bundler config changed.

## What this repo is

- Hard fork of `Fediseer/FediseerGUI` starting at upstream `v0.20.0`. It does not
  merge upstream and has no `upstream` remote. `README.md` (`Fork changes`,
  `Releasing`, `Sessions and storage`) is the reference; update it when behaviour
  changes.
- Angular 19, ng-bootstrap 18, AdminLTE 4 with Bootstrap 5.3, transloco. A lot of
  component text is still English literals; shared phrases go through transloco.
- Backend is the Fediseer `/api/v1` only. Instance software comes from Fediseer's
  `software` field, which Fediseer fills from nodeinfo.

## Platform APIs are not interchangeable

The `hasCompatSiteApi` check covers `lemmy`, `pylova` and `piefed` for the read-only
`/api/v3/site` call the logo uses; `canSynchronizeBlocklist` is `lemmy` only. Before
sharing a write path, check what the platform actually serves:

- Lemmy 0.19.x has the whole `/api/v3` API the synchronize page uses: `GET` and
  `PUT /api/v3/site`, `GET /api/v3/federated_instances`, `POST /api/v3/user/login`.
- Lemmy 1.0 keeps a partial `/api/v3` shim: `GET /api/v3/site` and
  `POST /api/v3/user/login` survive, `federated_instances` and `PUT /api/v3/site`
  do not. Writes moved to `/api/v4` (`POST /api/v4/admin/instance/block` per
  domain, paginated `GET /api/v4/federated_instances?kind=blocked`).
- PyLova and PieFed expose only read-only `/api/v3/site` and
  `/api/v3/federated_instances`. There is no v3 login or site edit; PyLova's own
  API is `/api/alpha`, and its admin blocklist is a web form with no API. PyLova
  nodeinfo currently reports software `piefed`, not `pylova`.

## Commits and releases

- Commit subjects: `Feat: ...`, `Fix: ...`, `Chore: ...`, `Docs: ...`.
- The version lives in four places and moves in one commit: `package.json`,
  `src/environments/environment.ts`, `src/environments/environment.development.ts`
  and the defaults table in `README.md`.
- Releases are tag driven: `git tag -a vX.Y.Z -m "X.Y.Z"` then
  `git push origin vX.Y.Z`. Push to `master`, push a tag or publish an image only
  when Morgan asks.
