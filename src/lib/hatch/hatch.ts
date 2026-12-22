/**
 * 敲敲蛋：鳥巢裡一排蛋，點蛋會裂開，點到第 4 下孵出來（純函式，方便測試）。
 * 一般的蛋孵出動物，恐龍蛋孵出小恐龍，偶爾出現金蛋（孵出戴皇冠的動物、特別慶祝）。
 * 孵出來的小動物會跳到草地上走來走去，可以摸。
 * 動物的圖：kind "animal" 用 components/svg/animals，"sea" 用釣魚的 CatchIcon，"dino" 用 baby/DinoArt。
 */

import { HIDERS } from "../peekaboo/peekaboo.ts";

export interface Hatchling {
  kind: "animal" | "sea" | "dino";
  /** animal：AnimalInfo.name；sea：CatchKind；dino：DinoKind */
  name: string;
  label: string;
  sound?: string;
}

export type DinoKind = "longneck" | "triceratops" | "rex" | "stego";

export const DINOS: { name: DinoKind; label: string }[] = [
  { name: "longneck", label: "長脖子恐龍" },
  { name: "triceratops", label: "三角龍" },
  { name: "rex", label: "小暴龍" },
  { name: "stego", label: "劍龍" },
];

export const HATCHLINGS: Hatchling[] = [
  ...HIDERS.map(
    (h): Hatchling => ({
      kind: "animal",
      name: h.name,
      label: h.label,
      sound: h.sound,
    })
  ),
  { kind: "sea", name: "turtle", label: "烏龜" },
  { kind: "sea", name: "penguin", label: "企鵝" },
  ...DINOS.map((d): Hatchling => ({ kind: "dino", name: d.name, label: d.label })),
];

/** 一般蛋和金蛋會孵出的（動物、海裡的）；恐龍蛋只孵小恐龍 */
export const ANIMAL_POOL = HATCHLINGS.map((h, i) => (h.kind === "dino" ? -1 : i)).filter((i) => i >= 0);
export const DINO_POOL = HATCHLINGS.map((h, i) => (h.kind === "dino" ? i : -1)).filter((i) => i >= 0);

export type EggPattern = "spots" | "stripes" | "zigzag" | "dots" | "speckle" | "hearts" | "dino" | "gold";

export interface EggStyle {
  base: string;
  accent: string;
  pattern: EggPattern;
}

/** 一般蛋的花色 */
export const EGG_STYLES: EggStyle[] = [
  { base: "#FFF8E1", accent: "#FFB74D", pattern: "spots" },
  { base: "#E1F5FE", accent: "#4FC3F7", pattern: "stripes" },
  { base: "#FCE4EC", accent: "#F06292", pattern: "zigzag" },
  { base: "#F3E5F5", accent: "#BA68C8", pattern: "dots" },
  { base: "#DCEDC8", accent: "#558B2F", pattern: "speckle" },
  { base: "#FFFDE7", accent: "#EF5350", pattern: "hearts" },
];

export const DINO_STYLE: EggStyle = {
  base: "#C5E1A5",
  accent: "#6D4C41",
  pattern: "dino",
};
export const GOLD_STYLE: EggStyle = {
  base: "#FFD54F",
  accent: "#FF8F00",
  pattern: "gold",
};

export type EggKind = "plain" | "dino" | "gold";

/** 裂幾次之後，再點一下就孵出來 */
export const CRACKS_TO_HATCH = 3;

/** 鳥巢裡同時有幾顆蛋 */
export const NEST_SIZE = 3;

export interface EggState {
  /** 第幾顆蛋（每顆都不一樣，當 React key 重播滾進來的動畫） */
  round: number;
  kind: EggKind;
  /** EGG_STYLES 的編號（恐龍蛋、金蛋用自己的花色，這個不用） */
  style: number;
  hatchling: number;
  cracks: number;
  hatched: boolean;
}

/** again：已經孵出來了，再叫一次 */
export type TapResult = "crack" | "hatch" | "again";

/** 從 pool 裡隨機挑一個，盡量不要跟 recent 裡的一樣 */
function pickAvoiding(pool: number[], recent: number[], rand: () => number): number {
  const fresh = pool.filter((i) => !recent.includes(i));
  const from = fresh.length > 0 ? fresh : pool;
  return from[Math.floor(rand() * from.length)];
}

/** 最近幾隻不要重複出現 */
export const RECENT = 6;
/** 還有沒見過的動物時，直接從裡面挑的機率 */
export const UNSEEN_CHANCE = 0.6;
/** 恐龍蛋出現的機率 */
export const DINO_CHANCE = 0.22;

/**
 * 距離上次金蛋過了幾顆蛋之後，這顆是金蛋的機率：
 * 剛出現過就不會馬上再來，最慢第 8 顆一定有，玩一下就看得到。
 */
export function goldChance(sinceGold: number): number {
  if (sinceGold < 3) return 0;
  if (sinceGold >= 7) return 1;
  return 0.15;
}

export function pickEggKind(sinceGold: number, rand: () => number = Math.random): EggKind {
  if (rand() < goldChance(sinceGold)) return "gold";
  return rand() < DINO_CHANCE ? "dino" : "plain";
}

export interface NewEggOptions {
  /** 孵過的動物（最近的不會再出現） */
  history: number[];
  /** 距離上次金蛋過了幾顆 */
  sinceGold: number;
  /** 不要用的花色（旁邊的蛋正在用的） */
  avoidStyles?: number[];
  /** 旁邊的蛋裡面已經有的（同一窩不要孵出一樣的） */
  inNest?: number[];
  /** 還沒孵出來過的動物：比較容易孵到，圖鑑才會一直有新朋友 */
  unseen?: number[];
  /** 指定是哪種蛋（不給就隨機） */
  kind?: EggKind;
}

export function newEgg(round: number, o: NewEggOptions, rand: () => number = Math.random): EggState {
  const kind = o.kind ?? pickEggKind(o.sinceGold, rand);
  const all = kind === "dino" ? DINO_POOL : ANIMAL_POOL;
  const unseen = all.filter((i) => o.unseen?.includes(i) && !o.inNest?.includes(i));
  const pool = unseen.length > 0 && rand() < UNSEEN_CHANCE ? unseen : all;
  // 恐龍只有幾隻，只避開上一隻
  const recent = [...o.history.slice(kind === "dino" ? -1 : -RECENT), ...(o.inNest ?? [])];
  const styles = EGG_STYLES.map((_, i) => i);
  return {
    round,
    kind,
    style: pickAvoiding(styles, o.avoidStyles ?? [], rand),
    hatchling: pickAvoiding(pool, recent, rand),
    cracks: 0,
    hatched: false,
  };
}

/** 新的一顆蛋之後，「距離上次金蛋」變成多少 */
export function nextSinceGold(sinceGold: number, kind: EggKind): number {
  return kind === "gold" ? 0 : sinceGold + 1;
}

export function eggStyle(e: EggState): EggStyle {
  if (e.kind === "dino") return DINO_STYLE;
  if (e.kind === "gold") return GOLD_STYLE;
  return EGG_STYLES[e.style];
}

/** 點一下蛋會怎樣 */
export function tapResult(s: EggState): TapResult {
  if (s.hatched) return "again";
  return s.cracks < CRACKS_TO_HATCH ? "crack" : "hatch";
}

export function applyTap(s: EggState): EggState {
  const r = tapResult(s);
  if (r === "crack") return { ...s, cracks: s.cracks + 1 };
  if (r === "hatch") return { ...s, hatched: true };
  return s;
}

/**
 * 拍到空白的地方：離手指最近、還沒孵出來的那顆蛋（都孵出來了回傳 -1）。
 * 蛋排成一排時只比左右；排成三角形時連高度一起給。
 */
export function nearestEgg(eggs: (EggState | null)[], xs: number[], x: number, ys: number[] = [], y = 0): number {
  let best = -1;
  let bestDist = Infinity;
  eggs.forEach((e, i) => {
    if (!e || e.hatched) return;
    const d = Math.hypot(xs[i] - x, (ys[i] ?? y) - y);
    if (d < bestDist) {
      best = i;
      bestDist = d;
    }
  });
  return best;
}

// ---------- 草地上走來走去的小動物 ----------

/** 草地上最多幾隻（多的最老那隻會自己走掉） */
export const MAX_WALKERS = 6;
/** 走路速度（每秒走草地寬度的幾分之幾） */
export const WALK_SPEED = 0.07;
/** 跳一下多久（秒） */
export const HOP_TIME = 0.5;

export type WalkMode = "walk" | "rest" | "leave";

export interface Walker {
  id: number;
  hatchling: number;
  gold: boolean;
  /** 0~1：草地的左邊到右邊 */
  x: number;
  /** 0~1：草地的後面到前面（前面的畫大一點、蓋在上面） */
  lane: number;
  dir: 1 | -1;
  speed: number;
  mode: WalkMode;
  /** 這個狀態還剩幾秒 */
  timer: number;
  /** 跳躍還剩幾秒（0 = 沒在跳） */
  hop: number;
  /** 走路搖擺的相位 */
  phase: number;
}

export function spawnWalker(
  id: number,
  hatchling: number,
  gold: boolean,
  x: number,
  rand: () => number = Math.random
): Walker {
  return {
    id,
    hatchling,
    gold,
    x: Math.min(0.92, Math.max(0.08, x)),
    lane: rand(),
    dir: rand() < 0.5 ? -1 : 1,
    speed: WALK_SPEED * (0.75 + rand() * 0.5),
    mode: "walk",
    timer: 1.5 + rand() * 2.5,
    // 從蛋裡跳下來
    hop: HOP_TIME,
    phase: rand() * Math.PI * 2,
  };
}

/** 往前走一步（會直接改 w）：走一走、停一下、碰到邊就轉身；leave 的會一直走出畫面 */
export function stepWalker(w: Walker, dt: number, rand: () => number = Math.random): void {
  w.hop = Math.max(0, w.hop - dt);
  if (w.mode === "leave") {
    w.x += w.dir * w.speed * 1.6 * dt;
    w.phase += dt * 14;
    return;
  }
  w.timer -= dt;
  if (w.mode === "walk") {
    w.x += w.dir * w.speed * dt;
    w.phase += dt * 10;
    if (w.x < 0.06) {
      w.x = 0.06;
      w.dir = 1;
    } else if (w.x > 0.94) {
      w.x = 0.94;
      w.dir = -1;
    }
    if (w.timer <= 0) {
      w.mode = "rest";
      w.timer = 0.8 + rand() * 1.6;
    }
  } else if (w.timer <= 0) {
    w.mode = "walk";
    w.timer = 1.5 + rand() * 3;
    if (rand() < 0.4) w.dir = w.dir === 1 ? -1 : 1;
  }
}

/** 摸一下：跳起來，然後休息一下看著你 */
export function pokeWalker(w: Walker): void {
  w.hop = HOP_TIME;
  if (w.mode === "walk") {
    w.mode = "rest";
    w.timer = 1.2;
  }
}

/** 跳多高（0~1） */
export function hopHeight(w: Walker): number {
  if (w.hop <= 0) return 0;
  return Math.sin((1 - w.hop / HOP_TIME) * Math.PI);
}

/** 走路時左右搖擺幾度 */
export function walkTilt(w: Walker): number {
  return w.mode === "rest" ? 0 : Math.sin(w.phase) * 7;
}

export function walkerGone(w: Walker): boolean {
  return w.mode === "leave" && (w.x < -0.2 || w.x > 1.2);
}

/** 草地上太多隻時，讓最早來的那隻往比較近的那一邊走掉（會直接改陣列裡的 walker） */
export function retireExtra(walkers: Walker[], max = MAX_WALKERS): void {
  const staying = walkers.filter((w) => w.mode !== "leave");
  for (let i = 0; i < staying.length - max; i++) {
    const w = staying[i];
    w.mode = "leave";
    w.dir = w.x < 0.5 ? -1 : 1;
  }
}
