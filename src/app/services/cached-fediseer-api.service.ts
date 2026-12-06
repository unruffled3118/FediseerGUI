import {Injectable} from '@angular/core';
import {ApiResponse, FediseerApiService} from "./fediseer-api.service";
import {RuntimeCacheService} from "./cache/runtime-cache.service";
import {catchError, finalize, map, Observable, of, shareReplay, switchMap, tap} from "rxjs";
import {InstanceDetailResponse} from "../response/instance-detail.response";
import {int} from "../types/number";
import {PermanentCacheService} from "./cache/permanent-cache.service";
import {Cache, CacheItem} from "./cache/cache";
import {InstanceListResponse} from "../response/instance-list.response";
import {SafelistFilter} from "../types/safelist-filter";
import {FediseerConfigResponse} from "../response/fediseer-config.response";
import {AuthenticationManagerService} from "./authentication-manager.service";

export enum CacheType {
  Runtime,
  Permanent,
}

export interface CacheConfiguration {
  type?: CacheType;
  clear?: boolean;
  ttl?: int;
}

/**
 * Cache keys are built from data identity only. The TTL lives in the value, never in the key,
 * so calling the same data with a different TTL does not create a second copy.
 * Sections are separated with a tilde and domain lists use a pipe, which cannot appear in a domain.
 */
@Injectable({
  providedIn: 'root'
})
export class CachedFediseerApiService {
  private readonly inFlight = new Map<string, Observable<unknown>>();
  private readonly reasonsRefreshes = new Set<string>();

  constructor(
    private readonly api: FediseerApiService,
    private readonly runtimeCache: RuntimeCacheService,
    private readonly permanentCache: PermanentCacheService,
    private readonly authManager: AuthenticationManagerService,
  ) {
  }

  public sweepCaches(): void {
    this.runtimeCache.sweepExpired();
    this.permanentCache.sweepExpired();
  }

  public getCurrentInstanceInfo(apiKey: string | null = null, cacheConfig: CacheConfiguration = {}): Observable<ApiResponse<InstanceDetailResponse>> {
    if (apiKey !== null) {
      // Login probes carry a key that is not stored yet. Never put it into a cache key.
      return this.api.getCurrentInstanceInfo(apiKey);
    }

    cacheConfig.ttl ??= 300;

    return this.cached(
      this.key('current_instance', this.authManager.currentInstanceSnapshot.name),
      cacheConfig,
      () => this.api.getCurrentInstanceInfo(),
    );
  }

  public getInstanceInfo(instance: string, cacheConfig: CacheConfiguration = {}): Observable<ApiResponse<InstanceDetailResponse>> {
    cacheConfig.ttl ??= 300;

    return this.cached(
      this.key('instance_info', instance),
      cacheConfig,
      () => this.api.getInstanceInfo(instance),
    );
  }

  public getCensuresByInstances(instances: string[], page: int = 1, cacheConfig: CacheConfiguration = {}): Observable<ApiResponse<InstanceListResponse<InstanceDetailResponse>>> {
    cacheConfig.ttl ??= 120;

    return this.cached(
      this.key('censures_by_instances', this.domainsKey(instances), page),
      cacheConfig,
      () => this.api.getCensuresByInstances(instances, page),
    );
  }

  public getAllCensuresByInstances(instances: string[], cacheConfig: CacheConfiguration = {}): Observable<ApiResponse<InstanceListResponse<InstanceDetailResponse>>> {
    cacheConfig.ttl ??= 120;

    return this.cached(
      this.key('censures_by_instances', this.domainsKey(instances), 'all'),
      cacheConfig,
      () => this.api.getAllCensuresByInstances(instances),
    );
  }

  /**
   * Which of these instances have been censured, as domains only. Pages that need a
   * membership check used to download every censure with its full record for this.
   * The 'domains' suffix keeps the key under the censures prefix, so the existing
   * invalidation clears it too.
   */
  public getCensuredDomains(instances: string[], cacheConfig: CacheConfiguration = {}): Observable<string[]> {
    cacheConfig.ttl ??= 600;

    return this.cachedValue(
      this.key('censures_by_instances', this.domainsKey(instances), 'domains'),
      cacheConfig,
      () => this.api.getCensuredDomainsByInstances(instances).pipe(
        map (response => {
          if (!response.success) {
            throw new Error(response.errorResponse?.message ?? 'Failed loading the censured domains');
          }

          return response.successResponse!.domains;
        }),
      ),
    );
  }

  /** Same as getCensuredDomains, for hesitations. */
  public getHesitatedDomains(instances: string[], cacheConfig: CacheConfiguration = {}): Observable<string[]> {
    cacheConfig.ttl ??= 120;

    return this.cachedValue(
      this.key('hesitations_by_instances', this.domainsKey(instances), 'domains'),
      cacheConfig,
      () => this.api.getHesitatedDomainsByInstances(instances).pipe(
        map (response => {
          if (!response.success) {
            throw new Error(response.errorResponse?.message ?? 'Failed loading the hesitated domains');
          }

          return response.successResponse!.domains;
        }),
      ),
    );
  }

  public getSafelistedInstances(filter: SafelistFilter = {}, page: int = 1, cacheConfig: CacheConfiguration = {}): Observable<ApiResponse<InstanceListResponse<InstanceDetailResponse>>> {
    cacheConfig.ttl ??= 300;

    return this.cached(
      this.key('safelist', this.filterKey(filter), page),
      cacheConfig,
      () => this.api.getSafelistedInstances(filter, page),
    );
  }

  public getAllSafelistedInstances(safelistFilter: SafelistFilter = {}, cacheConfig: CacheConfiguration = {}): Observable<ApiResponse<InstanceListResponse<InstanceDetailResponse>>> {
    cacheConfig.ttl ??= 300;

    return this.cached(
      this.key('safelist', this.filterKey(safelistFilter), 'all'),
      cacheConfig,
      () => this.api.getAllSafelistedInstances(safelistFilter),
    );
  }

  public getAllSafelistedDomains(cacheConfig: CacheConfiguration = {}): Observable<string[]> {
    cacheConfig.ttl ??= 3_600;
    // The safelist is public and the same for every session, and several pages want it
    // for a dropdown. Keeping it in the permanent cache means a reload reuses it instead
    // of paying the seven page download again.
    cacheConfig.type ??= CacheType.Permanent;

    return this.cachedValue(
      this.key('safelist_domains'),
      cacheConfig,
      () => this.api.getAllSafelistedDomains().pipe(
        map (response => {
          if (!response.success) {
            throw new Error(response.errorResponse?.message ?? 'Failed loading the list of domains');
          }

          return response.successResponse!.domains;
        }),
      ),
    );
  }

  public clearSafelistCache(): void {
    this.clearByPrefix('api~safelist');
    this.clearByPrefix('api~tags');
  }

  public clearCensuresByInstanceCache(instance: string): void {
    this.clearInstanceKeys('api~censures_by_instances', instance);
    this.clearByPrefix('api~reasons');
  }

  public clearHesitationsByInstanceCache(instance: string): void {
    this.clearInstanceKeys('api~hesitations_by_instances', instance);
  }

  /**
   * The edit pages read the censures an instance has received to find the one they gave,
   * so that entry needs clearing when the reasons change. The existing helpers only cover
   * the list keys.
   */
  public clearReceivedCensureCache(instance: string): void {
    this.clearInstanceKeys('api~censures_for_instance', instance);
  }

  public clearReceivedHesitationCache(instance: string): void {
    this.clearInstanceKeys('api~hesitations_for_instance', instance);
  }

  public getHesitationsByInstances(instances: string[], page: int = 1, cacheConfig: CacheConfiguration = {}): Observable<ApiResponse<InstanceListResponse<InstanceDetailResponse>>> {
    cacheConfig.ttl ??= 120;

    return this.cached(
      this.key('hesitations_by_instances', this.domainsKey(instances), page),
      cacheConfig,
      () => this.api.getHesitationsByInstances(instances, page),
    );
  }

  public getAllHesitationsByInstances(instances: string[], cacheConfig: CacheConfiguration = {}): Observable<ApiResponse<InstanceListResponse<InstanceDetailResponse>>> {
    cacheConfig.ttl ??= 120;

    return this.cached(
      this.key('hesitations_by_instances', this.domainsKey(instances), 'all'),
      cacheConfig,
      () => this.api.getAllHesitationsByInstances(instances),
    );
  }

  public getEndorsementsForInstance(instance: string, cacheConfig: CacheConfiguration = {}): Observable<ApiResponse<InstanceListResponse<InstanceDetailResponse>>> {
    cacheConfig.ttl ??= 300;

    return this.cached(
      this.key('endorsements_for_instance', instance),
      cacheConfig,
      () => this.api.getEndorsementsForInstance(instance),
    );
  }

  public getEndorsementsByInstances(instances: string[], cacheConfig: CacheConfiguration = {}): Observable<ApiResponse<InstanceListResponse<InstanceDetailResponse>>> {
    cacheConfig.ttl ??= 300;

    return this.cached(
      this.key('endorsements_by_instances', this.domainsKey(instances)),
      cacheConfig,
      () => this.api.getEndorsementsByInstances(instances),
    );
  }

  public getGuaranteesByInstance(instance: string, cacheConfig: CacheConfiguration = {}): Observable<ApiResponse<InstanceListResponse<InstanceDetailResponse>>> {
    cacheConfig.ttl ??= 300;

    return this.cached(
      this.key('guarantees', instance),
      cacheConfig,
      () => this.api.getGuaranteesByInstance(instance),
    );
  }

  public getUsedEndorsementReasons(cacheConfig: CacheConfiguration = {}): Observable<string[] | null> {
    cacheConfig.ttl ??= 3_600;

    return this.cachedValue(
      this.key('used_endorsement_reasons', this.authManager.currentInstanceSnapshot.name),
      cacheConfig,
      () => this.api.getUsedEndorsementReasons(),
    );
  }

  public getUsedReasons(instances: string[] = [], cacheConfig: CacheConfiguration = {}): Observable<string[] | null> {
    cacheConfig.ttl ??= 86_400;

    const domains = this.domainsKey(instances) || 'all';
    const key = this.key('reasons', domains);
    const permanentKey = this.key('reasons_forever', domains);
    const permanentConfig: CacheConfiguration = {type: CacheType.Permanent, ttl: 0};

    const expirable = this.getCacheItem<string[] | null>(key, cacheConfig);
    if (expirable.isHit && !cacheConfig.clear) {
      return of(expirable.value!);
    }

    const permanent = this.getCacheItem<string[] | null>(permanentKey, permanentConfig);
    if (permanent.isHit && !cacheConfig.clear) {
      this.refreshReasons(key, permanentKey, instances, cacheConfig);
      return of(permanent.value!);
    }

    const inflightKey = `${cacheConfig.type}:${key}`;
    const existing = this.inFlight.get(inflightKey) as Observable<string[] | null> | undefined;
    if (existing !== undefined) {
      return existing;
    }

    const observable = this.fetchUsedReasons(instances).pipe(
      tap (reasons => {
        if (reasons === null) {
          return;
        }
        this.saveReasons(key, permanentKey, reasons, cacheConfig, permanentConfig);
      }),
      finalize(() => this.inFlight.delete(inflightKey)),
      shareReplay({bufferSize: 1, refCount: false}),
    );
    this.inFlight.set(inflightKey, observable);

    return observable;
  }

  /**
   * The reason autocomplete samples the safelist, so hand it the cached domain list
   * rather than letting it download all seven pages again on every page that wants it.
   */
  private fetchUsedReasons(instances: string[]): Observable<string[] | null> {
    if (instances.length > 0) {
      return this.api.getUsedReasons(instances);
    }

    return this.getAllSafelistedDomains().pipe(
      catchError(() => of([] as string[])),
      switchMap(domains => this.api.getUsedReasons([], domains)),
    );
  }

  public getAvailableTags(cacheConfig: CacheConfiguration = {}): Observable<string[]> {
    cacheConfig.ttl ??= 86_400;

    return this.cachedValue(
      this.key('tags'),
      cacheConfig,
      // The tag picker accepts free text, so one page of instances is enough to seed
      // the suggestions. Downloading every safelisted instance with its full record
      // to build the union of tags cost seven pages of about 500 kB each.
      () => this.api.getSafelistedInstances({}, 1, this.api.maxPerPage).pipe(
        map (response => {
          if (!response.success) {
            throw new Error(response.errorResponse?.message ?? 'Failed loading instance tags');
          }

          return [...new Set(response.successResponse!.instances.flatMap(instance => instance.tags))];
        }),
      ),
    );
  }

  public getBadgeImage(url: string, cacheConfig: CacheConfiguration = {}): Observable<string> {
    cacheConfig.ttl ??= 900;
    cacheConfig.type ??= CacheType.Permanent;

    return this.cachedValue(
      this.key('badge', url),
      cacheConfig,
      () => this.api.getBadgeImage(url),
    );
  }

  public getFediseerConfig(cacheConfig: CacheConfiguration = {}): Observable<ApiResponse<FediseerConfigResponse>> {
    cacheConfig.ttl ??= 3_600;

    return this.cached(
      this.key('config'),
      cacheConfig,
      () => this.api.getFediseerConfig(),
    );
  }

  public getCensuresForInstance(instance: string, cacheConfig: CacheConfiguration = {}): Observable<ApiResponse<InstanceListResponse<InstanceDetailResponse>>> {
    cacheConfig.ttl ??= 300;

    return this.cached(
      this.key('censures_for_instance', instance),
      cacheConfig,
      () => this.api.getCensuresForInstance(instance),
    );
  }

  public getHesitationsForInstance(instance: string, cacheConfig: CacheConfiguration = {}): Observable<ApiResponse<InstanceListResponse<InstanceDetailResponse>>> {
    cacheConfig.ttl ??= 300;

    return this.cached(
      this.key('hesitations_for_instance', instance),
      cacheConfig,
      () => this.api.getHesitationsForInstance(instance),
    );
  }

  public clearCache(): void {
    this.runtimeCache.clear();
    this.permanentCache.clear();
    this.inFlight.clear();
    this.reasonsRefreshes.clear();
  }

  private cached<T>(
    key: string,
    cacheConfig: CacheConfiguration,
    request: () => Observable<ApiResponse<T>>,
  ): Observable<ApiResponse<T>> {
    const item = this.getCacheItem<T>(key, cacheConfig);
    if (item.isHit && !cacheConfig.clear) {
      return this.getSuccessResponse(item);
    }

    const inflightKey = `${cacheConfig.type}:${key}`;
    const existing = this.inFlight.get(inflightKey) as Observable<ApiResponse<T>> | undefined;
    if (existing !== undefined) {
      return existing;
    }

    const observable = request().pipe(
      tap (this.storeResponse(item, cacheConfig)),
      finalize(() => this.inFlight.delete(inflightKey)),
      shareReplay({bufferSize: 1, refCount: false}),
    );
    this.inFlight.set(inflightKey, observable);

    return observable;
  }

  private cachedValue<T>(
    key: string,
    cacheConfig: CacheConfiguration,
    request: () => Observable<T>,
  ): Observable<T> {
    const item = this.getCacheItem<T>(key, cacheConfig);
    if (item.isHit && !cacheConfig.clear) {
      return of(item.value!);
    }

    const inflightKey = `${cacheConfig.type}:${key}`;
    const existing = this.inFlight.get(inflightKey) as Observable<T> | undefined;
    if (existing !== undefined) {
      return existing;
    }

    const observable = request().pipe(
      tap (value => {
        item.value = value;
        if (cacheConfig.ttl! >= 0) {
          item.expiresAt = new Date(Date.now() + (cacheConfig.ttl! * 1_000));
        }
        this.saveCacheItem(item, cacheConfig);
      }),
      finalize(() => this.inFlight.delete(inflightKey)),
      shareReplay({bufferSize: 1, refCount: false}),
    );
    this.inFlight.set(inflightKey, observable);

    return observable;
  }

  private refreshReasons(key: string, permanentKey: string, instances: string[], cacheConfig: CacheConfiguration): void {
    if (this.reasonsRefreshes.has(key)) {
      return;
    }
    this.reasonsRefreshes.add(key);

    this.fetchUsedReasons(instances).pipe(
      finalize(() => this.reasonsRefreshes.delete(key)),
    ).subscribe({
      next: reasons => {
        if (reasons === null) {
          return;
        }
        this.saveReasons(key, permanentKey, reasons, cacheConfig, {type: CacheType.Permanent, ttl: 0});
      },
      // The previous reasons stay cached, so the next request retries the refresh.
      error: () => { /* ignore */ },
    });
  }

  private saveReasons(key: string, permanentKey: string, reasons: string[], cacheConfig: CacheConfiguration, permanentConfig: CacheConfiguration): void {
    const expirable = this.getCacheItem<string[] | null>(key, cacheConfig);
    expirable.value = reasons;
    if (cacheConfig.ttl! >= 0) {
      expirable.expiresAt = new Date(Date.now() + (cacheConfig.ttl! * 1_000));
    }
    this.saveCacheItem(expirable, cacheConfig);

    const permanent = this.getCacheItem<string[] | null>(permanentKey, permanentConfig);
    permanent.value = reasons;
    this.saveCacheItem(permanent, permanentConfig);
  }

  private clearByPrefix(prefix: string): void {
    for (const cache of [this.runtimeCache, this.permanentCache]) {
      for (const key of cache.getKeysByPrefix(prefix)) {
        cache.removeByKey(key);
      }
    }
  }

  private clearInstanceKeys(prefix: string, instance: string): void {
    const normalized = instance.toLowerCase();
    for (const cache of [this.runtimeCache, this.permanentCache]) {
      for (const key of cache.getKeysByPrefix(prefix)) {
        const domains = key.split('~')[2]?.split('|') ?? [];
        if (domains.includes(normalized)) {
          cache.removeByKey(key);
        }
      }
    }
  }

  private key(...parts: (string | number)[]): string {
    return ['api', ...parts.map(String)].join('~');
  }

  private domainsKey(instances: string[]): string {
    return [...new Set(instances.map(instance => instance.toLowerCase()))].sort().join('|');
  }

  private filterKey(filter: SafelistFilter): string {
    return JSON.stringify({
      tags: [...(filter.tags ?? [])].map(tag => tag.toLowerCase()).sort(),
      minimumEndorsements: filter.minimumEndorsements ?? 0,
      minimumGuarantors: filter.minimumGuarantors ?? 1,
    });
  }

  private storeResponse<T>(item: CacheItem<T>, cache: CacheConfiguration): ((response: ApiResponse<T>) => void) {
    return response => {
      if (!response.success) {
        return;
      }

      item.value = response.successResponse;
      if (cache.ttl! >= 0) {
        item.expiresAt = new Date(Date.now() + (cache.ttl! * 1_000));
      }
      this.saveCacheItem(item, cache);
    };
  }

  private getSuccessResponse<T>(item: CacheItem<T>): Observable<ApiResponse<T>> {
    return of({
      success: true,
      successResponse: item.value,
      statusCode: 200,
    });
  }

  private getCacheItem<T>(name: string, config: CacheConfiguration): CacheItem<T> {
    config.type ??= CacheType.Runtime;
    config.clear ??= false;
    config.ttl ??= 60;

    const cache = this.getCache(config.type);

    let cacheItem = cache.getItem<T>(name);
    if (cacheItem.isHit && config.clear) {
      cache.remove(cacheItem);
      cacheItem = cache.getItem<T>(name);
    }

    return cacheItem;
  }

  private saveCacheItem(cacheItem: CacheItem<unknown>, config: CacheConfiguration): void {
    config.ttl ??= 60;
    config.type ??= CacheType.Runtime;

    this.getCache(config.type).save(cacheItem);
  }

  private getCache(type: CacheType): Cache {
    return type === CacheType.Permanent ? this.permanentCache : this.runtimeCache;
  }
}
