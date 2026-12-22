/**
 * 遊戲中地圖最多能多大（px）：跟 .retro-layout 的格線一致，
 * 扣掉瀏海與手勢列；直拿時上面留資訊列、下面留控制，橫拿時兩側留控制、高度全部給地圖。
 */
export function mapSpace(layout: HTMLElement, room: { side: number; bottom: number }): { w: number; h: number } {
  const cs = getComputedStyle(layout);
  const w = layout.clientWidth - parseFloat(cs.paddingLeft) - parseFloat(cs.paddingRight);
  const h = layout.clientHeight - parseFloat(cs.paddingTop) - parseFloat(cs.paddingBottom);
  if (layout.clientWidth > layout.clientHeight) return { w: w - Math.max(room.side, w * 0.2) * 2, h };
  return { w, h: h - parseFloat(cs.getPropertyValue("--retro-hud")) - room.bottom };
}

/** 四款共用的方向鍵：WASD 與方向鍵（0 上、1 右、2 下、3 左） */
export const KEY_DIRS: Record<string, 0 | 1 | 2 | 3> = {
  ArrowUp: 0,
  KeyW: 0,
  ArrowRight: 1,
  KeyD: 1,
  ArrowDown: 2,
  KeyS: 2,
  ArrowLeft: 3,
  KeyA: 3,
};
