/** 坦克大戰：過關獎勵分與星等（純函式） */
import { T, GRID_N } from "./constants.ts";
import type { BonusId, GameState, StageResult } from "./constants.ts";
import { BASE_RING } from "./terrain.ts";

export const BONUS_NO_DEATH = 1000;
export const BONUS_BASE = 300;
/** 比標準時間每快 1 秒的分數與上限 */
export const BONUS_PER_SECOND = 10;
export const BONUS_TIME_MAX = 1000;
/** 連續無傷：從第 2 關起每關加「連續關數 × 200」，最多算 5 關 */
export const BONUS_STREAK_STEP = 200;
export const BONUS_STREAK_CAP = 5;

/** 標準過關時間（tick）：每台敵車 4.5 秒＋45 秒，大魔王關再加 30 秒 */
export function parTicksFor(queueLength: number, hasBoss: boolean): number {
  return queueLength * 270 + 2700 + (hasBoss ? 1800 : 0);
}

/** 基地外圈 8 個子格是不是都還在（磚或鋼都算） */
export function baseRingIntact(grid: Uint8Array): boolean {
  return BASE_RING.every(([c, r]) => {
    const v = grid[r * GRID_N + c];
    return v === T.BRICK || v === T.STEEL;
  });
}

/**
 * 過關結算：只看這一關的死亡數、花的時間、基地外圈與帶進來的連續無傷關數。
 * tick = 最後一台敵車被打倒的時間（預設用 s.tick）。
 */
export function computeResult(
  s: Pick<GameState, "tick" | "parTicks" | "deaths" | "streak" | "grid">,
  tick: number = s.tick
): StageResult {
  const seconds = Math.floor(tick / 60);
  const parSeconds = Math.floor(s.parTicks / 60);
  const noDeath = s.deaths === 0;
  const baseIntact = baseRingIntact(s.grid);
  const fast = tick <= s.parTicks;
  const streak = noDeath ? s.streak + 1 : 0;
  const bonuses: { id: BonusId; points: number }[] = [];
  if (noDeath) bonuses.push({ id: "noDeath", points: BONUS_NO_DEATH });
  if (baseIntact) bonuses.push({ id: "base", points: BONUS_BASE });
  if (fast) {
    const points = Math.min(BONUS_TIME_MAX, (parSeconds - seconds) * BONUS_PER_SECOND);
    if (points > 0) bonuses.push({ id: "time", points });
  }
  if (streak >= 2) bonuses.push({ id: "streak", points: Math.min(streak, BONUS_STREAK_CAP) * BONUS_STREAK_STEP });
  const bonusTotal = bonuses.reduce((sum, b) => sum + b.points, 0);
  const stars = (1 + (noDeath ? 1 : 0) + (fast ? 1 : 0)) as 1 | 2 | 3;
  return { seconds, parSeconds, noDeath, baseIntact, fast, streak, bonuses, bonusTotal, stars };
}
