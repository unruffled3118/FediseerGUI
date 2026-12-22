# Bug sweep list

Found while working on other changes. Not fixed yet; take these in the next sweep.

## `SynchronizeLemmyComponent.synchronizeFromLemmy` leaves the spinner on

`src/app/synchronization/pages/synchronize-lemmy/synchronize-lemmy.component.ts`

`loading = true` is set at the top, then a failed login (`getJwt()` returns null) or a
non-admin user returns early without resetting it. The path errors are toasted but the
page stays covered by the loader. The same shape was fixed in `synchronizeToLemmy` by
wrapping it in `try/finally`.

## `.error.error` reads throw away the real error in the synchronize page

`src/app/synchronization/pages/synchronize-lemmy/synchronize-lemmy.component.ts`
(`getJwt`, `isAdmin`, `getBlockedInstancesFromSource`, and the v3 branch of
`applyBlocklist`)

Each catch does `(e as HttpErrorResponse).error.error`. On a dead connection the body is
a `ProgressEvent`, and on a proxy error it can be a string, so the read gives
`undefined` and the toast says "There was an error: undefined". `FediseerApiService`
already handles that shape in its `sendRequest` catch (status 0 gets a readable
message); the Lemmy API client does not.

## Mastodon synchronize preview

`src/app/synchronization/pages/synchronize-mastodon/synchronize-mastodon.component.ts`

`loadDiffs` returns early when `getBlockedInstancesFromSource` returns null before it
reaches `loadingPreview = false`, so the preview spinner can stay up on that failure.
`synchronizeFromMastodon` also sets `loading = true` without a `finally`. Worth a pass
with the same lens as the Lemmy page.

## Upstream (not ours)

- `Fediseer/fediseer` `fediseer/apis/v1/solicitations.py` (`5f77027`): the new
  duplicate-solicitation cleanup initialises `existing_solicitation = None` and never
  assigns it, so the cleanup never runs. Report upstream if it still matters.
