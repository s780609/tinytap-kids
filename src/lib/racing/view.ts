/**
 * 賽車的鏡頭：把模擬的位置（x 是路面橫向 0～1、d 是在車子前方多遠）換成畫面座標。
 * 鏡頭往前傾一點，越遠的東西越小：手機橫拿時很矮，這樣路才能又寬、又看得夠遠。
 * 車子旁邊的橫向和縱向比例相同，看起來碰到就是真的碰到；模擬和判定完全不用改。
 */
import { ROAD_W } from "./constants.ts";

export interface Insets {
  top: number;
  right: number;
  bottom: number;
  left: number;
}

export interface View {
  /** 畫面大小（CSS px）與裝置像素比 */
  w: number;
  h: number;
  dpr: number;
  landscape: boolean;
  /** 車子那裡，一個邏輯單位是幾個 CSS px */
  k: number;
  /** 路的正中間 */
  cx: number;
  /** 車子中心在畫面上的 y */
  carY: number;
  /** 傾斜的程度：離車子這麼遠的東西縮成一半大。越小越傾斜 */
  tilt: number;
}

/** 車子前面至少看得到這麼遠（邏輯單位），反應時間才夠 */
export const LOOK_AHEAD = { portrait: 720, landscape: 460 } as const;
/** 直拿時左右鍵佔掉的高度（含間距） */
const PAD_HEIGHT = 124;
/** 幾乎不傾斜（畫面夠高，用不著傾斜就看得夠遠） */
const FLAT = 20000;

const NO_INSETS: Insets = { top: 0, right: 0, bottom: 0, left: 0 };

/**
 * 直拿：路幾乎跟螢幕一樣寬，車子在左右鍵上面。
 * 橫拿：左右鍵在兩側，路在中間佔一半以上，車子可以低一點。
 */
export function computeView(w: number, h: number, dpr: number, insets: Insets = NO_INSETS): View {
  const landscape = w > h;
  const usable = w - insets.left - insets.right;
  const k = Math.max(0.6, Math.min((usable * (landscape ? 0.56 : 0.9)) / ROAD_W, landscape ? h / 270 : 2.4));
  const carY = h - insets.bottom - (landscape ? Math.max(48, 40 * k) : PAD_HEIGHT + 38 * k);
  const ahead = landscape ? LOOK_AHEAD.landscape : LOOK_AHEAD.portrait;
  const spare = k * ahead - carY;
  const tilt = spare > 1 ? Math.min(FLAT, (carY * ahead) / spare) : FLAT;
  return { w, h, dpr, landscape, k, cx: insets.left + usable / 2, carY, tilt };
}

/** 在車子前方 d 的地方，一個邏輯單位是幾個 px */
export const scaleAt = (v: View, d: number): number => (v.k * v.tilt) / (v.tilt + d);

/** 在車子前方 d 的地方，畫面上的 y */
export const yAt = (v: View, d: number): number => v.carY - d * scaleAt(v, d);

/** yAt 的反函式：畫面上的 y 是車子前方多遠 */
export function depthAt(v: View, y: number): number {
  const up = v.carY - y;
  return (v.tilt * up) / (v.k * v.tilt - up);
}

/** 路面位置 x（0～1）在車子前方 d 的地方，畫面上的 x */
export const xAt = (v: View, x: number, d: number): number => v.cx + (x - 0.5) * ROAD_W * scaleAt(v, d);

/** 手指點在畫面上的這一點，是路面的哪個位置（0～1，可能超出路邊） */
export function roadXAt(v: View, px: number, py: number): number {
  // 車子後面的那一小塊用車子那一排的比例，手指往下滑才不會忽然偏掉
  const d = Math.max(0, depthAt(v, Math.max(0, py)));
  return 0.5 + (px - v.cx) / (ROAD_W * scaleAt(v, d));
}
