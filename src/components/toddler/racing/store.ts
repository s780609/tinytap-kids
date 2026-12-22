/**
 * 賽車的進度（存錢筒、星星、選的車和賽道）包成 useSyncExternalStore 可以訂閱的樣子。
 */
import { emptySave, loadSave, storeSave, type RacingSave } from "@/lib/racing/progress";

const EMPTY = emptySave();
let cache: RacingSave | null = null;
const listeners = new Set<() => void>();

export const saveStore = {
  get(): RacingSave {
    if (cache === null) cache = loadSave();
    return cache;
  },
  /** 伺服器端與第一次 hydrate 用的固定值 */
  getServer: (): RacingSave => EMPTY,
  subscribe(cb: () => void) {
    listeners.add(cb);
    return () => {
      listeners.delete(cb);
    };
  },
  set(next: RacingSave) {
    if (next === cache) return;
    cache = next;
    storeSave(next);
    listeners.forEach((l) => l());
  },
};
