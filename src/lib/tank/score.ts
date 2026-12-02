import type { Difficulty, EnemyKind } from "./constants.ts";

export const POINTS: Record<EnemyKind, number> = {
  basic: 100,
  fast: 200,
  power: 300,
  armor: 400,
  amphi: 300,
  boss: 2000,
};

export type DiffMap = { classic: number; easy: number };

export const HI_KEY = "tinytap-tank-hi";
export const PROGRESS_KEY = "tinytap-tank-progress";
/** 每一關拿過最多幾顆星（新的 key，舊紀錄不受影響） */
export const STARS_KEY = "tinytap-tank-stars";

function parseObject(raw: string | null): Record<string, unknown> | null {
  if (!raw) return null;
  try {
    const v: unknown = JSON.parse(raw);
    if (typeof v !== "object" || v === null || Array.isArray(v)) return null;
    return v as Record<string, unknown>;
  } catch {
    return null;
  }
}

/** 最高分：壞資料、非有限數字或負數 → 0 */
export function parseHiScores(raw: string | null): DiffMap {
  const o = parseObject(raw);
  const pick = (v: unknown) => (typeof v === "number" && Number.isFinite(v) && v >= 0 ? v : 0);
  return { classic: pick(o?.classic), easy: pick(o?.easy) };
}

export function mergeHiScore(map: DiffMap, diff: Difficulty, score: number): DiffMap {
  return score > map[diff] ? { ...map, [diff]: score } : { ...map };
}

/** 最遠到達關卡（1 起算）：壞資料、非整數或 < 1 → 1 */
export function parseProgress(raw: string | null): DiffMap {
  const o = parseObject(raw);
  const pick = (v: unknown) => (typeof v === "number" && Number.isInteger(v) && v >= 1 ? v : 1);
  return { classic: pick(o?.classic), easy: pick(o?.easy) };
}

export function mergeProgress(map: DiffMap, diff: Difficulty, stage: number): DiffMap {
  return stage > map[diff] ? { ...map, [diff]: stage } : { ...map };
}

/** 每個難度一個陣列：索引 = 關卡 - 1，值 = 拿過最多幾顆星（0～3） */
export type StarMap = { classic: number[]; easy: number[] };

/** 壞資料 → 空陣列；每一格不是 0～3 的整數就當 0 */
export function parseStageStars(raw: string | null): StarMap {
  const o = parseObject(raw);
  const pick = (v: unknown): number[] =>
    Array.isArray(v) ? v.map((n) => (typeof n === "number" && Number.isInteger(n) && n >= 0 && n <= 3 ? n : 0)) : [];
  return { classic: pick(o?.classic), easy: pick(o?.easy) };
}

/** 只會變多不會變少；stage 為 1 起算 */
export function mergeStageStars(map: StarMap, diff: Difficulty, stage: number, stars: number): StarMap {
  const list = [...map[diff]];
  while (list.length < stage) list.push(0);
  list[stage - 1] = Math.max(list[stage - 1], Math.max(0, Math.min(3, Math.floor(stars))));
  return { ...map, [diff]: list };
}

export function totalStars(list: readonly number[]): number {
  return list.reduce((sum, n) => sum + n, 0);
}
