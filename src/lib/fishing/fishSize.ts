/**
 * 魚的大小：每一隻都有自己的體長（公分），池裡看得出大小，釣上來會量一量，
 * 圖鑑記住每一種釣過最大的那隻。垃圾和寶箱沒有體長。
 */

import { getCatchType, type CatchKind, type Swimmer } from "./fishingLogic.ts";

/** 每一種的體長範圍（公分）：[最小, 最大] */
export const SIZE_RANGE: Partial<Record<CatchKind, readonly [number, number]>> = {
  shark: [80, 200],
  koi: [20, 60],
  puffer: [10, 35],
  turtle: [15, 50],
  octopus: [20, 80],
  crab: [5, 20],
  frog: [4, 12],
  shrimp: [4, 15],
  squid: [15, 60],
  lobster: [15, 50],
  penguin: [40, 90],
  seal: [80, 180],
  goldfish: [8, 25],
  whale: [300, 900],
  mermaid: [100, 160],
};

export type SizeClass = "small" | "medium" | "big" | "giant";

/** 體長落在範圍的幾成以上算「大」、「超級大」 */
export const BIG_AT = 0.72;
export const GIANT_AT = 0.93;
const MEDIUM_AT = 0.25;

/** 畫在池裡的倍率：最小的 0.78 倍、最大的 1.35 倍 */
const MIN_SCALE = 0.78;
const MAX_SCALE = 1.35;

export function hasSize(kind: CatchKind): boolean {
  return SIZE_RANGE[kind] !== undefined;
}

/**
 * 抽一個體長：小的多、大的少。boost（任務要釣大魚時）比較容易抽到大的。
 * 沒有體長的種類回傳 undefined，而且不會用掉亂數。
 */
export function rollSize(
  kind: CatchKind,
  rand: () => number = Math.random,
  boost = false
): number | undefined {
  const range = SIZE_RANGE[kind];
  if (!range) return undefined;
  const r = rand();
  const t = boost ? Math.sqrt(r) : r ** 1.3;
  return Math.round(range[0] + t * (range[1] - range[0]));
}

/** 體長在這一種的範圍裡排在哪（0 = 最小，1 = 最大） */
export function sizeT(kind: CatchKind, cm: number | undefined): number {
  const range = SIZE_RANGE[kind];
  if (!range || cm === undefined) return 0.5;
  return Math.max(0, Math.min(1, (cm - range[0]) / (range[1] - range[0])));
}

export function sizeClass(kind: CatchKind, cm: number | undefined): SizeClass {
  if (!hasSize(kind) || cm === undefined) return "medium";
  const t = sizeT(kind, cm);
  if (t >= GIANT_AT) return "giant";
  if (t >= BIG_AT) return "big";
  return t >= MEDIUM_AT ? "medium" : "small";
}

/** 算不算大魚（大或超級大） */
export function isBig(kind: CatchKind, cm: number | undefined): boolean {
  const c = sizeClass(kind, cm);
  return c === "big" || c === "giant";
}

/** 畫出來要放大幾倍；沒有體長的維持 1 倍 */
export function sizeScale(kind: CatchKind, cm: number | undefined): number {
  if (!hasSize(kind) || cm === undefined) return 1;
  return MIN_SCALE + (MAX_SCALE - MIN_SCALE) * sizeT(kind, cm);
}

const CLASS_WORDS: Record<SizeClass, string> = {
  small: "小小的",
  medium: "",
  big: "大大的",
  giant: "超級大的",
};

/** 「小小的」、「大大的」、「超級大的」；普通大小是空字串 */
export function sizeWord(cls: SizeClass): string {
  return CLASS_WORDS[cls];
}

/** 給畫面看的體長：不到一公尺用公分，超過用公尺 */
export function sizeText(cm: number): string {
  if (cm < 100) return `${cm} 公分`;
  const m = Math.round(cm / 10) / 10;
  return `${Number.isInteger(m) ? m.toFixed(0) : m.toFixed(1)} 公尺`;
}

/** 幫一隻還沒量過的魚決定體長（已經有的不動） */
export function assignSize(s: Swimmer, rand: () => number = Math.random, boost = false): Swimmer {
  if (s.cm === undefined) s.cm = rollSize(s.kind, rand, boost);
  return s;
}

/** 這一隻畫在池裡的字級（已經乘上大小的倍率） */
export function drawSize(s: Swimmer): number {
  return getCatchType(s.kind).size * sizeScale(s.kind, s.cm);
}
