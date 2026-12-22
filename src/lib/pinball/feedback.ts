/**
 * 太空彈珠台掉球、結束時的一句鼓勵（純函式，方便測試）：
 * 快要完成任務或快破紀錄時說出「只差多少」，讓人想再試一次。
 */

import { currentGoal, goalRemaining, missionForRank, type GoalKind, type MissionState } from "./missions.ts";

/** 「只差…就完成任務」裡面那一段 */
export const GOAL_TEXT: Record<GoalKind, string> = {
  targets: "打倒三個靶",
  wormhole: "進黑洞",
  ramp: "衝上坡道",
  planets: "撞星球",
  stars: "點亮四顆星星",
  slings: "撞三角板",
};

/** 任務只剩最後一個目標時，說還差什麼；還早就回傳 null */
export function almostMission(m: MissionState): string | null {
  const goals = missionForRank(m.rank).goals;
  if (m.stage < goals.length - 1) return null;
  const n = goalRemaining(m);
  const text = GOAL_TEXT[currentGoal(m).kind];
  return n > 1 ? `只差${text} ${n} 次就過關！` : `只差${text}就過關！`;
}

/** 分數離紀錄不到兩成時，說還差幾分 */
export function almostRecord(score: number, best: number): number | null {
  if (best <= 0 || score <= 0 || score > best) return null;
  const gap = best - score;
  return gap <= best * 0.2 ? Math.max(1, gap) : null;
}
