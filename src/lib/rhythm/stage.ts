/**
 * 舞台熱度：打中越多舞台越熱鬧（純函式）。
 * 跟連擊不一樣，沒打到只會降一點溫，不會一下子全部熄掉。
 */

import type { Judgement } from "./judge.ts";

export const HEAT_MAX = 100;
export const HEAT_GAIN: Record<Judgement, number> = { perfect: 3, good: 2, miss: -10 };
/** 熱度到這些值時升到 1、2、3 級 */
export const HEAT_THRESHOLDS = [20, 45, 75] as const;

export type HeatLevel = 0 | 1 | 2 | 3;

export function heatAfter(heat: number, j: Judgement): number {
  return Math.max(0, Math.min(HEAT_MAX, heat + HEAT_GAIN[j]));
}

/** 0 = 平常；1 = 彩色聚光燈；2 = 地板亮燈、音符飄；3 = 煙火 */
export function heatLevel(heat: number): HeatLevel {
  let level = 0;
  for (const t of HEAT_THRESHOLDS) if (heat >= t) level++;
  return level as HeatLevel;
}

/** 連擊里程碑：每 10 連擊一次；回傳這次命中是不是剛好踩到（combo 是命中後的值） */
export function isComboMilestone(combo: number): boolean {
  return combo >= 10 && combo % 10 === 0;
}

/**
 * 這一拍是不是該放煙火：只有最熱的時候，每兩拍一發。
 * beatIndex 是從第一顆音符起算的拍數（整數）。
 */
export function fireworkOnBeat(level: HeatLevel, beatIndex: number): boolean {
  return level >= 3 && beatIndex >= 0 && beatIndex % 2 === 0;
}
