# Bug sweep

Running list of bugs found during other work. Fixed in the sweep commit unless listed under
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
- `ListSolicitationsComponent` template dereferenced a missing instance detail with `!` and
  used a colspan one short in both table states.
- `InstanceMoveToListComponent` left its cell loader up when the list lookup failed.
- `InstanceDetailComponent` kept the previous instance's hesitations when the route parameter
  changed, and ignored a failed `removeRebuttal`.
- `ListRebuttalsComponent` removed the row even when `removeRebuttal` failed.
- `AppComponent` kept `synchronizable` and the sync sidebar entry after logging out to the
  anonymous instance.
- `FilterFormComponent` cached a failed fetch as null, then threw when spreading that null on
  the next call, leaving the preview loader up.
- `FediseerApiService` multi-page helpers returned and cached a partial list when a later page
  failed; they now return the failure.
- `CensuredInstancesComponent` and `HesitatedInstancesComponent` did not reset to page 1 when
  a filter was submitted.
- `EditOwnInstanceComponent` left the loader on if the tag suggestions fetch failed.
- `SynchronizeMastodonComponent` left the preview or page loader up on early returns, and its
  form subscription was not tied to component destruction.
- Instance detail showed the hesitations visibility in the censures visibility row.
- Editing a censure or hesitation sent the PATCH to the user's own instance instead of the
  censured or hesitated domain and showed that wrong domain in the disabled field.

## Still open

- `CensuredInstancesComponent` and `HesitatedInstancesComponent` `getSourceInstances` returns
  `[]` after an endorsed-instance lookup failure, so `loadInstances` then requests
  `censures_given/` with no domains. A failed guaranteed lookup in the `Promise.all` also
  returns a partial list. Both should abort the load once, with one toast.
- `SynchronizeMastodonComponent.synchronize` collapses any task failure into a single
  "Failed to update the blocklist." toast and does not report how many domains changed.
- `ListSolicitationsComponent` shows the "you can ask for a guarantee here" text when the
  instance info request fails, because a missing detail looks the same as "not guaranteed".
- `FilterFormComponent` applies `filterByReasons` only to the custom and endorsed instance
  lists, not the own-instances list. Confirm whether that is the intended scope.
- `GlossaryComponent` scrolls to a fragment only in `ngAfterViewInit`; fragment-only navigation
  while the page is already open does not scroll.
- `CensuredInstancesComponent.loadInstances` and `HesitatedInstancesComponent.loadInstances`
  carry a `redirect` parameter that is never passed as true.
- `AppComponent` clears error and success notifications on navigation but leaves warning
  notifications on screen.

## Upstream (not ours)

- `Fediseer/fediseer` `fediseer/apis/v1/solicitations.py` (`5f77027`): the duplicate-solicitation
  cleanup initialises `existing_solicitation = None` and never assigns it, so the cleanup never
  runs. Report upstream if it still matters.
