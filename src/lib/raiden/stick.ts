/**
 * 虛擬搖桿（復古雷電、城市狂飆共用）：把手指的位移換成 -1～1 的移動方向（純函式，方便測試）。
 */
import { followOrigin } from "../tank/input.ts";

/** 中間這一圈（佔行程的比例）不算推動，手指稍微晃一下不會飄 */
export const STICK_DEAD = 0.15;

export interface StickFeel {
  /** 推到底的距離（佔底座半徑的比例），越短越靈敏 */
  travel: number;
  /** 手指離中心超過幾倍底座半徑時，底座跟著手指走；越接近 travel，回頭越快 */
  reach: number;
  dead: number;
  /** 1 是推多少就多快；小於 1 是輕輕推就很快 */
  curve: number;
}

/** 城市：慢慢加油門，行程長一點 */
export const CITY_FEEL: StickFeel = { travel: 0.55, reach: 1.15, dead: STICK_DEAD, curve: 1 };
/** 雷電：閃子彈要快，行程短、回頭馬上有反應 */
export const RAIDEN_FEEL: StickFeel = { travel: 0.39, reach: 0.5, dead: 0.1, curve: 0.7 };
/** 雷電的搖桿推到底比鍵盤快這麼多倍 */
export const RAIDEN_STICK_BOOST = 1.4;

/**
 * ox, oy：手指相對搖桿中心的位移（px，往下是正）；radius：推到底的距離。
 * 回傳長度 0～1 的向量，從死區外緣由 0 平滑變大，推到底（或超過）是 1。
 */
export function stickVector(ox: number, oy: number, radius: number, dead = STICK_DEAD, curve = 1): { dx: number; dy: number } {
  const d = Math.hypot(ox, oy);
  const still = radius * dead;
  if (d <= still) return { dx: 0, dy: 0 };
  const mag = Math.min(1, (d - still) / (radius - still)) ** curve;
  return { dx: (ox / d) * mag, dy: (oy / d) * mag };
}

/**
 * 手指移到 (cx, cy)：底座該在哪裡（x, y）、搖桿頭離底座多遠（kx, ky）、推的方向（dx, dy）。
 * at 是底座現在的中心，base 是底座半徑（px）。
 */
export function moveStick(at: { x: number; y: number }, cx: number, cy: number, base: number, feel: StickFeel) {
  const { x, y } = followOrigin(at.x, at.y, cx, cy, base * feel.reach);
  const radius = base * feel.travel;
  const ox = cx - x;
  const oy = cy - y;
  const d = Math.hypot(ox, oy);
  const k = d > radius ? radius / d : 1;
  return { x, y, kx: ox * k, ky: oy * k, ...stickVector(ox, oy, radius, feel.dead, feel.curve) };
}

/** 鍵盤方向和搖桿一起用時相加；max 是搖桿推到底有多快（鍵盤是 1） */
export function mergeAxis(key: number, stick: number, max = 1): number {
  return Math.max(-max, Math.min(max, key + stick * max));
}
