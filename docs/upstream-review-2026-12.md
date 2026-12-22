# Upstream API review, 2026-12-21

Checked the fork against the current heads of the four upstreams:

- Fediseer `Fediseer/fediseer` main, version 0.25.1, HEAD `aa10f10` (2026-11-13)
- Lemmy `LemmyNet/lemmy` main `1.0.0-beta.3` (2026-10-28) and tag `0.19.22` (2026-12-08)
- PyLova `quokkau/PyLova` main `eb7ca4c0` (2026-12-20), version 0.6.5
- PieFed `rimu/pyfedi` main `5c798c99` (2026-12-21)

## Summary

The Fediseer side of the app is compatible. Every endpoint the GUI calls still
exists, with two behaviour changes in solicitations and reports noted below.

The Lemmy side breaks at the next major version. The synchronize page depends on
`GET /api/v3/federated_instances` and `PUT /api/v3/site`, and Lemmy 1.0 removes
both from `/api/v3` and drops `blocked_instances` from `EditSite`. Lemmy 0.19.22,
the current stable, is unaffected.

PyLova is not Lemmy-API compatible for writes. It exposes two read-only v3
endpoints and nothing else, so the synchronize page cannot work against it as
written, and its nodeinfo does not even report `pylova`.

## Fediseer (0.25.1)

Diffs since the fork point (June 2025):

- `784f332` (2026-09-13): `reports` accepts a `limit` argument, 10 to 100,
  default 10. The action log already sends `limit=20`, so it is inside the range.
- `e7da450`, `da8ea6a`, `5f77027`, `794d5fb` (2025-08-25): solicitations. The
  `new` argument became `old`; with the default `old=false` the list only returns
  instances whose oldest solicitation is under four weeks old (see
  `get_all_solicitations` in `database/functions.py`). Responses gain a `created`
  field. The GUI calls `GET solicitations` with no argument and does not render
  `created`, so stale solicitations silently disappear and the new field is
  unused. Add `old=true` and show `created` if the page is meant to mirror the
  full list.
- `97abb21` (2026-10-13): `ensure_instance_registered` now rejects domains that
  fail `^(?:[a-zA-Z0-9*](?:[a-zA-Z0-9-]{0,61}[a-zA-Z0-9])?\.)+[a-zA-Z]{2,}$` or
  exceed 253 characters. `src/app/shared/helper/domain.ts` also accepts IPv4
  literals and digit-only TLDs, which Fediseer now refuses with `400 Invalid
  domain`.
- `19a96d0`, `07ebbc1` (2026-10-13): `GET /instances` is deprecated (sends a
  `Deprecation: true` header) and returns an empty list. The GUI already removed
  the sidebar entry and explains the page.
- `aa10f10` (2026-11-13): `pylova` added to the software maps for admin discovery,
  site info and ActivityPub PMs. No response shape change.
- Other commits are dependency, database, badge library and deployment changes
  with no API effect.

## Lemmy 1.0.0-beta.3

The new native API is `/api/v4`. `/api/v3` is a compatibility shim in
`crates/api/routes_v3/src/lib.rs`.

What the GUI uses against `/api/v3` and its status on 1.0:

| Call | 0.19.22 | 1.0.0-beta.3 |
| --- | --- | --- |
| `GET /api/v3/site` (logo, admin check via `my_user`) | present | present, shim rebuilds `my_user` and `admins` |
| `POST /api/v3/user/login` | present | present, request and response shapes unchanged |
| `GET /api/v3/federated_instances` | present | removed, 404 |
| `PUT /api/v3/site` with `blocked_instances` | present | removed, no PUT handler on `/site`, and `EditSite` has no `blocked_instances` field |

The v4 replacements:

- Blocked list: `GET /api/v4/federated_instances?kind=blocked`, paginated
  `PagedResponse` (`items`, `next_page`, `prev_page`), each item has
  `instance.domain`. Cursor pagination, default limit from `limit_fetch`.
- Blocking and unblocking: `POST /api/v4/admin/instance/block` with
  `{instance, block, reason}` (`expires_at` optional). One domain per request.
  The handler fails if an allowlist is configured
  (`CannotCombineFederationBlocklistAndAllowlist`).
- Login response on v4 has `jwt` as an optional field; the v3 conversion maps it
  back to the plain `jwt` string the client already reads.

Effect on the app: `getBlockedInstances` fails first (page load shows "Failed
getting the original blocked instance list"), and `updateBlocklist` has no v3
target. Supporting 1.0 means a v4 code path with diff-based block and unblock
calls, one request per changed domain, and reading the paginated blocked list.
The logo path and login keep working through the shim.

## PyLova and PieFed

PyLova 0.6.5 is a PieFed soft fork. Both expose the same two Lemmy-compatible
read routes in `app/activitypub/routes.py`:

- `GET /api/v3/site` (cached 600s, no `my_user`, `admins` built from site admins
  and staff)
- `GET /api/v3/federated_instances` (blocked list from `BannedInstances`)

There is no `/api/v3/user/login`, no `PUT /api/v3/site`, and no other v3 route.
The app's "Lemmy family" branch therefore gets the sync menu, then fails at
login with a 404, and `isCurrentUserAdmin` would always answer false because the
cached v3 site response never includes `my_user`.

PyLova's real API is the alpha API under `/api/alpha` (`ENABLE_ALPHA_API=true`
required; off by default in `config.py`):

- `POST /api/alpha/user/login` takes `username` and `password` only, no TOTP
  field, and returns `jwt`.
- `GET /api/alpha/site` accepts the bearer token and returns `my_user`.
- `GET /api/alpha/federated_instances` returns the instance lists.
- `PUT /api/alpha/site` is a stub answering `400 not_yet_implemented`.
- `POST /api/alpha/domain/block` is a per-user `DomainBlock`, not the admin
  `BannedInstances` list.
- Admin instance blocks are edited only through the Flask admin form.

So blocklist synchronization against PyLova is not possible today on any API.
Nodeinfo on both PyLova and PieFed reports `"name": "piefed"` (PyLova adds its
repository link in 2.1), so Fediseer records PyLova instances as `piefed` and the
`software === 'pylova'` branch in the GUI is only reached for instances that
report otherwise.

## Recommendation

Stop treating software values as one shared path and give each platform its own
client behind a capability set:

- `lemmy` (0.19.x): current v3 calls.
- `lemmy` (1.0+): detect via `GET /api/v3/site` version or simply probe, then use
  the v4 blocked list and per-domain block endpoints.
- `pylova` and `piefed`: read-only today. Keep the logo and identity text, drop
  or hide the synchronize entry until a write API exists. If PyLova sync is
  wanted first, the alpha login and site read are usable, but the blocklist
  write has to come from PyLova upstream.

Shelf items on the Fediseer side: render solicitation `created`, decide whether
the solicitations page should pass `old=true`, and tighten `domain.ts` if IPv4
targets are not meant to be allowed.
