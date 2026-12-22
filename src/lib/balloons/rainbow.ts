/**
 * 氣球點點樂的彩虹：每戳破一顆就從左邊的山坡長出一段，長滿十段橫過整片天空（純函式）。
 */

/** 彩虹有幾道顏色（跟 RAINBOW_COLORS 一樣多） */
export const RAINBOW_BANDS = 7;

export interface RainbowArc {
  /** 半橢圓的圓心：在畫面正中間的地平線上 */
  cx: number;
  cy: number;
  /** 最外圈的半徑 */
  rx: number;
  ry: number;
  /** 一道顏色多寬 */
  band: number;
}

const clamp = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, v));

/** 依畫面大小排好彩虹：左右兩隻腳都在畫面裡，直拿時不會拉得太高太尖 */
export function rainbowArc(w: number, h: number, horizon: number): RainbowArc {
  const band = clamp(Math.min(w, h) * 0.028, 8, 18);
  const rx = Math.min(w / 2 - 6, h * 1.1);
  const ry = Math.min(horizon - Math.max(16, h * 0.07), rx * 1.6);
  return { cx: w / 2, cy: horizon, rx, ry, band };
}

/** 彩虹上的一點：t 是 0（左腳）～1（右腳），inset 是從最外圈往內縮多少 */
export function rainbowPoint(arc: RainbowArc, t: number, inset = 0): { x: number; y: number } {
  const angle = Math.PI * clamp(t, 0, 1);
  return {
    x: arc.cx - Math.cos(angle) * (arc.rx - inset),
    y: arc.cy - Math.sin(angle) * (arc.ry - inset),
  };
}

/** 沿著彩虹往右走時，這一點的坡度（度；上坡是負的） */
export function rainbowSlope(arc: RainbowArc, t: number): number {
  const angle = Math.PI * clamp(t, 0, 1);
  return (Math.atan2(-Math.cos(angle) * arc.ry, Math.sin(angle) * arc.rx) * 180) / Math.PI;
}

/** 彩虹慢慢長到目標長度；差一點點時直接到，不會永遠差一截 */
export function growRainbow(current: number, target: number): number {
  const next = current + (target - current) * 0.09;
  return Math.abs(target - next) < 0.002 ? target : next;
}
