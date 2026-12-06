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
