/**
 * 動物樂團存在 localStorage 的東西：各首歌的最佳紀錄、選的佈景。
 * 包成 useSyncExternalStore 可以訂閱的樣子。
 */
import { DIFFICULTIES, type Difficulty } from "@/lib/rhythm/chart";
import type { SongResult } from "@/lib/rhythm/judge";
import { ALL_SONGS } from "@/lib/rhythm/songs";

const BEST_KEY = "tinytap-rhythm-best";
const SCENE_KEY = "tinytap-rhythm-scene";

export type BestMap = Record<string, SongResult>;
export const EMPTY_BEST: BestMap = {};

export const DIFFICULTY_ORDER = Object.keys(DIFFICULTIES) as Difficulty[];
export const bestKey = (songId: string, d: Difficulty) => `${songId}:${d}`;
/** 算星星總數時要看的所有「歌曲:難度」 */
export const ALL_KEYS = ALL_SONGS.flatMap((s) => DIFFICULTY_ORDER.map((d) => bestKey(s.id, d)));

let bestCache: BestMap | null = null;
let sceneCache: string | null = null;
const listeners = new Set<() => void>();

export function subscribeStore(cb: () => void) {
  listeners.add(cb);
  return () => {
    listeners.delete(cb);
  };
}

export function getBest(): BestMap {
  if (bestCache === null) {
    bestCache = {};
    try {
      const raw = localStorage.getItem(BEST_KEY);
      const parsed: unknown = raw ? JSON.parse(raw) : null;
      if (parsed && typeof parsed === "object") bestCache = parsed as BestMap;
    } catch {
      // 壞掉的紀錄當作沒有
    }
  }
  return bestCache;
}

export function getScene(): string {
  if (sceneCache === null) {
    try {
      sceneCache = localStorage.getItem(SCENE_KEY) ?? "";
    } catch {
      sceneCache = "";
    }
  }
  return sceneCache;
}

function store(key: string, value: string) {
  try {
    localStorage.setItem(key, value);
  } catch {
    // 存不了（已滿、無痕模式）就只在這次遊玩期間有效
  }
  listeners.forEach((l) => l());
}

export function saveBest(next: BestMap) {
  bestCache = next;
  store(BEST_KEY, JSON.stringify(next));
}

export function saveScene(id: string) {
  sceneCache = id;
  store(SCENE_KEY, id);
}
