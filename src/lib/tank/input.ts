import type { Dir } from "./constants.ts";

/** 十字鍵：手指相對中心的位移（y 往下為正）→ 主軸方向；死區 18% 半徑 */
export function dirFromPad(dx: number, dy: number, radius: number): Dir | null {
  if (Math.hypot(dx, dy) < radius * 0.18) return null;
  if (Math.abs(dx) > Math.abs(dy)) return dx > 0 ? 1 : 3;
  return dy > 0 ? 2 : 0;
}

/**
 * 有「黏性」的十字鍵：手指在斜角附近時不會在兩個方向之間抖來抖去。
 * 已經有方向時，另一軸要比目前這一軸大 ratio 倍才換軸；同一軸上的正反向立刻換。
 */
export function dirFromPadSticky(dx: number, dy: number, radius: number, prev: Dir | null, ratio = 1.3): Dir | null {
  if (Math.hypot(dx, dy) < radius * 0.18) return null;
  const ax = Math.abs(dx);
  const ay = Math.abs(dy);
  const horizontal = dx > 0 ? 1 : 3;
  const vertical = dy > 0 ? 2 : 0;
  if (prev === null) return ax > ay ? horizontal : vertical;
  const prevHorizontal = prev === 1 || prev === 3;
  if (prevHorizontal) return ay > ax * ratio ? vertical : horizontal;
  return ax > ay * ratio ? horizontal : vertical;
}

/**
 * 手指滑出十字鍵（或搖桿）外面時，控制中心跟著手指走，永遠離手指最多 reach：
 * 滑得再遠，往回一點點就能馬上換方向，不用先滑回按鈕上。
 */
export function followOrigin(ox: number, oy: number, x: number, y: number, reach: number): { x: number; y: number } {
  const dx = x - ox;
  const dy = y - oy;
  const d = Math.hypot(dx, dy);
  if (d <= reach) return { x: ox, y: oy };
  return { x: x - (dx / d) * reach, y: y - (dy / d) * reach };
}

/**
 * 在畫面上滑動轉彎（小精靈）：滑滿 min 就決定方向。
 * 滑得很斜、分不出要往哪邊時先不急著決定，再滑一點（3 倍）還是很斜才挑比較長的那一軸，
 * 這樣手指歪歪的也不會轉錯邊。回傳 null 是還沒決定。
 */
export function swipeDir(dx: number, dy: number, min: number, ratio = 1.4): Dir | null {
  const d = Math.hypot(dx, dy);
  if (d < min) return null;
  const long = Math.max(Math.abs(dx), Math.abs(dy));
  const short = Math.min(Math.abs(dx), Math.abs(dy));
  if (long < short * ratio && d < min * 3) return null;
  if (Math.abs(dx) > Math.abs(dy)) return dx > 0 ? 1 : 3;
  return dy > 0 ? 2 : 0;
}

/** 鍵盤方向：最後按下且仍按著的優先 */
export class DirStack {
  private stack: Dir[] = [];

  press(dir: Dir): void {
    if (!this.stack.includes(dir)) this.stack.push(dir);
  }

  release(dir: Dir): void {
    this.stack = this.stack.filter((d) => d !== dir);
  }

  clear(): void {
    this.stack = [];
  }

  current(): Dir | null {
    return this.stack.length > 0 ? this.stack[this.stack.length - 1] : null;
  }
}
