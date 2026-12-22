/**
 * 洗澎澎的規則（純函式）：身上每個地方從髒 → 有泡泡 → 濕濕的 → 乾淨。
 * 一次只有一種工具；摸過大半，剩下的就自動好，快 2 歲也做得完。
 */
import { PALS, pick, type PalId, type Pt } from "./pals.ts";

/** 現在在做什麼：抹泡泡、沖水、擦乾 */
export const BATH_STEPS = ["soap", "rinse", "dry"] as const;
export type BathStep = (typeof BATH_STEPS)[number];

/** 身上的位置（角色圖的座標），都在浴缸邊緣上面 */
export const SPOTS: Pt[] = [
  { x: 62, y: 40 },
  { x: 100, y: 28 },
  { x: 138, y: 40 },
  { x: 48, y: 76 },
  { x: 152, y: 76 },
  { x: 72, y: 112 },
  { x: 100, y: 122 },
  { x: 128, y: 112 },
  { x: 50, y: 152 },
  { x: 150, y: 152 },
  { x: 76, y: 144 },
  { x: 124, y: 144 },
  { x: 100, y: 156 },
  { x: 78, y: 176 },
  { x: 122, y: 176 },
];

/** 手指離多近算摸到 */
export const REACH = 30;
/** 蓮蓬頭的水往下沖多遠 */
export const FALL = 120;
/** 摸到這個比例，剩下的自動好 */
export const ENOUGH = 0.75;

export interface BathState {
  pal: PalId;
  /** 每個位置做到第幾步：0 髒、1 泡泡、2 濕、3 乾淨 */
  spots: number[];
}

export function newBath(prev: PalId | null, rand: () => number): BathState {
  return { pal: pick(PALS.filter((p) => p.id !== prev), rand()).id, spots: SPOTS.map(() => 0) };
}

/** 現在是哪一步；全部乾淨是 null */
export function bathStep(s: BathState): BathStep | null {
  return BATH_STEPS[Math.min(...s.spots)] ?? null;
}

/** 點到線段的距離：手指滑很快時中間的也算摸到 */
export function distToMove(p: Pt, a: Pt, b: Pt): number {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const len = dx * dx + dy * dy;
  const t = len ? Math.max(0, Math.min(1, ((p.x - a.x) * dx + (p.y - a.y) * dy) / len)) : 0;
  return Math.hypot(p.x - a.x - dx * t, p.y - a.y - dy * t);
}

/** 手指從 a 移到 b。沒摸到新的地方就回傳原本的 state */
export function rub(s: BathState, a: Pt, b: Pt): BathState {
  const level = Math.min(...s.spots);
  const step = BATH_STEPS[level];
  if (!step) return s;
  const touched = (p: Pt) => {
    if (step !== "rinse") return distToMove(p, a, b) <= REACH;
    // 水往下流：蓮蓬頭下面一整條都沖得到
    return p.x >= Math.min(a.x, b.x) - REACH && p.x <= Math.max(a.x, b.x) + REACH && p.y >= Math.min(a.y, b.y) - REACH && p.y <= Math.max(a.y, b.y) + FALL;
  };
  let hit = false;
  let spots = s.spots.map((v, i) => {
    if (v !== level || !touched(SPOTS[i])) return v;
    hit = true;
    return level + 1;
  });
  if (!hit) return s;
  if (spots.filter((v) => v > level).length >= spots.length * ENOUGH) spots = spots.map(() => level + 1);
  return { ...s, spots };
}
