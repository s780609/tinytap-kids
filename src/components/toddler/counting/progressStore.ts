/**
 * 數一數的進度（星星、貼紙、上次玩到哪一關）存在 localStorage，
 * 包成 useSyncExternalStore 可以訂閱的樣子。
 */
import { PROGRESS_KEY, emptyProgress, parseProgress, type Progress } from "@/lib/counting/counting";

const EMPTY = emptyProgress();
let cache: Progress | null = null;
const listeners = new Set<() => void>();

function load(): Progress {
  try {
    const raw = localStorage.getItem(PROGRESS_KEY);
    return parseProgress(raw ? JSON.parse(raw) : null);
  } catch {
    return emptyProgress();
  }
}

export const progressStore = {
  get(): Progress {
    if (cache === null) cache = load();
    return cache;
  },
  /** 伺服器端與第一次 hydrate 用的固定值 */
  getServer(): Progress {
    return EMPTY;
  },
  subscribe(cb: () => void) {
    listeners.add(cb);
    return () => {
      listeners.delete(cb);
    };
  },
  update(fn: (p: Progress) => Progress) {
    cache = fn(progressStore.get());
    try {
      localStorage.setItem(PROGRESS_KEY, JSON.stringify(cache));
    } catch {
      // 存不了（無痕模式、空間滿）就只留在記憶體
    }
    listeners.forEach((l) => l());
  },
};
