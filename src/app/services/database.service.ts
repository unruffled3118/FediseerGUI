import {Injectable} from '@angular/core';
import {Instance} from "../user/instance";
import {AnonymousInstance} from "../user/anonymous-instance";
import {AuthenticatedInstance} from "../user/authenticated-instance";
import {isValidDomain} from "../shared/helper/domain";
import {LemmySynchronizationSettings} from "../types/lemmy-synchronization-settings";
import {CensureListFilters} from "../types/censure-list-filters";
import {SynchronizationMode} from "../types/synchronization-mode";
import {MastodonSynchronizationSettings} from "../types/mastodon-synchronization-settings";
import {MastodonBlocklistSeverity} from "../response/mastodon-blocklist.response";
import {BehaviorSubject, Observable} from "rxjs";

@Injectable({
  providedIn: 'root'
})
export class DatabaseService {
  private readonly storedInstanceKey = 'instance';
  private readonly lemmySynchronizationSettingsKey = 'sync_settings_lemmy';
  private readonly mastodonSynchronizationSettingsKey = 'sync_settings_mstdn';
  private readonly censureListFiltersKey = 'censure_list_filters';
  private readonly availableAccountsKey = 'available_accounts';
  private readonly storedLanguageKey = 'language';

  // The Lemmy password is kept in memory only. It must not survive a reload or a tab session.
  private lemmyPasswordValue: string | null = null;

  private readonly _availableAccountsObservable = new BehaviorSubject<Instance[]>(this.availableAccounts);

  public get availableAccountsObservable(): Observable<Instance[]> {
    return this._availableAccountsObservable;
  }

  public get availableAccounts(): Instance[] {
    const stored = this.parseStored<unknown>(this.availableAccountsKey);
    if (stored === null) {
      const currentInstance = this.getStoredInstance();
      if (currentInstance === null || currentInstance.anonymous) {
        return [];
      }
      this.availableAccounts = [currentInstance];
      return [currentInstance];
    }
    if (!Array.isArray(stored)) {
      this.removeStoredValue(this.availableAccountsKey);
      return [];
    }

    return stored
      .map(candidate => this.parseInstance(candidate))
      .filter((instance): instance is Instance => instance !== null && !instance.anonymous);
  }

  public set availableAccounts(instances: Instance[]) {
    if (typeof localStorage === 'undefined') {
      return;
    }
    localStorage.setItem(this.availableAccountsKey, JSON.stringify(instances));
    this._availableAccountsObservable?.next(instances);
  }

  public addAvailableAccount(instance: Instance): void {
    const availableAccounts = this.availableAccounts;
    if (availableAccounts.map(instance => instance.name).includes(instance.name)) {
      return;
    }
    availableAccounts.push(instance);
    this.availableAccounts = availableAccounts;
  }

  public removeAvailableAccount(instance: Instance | string): void {
    if (typeof instance !== 'string') {
      instance = instance.name;
    }
    this.availableAccounts = this.availableAccounts.filter(storedAccount => storedAccount.name !== instance);
  }

  public getStoredInstance(): Instance | null {
    const parsed = this.parseInstance(this.parseStored<unknown>(this.storedInstanceKey));
    if (parsed === null) {
      this.removeStoredValue(this.storedInstanceKey);
      return null;
    }

    return parsed;
  }

  public get lemmyPassword(): string | null {
    return this.lemmyPasswordValue;
  }

  public set lemmyPassword(password: string | null) {
    this.lemmyPasswordValue = password;
  }

  public setStoredInstance(instance: Instance): void {
    if (typeof localStorage === 'undefined') {
      return;
    }
    localStorage.setItem(this.storedInstanceKey, JSON.stringify(instance));
  }

  public removeStoredInstance(): void {
    this.removeStoredValue(this.storedInstanceKey);
  }

  public get mastodonSynchronizationSettings(): MastodonSynchronizationSettings {
    return this.parseStoredObject<MastodonSynchronizationSettings>(this.mastodonSynchronizationSettingsKey, {
      purge: false,
      mode: SynchronizationMode.Own,
      customInstances: [],
      filterByReasons: false,
      reasonsFilter: [],
      includeHesitations: false,
      ignoreInstanceList: [],
      ignoreInstances: false,
      reasonsPublic: false,
      censuresMode: MastodonBlocklistSeverity.Suspend,
      hesitationsMode: MastodonBlocklistSeverity.Silence,
    });
  }

  public set mastodonSynchronizationSettings(settings: MastodonSynchronizationSettings) {
    this.storeValue(this.mastodonSynchronizationSettingsKey, settings);
  }

  public get lemmySynchronizationSettings(): LemmySynchronizationSettings {
    return this.parseStoredObject<LemmySynchronizationSettings>(this.lemmySynchronizationSettingsKey, {
      username: '',
      purge: false,
      mode: SynchronizationMode.Own,
      customInstances: [],
      filterByReasons: false,
      reasonsFilter: [],
      includeHesitations: false,
      ignoreInstanceList: [],
      ignoreInstances: false,
    });
  }

  public set lemmySynchronizationSettings(settings: LemmySynchronizationSettings) {
    this.storeValue(this.lemmySynchronizationSettingsKey, settings);
  }

  public get censureListFilters(): CensureListFilters {
    return this.parseStoredObject<CensureListFilters>(this.censureListFiltersKey, {
      instances: [],
      onlyMatching: false,
      matchingReasons: [],
      includeGuaranteed: false,
      includeEndorsed: false,
      recursive: false,
    });
  }

  public set censureListFilters(filters: CensureListFilters) {
    this.storeValue(this.censureListFiltersKey, filters);
  }

  public get storedLanguage(): string | null {
    if (typeof localStorage === 'undefined') {
      return null;
    }

    return localStorage.getItem(this.storedLanguageKey);
  }

  public set storedLanguage(language: string | null) {
    if (typeof localStorage === 'undefined') {
      return;
    }

    if (language === null) {
      this.removeStoredValue(this.storedLanguageKey);
      return;
    }

    localStorage.setItem(this.storedLanguageKey, language);
  }

  private parseInstance(candidate: unknown): Instance | null {
    if (candidate === null || typeof candidate !== 'object' || Array.isArray(candidate)) {
      return null;
    }

    const entry = candidate as {anonymous?: unknown, name?: unknown, apiKey?: unknown};
    if (entry.anonymous === true) {
      return new AnonymousInstance();
    }
    if (typeof entry.name !== 'string' || !isValidDomain(entry.name) || typeof entry.apiKey !== 'string') {
      return null;
    }

    return new AuthenticatedInstance(entry.name, entry.apiKey);
  }

  private parseStored<T>(key: string): T | null {
    if (typeof localStorage === 'undefined') {
      return null;
    }
    const stored = localStorage.getItem(key);
    if (stored === null) {
      return null;
    }

    try {
      return JSON.parse(stored) as T;
    } catch {
      this.removeStoredValue(key);
      return null;
    }
  }

  private parseStoredObject<T extends object>(key: string, defaults: T): T {
    const stored = this.parseStored<Partial<T>>(key);
    if (stored === null || typeof stored !== 'object' || Array.isArray(stored)) {
      return defaults;
    }

    return {...defaults, ...stored};
  }

  private storeValue(key: string, value: unknown): void {
    if (typeof localStorage === 'undefined') {
      return;
    }

    try {
      localStorage.setItem(key, JSON.stringify(value));
    } catch {
      // Storage can be full or disabled. The app keeps working with in-memory state.
    }
  }

  private removeStoredValue(key: string): void {
    if (typeof localStorage === 'undefined') {
      return;
    }

    localStorage.removeItem(key);
  }
}
