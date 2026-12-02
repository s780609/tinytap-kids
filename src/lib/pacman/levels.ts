/**
 * 難度與每關參數。時間單位皆為 tick（60 tick = 1 秒），速度單位為「格 / tick」。
 */
export type Difficulty = "classic" | "easy";

export interface DifficultyConfig {
  id: Difficulty;
  lives: number;
  /** 鬼的速度倍率 */
  ghostSpeedMul: number;
  /** 鬼變藍時間倍率，以及最少幾秒 */
  frightMul: number;
  minFrightSec: number;
  /** 分數到這些門檻各加一條命 */
  extraLifeAt: number[];
  /** 道具效果時間倍率 */
  itemMul: number;
  /** 獎勵關限時（秒） */
  bonusSec: number;
}

export const DIFFICULTIES: Record<Difficulty, DifficultyConfig> = {
  classic: { id: "classic", lives: 3, ghostSpeedMul: 1, frightMul: 1, minFrightSec: 0, extraLifeAt: [10000], itemMul: 1, bonusSec: 24 },
  easy: { id: "easy", lives: 5, ghostSpeedMul: 0.8, frightMul: 1.5, minFrightSec: 3, extraLifeAt: [10000, 30000, 60000], itemMul: 1.4, bonusSec: 32 },
};

export type FruitKind = "cherry" | "strawberry" | "orange" | "apple" | "melon" | "rocket" | "bell" | "key";

export const FRUIT_POINTS: Record<FruitKind, number> = {
  cherry: 100,
  strawberry: 300,
  orange: 500,
  apple: 700,
  melon: 1000,
  rocket: 2000,
  bell: 3000,
  key: 5000,
};

const FRUIT_BY_LEVEL: FruitKind[] = [
  "cherry",
  "strawberry",
  "orange",
  "orange",
  "apple",
  "apple",
  "melon",
  "melon",
  "rocket",
  "rocket",
  "bell",
  "bell",
];

export function fruitOf(level: number): FruitKind {
  return FRUIT_BY_LEVEL[level - 1] ?? "key";
}

export interface LevelSpec {
  pacSpeed: number;
  pacFrightSpeed: number;
  ghostSpeed: number;
  ghostTunnelSpeed: number;
  ghostFrightSpeed: number;
  frightTicks: number;
  /** 散開 / 追擊輪流的長度：偶數格是散開、奇數格是追擊，最後一段無限 */
  schedule: number[];
  /** 粉、青、橘三隻鬼出門前要先吃掉幾顆豆子 */
  release: [number, number, number];
  /** 這麼久沒吃豆子就放下一隻鬼出門 */
  idleTicks: number;
}

/** 100% 速度：每秒 5 格（原本 8 格在手機小迷宮上太快） */
const BASE = 5 / 60;
const SEC = 60;

/** 經典模式每關變藍秒數（第 19 關以後不會變藍，只會掉頭） */
const FRIGHT_SEC = [6, 5, 4, 3, 2, 5, 2, 2, 1, 5, 2, 1, 1, 3, 1, 1, 0, 1];

const SCHEDULES = [
  [7, 20, 7, 20, 5, 20, 5, Infinity],
  [7, 20, 7, 20, 5, 1033, 1 / 60, Infinity],
  [5, 20, 5, 20, 5, 1037, 1 / 60, Infinity],
];

const RELEASE: [number, number, number][] = [
  [0, 20, 45],
  [0, 0, 35],
  [0, 0, 0],
];

/** 死掉重來後鬼出門的門檻（不分關卡） */
export const DEATH_RELEASE: [number, number, number] = [5, 12, 22];

export function levelSpec(cfg: DifficultyConfig, level: number): LevelSpec {
  const tier = level <= 1 ? 0 : level <= 4 ? 1 : 2;
  const pac = [0.8, 0.9, 1][tier];
  const pacFright = [0.9, 0.95, 1][tier];
  const ghost = [0.75, 0.85, 0.95][tier] * cfg.ghostSpeedMul;
  const tunnel = [0.4, 0.45, 0.5][tier] * cfg.ghostSpeedMul;
  const fright = [0.5, 0.55, 0.6][tier] * cfg.ghostSpeedMul;
  const frightSec = Math.max(cfg.minFrightSec, (FRIGHT_SEC[level - 1] ?? 0) * cfg.frightMul);
  // 輕鬆模式一直用第 1 關的散開節奏（散開比較久）
  const schedule = SCHEDULES[cfg.id === "easy" ? 0 : tier].map((sec) => (sec === Infinity ? Infinity : Math.round(sec * SEC)));
  return {
    pacSpeed: pac * BASE,
    pacFrightSpeed: pacFright * BASE,
    ghostSpeed: ghost * BASE,
    ghostTunnelSpeed: tunnel * BASE,
    ghostFrightSpeed: fright * BASE,
    frightTicks: Math.round(frightSec * SEC),
    schedule,
    release: RELEASE[Math.min(level - 1, 2)],
    idleTicks: (level <= 4 ? 4 : 3) * SEC,
  };
}

// ---------- 道具 ----------

/** speed 加速鞋、freeze 冰凍（鬼停住而且碰到不會死）、magnet 磁鐵（吸附身邊兩格內的小豆子） */
export type ItemKind = "speed" | "freeze" | "magnet";
export const ITEM_KINDS: readonly ItemKind[] = ["speed", "freeze", "magnet"];

/** 各道具效果秒數（經典模式） */
export const ITEM_SEC: Record<ItemKind, number> = { speed: 7, freeze: 5, magnet: 8 };
/** 加速鞋的速度倍率 */
export const SPEED_MUL = 1.4;
/** 磁鐵吸附範圍（格，上下左右各幾格的正方形） */
export const MAGNET_RANGE = 2;
/** 道具吃了多少比例的豆子後出現（每關一次） */
export const ITEM_AT_EATEN = 0.5;
/** 道具留在地圖上多久 */
export const ITEM_TICKS = 10 * SEC;

export function itemTicks(cfg: DifficultyConfig, kind: ItemKind): number {
  return Math.round(ITEM_SEC[kind] * cfg.itemMul * SEC);
}

// ---------- 獎勵關 ----------

/** 每過幾關進一次獎勵關（第 3、6、9…關過關後） */
export const BONUS_EVERY = 3;
export const STAR_POINTS = 50;
export const BIG_STAR_POINTS = 500;
export const BONUS_PERFECT = 3000;
/** 獎勵關小精靈的速度（每秒 6 格，不分關卡） */
export const BONUS_SPEED = 6 / 60;

export function bonusAfter(level: number): boolean {
  return level % BONUS_EVERY === 0;
}
