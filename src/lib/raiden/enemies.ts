/**
 * 敵人種類：血量、大小、分數、射擊方式。大魔王與小魔王依剩餘血量分階段換彈幕。
 */
import type { EnemyKind, Gun, ItemKind } from "./constants.ts";

export interface EnemyDef {
  hp: number;
  w: number;
  h: number;
  points: number;
  /** 地面單位：跟著地面捲動、撞到不會死 */
  ground: boolean;
  guns: Gun[];
  drop?: ItemKind;
  /** 小魔王：有血條、會分階段換彈幕、打倒掉一堆勳章；待太久會飛走 */
  mid?: boolean;
  /** 被打爆時炸出一圈幾發子彈（只有開了 revenge 的難度） */
  burst?: number;
}

const DOWN = Math.PI / 2;

export const ENEMIES: Record<EnemyKind, EnemyDef> = {
  dart: { hp: 1, w: 16, h: 14, points: 100, ground: false, guns: [] },
  fighter: {
    hp: 3,
    w: 18,
    h: 14,
    points: 200,
    ground: false,
    guns: [{ pattern: { type: "aimed", n: 1, spread: 0, speed: 2 }, every: 80, first: 35 }],
  },
  carrier: { hp: 12, w: 26, h: 18, points: 500, ground: false, guns: [], drop: "weapon" },
  tank: {
    hp: 6,
    w: 14,
    h: 14,
    points: 300,
    ground: true,
    guns: [{ pattern: { type: "aimed", n: 1, spread: 0, speed: 1.8 }, every: 100, first: 60 }],
  },
  turret: {
    hp: 10,
    w: 16,
    h: 16,
    points: 500,
    ground: true,
    guns: [{ pattern: { type: "aimed", n: 3, spread: 0.3, speed: 1.7 }, every: 110, first: 50 }],
    drop: "medal",
  },
  gunship: {
    hp: 60,
    w: 26,
    h: 22,
    points: 2000,
    ground: false,
    guns: [
      { pattern: { type: "ring", n: 10, speed: 1.4 }, every: 130, first: 80 },
      { pattern: { type: "aimed", n: 5, spread: 0.6, speed: 2 }, every: 130, first: 145 },
    ],
  },
  diver: { hp: 2, w: 14, h: 12, points: 300, ground: false, guns: [] },
  bomber: {
    hp: 30,
    w: 28,
    h: 24,
    points: 1500,
    ground: false,
    guns: [{ pattern: { type: "seeds", n: 3, spread: 0.9, speed: 1.4, wait: 40, launch: 2.2 }, every: 120, first: 50 }],
    drop: "medal",
  },
  mine: { hp: 4, w: 12, h: 12, points: 200, ground: false, guns: [], burst: 8 },
  mid1: { hp: 200, w: 40, h: 30, points: 5000, ground: false, guns: [], drop: "weapon", mid: true },
  mid2: { hp: 260, w: 44, h: 30, points: 6000, ground: false, guns: [], drop: "missile", mid: true },
  mid3: { hp: 320, w: 44, h: 32, points: 8000, ground: false, guns: [], drop: "weapon", mid: true },
  boss1: { hp: 600, w: 58, h: 42, points: 10000, ground: false, guns: [] },
  boss2: { hp: 900, w: 60, h: 44, points: 20000, ground: false, guns: [] },
  boss3: { hp: 1300, w: 60, h: 46, points: 30000, ground: false, guns: [] },
  boss4: { hp: 1400, w: 60, h: 44, points: 40000, ground: false, guns: [] },
  boss5: { hp: 1800, w: 60, h: 46, points: 50000, ground: false, guns: [] },
};

export interface BossPhase {
  /** 血量比例低於這個值就進到這一階段 */
  below: number;
  guns: Gun[];
}

/** 大魔王與小魔王的各階段彈幕 */
export const BOSS_PHASES: Partial<Record<EnemyKind, BossPhase[]>> = {
  // 小魔王「紅隼」：扇形瞄準＋圓環，半血後轉圈噴子彈
  mid1: [
    {
      below: 1,
      guns: [
        { pattern: { type: "aimed", n: 5, spread: 0.7, speed: 2 }, every: 60, first: 20, oy: 10 },
        { pattern: { type: "ring", n: 12, speed: 1.3 }, every: 100, first: 60 },
      ],
    },
    {
      below: 0.5,
      guns: [
        { pattern: { type: "spiral", arms: 2, step: 0.3, speed: 1.6 }, every: 6, first: 0 },
        { pattern: { type: "aimed", n: 3, spread: 0.3, speed: 2.2 }, every: 80, first: 40, oy: 10 },
      ],
    },
  ],
  // 小魔王「雙子」：兩邊機翼輪流點射＋種子彈，半血後放彈幕牆
  mid2: [
    {
      below: 1,
      guns: [
        { pattern: { type: "seeds", n: 4, spread: 1.4, speed: 1.6, wait: 40, launch: 2.4 }, every: 110, first: 30 },
        { pattern: { type: "aimed", n: 1, spread: 0, speed: 2.6 }, every: 36, first: 0, ox: -18 },
        { pattern: { type: "aimed", n: 1, spread: 0, speed: 2.6 }, every: 36, first: 18, ox: 18 },
      ],
    },
    {
      below: 0.5,
      guns: [
        { pattern: { type: "curtain", n: 9, width: 200, speed: 1.4 }, every: 70, first: 0 },
        { pattern: { type: "seeds", n: 6, spread: 2, speed: 1.6, wait: 40, launch: 2.4 }, every: 120, first: 50 },
      ],
    },
  ],
  // 小魔王「灰鷲」：圓環＋往下的扇形，半血後反轉螺旋＋種子彈
  mid3: [
    {
      below: 1,
      guns: [
        { pattern: { type: "ring", n: 16, speed: 1.3 }, every: 80, first: 0 },
        { pattern: { type: "fan", n: 5, spread: 1, speed: 2, dir: DOWN }, every: 40, first: 20, oy: 12 },
      ],
    },
    {
      below: 0.5,
      guns: [
        { pattern: { type: "spiral", arms: 3, step: -0.2, speed: 1.5 }, every: 6, first: 0 },
        { pattern: { type: "seeds", n: 5, spread: 1.6, speed: 1.6, wait: 45, launch: 2.4 }, every: 100, first: 30 },
      ],
    },
  ],
  boss1: [
    {
      below: 1,
      guns: [
        { pattern: { type: "aimed", n: 3, spread: 0.35, speed: 2.2 }, every: 50, first: 0, oy: 14 },
        { pattern: { type: "ring", n: 14, speed: 1.5 }, every: 140, first: 70 },
      ],
    },
    {
      below: 0.5,
      guns: [
        { pattern: { type: "spiral", arms: 3, step: 0.23, speed: 1.7 }, every: 7, first: 0 },
        { pattern: { type: "aimed", n: 5, spread: 0.5, speed: 2.2 }, every: 90, first: 40, oy: 14 },
      ],
    },
  ],
  boss2: [
    {
      below: 1,
      guns: [
        { pattern: { type: "fan", n: 7, spread: 1.2, speed: 1.8, dir: DOWN }, every: 45, first: 0, ox: -30 },
        { pattern: { type: "fan", n: 7, spread: 1.2, speed: 1.8, dir: DOWN }, every: 45, first: 22, ox: 30 },
        { pattern: { type: "aimed", n: 1, spread: 0, speed: 3 }, every: 25, first: 10, oy: 12 },
      ],
    },
    {
      below: 0.5,
      guns: [
        { pattern: { type: "spiral", arms: 3, step: 0.19, speed: 1.6 }, every: 7, first: 0 },
        { pattern: { type: "ring", n: 18, speed: 1.3 }, every: 150, first: 60 },
        { pattern: { type: "aimed", n: 3, spread: 0.25, speed: 2.8 }, every: 70, first: 30, oy: 12 },
      ],
    },
  ],
  boss3: [
    {
      below: 1,
      guns: [
        { pattern: { type: "ring", n: 20, speed: 1.4 }, every: 70, first: 0 },
        { pattern: { type: "aimed", n: 3, spread: 0.3, speed: 2.4 }, every: 40, first: 20, oy: 20 },
      ],
    },
    {
      below: 0.66,
      guns: [
        { pattern: { type: "spiral", arms: 4, step: 0.17, speed: 1.5 }, every: 8, first: 0 },
        { pattern: { type: "aimed", n: 5, spread: 0.5, speed: 2.3 }, every: 90, first: 45, oy: 20 },
      ],
    },
    {
      below: 0.33,
      guns: [
        { pattern: { type: "spiral", arms: 4, step: 0.21, speed: 1.6 }, every: 8, first: 0 },
        { pattern: { type: "spiral", arms: 3, step: -0.13, speed: 1.2 }, every: 14, first: 4 },
        { pattern: { type: "ring", n: 16, speed: 1.1 }, every: 110, first: 50 },
      ],
    },
  ],
  // 「金鯨」：一排排彈幕牆中間夾瞄準彈，接著種子彈雨，最後牆＋螺旋
  boss4: [
    {
      below: 1,
      guns: [
        { pattern: { type: "curtain", n: 11, width: 220, speed: 1.3 }, every: 75, first: 0, oy: 10 },
        { pattern: { type: "aimed", n: 3, spread: 0.3, speed: 2.4 }, every: 50, first: 30, oy: 14 },
      ],
    },
    {
      below: 0.66,
      guns: [
        { pattern: { type: "seeds", n: 8, spread: 2.4, speed: 1.8, wait: 45, launch: 2.6 }, every: 90, first: 0 },
        { pattern: { type: "spiral", arms: 2, step: 0.25, speed: 1.5 }, every: 8, first: 20 },
      ],
    },
    {
      below: 0.33,
      guns: [
        { pattern: { type: "curtain", n: 13, width: 230, speed: 1.5 }, every: 60, first: 0, oy: 10 },
        { pattern: { type: "spiral", arms: 4, step: 0.19, speed: 1.4 }, every: 9, first: 4 },
        { pattern: { type: "seeds", n: 4, spread: 1.2, speed: 1.6, wait: 40, launch: 2.6 }, every: 120, first: 60 },
      ],
    },
  ],
  // 「夜梟」：最終大魔王，四個階段
  boss5: [
    {
      below: 1,
      guns: [
        { pattern: { type: "fan", n: 9, spread: 1.6, speed: 1.7, dir: DOWN }, every: 50, first: 0, ox: -34 },
        { pattern: { type: "fan", n: 9, spread: 1.6, speed: 1.7, dir: DOWN }, every: 50, first: 25, ox: 34 },
        { pattern: { type: "aimed", n: 3, spread: 0.3, speed: 2.4 }, every: 35, first: 10, oy: 20 },
      ],
    },
    {
      below: 0.75,
      guns: [
        { pattern: { type: "seeds", n: 10, spread: Math.PI * 1.8, speed: 1.5, wait: 50, launch: 2.4 }, every: 100, first: 0 },
        { pattern: { type: "ring", n: 18, speed: 1.2 }, every: 100, first: 50 },
      ],
    },
    {
      below: 0.5,
      guns: [
        { pattern: { type: "spiral", arms: 3, step: 0.22, speed: 1.6 }, every: 7, first: 0 },
        { pattern: { type: "spiral", arms: 3, step: -0.16, speed: 1.2 }, every: 13, first: 3 },
        { pattern: { type: "curtain", n: 9, width: 200, speed: 1.3 }, every: 120, first: 60 },
      ],
    },
    {
      below: 0.25,
      guns: [
        { pattern: { type: "spiral", arms: 5, step: 0.17, speed: 1.5 }, every: 8, first: 0 },
        { pattern: { type: "aimed", n: 5, spread: 0.5, speed: 2.4 }, every: 70, first: 35, oy: 20 },
        { pattern: { type: "seeds", n: 6, spread: 1.6, speed: 1.6, wait: 45, launch: 2.6 }, every: 110, first: 55 },
      ],
    },
  ],
};

export function isBoss(kind: EnemyKind): boolean {
  return kind === "boss1" || kind === "boss2" || kind === "boss3" || kind === "boss4" || kind === "boss5";
}

export function isMid(kind: EnemyKind): boolean {
  return ENEMIES[kind].mid === true;
}

/** 目前血量比例對應的階段（0 起算） */
export function bossPhaseIndex(kind: EnemyKind, hpFrac: number): number {
  const phases = BOSS_PHASES[kind] ?? [];
  let idx = 0;
  phases.forEach((p, i) => {
    if (hpFrac <= p.below) idx = i;
  });
  return idx;
}
