/**
 * 存在 localStorage 的兩份進度（圖鑑、星星與魚餌），包成 useSyncExternalStore 可以訂閱的樣子。
 */
import { emptyProgress, loadProgress, saveProgress, type FishingProgress } from "@/lib/fishing/bait";
import { emptyDex, loadDex, saveDex, type FishDex } from "@/lib/fishing/fishDex";

function createStore<T>(load: () => T, save: (value: T) => void, empty: T) {
  let cache: T | null = null;
  const listeners = new Set<() => void>();
  const get = (): T => {
    if (cache === null) cache = load();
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
    set: (next: T) => {
      cache = next;
      save(next);
      listeners.forEach((l) => l());
    },
  };
}

export const dexStore = createStore<FishDex>(loadDex, saveDex, emptyDex());
export const progressStore = createStore<FishingProgress>(loadProgress, saveProgress, emptyProgress());
