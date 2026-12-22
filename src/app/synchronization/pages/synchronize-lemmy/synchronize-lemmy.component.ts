import {Component, DestroyRef, inject, OnInit} from '@angular/core';
import {takeUntilDestroyed} from '@angular/core/rxjs-interop';
import {DatabaseService} from "../../../services/database.service";
import {FormControl, FormGroup, Validators} from "@angular/forms";
import {TitleService} from "../../../services/title.service";
import {AuthenticationManagerService} from "../../../services/authentication-manager.service";
import {LemmyApiService} from "../../../services/lemmy-api.service";
import {toPromise} from "../../../types/resolvable";
import {debounceTime} from "rxjs";
import {FediseerApiService} from "../../../services/fediseer-api.service";
import {ApiResponseHelperService} from "../../../services/api-response-helper.service";
import {MessageService} from "../../../services/message.service";
import { HttpErrorResponse } from "@angular/common/http";
import {InstanceDetailResponse} from "../../../response/instance-detail.response";
import {SynchronizationMode} from "../../../types/synchronization-mode";
import {
  FilterFormResult,
  GetSettingsCallback,
  SaveSettingsCallback
} from "../../components/filter-form/filter-form.component";
import {LemmySynchronizationSettings} from "../../../types/lemmy-synchronization-settings";
import {NewToStringCallback} from "../../components/blocklist-diff/blocklist-diff.component";
import {CachedFediseerApiService} from "../../../services/cached-fediseer-api.service";
import {mapWithConcurrency} from "../../../shared/helper/concurrency";
import {copyToClipboard} from "../../../shared/helper/clipboard";
import {lemmyMajorVersion} from "../../../shared/helper/software";

@Component({
    selector: 'app-synchronize',
    templateUrl: './synchronize-lemmy.component.html',
    styleUrls: ['./synchronize-lemmy.component.scss'],
    standalone: false
})
export class SynchronizeLemmyComponent implements OnInit {
  public form = new FormGroup({
    instance: new FormControl<string>('', [Validators.required]),
    username: new FormControl<string>('', [Validators.required]),
    password: new FormControl<string>('', [Validators.required]),
    totp: new FormControl<string | null>(null),
  });

  public loading = true;
  public loadingPreview = false;
  public loadingPreviewLemmyToFediseer = true;

  /** Lemmy 1.0 moved the blocklist calls from /api/v3 to /api/v4. */
  private usesV4 = false;

  public currentMode: SynchronizationMode | null = null;
  public purgeMode: boolean | null = null;
  public originallyBlockedInstances: string[] = [];
  /** The full list is a backup, not something to read on the way past. */
  public showOriginalBlocklist = false;

  public async copyOriginalBlocklist(): Promise<void> {
    if (await copyToClipboard(this.originallyBlockedInstances.join('\n'))) {
      this.messageService.createSuccess('Original blocklist copied to the clipboard.');
      return;
    }

    this.messageService.createError('Could not reach the clipboard. Expand the list and copy it by hand.');
  }
  public sourceBlockedInstances: string[] = [];
  public myCensuredInstances: string[] = [];
  public instancesToBanPreview: InstanceDetailResponse[] | null = null;

  public lemmyToFediseerSyncNewListCallback: NewToStringCallback<string>  = instance => instance;

  private readonly destroyRef = inject(DestroyRef);

  public saveSettingsCallback: SaveSettingsCallback<LemmySynchronizationSettings> = (database, settings) => {
    database.lemmySynchronizationSettings = settings;
  }
  public getSettingsCallback: GetSettingsCallback<LemmySynchronizationSettings> = database => {
    return database.lemmySynchronizationSettings;
  }

  constructor(
    private readonly database: DatabaseService,
    private readonly titleService: TitleService,
    private readonly authManager: AuthenticationManagerService,
    private readonly lemmyApi: LemmyApiService,
    private readonly fediseerApi: FediseerApiService,
    private readonly cachedFediseerApi: CachedFediseerApiService,
    private readonly apiResponseHelper: ApiResponseHelperService,
    private readonly messageService: MessageService,
  ) {
  }

  public async ngOnInit(): Promise<void> {
    this.titleService.title = 'Blocklist synchronization - Lemmy';

    const settings = this.database.lemmySynchronizationSettings;
    this.form.patchValue({
      username: settings.username,
      instance: this.authManager.currentInstanceSnapshot.name,
      password: this.database.lemmyPassword ?? '',
    });

    this.usesV4 = await this.detectV4(this.authManager.currentInstanceSnapshot.name);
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
    this.loadingPreviewLemmyToFediseer = false;

    this.form.valueChanges.pipe(
      debounceTime(500),
      takeUntilDestroyed(this.destroyRef),
    ).subscribe(values => {
      this.database.lemmyPassword = values.password ?? '';
      const settings = this.database.lemmySynchronizationSettings;
      settings.username = values.username ?? '';
      this.database.lemmySynchronizationSettings = settings;
    });
  }

  public async loadDiffs(instancesToBan: FilterFormResult): Promise<void> {
    if (this.currentMode === null) {
      return;
    }
    this.instancesToBanPreview = instancesToBan.all;
    this.loadingPreview = false;
  }

  private async getJwt(): Promise<string | null> {
    try {
      return  await toPromise(this.lemmyApi.login(
        this.form.controls.instance.value!,
        this.form.controls.username.value!,
        this.form.controls.password.value!,
        this.form.controls.totp.value,
      ));
    } catch (e) {
      const error = this.errorMessage(e);
      switch (error) {
        case 'missing_totp_token':
          this.messageService.createError(`You're missing the TOTP token.`);
          break;
        case 'incorrect_totp token':
          this.messageService.createError('The TOTP token is incorrect.');
          break;
        case 'incorrect_login':
          this.messageService.createError('Wrong username/email or password.');
          break;
        default:
          this.messageService.createError(`There was an error: ${error}`);
          break;
      }
      return null;
    }
  }

  /** The instance's error body can be {error: ...}, a string, or a ProgressEvent on a dead link. */
  private errorMessage(error: unknown): string {
    const body = (error as HttpErrorResponse).error;
    if (body !== null && typeof body === 'object' && 'error' in body) {
      return String((body as {error: unknown}).error);
    }
    if (typeof body === 'string' && body.length > 0) {
      return body;
    }
    return (error as Error).message ?? 'unknown error';
  }

  private async isAdmin(instance: string, jwt: string): Promise<boolean | null> {
    try {
      if (!await toPromise(this.lemmyApi.isCurrentUserAdmin(instance, jwt))) {
        this.messageService.createError(`Your user is not an admin of ${instance}`);
        return false;
      }

      return true;
    } catch (e) {
      const error = this.errorMessage(e);
      this.messageService.createError(`There was an error: ${error}`);
      return null;
    }
  }

  /**
   * Lemmy 1.0 dropped /api/v3/federated_instances and PUT /api/v3/site, so the site
   * version picks the API. A failed site fetch is left for the blocklist request to report.
   */
  private async detectV4(instance: string): Promise<boolean> {
    try {
      const site = await toPromise(this.lemmyApi.getSiteInfo(instance));
      return lemmyMajorVersion(site.version) >= 1;
    } catch {
      return false;
    }
  }

  private async getBlockedInstancesFromSource(instance: string): Promise<string[] | null> {
    try {
      return this.usesV4
        ? await toPromise(this.lemmyApi.getBlockedInstancesV4(instance))
        : await toPromise(this.lemmyApi.getBlockedInstancesV3(instance));
    } catch (e) {
      const error = this.errorMessage(e);
      this.messageService.createError(`There was an error: ${error}`);
      return null;
    }
  }

  public async synchronizeToLemmy(instancesToBan: FilterFormResult): Promise<void> {
    try {
      if (this.purgeMode === null) {
        this.messageService.createError('There was an error with submitting the form.');
        return;
      }
      if (!this.form.valid) {
        this.messageService.createError('The form is not filled correctly.');
        return;
      }

      this.loading = true;
      const myInstance = this.authManager.currentInstanceSnapshot.name;

      const jwt = await this.getJwt();
      if (jwt === null) {
        return;
      }
      if (!await this.isAdmin(myInstance, jwt)) {
        return;
      }

      const originalInstances = await this.getBlockedInstancesFromSource(myInstance);
      if (originalInstances === null) {
        this.messageService.createError('Failed to fetch list of original instances.');
        return;
      }

      const newInstances =
        this.purgeMode
          ? instancesToBan.all.map(instance => instance.domain)
          : [...new Set([...originalInstances, ...instancesToBan.all.map(instance => instance.domain)])]
      ;

      await this.applyBlocklist(myInstance, jwt, originalInstances, newInstances);

      const newBlockedInstances = await this.getBlockedInstancesFromSource(this.authManager.currentInstanceSnapshot.name);
      if (newBlockedInstances === null) {
        this.messageService.createError('Failed to fetch the updated list from your instance, please refresh the page');
      } else {
        this.sourceBlockedInstances = newBlockedInstances;
      }
    } finally {
      this.loading = false;
    }
  }

  /** 0.19 replaces the list in one call; 1.0 takes one block or unblock call per changed domain. */
  private async applyBlocklist(
    myInstance: string,
    jwt: string,
    originalInstances: string[],
    newInstances: string[],
  ): Promise<void> {
    if (!this.usesV4) {
      try {
        await toPromise(this.lemmyApi.updateBlocklistV3(myInstance, jwt, newInstances));
        this.messageService.createSuccess('The list was successfully synchronized');
      } catch (e) {
        const error = this.errorMessage(e);
        this.messageService.createError(`There was an error: ${error}`);
      }
      return;
    }

    const changes = [
      ...newInstances
        .filter(domain => !originalInstances.includes(domain))
        .map(domain => ({domain, block: true})),
      ...originalInstances
        .filter(domain => !newInstances.includes(domain))
        .map(domain => ({domain, block: false})),
    ];
    if (changes.length === 0) {
      this.messageService.createSuccess('The blocklist already matches, nothing to change');
      return;
    }

    const results = await mapWithConcurrency(changes, 5, async change => {
      try {
        await toPromise(this.lemmyApi.setInstanceBlockedV4(myInstance, jwt, change.domain, change.block));
        return null;
      } catch (e) {
        const error = (e as HttpErrorResponse).error?.error ?? (e as Error).message;
        return `${change.block ? 'block' : 'unblock'} ${change.domain}: ${error}`;
      }
    });
    const failures = results.filter((failure): failure is string => failure !== null);

    if (failures.length === 0) {
      this.messageService.createSuccess('The list was successfully synchronized');
      return;
    }

    const shown = failures.slice(0, 3).join('; ');
    const more = failures.length > 3 ? ` and ${failures.length - 3} more` : '';
    this.messageService.createError(
      `Applied ${changes.length - failures.length} of ${changes.length} blocklist changes. ${shown}${more}`,
    );
  }

  public async synchronizeFromLemmy(): Promise<void> {
    this.loading = true;
    try {
      const myInstance = this.authManager.currentInstanceSnapshot.name;

      const jwt = await this.getJwt();
      if (jwt === null) {
        return;
      }
      if (!await this.isAdmin(myInstance, jwt)) {
        return;
      }

      const instances = this.sourceBlockedInstances.filter(
        instance => !this.myCensuredInstances.includes(instance),
      );

      const responses = await mapWithConcurrency(
        instances,
        5,
        instance => toPromise(this.fediseerApi.censureInstance(instance, null)),
      );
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

      this.messageService.createSuccess('Your Lemmy blocklist was successfully synchronized to Fediseer. Please add reasons to the newly imported censures to help your fellow admins.');
    } finally {
      this.loading = false;
    }
  }
}
