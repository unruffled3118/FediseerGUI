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

/**
 * Secrets (API keys and the Mastodon token) live in sessionStorage so they are gone when the
 * browser session ends. localStorage keeps only non-secret preferences and account names.
 */
@Injectable({
  providedIn: 'root'
})
export class DatabaseService {
  private readonly storedInstanceKey = 'instance';
  private readonly accountKeysKey = 'account_keys';
  private readonly mastodonTokenKey = 'mastodon_oauth_token';
  private readonly lemmySynchronizationSettingsKey = 'sync_settings_lemmy';
  private readonly mastodonSynchronizationSettingsKey = 'sync_settings_mstdn';
  private readonly censureListFiltersKey = 'censure_list_filters';
  private readonly availableAccountsKey = 'available_accounts';
  private readonly storedLanguageKey = 'language';
  private readonly storedThemeKey = 'theme';

  // The Lemmy password is kept in memory only. It must not survive a reload or a tab session.
  private lemmyPasswordValue: string | null = null;

  private readonly _availableAccountsObservable: BehaviorSubject<Instance[]>;

  constructor() {
    this.migrateLegacyStorage();
    this._availableAccountsObservable = new BehaviorSubject<Instance[]>(this.availableAccounts);
  }

  public get availableAccountsObservable(): Observable<Instance[]> {
    return this._availableAccountsObservable;
  }

  public get availableAccounts(): Instance[] {
    const stored = this.parseStored<unknown>(this.availableAccountsKey);
    const keys = this.getSessionAccountKeys();
    const names = Array.isArray(stored)
      ? stored.filter((name): name is string => typeof name === 'string' && isValidDomain(name))
      : [];

    const accounts: Instance[] = [];
    for (const name of names) {
      const apiKey = keys[name];
      if (typeof apiKey === 'string' && apiKey.length > 0) {
        accounts.push(new AuthenticatedInstance(name, apiKey));
      }
    }

    if (accounts.length === 0) {
      const currentInstance = this.getStoredInstance();
      if (currentInstance !== null && !currentInstance.anonymous) {
        this.availableAccounts = [currentInstance];
        return [currentInstance];
      }
    }

    return accounts;
  }

  public set availableAccounts(instances: Instance[]) {
    const names: string[] = [];
    const keys: Record<string, string> = {};
    for (const instance of instances) {
      if (instance.anonymous || !isValidDomain(instance.name)) {
        continue;
      }
      if (typeof instance.apiKey !== 'string' || instance.apiKey.length === 0) {
        continue;
      }
      if (!names.includes(instance.name)) {
        names.push(instance.name);
      }
      keys[instance.name] = instance.apiKey;
    }

    this.storeValue(this.availableAccountsKey, names);
    this.storeSession(this.accountKeysKey, keys);
    this._availableAccountsObservable?.next(
      instances.filter(instance => !instance.anonymous && names.includes(instance.name)),
    );
  }

  public addAvailableAccount(instance: Instance): void {
    const availableAccounts = this.availableAccounts;
    if (availableAccounts.map(account => account.name).includes(instance.name)) {
      return;
    }
    availableAccounts.push(instance);
    this.availableAccounts = availableAccounts;
  }

  public removeAvailableAccount(instance: Instance | string): void {
    const name = typeof instance === 'string' ? instance : instance.name;
    this.availableAccounts = this.availableAccounts.filter(account => account.name !== name);
  }

  public getStoredInstance(): Instance | null {
    const parsed = this.parseInstance(this.parseSession<unknown>(this.storedInstanceKey));
    if (parsed === null) {
      this.removeSession(this.storedInstanceKey);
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
    this.storeSession(this.storedInstanceKey, instance);
  }

  public removeStoredInstance(): void {
    this.removeSession(this.storedInstanceKey);
  }

  public get mastodonSynchronizationSettings(): MastodonSynchronizationSettings {
    const settings = this.parseStoredObject<MastodonSynchronizationSettings>(this.mastodonSynchronizationSettingsKey, {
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

    if (settings.oauthToken) {
      // Migrate a token that older versions persisted.
      this.storeSession(this.mastodonTokenKey, settings.oauthToken);
      settings.oauthToken = undefined;
      this.storeValue(this.mastodonSynchronizationSettingsKey, this.withoutMastodonSecrets(settings));
    }

    settings.oauthToken = this.parseSession<string>(this.mastodonTokenKey) ?? undefined;

    return settings;
  }

  public set mastodonSynchronizationSettings(settings: MastodonSynchronizationSettings) {
    this.storeValue(this.mastodonSynchronizationSettingsKey, this.withoutMastodonSecrets(settings));
    if (settings.oauthToken) {
      this.storeSession(this.mastodonTokenKey, settings.oauthToken);
    } else {
      this.removeSession(this.mastodonTokenKey);
    }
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

  /** The theme is a display preference, so it outlives the tab but never leaves this browser. */
  public get storedTheme(): string | null {
    if (typeof localStorage === 'undefined') {
      return null;
    }

    return localStorage.getItem(this.storedThemeKey);
  }

  public set storedTheme(theme: string | null) {
    if (typeof localStorage === 'undefined') {
      return;
    }

    if (theme === null) {
      this.removeStoredValue(this.storedThemeKey);
      return;
    }

    localStorage.setItem(this.storedThemeKey, theme);
  }

  private migrateLegacyStorage(): void {
    if (typeof localStorage === 'undefined' || typeof sessionStorage === 'undefined') {
      return;
    }

    const legacyInstance = localStorage.getItem(this.storedInstanceKey);
    if (legacyInstance !== null) {
      if (sessionStorage.getItem(this.storedInstanceKey) === null) {
        sessionStorage.setItem(this.storedInstanceKey, legacyInstance);
      }
      localStorage.removeItem(this.storedInstanceKey);
    }

    const legacyAccounts = this.parseStored<unknown>(this.availableAccountsKey);
    if (!Array.isArray(legacyAccounts) || legacyAccounts.every(entry => typeof entry === 'string')) {
      return;
    }

    const names: string[] = [];
    const keys = this.getSessionAccountKeys();
    for (const entry of legacyAccounts) {
      if (entry === null || typeof entry !== 'object') {
        continue;
      }

      const candidate = entry as {name?: unknown, apiKey?: unknown, anonymous?: unknown};
      if (candidate.anonymous === true) {
        continue;
      }
      if (typeof candidate.name !== 'string' || !isValidDomain(candidate.name)) {
        continue;
      }
      if (!names.includes(candidate.name)) {
        names.push(candidate.name);
      }
      if (typeof candidate.apiKey === 'string' && candidate.apiKey.length > 0) {
        keys[candidate.name] = candidate.apiKey;
      }
    }

    this.storeValue(this.availableAccountsKey, names);
    this.storeSession(this.accountKeysKey, keys);
  }

  private withoutMastodonSecrets(settings: MastodonSynchronizationSettings): MastodonSynchronizationSettings {
    const {oauthToken, oauthClientId, oauthClientSecret, ...rest} = settings;

    return rest;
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

  private getSessionAccountKeys(): Record<string, string> {
    const stored = this.parseSession<Record<string, string>>(this.accountKeysKey);
    if (stored === null || typeof stored !== 'object' || Array.isArray(stored)) {
      return {};
    }

    const keys: Record<string, string> = {};
    for (const [domain, apiKey] of Object.entries(stored)) {
      if (isValidDomain(domain) && typeof apiKey === 'string' && apiKey.length > 0) {
        keys[domain] = apiKey;
      }
    }

    return keys;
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

  private parseSession<T>(key: string): T | null {
    if (typeof sessionStorage === 'undefined') {
      return null;
    }
    const stored = sessionStorage.getItem(key);
    if (stored === null) {
      return null;
    }

    try {
      return JSON.parse(stored) as T;
    } catch {
      this.removeSession(key);
      return null;
    }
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

  private storeSession(key: string, value: unknown): void {
    if (typeof sessionStorage === 'undefined') {
      return;
    }

    try {
      sessionStorage.setItem(key, JSON.stringify(value));
    } catch {
      // Session storage can be disabled. The in-memory state still works for this page.
    }
  }

  private removeStoredValue(key: string): void {
    if (typeof localStorage === 'undefined') {
      return;
    }

    localStorage.removeItem(key);
  }

  private removeSession(key: string): void {
    if (typeof sessionStorage === 'undefined') {
      return;
    }

    sessionStorage.removeItem(key);
  }
}
