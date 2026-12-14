import {DatabaseService} from "./database.service";
import {AuthenticatedInstance} from "../user/authenticated-instance";

describe('DatabaseService', () => {
  let service: DatabaseService;

  beforeEach(() => {
    localStorage.clear();
    sessionStorage.clear();
    service = new DatabaseService();
  });

  afterEach(() => {
    localStorage.clear();
    sessionStorage.clear();
  });

  it('ignores a corrupt stored instance and removes it', () => {
    sessionStorage.setItem('instance', '{not json');

    expect(service.getStoredInstance()).toBeNull();
    expect(sessionStorage.getItem('instance')).toBeNull();
  });

  it('rejects a stored instance whose domain is not a bare hostname', () => {
    sessionStorage.setItem('instance', JSON.stringify({
      name: 'lemmy.world@evil.example',
      apiKey: 'key',
      anonymous: false,
    }));

    expect(service.getStoredInstance()).toBeNull();
    expect(sessionStorage.getItem('instance')).toBeNull();
  });

  it('reads a valid stored instance from the session', () => {
    sessionStorage.setItem('instance', JSON.stringify({
      name: 'lemmy.world',
      apiKey: 'key',
      anonymous: false,
    }));

    const instance = service.getStoredInstance();

    expect(instance?.name).toBe('lemmy.world');
    expect(instance?.apiKey).toBe('key');
    expect(instance?.anonymous).toBeFalse();
  });

  it('migrates a legacy localStorage instance and removes it from localStorage', () => {
    localStorage.setItem('instance', JSON.stringify({
      name: 'lemmy.world',
      apiKey: 'legacy-key',
      anonymous: false,
    }));

    const migrated = new DatabaseService();

    expect(migrated.getStoredInstance()?.apiKey).toBe('legacy-key');
    expect(localStorage.getItem('instance')).toBeNull();
    expect(sessionStorage.getItem('instance')).not.toBeNull();
  });

  it('stores account names in localStorage and keys in sessionStorage', () => {
    service.addAvailableAccount(new AuthenticatedInstance('lemmy.world', 'secret'));

    expect(JSON.parse(localStorage.getItem('available_accounts')!)).toEqual(['lemmy.world']);
    expect(localStorage.getItem('account_keys')).toBeNull();
    expect(sessionStorage.getItem('account_keys')).toContain('secret');
    expect(service.availableAccounts[0].apiKey).toBe('secret');
  });

  it('stores the key in localStorage too when the login is remembered', () => {
    service.rememberLogin = true;
    service.addAvailableAccount(new AuthenticatedInstance('lemmy.world', 'secret'));

    expect(localStorage.getItem('account_keys_persistent')).toContain('secret');
    expect(JSON.parse(sessionStorage.getItem('account_keys')!)).toEqual({'lemmy.world': 'secret'});
  });

  it('restores a remembered account in a fresh tab', () => {
    service.rememberLogin = true;
    service.addAvailableAccount(new AuthenticatedInstance('lemmy.world', 'secret'));
    sessionStorage.clear();

    const freshTab = new DatabaseService();

    expect(freshTab.availableAccounts.map(account => account.name)).toEqual(['lemmy.world']);
    expect(freshTab.availableAccounts[0].apiKey).toBe('secret');
  });

  it('restores a remembered current instance in a fresh tab', () => {
    service.rememberLogin = true;
    service.setStoredInstance(new AuthenticatedInstance('lemmy.world', 'secret'));
    sessionStorage.clear();

    const freshTab = new DatabaseService();

    expect(freshTab.getStoredInstance()?.apiKey).toBe('secret');
  });

  it('forgets the persisted key when the opt-in is switched off', () => {
    service.rememberLogin = true;
    service.addAvailableAccount(new AuthenticatedInstance('lemmy.world', 'secret'));
    service.setStoredInstance(new AuthenticatedInstance('lemmy.world', 'secret'));

    service.rememberLogin = false;

    expect(localStorage.getItem('remember_login')).toBeNull();
    expect(localStorage.getItem('account_keys_persistent')).toBeNull();
    expect(localStorage.getItem('instance_persistent')).toBeNull();
  });

  it('clears the remembered instance when the current instance is removed', () => {
    service.rememberLogin = true;
    service.setStoredInstance(new AuthenticatedInstance('lemmy.world', 'secret'));

    service.removeStoredInstance();

    expect(sessionStorage.getItem('instance')).toBeNull();
    expect(localStorage.getItem('instance_persistent')).toBeNull();
  });

  it('keeps the Mastodon token out of localStorage', () => {
    const settings = service.mastodonSynchronizationSettings;
    settings.oauthToken = 'secret-token';
    service.mastodonSynchronizationSettings = settings;

    expect(localStorage.getItem('sync_settings_mstdn') ?? '').not.toContain('secret-token');
    expect(sessionStorage.getItem('mastodon_oauth_token')).toContain('secret-token');
    expect(service.mastodonSynchronizationSettings.oauthToken).toBe('secret-token');
  });

  it('falls back to defaults for corrupt settings', () => {
    localStorage.setItem('sync_settings_lemmy', '{oops');

    expect(service.lemmySynchronizationSettings.username).toBe('');
  });
});
