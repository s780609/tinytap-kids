/**
 * 釣魚畫面的版面：直向是「上面一排按鈕、中間池塘、下面草地（水桶、釣竿、回收桶）」，
 * 手機橫放時高度不夠，改成「左邊池塘、右邊草地」。座標都是 CSS 像素。
 */

export interface Rect {
  x: number;
  y: number;
  w: number;
  h: number;
}

export interface Point {
  x: number;
  y: number;
}

export interface PondLayout {
  w: number;
  h: number;
  /** 橫向的矮螢幕（手機橫放）：草地在右邊 */
  landscape: boolean;
  pond: Rect;
  /** 草地（水桶、釣竿、回收桶所在的那一塊） */
  grass: Rect;
  rodBase: Point;
  rodTip: Point;
  /** 水桶的中心（魚飛進去的終點） */
  bucket: Point;
  /** 回收桶的中心 */
  bin: Point;
  /** 餌盒按鈕的中心 */
  bait: Point;
  /** 捲線輪的中心與直徑 */
  reel: Point & { size: number };
  /** 撿到的垃圾排在草地上的第一格 */
  junk: Point;
  /** 連續釣到的格子（中心） */
  streak: Point;
  /** 訊息泡泡與「收下 / 丟回去」面板的水平中心 */
  centerX: number;
  /** 「收下 / 丟回去」面板的底邊離畫面底部多遠 */
  choiceBottom: number;
}

/** 上面那排按鈕的高度（直向） */
export const TOP_BAR = 84;
/** 直向時下面草地的高度 */
export const HUD_HEIGHT = 170;
/** 高度不到這個數字的橫向螢幕改用左右版面 */
export const LANDSCAPE_MAX_HEIGHT = 520;
/** 草地上的垃圾最多排幾個位置，再多就疊在一起 */
export const JUNK_SLOTS = 6;

export function computeLayout(w: number, h: number): PondLayout {
  const landscape = w > h && h < LANDSCAPE_MAX_HEIGHT;
  if (landscape) {
    const top = 76;
    const side = Math.round(Math.max(190, Math.min(250, w * 0.27)));
    const x0 = w - side;
    const pond: Rect = { x: 14, y: top, w: x0 - 24, h: h - top - 12 };
    const reelSize = Math.max(110, Math.min(160, side - 30, h - top - 64));
    return {
      w,
      h,
      landscape,
      pond,
      grass: { x: x0, y: top, w: side, h: h - top },
      rodBase: { x: x0 + 10, y: h - 6 },
      rodTip: { x: x0 - 44, y: top + Math.round(pond.h * 0.3) },
      // 水桶的數字和餌盒要隔開（草地最窄只有 190px）
      bucket: { x: x0 + 52, y: top + 62 },
      bin: { x: w - 56, y: h - 66 },
      bait: { x: w - 40, y: top + 58 },
      reel: { x: x0 + side / 2, y: top + (h - top) / 2 - 16, size: reelSize },
      junk: { x: w - 130, y: h - 42 },
      // 餌盒和回收桶中間
      streak: { x: w - 48, y: Math.round((top + 90 + h - 108) / 2) },
      centerX: pond.x + pond.w / 2,
      choiceBottom: 20,
    };
  }
  const pond: Rect = { x: 14, y: TOP_BAR, w: w - 28, h: h - TOP_BAR - HUD_HEIGHT };
  return {
    w,
    h,
    landscape,
    pond,
    grass: { x: 0, y: h - HUD_HEIGHT, w, h: HUD_HEIGHT },
    rodBase: { x: w / 2 - 10, y: h - 8 },
    rodTip: { x: w / 2 + 80, y: h - HUD_HEIGHT + 6 },
    bucket: { x: 62, y: h - 96 },
    bin: { x: w - 56, y: h - 66 },
    bait: { x: Math.round(Math.min(w / 2 - 44, 166)), y: h - 46 },
    streak: { x: Math.round(Math.min(w / 2 - 44, 166)), y: h - HUD_HEIGHT + 26 },
    reel: { x: w - 96, y: h - 128, size: 160 },
    junk: { x: w - 130, y: h - 42 },
    centerX: w / 2,
    choiceBottom: HUD_HEIGHT + 14,
  };
}

/** 第 i 個垃圾放在草地上的哪裡：回收桶左邊，兩個一排往上疊 */
export function junkSlot(layout: PondLayout, i: number): Point {
  const k = i % JUNK_SLOTS;
  return { x: layout.junk.x - (k % 2) * 38, y: layout.junk.y - Math.floor(k / 2) * 40 };
}

/** 畫面上的點換成池塘正規化座標；不在池塘裡回傳 null */
export function toPond(layout: PondLayout, px: number, py: number): Point | null {
  const { pond } = layout;
  if (px < pond.x || px > pond.x + pond.w || py < pond.y || py > pond.y + pond.h) return null;
  return { x: (px - pond.x) / pond.w, y: (py - pond.y) / pond.h };
}
