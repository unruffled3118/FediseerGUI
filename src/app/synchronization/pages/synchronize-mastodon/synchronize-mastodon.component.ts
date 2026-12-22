import {Component, OnInit, DestroyRef, inject} from '@angular/core';
import {takeUntilDestroyed} from '@angular/core/rxjs-interop';
import {DatabaseService} from "../../../services/database.service";
import {TitleService} from "../../../services/title.service";
import {FormControl, FormGroup, Validators} from "@angular/forms";
import {MastodonSynchronizationSettings} from "../../../types/mastodon-synchronization-settings";
import {AuthenticationManagerService} from "../../../services/authentication-manager.service";
import {getMastodonRedirectUri, mastodonScopes, mastodonOauthClientIdKey, mastodonOauthClientSecretKey, mastodonOauthStateKey, mastodonOauthVerifierKey} from "../mastodon-oauth-callback/mastodon-oauth-callback.component";
import {isValidDomain} from "../../../shared/helper/domain";
import {randomUrlSafeString, sha256Base64Url} from "../../../shared/helper/pkce";
import {MastodonApiService} from "../../../services/mastodon-api.service";
import {toPromise} from "../../../types/resolvable";
import {MastodonBlocklistItem, MastodonBlocklistSeverity} from "../../../response/mastodon-blocklist.response";
import {MessageService} from "../../../services/message.service";
import {
  FilterFormResult,
  GetSettingsCallback,
  SaveSettingsCallback
} from "../../components/filter-form/filter-form.component";
import {InstanceDetailResponse} from "../../../response/instance-detail.response";
import {SynchronizationMode} from "../../../types/synchronization-mode";
import {NewToStringCallback, OriginalToStringCallback} from "../../components/blocklist-diff/blocklist-diff.component";
import {NormalizedInstanceDetailResponse} from "../../../response/normalized-instance-detail.response";
import {CachedFediseerApiService} from "../../../services/cached-fediseer-api.service";
import {mapWithConcurrency} from "../../../shared/helper/concurrency";
import {ApiResponseHelperService} from "../../../services/api-response-helper.service";
import {ApiResponse, FediseerApiService} from "../../../services/fediseer-api.service";
import {SuccessResponse} from "../../../response/success.response";
import {copyToClipboard} from "../../../shared/helper/clipboard";

@Component({
    selector: 'app-synchronize-mastodon',
    templateUrl: './synchronize-mastodon.component.html',
    styleUrls: ['./synchronize-mastodon.component.scss'],
    standalone: false
})
export class SynchronizeMastodonComponent implements OnInit {
  protected readonly MastodonBlocklistSeverity = MastodonBlocklistSeverity;
  protected readonly currentInstance = this.authManager.currentInstanceSnapshot.name;
  protected readonly mastodonToFediseerSyncNewListCallback: NewToStringCallback<MastodonBlocklistItem>  = instance => instance.domain;

  private syncSettings: MastodonSynchronizationSettings = this.database.mastodonSynchronizationSettings;

  public oauthForm = new FormGroup({
    clientId: new FormControl<string>('', [Validators.required]),
    secret: new FormControl<string>('', [Validators.required]),
  });

  public form = new FormGroup({
    reasonsPublic: new FormControl<boolean>(false),
    censuresMode: new FormControl<MastodonBlocklistSeverity>(MastodonBlocklistSeverity.Suspend),
    hesitationsMode: new FormControl<MastodonBlocklistSeverity>(MastodonBlocklistSeverity.Silence),
  });

  public originallyBlockedInstances: MastodonBlocklistItem[] = [];
  /** The full list is a backup, not something to read on the way past. */
  public showOriginalBlocklist = false;

  public async copyOriginalBlocklist(): Promise<void> {
    const domains = this.originallyBlockedInstances.map(instance => instance.domain);
    if (await copyToClipboard(domains.join('\n'))) {
      this.messageService.createSuccess('Original blocklist copied to the clipboard.');
      return;
    }

    this.messageService.createError('Could not reach the clipboard. Expand the list and copy it by hand.');
  }
  public sourceBlockedInstances: MastodonBlocklistItem[] = [];

  public loading = true;
  public oauthSetupFinished = true;

  public currentMode: SynchronizationMode | null = null;
  public loadingPreview = true;
  public purgeMode: boolean | null = null;
  public instancesToBanPreview: InstanceDetailResponse[] | null = null;
  public myCensuredInstances: string[] = [];

  public saveSettingsCallback: SaveSettingsCallback<MastodonSynchronizationSettings> = (database, settings) => {
    database.mastodonSynchronizationSettings = settings;
  }
  public getSettingsCallback: GetSettingsCallback<MastodonSynchronizationSettings> = database => {
    return database.mastodonSynchronizationSettings;
  }
  public instanceToStringCallback: OriginalToStringCallback<MastodonBlocklistItem> = instance => instance.domain;
  public loadingPreviewMastodonToFediseer = true;

  private readonly destroyRef = inject(DestroyRef);

  constructor(
    private readonly database: DatabaseService,
    private readonly titleService: TitleService,
    private readonly authManager: AuthenticationManagerService,
    private readonly mastodonApi: MastodonApiService,
    private readonly messageService: MessageService,
    private readonly cachedFediseerApi: CachedFediseerApiService,
    private readonly fediseerApi: FediseerApiService,
    private readonly apiResponseHelper: ApiResponseHelperService,
  ) {
  }

  public async ngOnInit(): Promise<void> {
    this.titleService.title = 'Blocklist synchronization - Mastodon';

    if (!this.syncSettings.oauthToken && (!this.oauthClientId || !this.oauthClientSecret)) {
      this.oauthForm.patchValue({
        clientId: this.oauthClientId ?? '',
        secret: this.oauthClientSecret ?? '',
      });
      this.oauthSetupFinished = false;
      this.loading = false;
      return;
    }

    if (!this.syncSettings.oauthToken) {
      this.oauthSetupFinished = false;
      await this.oauthRedirect();
      return;
    }

    this.form.patchValue({
      reasonsPublic: this.syncSettings.reasonsPublic,
      hesitationsMode: this.syncSettings.hesitationsMode,
      censuresMode: this.syncSettings.censuresMode,
    });

    this.form.valueChanges.pipe(takeUntilDestroyed(this.destroyRef)).subscribe(() => {
      // this is done as an assignment to a new object because typescript won't let you compile if you miss any
      this.database.mastodonSynchronizationSettings = {
        oauthClientId: this.syncSettings.oauthClientId,
        oauthClientSecret: this.syncSettings.oauthClientSecret,
        purge: this.syncSettings.purge,
        filterByReasons: this.syncSettings.filterByReasons,
        customInstances: this.syncSettings.customInstances,
        ignoreInstanceList: this.syncSettings.ignoreInstanceList,
        ignoreInstances: this.syncSettings.ignoreInstances,
        reasonsFilter: this.syncSettings.reasonsFilter,
        includeHesitations: this.syncSettings.includeHesitations,
        mode: this.syncSettings.mode,
        oauthToken: this.syncSettings.oauthToken,
        // custom fields
        reasonsPublic: this.form.controls.reasonsPublic.value ?? false,
        censuresMode: this.form.controls.censuresMode.value ?? MastodonBlocklistSeverity.Suspend,
        hesitationsMode: this.form.controls.hesitationsMode.value ?? MastodonBlocklistSeverity.Silence,
      }
    });

    const instances = await this.getBlockedInstancesFromSource(this.authManager.currentInstanceSnapshot.name);
    this.loading = false;
    if (instances === null) {
      this.messageService.createError('Failed getting the original blocked instance list.');
      return;
    }
    this.originallyBlockedInstances = instances;
    this.sourceBlockedInstances = instances;

    try {
      this.myCensuredInstances = await toPromise(this.cachedFediseerApi.getCensuredDomains([
        this.authManager.currentInstanceSnapshot.name,
      ]));
    } catch (error) {
      this.messageService.createError(`There was an api error: ${(error as Error).message}`);
      return;
    }
    this.loadingPreviewMastodonToFediseer = false;
  }

  public async saveOauth(): Promise<void> {
    const clientId = this.oauthForm.controls.clientId.value ?? '';
    const clientSecret = this.oauthForm.controls.secret.value ?? '';
    if (typeof sessionStorage !== 'undefined') {
      sessionStorage.setItem(mastodonOauthClientIdKey, clientId);
      sessionStorage.setItem(mastodonOauthClientSecretKey, clientSecret);
    }

    const settings = this.database.mastodonSynchronizationSettings;
    settings.oauthClientId = undefined;
    settings.oauthClientSecret = undefined;
    this.database.mastodonSynchronizationSettings = settings;
    this.syncSettings = settings;
  }

  public async saveOauthAndRedirect(): Promise<void> {
    await this.saveOauth();
    await this.oauthRedirect();
  }

  private get oauthClientId(): string | null {
    return typeof sessionStorage === 'undefined' ? null : sessionStorage.getItem(mastodonOauthClientIdKey);
  }

  private get oauthClientSecret(): string | null {
    return typeof sessionStorage === 'undefined' ? null : sessionStorage.getItem(mastodonOauthClientSecretKey);
  }

  private async oauthRedirect(): Promise<void> {
    if (typeof window === 'undefined') {
      return;
    }

    const instance = this.authManager.currentInstanceSnapshot.name;
    const clientId = this.oauthClientId;
    if (!isValidDomain(instance) || !clientId) {
      this.messageService.createError('OAuth is not configured for a valid instance.');
      this.loading = false;
      return;
    }

    const state = randomUrlSafeString();
    const verifier = randomUrlSafeString(64);
    const challenge = await sha256Base64Url(verifier);
    sessionStorage.setItem(mastodonOauthStateKey, state);
    sessionStorage.setItem(mastodonOauthVerifierKey, verifier);

    const params = new URLSearchParams({
      client_id: clientId,
      response_type: 'code',
      redirect_uri: getMastodonRedirectUri(),
      scope: mastodonScopes.join(' '),
      state: state,
      code_challenge: challenge,
      code_challenge_method: 'S256',
    });
    window.location.href = `https://${instance}/oauth/authorize?${params.toString()}`;
  }

  public get redirectUrl(): string {
    return getMastodonRedirectUri();
  }

  private async getBlockedInstancesFromSource(instance: string): Promise<MastodonBlocklistItem[] | null> {
    try {
      return await toPromise(this.mastodonApi.getBlocklist(instance, this.syncSettings.oauthToken!));
    } catch {
      return null;
    }
  }

  private addInstancesToBlocklist(
    tasks: (() => Promise<unknown>)[],
    myInstance: string,
    token: string,
    items: NormalizedInstanceDetailResponse[],
    severity: MastodonBlocklistSeverity,
  ): void {
    if (severity === MastodonBlocklistSeverity.Nothing) {
      return;
    }

    for (const item of items) {
      const reasons = [
        ...item.censureReasons,
        ...item.hesitationReasons,
      ].join(', ');
      tasks.push(() => toPromise(this.mastodonApi.addInstanceToBlocklist(myInstance, token, item.domain, {
        // Mastodon keeps the media rejection separate from the severity, so "RejectMedia" is a
        // "noop" block with reject_media turned on.
        severity: severity,
        reject_media: severity === MastodonBlocklistSeverity.RejectMedia,
        private_comment: reasons,
        public_comment: this.form.controls.reasonsPublic.value ? reasons : undefined,
      })));
    }
  }

  public async synchronize(filterFormResult: FilterFormResult): Promise<void> {
    if (this.purgeMode === null) {
      this.messageService.createError('There was an error with submitting the form.');
      return;
    }

    this.loading = true;

    const myInstance = this.authManager.currentInstanceSnapshot.name;
    const originalInstances = await this.getBlockedInstancesFromSource(myInstance);
    if (originalInstances === null) {
      this.loading = false;
      this.messageService.createError('Failed to fetch list of original instances.');
      return;
    }

    const originalInstancesString = originalInstances.map(instance => instance.domain);

    let censuredInstances: NormalizedInstanceDetailResponse[] = [];
    let hesitatedInstances: NormalizedInstanceDetailResponse[] = [];
    let instancesToRemove: MastodonBlocklistItem[] = [];

    if (filterFormResult.includeHesitationsAsCensures) {
      censuredInstances = filterFormResult.all
        .filter(instance => !originalInstancesString.includes(instance.domain))
        .map(instance => NormalizedInstanceDetailResponse.fromInstanceDetail(instance));
    } else {
      censuredInstances = filterFormResult.censured
        .filter(instance => !originalInstancesString.includes(instance.domain))
        .map(instance => NormalizedInstanceDetailResponse.fromInstanceDetail(instance));
      hesitatedInstances = filterFormResult.hesitated
        .filter(instance => !originalInstancesString.includes(instance.domain))
        .map(instance => NormalizedInstanceDetailResponse.fromInstanceDetail(instance));
    }
    const instancesToBanString = [...filterFormResult.censured, ...filterFormResult.hesitated].map(instance => instance.domain);

    if (this.purgeMode) {
      instancesToRemove = originalInstances
        .filter(instance => !instancesToBanString.includes(instance.domain))
      ;
    }

    const token = this.syncSettings.oauthToken!;
    const tasks: (() => Promise<unknown>)[] = [];

    for (const item of instancesToRemove) {
      tasks.push(() => toPromise(this.mastodonApi.deleteFromBlocklist(myInstance, token, item.id)));
    }
    this.addInstancesToBlocklist(
      tasks,
      myInstance,
      token,
      censuredInstances,
      this.form.controls.censuresMode.value ?? MastodonBlocklistSeverity.Suspend,
    );
    this.addInstancesToBlocklist(
      tasks,
      myInstance,
      token,
      hesitatedInstances,
      this.form.controls.hesitationsMode.value ?? MastodonBlocklistSeverity.Silence,
    );

    const results = await mapWithConcurrency(tasks, 5, async task => {
      try {
        await task();
        return null;
      } catch (e) {
        return (e as Error).message ?? 'unknown error';
      }
    });
    const failures = results.filter((failure): failure is string => failure !== null);
    if (failures.length === 0) {
      this.messageService.createSuccess(tasks.length === 0
        ? 'The blocklist already matches, nothing to change'
        : 'The blocklist was successfully updated.');
    } else {
      const shown = failures.slice(0, 3).join('; ');
      const more = failures.length > 3 ? ` and ${failures.length - 3} more` : '';
      this.messageService.createError(
        `Applied ${tasks.length - failures.length} of ${tasks.length} blocklist changes. ${shown}${more}`,
      );
    }

    const newBlockedInstances = await this.getBlockedInstancesFromSource(this.authManager.currentInstanceSnapshot.name);
    if (newBlockedInstances === null) {
      this.messageService.createError('Failed to fetch the updated list from your instance, please refresh the page');
    } else {
      this.sourceBlockedInstances = newBlockedInstances;
    }
    this.loading = false;
  }

  public async loadDiffs(instancesToBan: FilterFormResult): Promise<void> {
    if (this.currentMode === null) {
      this.loadingPreview = false;
      return;
    }
    this.instancesToBanPreview = [...instancesToBan.censured, ...instancesToBan.hesitated];
    this.loadingPreview = false;
  }

  public async synchronizeFromMastodon() {
    this.loading = true;
    try {
      const instances = this.sourceBlockedInstances.filter(
        instance => !this.myCensuredInstances.includes(instance.domain),
      );

      const promises: Promise<ApiResponse<SuccessResponse>>[] = [];
      for (const instance of instances) {
        let reasons: string[] = [];
        if (instance.private_comment) {
          reasons.push(instance.private_comment);
        }
        if (instance.public_comment) {
          reasons.push(instance.public_comment);
        }

        reasons = reasons.join(',').split(',').map(reason => reason.trim().toLowerCase());
        promises.push(toPromise(this.fediseerApi.censureInstance(instance.domain, reasons.length ? reasons.join(',') : null)));
      }

      const responses = await Promise.all(promises);
      if (this.apiResponseHelper.handleErrors(responses)) {
        return;
      }

      this.cachedFediseerApi.getAllCensuresByInstances(
        [this.authManager.currentInstanceSnapshot.name],
        {clear: true},
      ).subscribe(response => {
        if (!response.success) {
          this.messageService.createWarning(`Couldn't fetch new list of your censured instances, please reload the page to get fresh data.`);
          return;
        }

        this.myCensuredInstances = response.successResponse!.instances.map(instance => instance.domain);
      });

      this.messageService.createSuccess(`Your Mastodon blocklist was successfully synchronized to Fediseer. Please add reasons to the newly imported censures (if you haven't done so on Mastodon) to help your fellow admins.`);
    } finally {
      this.loading = false;
    }
  }
}
