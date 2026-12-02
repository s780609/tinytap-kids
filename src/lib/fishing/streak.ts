/**
 * 連續釣到的獎勵：連續釣到 STREAK_GOAL 次（魚、稀有獵物、寶箱都算），
 * 就會有一隻亮晶晶的稀有朋友從池邊游進來。
 * 釣到垃圾會從頭數（不罵人，只是格子悄悄清空）；用磁鐵餌時垃圾是想要的，所以也算。
 * 只是這一次遊玩的小樂趣，不存檔。
 */

import { CATCH_TYPES, getCatchType, type CatchKind } from "./fishingLogic.ts";
import { baitLikes, type Bait } from "./bait.ts";

/** 連續幾次給一次獎勵 */
export const STREAK_GOAL = 3;

/** 獎勵會游進來的稀有朋友 */
export const LUCKY_KINDS: CatchKind[] = CATCH_TYPES.filter((c) => c.isRare).map((c) => c.kind);

/** 這一次釣到的算不算「連續」：不是垃圾，或是這種餌本來就要釣垃圾（磁鐵） */
export function streakCounts(kind: CatchKind, bait: Bait): boolean {
  if (!getCatchType(kind).isJunk) return true;
  return bait.likes !== null && baitLikes(bait, kind);
}

export interface StreakUpdate {
  streak: number;
  /** 剛好湊滿 STREAK_GOAL 的倍數：要給獎勵 */
  reward: boolean;
}

/** 釣到一次之後的連續次數 */
export function nextStreak(streak: number, kind: CatchKind, bait: Bait): StreakUpdate {
  if (!streakCounts(kind, bait)) return { streak: 0, reward: false };
  const next = streak + 1;
  return { streak: next, reward: next % STREAK_GOAL === 0 };
}

/** 連續格子要亮幾格（1～STREAK_GOAL；0 表示還沒開始） */
export function streakPips(streak: number): number {
  if (streak <= 0) return 0;
  const r = streak % STREAK_GOAL;
  return r === 0 ? STREAK_GOAL : r;
}

/** 挑一隻獎勵的稀有朋友：池裡還沒有的優先 */
export function pickLucky(present: readonly CatchKind[], rand: () => number = Math.random): CatchKind {
  const fresh = LUCKY_KINDS.filter((k) => !present.includes(k));
  const pool = fresh.length > 0 ? fresh : LUCKY_KINDS;
  return pool[Math.min(pool.length - 1, Math.floor(rand() * pool.length))];
}
