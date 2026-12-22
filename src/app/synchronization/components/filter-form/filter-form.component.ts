import {Component, EventEmitter, Input, OnInit, Output, DestroyRef, inject} from '@angular/core';
import {takeUntilDestroyed} from '@angular/core/rxjs-interop';
import {SynchronizationMode} from "../../../types/synchronization-mode";
import {FormControl, FormGroup, Validators} from "@angular/forms";
import {toPromise} from "../../../types/resolvable";
import {FediseerApiService} from "../../../services/fediseer-api.service";
import {InstanceDetailResponse} from "../../../response/instance-detail.response";
import {AuthenticationManagerService} from "../../../services/authentication-manager.service";
import {ApiResponseHelperService} from "../../../services/api-response-helper.service";
import {MessageService} from "../../../services/message.service";
import {SynchronizationSettings} from "../../../types/synchronization-settings";
import {NormalizedInstanceDetailResponse} from "../../../response/normalized-instance-detail.response";
import {debounceTime, map, Observable} from "rxjs";
import {DatabaseService} from "../../../services/database.service";
import {CachedFediseerApiService} from "../../../services/cached-fediseer-api.service";

export type SaveSettingsCallback<TSettings> = (database: DatabaseService, settings: TSettings) => void;
export type GetSettingsCallback<TSettings> = (database: DatabaseService) => TSettings;

export interface FilterFormResult {
  // always only censured
  censured: InstanceDetailResponse[];
  // always only hesitated
  hesitated: InstanceDetailResponse[];
  // always censured, also includes hesitated if `includeHesitationsAsCensures` is true
  all: InstanceDetailResponse[];
  includeHesitationsAsCensures: boolean;
}

@Component({
    selector: 'app-filter-form',
    templateUrl: './filter-form.component.html',
    styleUrls: ['./filter-form.component.scss'],
    standalone: false
})
export class FilterFormComponent<TSettings extends SynchronizationSettings> implements OnInit {
  @Input() getSettingsCallback: GetSettingsCallback<TSettings> = () => {throw new Error("getSettingsCallback not provided")};
  @Input() saveSettingsCallback: SaveSettingsCallback<TSettings> = () => {throw new Error("saveSettingsCallback not provided")};

  private _formSubmitted: EventEmitter<FilterFormResult> = new EventEmitter<FilterFormResult>();
  private _modeChanged: EventEmitter<SynchronizationMode> = new EventEmitter<SynchronizationMode>();
  private _instancesToBanChanged: EventEmitter<FilterFormResult> = new EventEmitter<FilterFormResult>();
  private _instancesToBanCalculationStarted: EventEmitter<void> = new EventEmitter<void>();
  private _purgeChanged: EventEmitter<boolean> = new EventEmitter<boolean>();

  protected readonly SynchronizationMode = SynchronizationMode;

  private cache: Record<string, InstanceDetailResponse[] | null> = {};
  private endorsedLoad: {instance: string, promise: Promise<InstanceDetailResponse[]>} | null = null;

  public loadingSafelistedInstances = false;
  public loadingReasons = false;

  public safelistedDomains: string[] | null = null;
  public availableReasons: string[] | null = null;

  public myInstance: string = this.authManager.currentInstanceSnapshot.name;

  public form = new FormGroup({
    purgeBlocklist: new FormControl<boolean>(false, [Validators.required]),
    mode: new FormControl<SynchronizationMode>(SynchronizationMode.Own, [Validators.required]),
    customInstances: new FormControl<string[]>([]),
    filterByReasons: new FormControl<boolean>(false),
    reasonsFilter: new FormControl<string[]>([]),
    includeHesitations: new FormControl<boolean>(false),
    ignoreInstances: new FormControl<boolean>(false),
    ignoreInstanceList: new FormControl<string[]>([]),
  });

  private readonly destroyRef = inject(DestroyRef);

  constructor(
    private readonly api: FediseerApiService,
    private readonly cachedApi: CachedFediseerApiService,
    private readonly authManager: AuthenticationManagerService,
    private readonly apiResponseHelper: ApiResponseHelperService,
    private readonly messageService: MessageService,
    private readonly database: DatabaseService,
  ) {
  }

  @Output() public get formSubmitted(): Observable<FilterFormResult> {
    return this._formSubmitted;
  }

  @Output() public get modeChanged(): Observable<SynchronizationMode> {
    return this._modeChanged;
  }

  @Output() public get instancesToBanChanged(): Observable<FilterFormResult> {
    return this._instancesToBanChanged;
  }

  @Output() public get instancesToBanCalculationStarted(): Observable<void> {
    return this._instancesToBanCalculationStarted;
  }

  @Output() public get purgeChanged(): Observable<boolean> {
    return this._purgeChanged;
  }

  private async getFormResult(): Promise<FilterFormResult | null> {
    // All three passes read the same two lists, and the cached api shares an in-flight
    // request, so they can run together. Run one after the other they made the preview
    // wait for the censures, then for the hesitations, then for a repeat of both.
    const [censured, hesitated, all] = await Promise.all([
      this.getInstancesToBan(false),
      this.getInstancesToBan(true),
      this.getInstancesToBan(null),
    ]);
    if (censured === null || hesitated === null || all === null) {
      this.messageService.createError('Failed calculating the list of instances to ban.');
      return null;
    }

    return {
      censured: censured,
      hesitated: hesitated,
      all: all,
      includeHesitationsAsCensures: this.form.controls.includeHesitations.value ?? false,
    };
  }

  public async resolveInstanceList(): Promise<void> {
    const result = await this.getFormResult();
    if (result === null) {
      return;
    }
    this._formSubmitted.next(result);
  }

  public async ngOnInit(): Promise<void> {
    const settings = this.getSettingsCallback(this.database);
    this.form.patchValue({
      mode: settings.mode,
      purgeBlocklist: settings.purge,
      filterByReasons: settings.filterByReasons,
      includeHesitations: settings.includeHesitations,
      ignoreInstanceList: settings.ignoreInstanceList,
      ignoreInstances: settings.ignoreInstances,
      reasonsFilter: settings.reasonsFilter,
      customInstances: settings.customInstances,
    });

    this.form.valueChanges.pipe(takeUntilDestroyed(this.destroyRef)).subscribe(changes => {
      this._instancesToBanCalculationStarted.next();

      const settings = this.getSettingsCallback(this.database);

      settings.reasonsFilter = changes.reasonsFilter ?? [];
      settings.mode = changes.mode ?? SynchronizationMode.Own;
      settings.filterByReasons = changes.filterByReasons ?? false;
      settings.purge = changes.purgeBlocklist ?? false;
      settings.customInstances = changes.customInstances ?? [];
      settings.ignoreInstances = changes.ignoreInstances ?? false;
      settings.ignoreInstanceList = changes.ignoreInstanceList ?? [];
      settings.includeHesitations = changes.includeHesitations ?? false;

      this.saveSettingsCallback(this.database, settings);
    });

    this.form.valueChanges.pipe(
      debounceTime(500),
      takeUntilDestroyed(this.destroyRef),
    ).subscribe(() => {
      this.getFormResult().then(result => {
        if (result === null) {
          return;
        }
        this._instancesToBanChanged.next(result)
      });
    });

    this.form.controls.mode.valueChanges.pipe(takeUntilDestroyed(this.destroyRef)).subscribe(mode => {
      if (mode === null) {
        return;
      }

      this.loadCustomInstancesSelect();
      this._modeChanged.next(mode);
    });
    this.form.controls.purgeBlocklist.valueChanges.pipe(takeUntilDestroyed(this.destroyRef)).subscribe(purge => {
      if (purge === null) {
        return;
      }

      this._purgeChanged.next(purge);
    });
    this.form.controls.filterByReasons.valueChanges.pipe(takeUntilDestroyed(this.destroyRef)).subscribe(filter => {
      if (!filter) {
        return;
      }

      this.loadReasons();
    });

    if (this.form.controls.mode.value) {
      this.loadCustomInstancesSelect();
      this._modeChanged.next(this.form.controls.mode.value);
    }
    if (this.form.controls.purgeBlocklist.value !== null) {
      this._purgeChanged.next(this.form.controls.purgeBlocklist.value);
    }
    if (this.form.controls.filterByReasons.value) {
      this.loadReasons();
    }

    this._instancesToBanCalculationStarted.next();
    this.getFormResult().then(result => {
      if (result === null) {
        return;
      }

      this._instancesToBanChanged.next(result);
    });
  }

  private async loadCustomInstancesSelect() {
    if (this.safelistedDomains === null) {
      this.loadingSafelistedInstances = true;
      try {
        this.safelistedDomains = await toPromise(this.cachedApi.getAllSafelistedDomains());
      } catch {
        this.safelistedDomains = [];
      }
      this.loadingSafelistedInstances = false;
    }
  }

  private async loadReasons() {
    if (this.availableReasons === null) {
      this.loadingReasons = true;
      const reasons = await toPromise(this.cachedApi.getUsedReasons());
      if (reasons === null) {
        this.messageService.createError('Failed getting list of reasons from the server');
      }
      this.availableReasons = reasons;
      this.loadingReasons = false;
    }
  }

  private async getInstancesToBan(hesitationsMode: boolean | null = null): Promise<InstanceDetailResponse[] | null> {
    const myInstance = this.authManager.currentInstanceSnapshot.name;
    const mode = this.form.controls.mode.value!;

    let cacheKey: string = mode;
    const myInstanceCacheKey = myInstance + String(Number(this.form.controls.includeHesitations.value)) + String(hesitationsMode);

    if (mode === SynchronizationMode.CustomInstances && this.form.controls.customInstances.value) {
      cacheKey += this.form.controls.customInstances.value.join('|');
    }
    if (this.form.controls.filterByReasons.value && this.form.controls.reasonsFilter.value) {
      cacheKey += this.form.controls.reasonsFilter.value!.join('|');
    }
    if (this.form.controls.ignoreInstances.value && this.form.controls.ignoreInstanceList.value) {
      cacheKey += this.form.controls.ignoreInstanceList.value!.join('|');
    }
    cacheKey += String(Number(this.form.controls.includeHesitations.value));
    cacheKey += String(hesitationsMode);

    const endorsed = this.loadEndorsed(myInstance);

    let ownInstances = this.cache[myInstanceCacheKey];
    if (ownInstances === undefined) {
      ownInstances = await (async () => {
        const wantsCensures = hesitationsMode !== true;
        const wantsHesitations = hesitationsMode === true
          || (hesitationsMode === null && this.form.controls.includeHesitations.value);

        // Both lists feed the same preview, so ask for them together. They used to be
        // fetched one after the other, which doubled the wait on a slow api.
        const [censures, hesitations] = await Promise.all([
          wantsCensures ? this.getCensuresByInstances([myInstance]) : Promise.resolve([]),
          wantsHesitations ? this.getHesitationsByInstances([myInstance]) : Promise.resolve([]),
        ]);

        if (censures === null || hesitations === null) {
          return null;
        }

        return [...censures, ...hesitations];
      })();
      if (ownInstances !== null) {
        // A failed fetch must not be cached, so a retry asks the api again.
        this.cache[myInstanceCacheKey] = ownInstances;
      }
    }
    if (ownInstances === null) {
      return null;
    }

    let resultList = this.cache[cacheKey];
    if (resultList === undefined) {
      let sourceFrom: string[];
      switch (mode) {
        case SynchronizationMode.Own:
          sourceFrom = [];
          break;
        case SynchronizationMode.Endorsed:
          sourceFrom = await this.getEndorsedCensureChain(myInstance);
          break;
        case SynchronizationMode.CustomInstances:
          sourceFrom = this.form.controls.customInstances.value ?? [];
          break;
        default:
          throw new Error(`Unsupported mode: ${mode}`);
      }

      let foreignInstanceBlocklist: InstanceDetailResponse[] = [];
      if (sourceFrom.length) {
        foreignInstanceBlocklist =  await (async () => {
          const wantsCensures = hesitationsMode !== true;
          const wantsHesitations = hesitationsMode === true
            || (hesitationsMode === null && this.form.controls.includeHesitations.value);

          const [censures, hesitations] = await Promise.all([
            wantsCensures ? this.getCensuresByInstances(sourceFrom) : Promise.resolve([]),
            wantsHesitations ? this.getHesitationsByInstances(sourceFrom) : Promise.resolve([]),
          ]);

          if (censures === null || hesitations === null) {
            return [];
          }

          return [...censures, ...hesitations];
        })();
        if (this.form.controls.filterByReasons.value && this.form.controls.reasonsFilter.value) {
          const reasons = this.form.controls.reasonsFilter.value!;
          foreignInstanceBlocklist = foreignInstanceBlocklist.filter(
            instance => NormalizedInstanceDetailResponse.fromInstanceDetail(instance).unmergedCensureReasons.filter(
              reason => reasons.includes(reason),
            ).length,
          );
        }
        if (this.form.controls.ignoreInstances.valid && this.form.controls.ignoreInstanceList.value) {
          foreignInstanceBlocklist = foreignInstanceBlocklist.filter(
            instance => !this.form.controls.ignoreInstanceList.value!.includes(instance.domain),
          );
        }
      }

      const myEndorsed = (await endorsed).map(instance => instance.domain);
      const result = [...ownInstances, ...foreignInstanceBlocklist];
      const handled: string[] = [];

      resultList = result.filter(instance => {
        if (myEndorsed.includes(instance.domain)) {
          return false;
        }
        if (handled.includes(instance.domain)) {
          return false;
        }

        handled.push(instance.domain);
        return true;
      });
      this.cache[cacheKey] = resultList;
    }

    return resultList;
  }

  /**
   * The endorsements do not depend on the censure and hesitation lists, so this is started
   * as soon as the diff is computed and awaited where it is needed. One in-flight promise
   * per instance keeps the three concurrent passes from reporting the same failure thrice.
   */
  private loadEndorsed(myInstance: string): Promise<InstanceDetailResponse[]> {
    const cached = this.cache[`endorsed:${myInstance}`];
    if (cached !== undefined && cached !== null) {
      return Promise.resolve(cached);
    }

    if (this.endorsedLoad?.instance === myInstance) {
      return this.endorsedLoad.promise;
    }

    const promise = (async () => {
      const response = await toPromise(this.cachedApi.getEndorsementsByInstances([myInstance]));
      if (this.apiResponseHelper.handleErrors([response])) {
        return [];
      }

      const instances = response.successResponse!.instances;
      this.cache[`endorsed:${myInstance}`] = instances;

      return instances;
    })();
    this.endorsedLoad = {instance: myInstance, promise};

    return promise;
  }

  private async getCensuresByInstances(instances: string[]): Promise<InstanceDetailResponse[] | null> {
    const instancesResponse = await toPromise(this.cachedApi.getAllCensuresByInstances(instances));
    if (this.apiResponseHelper.handleErrors([instancesResponse])) {
      return null;
    }

    return instancesResponse.successResponse!.instances;
  }

  private async getHesitationsByInstances(instances: string[]): Promise<InstanceDetailResponse[] | null> {
    const instancesResponse = await toPromise(this.cachedApi.getAllHesitationsByInstances(instances));
    if (this.apiResponseHelper.handleErrors([instancesResponse])) {
      return null;
    }

    return instancesResponse.successResponse!.instances;
  }

  private async getEndorsedCensureChain(instance: string): Promise<string[]> {
    return await toPromise(this.cachedApi.getEndorsementsByInstances([instance]).pipe(
      map(response => {
        if (this.apiResponseHelper.handleErrors([response])) {
          return [];
        }

        return response.successResponse!.instances.map(instance => instance.domain);
      }),
    ));
  }

}
