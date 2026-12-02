/**
 * 小小廚房存在 localStorage 的兩份資料（點餐紀錄、作品收藏），
 * 包成 useSyncExternalStore 可以訂閱的樣子。
 */
import {
  GALLERY_KEY,
  STATS_KEY,
  emptyStats,
  parseGallery,
  parseStats,
  type Creation,
  type KitchenStats,
} from "@/lib/kitchen/kitchen";

function createStore<T>(key: string, parse: (raw: unknown) => T, empty: T) {
  let cache: T | null = null;
  const listeners = new Set<() => void>();
  const get = (): T => {
    if (cache === null) {
      try {
        const raw = localStorage.getItem(key);
        cache = parse(raw ? JSON.parse(raw) : null);
      } catch {
        cache = empty;
      }
    }
    return cache;
  };
  return {
    get,
    /** 伺服器端與第一次 hydrate 用的固定值 */
    getServer: (): T => empty,
    subscribe: (cb: () => void) => {
      listeners.add(cb);
      return () => {
        listeners.delete(cb);
      };
    },
    update: (fn: (value: T) => T) => {
      cache = fn(get());
      try {
        localStorage.setItem(key, JSON.stringify(cache));
      } catch {
        // 存不了（無痕模式、空間滿）就只留在記憶體
      }
      listeners.forEach((l) => l());
    },
  };
}

export const statsStore = createStore<KitchenStats>(STATS_KEY, parseStats, emptyStats());
export const galleryStore = createStore<Creation[]>(GALLERY_KEY, parseGallery, []);
