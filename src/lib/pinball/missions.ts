/**
 * 太空彈珠台的任務（純函式，方便測試）。
 * 每個任務是三個依序完成的目標；完成後升一級，換下一個任務。
 * 第一級的任務跟原本的一樣（打倒三個靶 → 進黑洞 → 衝上坡道），之後才輪到新的。
 */

/** 目標種類：靶子全倒、進黑洞、跑完坡道、撞星球、星星全亮、彈射板 */
export type GoalKind = "targets" | "wormhole" | "ramp" | "planets" | "stars" | "slings";

export interface MissionGoal {
  kind: GoalKind;
  /** 要達成幾次 */
  count: number;
}

export interface MissionDef {
  id: string;
  name: string;
  goals: MissionGoal[];
}

export interface MissionState {
  /** 現在在任務的第幾個目標（0 起算） */
  stage: number;
  /** 階級：每完成一個任務加一 */
  rank: number;
  /** 現在這個目標已經達成幾次 */
  progress: number;
}

export const MISSIONS: MissionDef[] = [
  {
    id: "delivery",
    name: "星際快遞",
    goals: [
      { kind: "targets", count: 1 },
      { kind: "wormhole", count: 1 },
      { kind: "ramp", count: 1 },
    ],
  },
  {
    id: "wakeup",
    name: "叫醒星球",
    goals: [
      { kind: "planets", count: 8 },
      { kind: "stars", count: 1 },
      { kind: "wormhole", count: 1 },
    ],
  },
  {
    id: "slide",
    name: "彗星溜滑梯",
    goals: [
      { kind: "ramp", count: 1 },
      { kind: "slings", count: 4 },
      { kind: "ramp", count: 1 },
    ],
  },
  {
    id: "repair",
    name: "修理太空站",
    goals: [
      { kind: "targets", count: 1 },
      { kind: "planets", count: 6 },
      { kind: "targets", count: 1 },
    ],
  },
  {
    id: "meteor",
    name: "追流星",
    goals: [
      { kind: "stars", count: 1 },
      { kind: "ramp", count: 1 },
      { kind: "wormhole", count: 1 },
    ],
  },
];

/** 分數倍率最高到這裡 */
export const MAX_MULTIPLIER = 5;

export function createMission(): MissionState {
  return { stage: 0, rank: 1, progress: 0 };
}

/** 這個階級要做的任務：照順序輪流 */
export function missionForRank(rank: number): MissionDef {
  const i = Math.max(0, Math.floor(rank) - 1) % MISSIONS.length;
  return MISSIONS[i];
}

/** 現在該打的目標 */
export function currentGoal(m: MissionState): MissionGoal {
  const goals = missionForRank(m.rank).goals;
  return goals[Math.min(m.stage, goals.length - 1)];
}

/** 現在這個目標還差幾次 */
export function goalRemaining(m: MissionState): number {
  return Math.max(0, currentGoal(m).count - m.progress);
}

/** 階級越高分數越多：第 1 級 ×1、第 2 級 ×2…最多 ×5 */
export function rankMultiplier(rank: number): number {
  return Math.max(1, Math.min(MAX_MULTIPLIER, Math.floor(rank)));
}

/** 升級後檯面上會多出繞圈圈的小衛星：第 2 級一顆、第 4 級起兩顆 */
export function moonCountForRank(rank: number): number {
  return rank >= 4 ? 2 : rank >= 2 ? 1 : 0;
}

/**
 * 檯面上發生了某一種事：如果正好是現在的目標就推進任務（直接改 m）。
 * none = 不是現在的目標；progress = 次數加一但還沒滿；
 * stage = 這個目標完成、換下一個；complete = 整個任務完成、升一級。
 */
export type MissionAdvance = "none" | "progress" | "stage" | "complete";

export function advanceMission(m: MissionState, kind: GoalKind): MissionAdvance {
  const def = missionForRank(m.rank);
  const goal = def.goals[m.stage];
  if (!goal || goal.kind !== kind) return "none";
  m.progress++;
  if (m.progress < goal.count) return "progress";
  m.progress = 0;
  if (m.stage < def.goals.length - 1) {
    m.stage++;
    return "stage";
  }
  m.stage = 0;
  m.rank++;
  return "complete";
}
