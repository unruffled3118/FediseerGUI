# Bug sweep

Running list of bugs found during other work. Fixed in the sweep commits unless listed under
Still open.

## Fixed

- `SynchronizeLemmyComponent.synchronizeFromLemmy` left the loader up on a failed login or
  non-admin check; wrapped in `try/finally`.
- The Lemmy sync page read `.error.error` from every failure, which is undefined on a dropped
  connection or plain-text error body; now uses an `errorMessage` helper.
- `SynchronizeLemmyComponent` and the censured and hesitated pages leaked their form
  `valueChanges` subscriptions past component destruction.
- `ActionLogComponent` kept the loader on when the log came back empty on page 1.
- `CensuredInstancesComponent`, `HesitatedInstancesComponent` and `SuspiciousInstancesComponent`
  left the loader on when cancelling a censure or hesitation failed.
- `SafelistedInstancesComponent` left the filter card behind a loader after a failed fetch.
- `ListSolicitationsComponent` template dereferenced a missing instance detail with `!`, used a
  colspan one short in both table states and showed the "ask for a guarantee" copy when the
  instance detail request failed. `CreateSolicitationComponent` had the same null assertion in
  its submit button.
- `InstanceMoveToListComponent` left its cell loader up when the list lookup failed.
- `InstanceDetailComponent` kept the previous instance's hesitations when the route parameter
  changed, and ignored a failed `removeRebuttal`.
- `ListRebuttalsComponent` removed the row even when `removeRebuttal` failed.
- `AppComponent` kept `synchronizable` and the sync sidebar entry after logging out to the
  anonymous instance, and left warning notifications on screen after navigation.
- `FilterFormComponent` cached a failed fetch as null, then threw when spreading that null on
  the next call, leaving the preview loader up.
- `FediseerApiService` multi-page helpers returned and cached a partial list when a later page
  failed; they now return the failure.
- `CensuredInstancesComponent` and `HesitatedInstancesComponent` did not reset to page 1 when
  a filter was submitted, and both carried a dead `redirect` argument.
- `CensuredInstancesComponent` and `HesitatedInstancesComponent` `getSourceInstances` returned
  `[]` after an endorsed or guaranteed lookup failure, which made the caller fetch
  `censures_given/` with no domains. Both now abort the load on the first failure with one toast.
- `EditOwnInstanceComponent` left the loader on if the tag suggestions fetch failed, and its
  fire-and-forget tag refresh had no error handler.
- `SynchronizeMastodonComponent` left the preview or page loader up on early returns, did not
  tie its form subscription to component destruction, and reported any failed blocklist change
  as one generic failure; it now waits for all changes and reports applied and failed counts.
- `GlossaryComponent` did not scroll when only the fragment changed on an open page.
- Instance detail showed the hesitations visibility in the censures visibility row.
- Editing a censure or hesitation sent the PATCH to the user's own instance instead of the
  censured or hesitated domain and showed that wrong domain in the disabled field.

## Confirmed intended

- `FilterFormComponent` applies `filterByReasons` only to the custom and endorsed instance
  lists. The form copy states the setting is ignored for instances the user's own instance
  censured.

## Still open

- None from this sweep. The one upstream issue below is not ours to fix.

## Upstream (not ours)

- `Fediseer/fediseer` `fediseer/apis/v1/solicitations.py` (`5f77027`): the delete added for
  existing solicitations is unreachable, because both lookups above raise when a matching
  request exists. A later request for a different guarantor or open-ended after the daily limit
  leaves the earlier row behind. Fixed in upstream PR
  [`Fediseer/fediseer#86`](https://github.com/Fediseer/fediseer/pull/86) (undecided).
