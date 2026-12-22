/**
 * 生日派對的規則（純函式）：妹妹戳氣球掛彩旗、姊姊照順序做蛋糕，兩邊各做各的；
 * 都好了才點蠟燭，一起吹熄。沒有錯的選擇，也沒有時限。
 */
import { PALS, pick, type PalId } from "./pals.ts";

export const CAKE_STEPS = ["sponge", "cream", "fruit", "candle"] as const;
export type CakeStep = (typeof CAKE_STEPS)[number];

/** 每一步有三種可以選，選哪個都對 */
export const CHOICES: Record<CakeStep, readonly [string, string, string]> = {
  sponge: ["草莓蛋糕", "巧克力蛋糕", "香草蛋糕"],
  cream: ["粉紅色奶油", "白色奶油", "藍色奶油"],
  fruit: ["草莓", "橘子", "藍莓"],
  candle: ["紅色蠟燭", "黃色蠟燭", "綠色蠟燭"],
};

export const FRUITS = 5;
/** 掛滿幾面彩旗 */
export const FLAGS = 8;
export const AGES = [2, 3, 4] as const;
/** 一根蠟燭要吹幾下才熄（兩個人都吹得到） */
export const PUFFS = 2;

export interface PartyState {
  /** 壽星 */
  pal: PalId;
  age: number;
  sponge: number | null;
  cream: number | null;
  fruits: number[];
  candles: number[];
  flags: number;
  /** 每根蠟燭還要吹幾下；點起來之前是空的 */
  flames: number[];
}

type Rand = () => number;

export function newParty(prev: PalId | null, rand: Rand): PartyState {
  return {
    pal: pick(PALS.filter((p) => p.id !== prev), rand()).id,
    age: pick(AGES, rand()),
    sponge: null,
    cream: null,
    fruits: [],
    candles: [],
    flags: 0,
    flames: [],
  };
}

/** 蛋糕做到哪一步；做好了是 null */
export function cakeStep(s: PartyState): CakeStep | null {
  if (s.sponge === null) return "sponge";
  if (s.cream === null) return "cream";
  if (s.fruits.length < FRUITS) return "fruit";
  return s.candles.length < s.age ? "candle" : null;
}

/** 把第 choice 種放上去；step 不是現在這一步（多指、還在飛的）就不變 */
export function addToCake(s: PartyState, step: CakeStep, choice: number): PartyState {
  if (cakeStep(s) !== step) return s;
  switch (step) {
    case "sponge":
      return { ...s, sponge: choice };
    case "cream":
      return { ...s, cream: choice };
    case "fruit":
      return { ...s, fruits: [...s.fruits, choice] };
    case "candle":
      return { ...s, candles: [...s.candles, choice] };
  }
}

/** 戳破一顆氣球就掛上一面彩旗；掛滿了照樣可以戳 */
export const popBalloon = (s: PartyState): PartyState => (s.flags < FLAGS ? { ...s, flags: s.flags + 1 } : s);

export const allReady = (s: PartyState) => cakeStep(s) === null && s.flags >= FLAGS;

export const light = (s: PartyState): PartyState => ({ ...s, flames: s.candles.map(() => PUFFS) });

/** 第 i 根蠟燭在蛋糕上的位置（蛋糕中間是 0） */
export const candleX = (i: number, n: number) => (i - (n - 1) / 2) * 30;

/** 離 x 最近、還亮著的蠟燭；都熄了是 -1 */
export function nearestLit(s: PartyState, x: number): number {
  let best = -1;
  s.flames.forEach((f, i) => {
    if (f <= 0) return;
    if (best < 0 || Math.abs(candleX(i, s.flames.length) - x) < Math.abs(candleX(best, s.flames.length) - x)) best = i;
  });
  return best;
}

export function blow(s: PartyState, i: number): PartyState {
  if (!s.flames[i]) return s;
  return { ...s, flames: s.flames.map((f, j) => (j === i ? f - 1 : f)) };
}

export const allOut = (s: PartyState) => s.flames.length > 0 && s.flames.every((f) => f === 0);

/** 來參加的兩位客人 */
export function guestsOf(pal: PalId): [PalId, PalId] {
  const i = PALS.findIndex((p) => p.id === pal);
  return [PALS[(i + 2) % PALS.length].id, PALS[(i + 5) % PALS.length].id];
}

/** 氣球從哪一道往上飄；每一道永遠有一顆 */
export const LANES = 4;
export const BALLOON_COLORS = 6;
export interface Balloon {
  key: number;
  lane: number;
  /** 左右位置（%） */
  x: number;
  color: number;
  /** 飄到頂要幾秒 */
  dur: number;
}

export function newBalloon(key: number, lane: number, rand: Rand): Balloon {
  return {
    key,
    lane,
    x: 14 + (lane * 72) / (LANES - 1) + (rand() - 0.5) * 6,
    color: Math.floor(rand() * BALLOON_COLORS),
    dur: 6.5 + rand() * 3,
  };
}

/** 生日快樂歌：[第幾拍開始, 幾拍, 音高 midi] */
export const SONG: [number, number, number][] = (() => {
  const notes: [number, number][] = [
    [67, 0.75], [67, 0.25], [69, 1], [67, 1], [72, 1], [71, 2],
    [67, 0.75], [67, 0.25], [69, 1], [67, 1], [74, 1], [72, 2],
    [67, 0.75], [67, 0.25], [79, 1], [76, 1], [72, 1], [71, 1], [69, 1],
    [77, 0.75], [77, 0.25], [76, 1], [72, 1], [74, 1], [72, 2],
  ];
  let at = 0;
  return notes.map(([midi, dur]) => {
    const n: [number, number, number] = [at, dur, midi];
    at += dur;
    return n;
  });
})();
