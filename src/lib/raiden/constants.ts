/**
 * 復古雷電：共用常數與型別。畫面座標為 240×320 邏輯像素，y 往下為正；60 tick = 1 秒。
 */
export const W = 240;
export const H = 320;
export const TICK_SEC = 1 / 60;

export type Difficulty = "classic" | "easy";
export type WeaponKind = "vulcan" | "laser" | "plasma";
export type MissileKind = "homing" | "nuclear";
export type ItemKind = "weapon" | "missile" | "bomb" | "medal" | "life";
export type EnemyKind =
  | "dart"
  | "fighter"
  | "carrier"
  | "tank"
  | "turret"
  | "gunship"
  | "diver"
  | "bomber"
  | "mine"
  | "mid1"
  | "mid2"
  | "mid3"
  | "boss1"
  | "boss2"
  | "boss3"
  | "boss4"
  | "boss5";

export const WEAPON_MAX = 8;
export const MISSILE_MAX = 4;
export const BOMB_MAX = 7;

/** 敵人的移動路線：給定出生後經過幾 tick，算出位置（見 paths.ts） */
export type Path =
  | { type: "line"; x: number; y: number; vx: number; vy: number }
  | { type: "swoop"; x: number; side: -1 | 1 }
  | { type: "hover"; x: number; y: number; stay: number; leave: -1 | 1 }
  | { type: "sine"; x: number; amp: number; freq: number; vy: number }
  | { type: "ground"; x: number; y: number; vx: number; vy: number }
  /** 俯衝機：降到 (x, y) 瞄準 wait tick 後朝玩家當時的位置直衝（衝刺方向由 sim 決定） */
  | { type: "dive"; x: number; y: number; wait: number }
  | { type: "boss" };

/** 敵人的射擊方式；角度單位為弧度，π/2 = 正下方 */
export type Pattern =
  | { type: "aimed"; n: number; spread: number; speed: number }
  | { type: "ring"; n: number; speed: number }
  | { type: "spiral"; arms: number; step: number; speed: number }
  | { type: "fan"; n: number; spread: number; speed: number; dir: number }
  /** 種子彈：先朝玩家附近散開、慢慢停下，wait tick 後重新瞄準玩家以 launch 的速度射出 */
  | { type: "seeds"; n: number; spread: number; speed: number; wait: number; launch: number }
  /** 彈幕牆：寬 width 的一排子彈直直往下，每次左右錯開半格 */
  | { type: "curtain"; n: number; width: number; speed: number };

export interface Gun {
  pattern: Pattern;
  /** 每幾 tick 射一次、第一次在出生後第幾 tick */
  every: number;
  first: number;
  ox?: number;
  oy?: number;
}

export interface Spawn {
  t: number;
  kind: EnemyKind;
  path: Path;
  drop?: ItemKind;
}

/** 地圖配色：白天原色、黃昏、雪地、夜晚（見 looks.ts） */
export type Look = "day" | "dusk" | "snow" | "night";

export interface Stage {
  name: string;
  /** 0 草原、1 海上、2 要塞（地圖拼法） */
  terrain: 0 | 1 | 2;
  /** 地圖配色與亂數種子（沒給就是白天、預設種子） */
  look?: Look;
  mapSeed?: number;
  scroll: number;
  bossAt: number;
  boss: EnemyKind;
  spawns: Spawn[];
}

export interface DifficultyConfig {
  id: Difficulty;
  lives: number;
  bombs: number;
  /** 敵人射擊間隔倍率（越大越少）、子彈速度倍率 */
  fireMul: number;
  bulletMul: number;
  /** 死掉後主武器掉幾級（最低 1 級）、飛彈是否保留 */
  levelLoss: number;
  keepMissile: boolean;
  extraLifeAt: number[];
  /** 水雷被打爆會炸出一圈子彈、第二輪小飛機被打下會回擊一發 */
  revenge: boolean;
  /** 死掉時勳章連鎖保留（不歸零） */
  keepChain: boolean;
}

export interface Rect {
  x: number;
  y: number;
  w: number;
  h: number;
}
