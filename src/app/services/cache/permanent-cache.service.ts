import {Cache, CacheItem} from "./cache";
import {Injectable} from "@angular/core";

interface PartialItem<T> {
  date?: string;
  value: T;
}

@Injectable({
  providedIn: 'root',
})
export class PermanentCacheService implements Cache {
  private readonly prefix = 'app_cache';
  private readonly versionKey = 'app_cache_version';
  private readonly version = 2;

  constructor() {
    this.ensureVersion();
  }

  getItem<T>(key: string): CacheItem<T> {
    const empty: CacheItem<T> = {
      key: key,
      isHit: false,
      value: undefined,
    };

    if (typeof localStorage === 'undefined') {
      return empty;
    }

    const stored = localStorage.getItem(this.getKey(key));
    if (stored === null) {
      return empty;
    }

    let partialItem: PartialItem<T>;
    try {
      partialItem = JSON.parse(stored);
    } catch {
      this.removeByKey(key);
      return empty;
    }

    const item: CacheItem<T> = {
      key: key,
      isHit: true,
      value: partialItem.value,
      expiresAt: partialItem.date ? new Date(partialItem.date) : undefined,
    };

    if (item.expiresAt && Date.now() > item.expiresAt.getTime()) {
      this.remove(item);
      return empty;
    }

    return item;
  }

  public save(item: CacheItem<unknown>): void {
    if (typeof localStorage === 'undefined') {
      return;
    }

    const key = this.getKey(item.key);
    const payload = JSON.stringify({
      date: item.expiresAt ? item.expiresAt.toISOString() : undefined,
      value: item.value,
    });

    if (this.trySet(key, payload)) {
      return;
    }

    // Storage is full. Drop expired entries, then retry once, then give up on caching
    // rather than fail the request that triggered the write.
    this.sweepExpired();
    if (this.trySet(key, payload)) {
      return;
    }

    this.clear();
    this.trySet(key, payload);
  }

  public remove(item: CacheItem<unknown>): void {
    this.removeByKey(item.key);
  }

  public removeByKey(key: string): void {
    if (typeof localStorage === 'undefined') {
      return;
    }
    localStorage.removeItem(this.getKey(key));
  }

  public clear(): void {
    if (typeof localStorage === 'undefined') {
      return;
    }
    for (const key of Object.keys(localStorage)) {
      if (key.startsWith(`${this.prefix}.`)) {
        localStorage.removeItem(key);
      }
    }
  }

  public clearByPrefix(prefix: string): void {
    for (const key of this.getKeysByPrefix(prefix)) {
      this.removeByKey(key);
    }
  }

  public getKeysByPrefix(prefix: string): string[] {
    if (typeof localStorage === 'undefined') {
      return [];
    }
    const result: string[] = [];
    const fullPrefix = this.getKey(prefix);
    for (const key of Object.keys(localStorage)) {
      if (key.startsWith(fullPrefix)) {
        result.push(key.substring(this.prefix.length + 1));
      }
    }

    return result;
  }

  public sweepExpired(): void {
    if (typeof localStorage === 'undefined') {
      return;
    }

    for (const key of this.getKeysByPrefix('')) {
      const stored = localStorage.getItem(this.getKey(key));
      if (stored === null) {
        continue;
      }

      try {
        const item: PartialItem<unknown> = JSON.parse(stored);
        if (item.date && Date.now() > new Date(item.date).getTime()) {
          this.removeByKey(key);
        }
      } catch {
        this.removeByKey(key);
      }
    }
  }

  private ensureVersion(): void {
    if (typeof localStorage === 'undefined') {
      return;
    }

    try {
      if (localStorage.getItem(this.versionKey) === String(this.version)) {
        return;
      }
      this.clear();
      localStorage.setItem(this.versionKey, String(this.version));
    } catch {
      // Storage may be disabled. Nothing to migrate in that case.
    }
  }

  private trySet(key: string, payload: string): boolean {
    try {
      localStorage.setItem(key, payload);
      return true;
    } catch {
      return false;
    }
  }

  private getKey(key: string): string {
    return `${this.prefix}.${key}`;
  }
}
