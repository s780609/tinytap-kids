/**
 * 畫畫板的紙與色盤排版（純運算）。
 * 紙一旦畫過大小就固定；轉手機時整張紙等比例縮放放進畫面，畫不會被切掉。
 */

export interface Placement {
  /** 紙的左上角在畫面上的位置 */
  x: number;
  y: number;
  /** 紙縮放幾倍 */
  k: number;
}

/** 把 w × h 的紙放進 viewW × viewH 的畫面正中間；大小一樣時剛好鋪滿 */
export function placePaper(w: number, h: number, viewW: number, viewH: number): Placement {
  const k = Math.min(viewW / w, viewH / h);
  return { x: (viewW - w * k) / 2, y: (viewH - h * k) / 2, k };
}

/** 長度 length 的格子列放得下幾個（每個 item、間隔 gap），至少 1 個 */
export const slotCount = (length: number, item: number, gap: number) =>
  Math.max(1, Math.floor((length + gap) / (item + gap)));

/**
 * 蠟筆盒裡露出來的 n 枝顏色：照固定順序，正在用的顏色不在裡面時換掉最後一枝，
 * 這樣從大色盤挑的顏色也看得到自己選了誰，其他顏色的位置不會跑掉。
 */
export function visibleColors(order: readonly string[], n: number, current: string): string[] {
  const list = order.slice(0, n);
  if (!list.includes(current)) list[list.length - 1] = current;
  return list;
}
