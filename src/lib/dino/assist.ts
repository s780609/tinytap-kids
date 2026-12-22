/**
 * 拼圖的小幫手：小手指沒按準也拿得起碎片、卡住時提示該放哪裡（純函式，方便測試）。
 */
import type { Point } from "./puzzle.ts";

/** 這麼久沒有動作就提示一片該放哪；提示亮多久（ms） */
export const IDLE_HINT_MS = 9000;
export const HINT_SHOW_MS = 3200;
/** 拿在手上這麼久還沒放好，就把它的位置亮起來（ms） */
export const DRAG_HINT_MS = 2500;
/** 同一片放錯這麼多次之後，一拿起來就亮 */
export const MISS_HINT = 2;

/**
 * 按下去的地方最靠近托盤上的哪一片。w×h 是碎片在托盤上的大小（不含榫頭），
 * 離碎片邊緣 reach px 以內都算拿到；都不夠近就回傳 null。
 */
export function nearestPiece(
  x: number,
  y: number,
  trayPos: readonly (Point | undefined)[],
  placed: readonly boolean[],
  w: number,
  h: number,
  reach: number
): number | null {
  let best: number | null = null;
  let bestD = Infinity;
  trayPos.forEach((p, piece) => {
    if (!p || placed[piece]) return;
    const dx = Math.abs(x - (p.x + w / 2));
    const dy = Math.abs(y - (p.y + h / 2));
    if (dx > w / 2 + reach || dy > h / 2 + reach) return;
    const d = Math.hypot(dx, dy);
    if (d < bestD) {
      bestD = d;
      best = piece;
    }
  });
  return best;
}

/** 卡住時提示哪一片：放錯最多次的先，沒有的話就托盤上的第一片；全部拼好回傳 null */
export function hintPiece(order: readonly number[], placed: readonly boolean[], misses: readonly number[]): number | null {
  let best: number | null = null;
  for (const piece of order) {
    if (placed[piece]) continue;
    if (best === null || (misses[piece] ?? 0) > (misses[best] ?? 0)) best = piece;
  }
  return best;
}

/** 放手的地方有沒有在拼板上（碎片中心）：在拼板上又不對才算放錯，丟回托盤不算 */
export function onBoard(cx: number, cy: number, board: { x: number; y: number; size: number }): boolean {
  return cx >= board.x && cy >= board.y && cx <= board.x + board.size && cy <= board.y + board.size;
}
