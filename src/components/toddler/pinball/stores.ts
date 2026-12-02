/**
 * 兩個彈珠台存在 localStorage 的紀錄，包成 useSyncExternalStore 可以訂閱的樣子。
 */
import { SPACE_BEST_KEY, parseBestScore } from "@/lib/pinball/records";
import {
  STICKER_BOOK_KEY,
  parseStickerBook,
  type StickerBook,
} from "@/lib/pinball/nightMarketRewards";

function createStore<T>(
  key: string,
  parse: (raw: string | null) => T,
  serialize: (value: T) => string,
  empty: T
) {
  let cache: T | null = null;
  const listeners = new Set<() => void>();
  const get = (): T => {
    if (cache === null) {
      try {
        cache = parse(localStorage.getItem(key));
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
    set: (next: T) => {
      cache = next;
      try {
        localStorage.setItem(key, serialize(next));
      } catch {
        // localStorage 可能已滿或無法使用，至少這次遊玩期間還記得
      }
      listeners.forEach((l) => l());
    },
  };
}

/** 太空彈珠台的最高分 */
export const spaceBestStore = createStore<number>(SPACE_BEST_KEY, parseBestScore, String, 0);

const EMPTY_BOOK: StickerBook = {};

/** 夜市彈珠台的貼紙收集簿 */
export const stickerBookStore = createStore<StickerBook>(
  STICKER_BOOK_KEY,
  parseStickerBook,
  (book) => JSON.stringify(book),
  EMPTY_BOOK
);
