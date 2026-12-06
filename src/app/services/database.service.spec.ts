import {DatabaseService} from "./database.service";

describe('DatabaseService', () => {
  let service: DatabaseService;

  beforeEach(() => {
    localStorage.clear();
    service = new DatabaseService();
  });

  afterEach(() => {
    localStorage.clear();
  });

  it('ignores a corrupt stored instance and removes it', () => {
    localStorage.setItem('instance', '{not json');

    expect(service.getStoredInstance()).toBeNull();
    expect(localStorage.getItem('instance')).toBeNull();
  });

  it('rejects a stored instance whose domain is not a bare hostname', () => {
    localStorage.setItem('instance', JSON.stringify({
      name: 'lemmy.world@evil.example',
      apiKey: 'key',
      anonymous: false,
    }));

    expect(service.getStoredInstance()).toBeNull();
    expect(localStorage.getItem('instance')).toBeNull();
  });

  it('reads a valid stored instance', () => {
    localStorage.setItem('instance', JSON.stringify({
      name: 'lemmy.world',
      apiKey: 'key',
      anonymous: false,
    }));

    const instance = service.getStoredInstance();

    expect(instance?.name).toBe('lemmy.world');
    expect(instance?.apiKey).toBe('key');
    expect(instance?.anonymous).toBeFalse();
  });

  it('falls back to defaults for corrupt settings', () => {
    localStorage.setItem('sync_settings_lemmy', '{oops');

    expect(service.lemmySynchronizationSettings.username).toBe('');
  });
});
