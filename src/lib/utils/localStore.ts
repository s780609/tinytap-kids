/** 存在 localStorage 的一份資料，包成 useSyncExternalStore 可以訂閱的樣子 */
export function createStore<T>(key: string, parse: (raw: unknown) => T, empty: T) {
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
