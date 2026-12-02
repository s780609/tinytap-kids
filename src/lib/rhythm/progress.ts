/**
 * 收集進度：把各歌各難度的最佳星數加起來，解鎖舞台佈景與來幫忙的動物朋友（純函式）。
 * 最佳紀錄的儲存格式不變：{ "歌曲 id:難度": { stars, score, … } }。
 */

export type UnlockKind = "scene" | "guest";

export interface Unlock {
  id: string;
  kind: UnlockKind;
  /** 需要的星星總數；0 = 一開始就有 */
  stars: number;
  name: string;
  emoji: string;
}

/** 依需要的星數由少到多。全部用「慢慢」拿滿三顆星（12 首 × 3）就能收集完 */
export const UNLOCKS: Unlock[] = [
  { id: "night", kind: "scene", stars: 0, name: "星空劇場", emoji: "🌙" },
  { id: "rabbit", kind: "guest", stars: 3, name: "兔子", emoji: "🐰" },
  { id: "beach", kind: "scene", stars: 6, name: "海邊夕陽", emoji: "🏖️" },
  { id: "frog", kind: "guest", stars: 10, name: "青蛙", emoji: "🐸" },
  { id: "forest", kind: "scene", stars: 14, name: "森林音樂會", emoji: "🌲" },
  { id: "fox", kind: "guest", stars: 19, name: "狐狸", emoji: "🦊" },
  { id: "snow", kind: "scene", stars: 24, name: "雪地極光", emoji: "❄️" },
  { id: "panda", kind: "guest", stars: 30, name: "熊貓", emoji: "🐼" },
  { id: "space", kind: "scene", stars: 36, name: "太空舞台", emoji: "🚀" },
];

export const DEFAULT_SCENE = "night";

const clampStars = (v: unknown): number =>
  typeof v === "number" && Number.isFinite(v) ? Math.max(0, Math.min(3, Math.floor(v))) : 0;

/**
 * 星星總數。keys 是目前存在的「歌曲 id:難度」；紀錄裡其他的 key、壞掉的資料都不算，
 * 每筆星數夾在 0～3。
 */
export function totalStars(best: Record<string, unknown>, keys: readonly string[]): number {
  let sum = 0;
  for (const key of keys) {
    const rec = best[key];
    if (rec && typeof rec === "object") sum += clampStars((rec as { stars?: unknown }).stars);
  }
  return sum;
}

export function unlockedList(stars: number, kind?: UnlockKind): Unlock[] {
  return UNLOCKS.filter((u) => u.stars <= stars && (kind === undefined || u.kind === kind));
}

export function isUnlocked(id: string, stars: number): boolean {
  return UNLOCKS.some((u) => u.id === id && u.stars <= stars);
}

/** 星星從 before 變成 after 時新解鎖的東西（沒變多就是空的） */
export function newUnlocks(before: number, after: number): Unlock[] {
  return UNLOCKS.filter((u) => u.stars > before && u.stars <= after);
}

/** 下一個還沒解鎖的；全部解鎖了回傳 null */
export function nextUnlock(stars: number): Unlock | null {
  return UNLOCKS.find((u) => u.stars > stars) ?? null;
}

/** 往下一個解鎖的進度 [0, 1]（以上一個門檻為起點）；全部解鎖了是 1 */
export function unlockProgress(stars: number): number {
  const next = nextUnlock(stars);
  if (!next) return 1;
  const prev = unlockedList(stars).reduce((m, u) => Math.max(m, u.stars), 0);
  return Math.max(0, Math.min(1, (stars - prev) / (next.stars - prev)));
}

/** 存起來的佈景 id 還沒解鎖（或不認得）就退回預設佈景 */
export function resolveScene(saved: string | null | undefined, stars: number): string {
  if (saved && UNLOCKS.some((u) => u.id === saved && u.kind === "scene" && u.stars <= stars)) return saved;
  return DEFAULT_SCENE;
}
