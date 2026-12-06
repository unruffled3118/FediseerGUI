import {Cache, CacheItem} from "./cache";
import {PermanentCacheService} from "./permanent-cache.service";
import {RuntimeCacheService} from "./runtime-cache.service";

describe('cache services', () => {
  const implementations: {name: string, create: () => Cache}[] = [
    {name: 'PermanentCacheService', create: () => new PermanentCacheService()},
    {name: 'RuntimeCacheService', create: () => new RuntimeCacheService()},
  ];

  for (const implementation of implementations) {
    describe(implementation.name, () => {
      let cache: Cache;

      beforeEach(() => {
        localStorage.clear();
        cache = implementation.create();
      });

      const save = (key: string, value: string): void => {
        const item: CacheItem<string> = {
          key: key,
          isHit: true,
          value: value,
          expiresAt: new Date(new Date().getTime() + 60_000),
        };
        cache.save(item);
      };

      it('returns logical keys when searching by prefix', () => {
        save('api.censures_by_instances60.lemmy.world.1', 'a');
        save('api.censures_by_instances60.lemmy.world.2', 'b');
        save('api.hesitations_by_instances60.lemmy.world.1', 'c');

        expect(cache.getKeysByPrefix('api.censures_by_instances').sort()).toEqual([
          'api.censures_by_instances60.lemmy.world.1',
          'api.censures_by_instances60.lemmy.world.2',
        ]);
      });

      it('removes an entry by its logical key', () => {
        save('api.censures_by_instances60.lemmy.world.1', 'a');

        cache.removeByKey('api.censures_by_instances60.lemmy.world.1');

        expect(cache.getItem('api.censures_by_instances60.lemmy.world.1').isHit).toBeFalse();
      });

      it('clears every entry matching a prefix', () => {
        save('api.censures_by_instances60.lemmy.world.1', 'a');
        save('api.censures_by_instances60.lemmy.world.2', 'b');
        save('api.safelist120.{}', 'c');

        cache.clearByPrefix('api.censures_by_instances');

        expect(cache.getKeysByPrefix('api.censures_by_instances')).toEqual([]);
        expect(cache.getKeysByPrefix('api.safelist')).toEqual(['api.safelist120.{}']);
      });
    });
  }

  it('sweeps expired permanent entries', () => {
    const permanent = new PermanentCacheService();
    localStorage.setItem('app_cache.api.tags', JSON.stringify({
      date: new Date(Date.now() - 1_000).toISOString(),
      value: ['old'],
    }));

    permanent.sweepExpired();

    expect(localStorage.getItem('app_cache.api.tags')).toBeNull();
  });
});
