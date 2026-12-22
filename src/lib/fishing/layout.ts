/**
 * 釣魚畫面的版面：水鋪滿整個畫面，直拿時岸邊在下面、手機橫拿時岸邊在右邊。
 * 水桶、魚餌、圖鑑、回收桶都放在岸上；座標都是 CSS 像素。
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

/** 瀏海、手勢列佔掉的寬度 */
export interface Insets {
  top: number;
  right: number;
  bottom: number;
  left: number;
}

export interface PondLayout {
  w: number;
  h: number;
  /** 橫向的矮螢幕（手機橫放）：岸邊在右邊 */
  landscape: boolean;
  /** 看得到水的範圍（鋪到畫面邊緣，上面的按鈕浮在水上） */
  water: Rect;
  /** 魚游的範圍：避開上面那排按鈕 */
  pond: Rect;
  /** 岸邊（水桶、釣竿、回收桶所在的那一塊） */
  grass: Rect;
  rodBase: Point;
  rodTip: Point;
  /** 岸上那排按鈕多大，跟各自的中心 */
  button: number;
  /** 水桶（魚飛進去的終點） */
  bucket: Point;
  bait: Point;
  dex: Point;
  bin: Point;
  /** 捲線輪的中心與直徑 */
  reel: Point & { size: number };
  /** 撿到的垃圾：第一格的中心、往左和往上一格差多少、一排幾個 */
  junk: Point & { dx: number; dy: number; perRow: number };
  /** 連續釣到的格子（中心） */
  streak: Point;
  /** 任務卡與換場景按鈕那一排的範圍 */
  top: Rect;
  /** 訊息泡泡：水平中心、離上面多遠 */
  message: Point;
  /** 「收下 / 丟回去」面板的水平中心、離畫面底部多遠 */
  choice: { x: number; bottom: number };
  /** 魚要放大幾倍：螢幕越大魚越大 */
  fishScale: number;
}

/** 按鈕離畫面邊緣多遠 */
const EDGE = 12;
const GAP = 8;
/** 上面那排按鈕佔的高度（含底下的空） */
export const TOP_BAR = 74;
/** 直向時岸邊的高度（不含手勢列） */
export const SHORE_HEIGHT = 124;
/** 高度不到這個數字的橫向螢幕改用左右版面 */
export const LANDSCAPE_MAX_HEIGHT = 520;
/** 岸上的垃圾最多排幾個位置，再多就疊在一起 */
export const JUNK_SLOTS = 6;

const NO_INSETS: Insets = { top: 0, right: 0, bottom: 0, left: 0 };
const clamp = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, v));

/** 魚的大小跟著池塘走：手機上大約 1.3 倍，平板最多 1.9 倍 */
const fishScaleFor = (pond: Rect) => clamp(Math.min(pond.w, pond.h * 1.35) / 300, 1.1, 1.9);

export function computeLayout(w: number, h: number, insets: Insets = NO_INSETS): PondLayout {
  const landscape = w > h && h < LANDSCAPE_MAX_HEIGHT;
  const right = w - insets.right - EDGE;
  const bottom = h - insets.bottom - EDGE;
  if (landscape) {
    const side = Math.round(clamp(w * 0.28, 204, 250)) + insets.right;
    const x0 = w - side;
    const left = x0 + EDGE;
    const pond: Rect = { x: insets.left, y: 24, w: x0 - insets.left - 12, h: h - insets.bottom - 24 - 14 };
    const button = 56;
    const rowY = EDGE + 56 + GAP + button / 2 + 4;
    const step = (right - left - button) / 2;
    const bin = { x: right - 34, y: bottom - 30 };
    const reelTop = TOP_BAR + 4;
    const size = Math.min(right - left, h - insets.bottom - reelTop - 10);
    return {
      w,
      h,
      landscape,
      water: { x: 0, y: 0, w: x0, h },
      pond,
      grass: { x: x0, y: 0, w: side, h },
      rodBase: { x: x0 + 34, y: h - 4 },
      rodTip: { x: x0 - 64, y: Math.round(h * 0.3) },
      button,
      bucket: { x: left + button / 2, y: rowY },
      bait: { x: left + button / 2 + step, y: rowY },
      dex: { x: left + button / 2 + step * 2, y: rowY },
      bin,
      reel: { x: (left + right) / 2, y: reelTop + size / 2, size },
      junk: { x: bin.x - 56, y: bin.y + 6, dx: 42, dy: 44, perRow: 3 },
      streak: { x: (left + right) / 2, y: rowY + button / 2 + 26 },
      top: { x: left, y: EDGE, w: right - left, h: 56 },
      message: { x: insets.left + 80 + (x0 - insets.left - 80) / 2, y: EDGE },
      choice: { x: insets.left + (x0 - insets.left) / 2, bottom: insets.bottom + EDGE },
      fishScale: fishScaleFor(pond),
    };
  }
  const shoreTop = h - insets.bottom - SHORE_HEIGHT;
  const top = insets.top + TOP_BAR;
  const pond: Rect = { x: 0, y: top, w, h: shoreTop - top - 16 };
  const button = 64;
  const first = insets.left + EDGE + button / 2;
  const rowY = bottom - button / 2;
  const size = Math.round(clamp(w * 0.54, 180, 230));
  return {
    w,
    h,
    landscape,
    water: { x: 0, y: 0, w, h: shoreTop },
    pond,
    grass: { x: 0, y: shoreTop, w, h: h - shoreTop },
    rodBase: { x: Math.round(w * 0.7), y: h - 4 },
    rodTip: { x: Math.round(w * 0.78), y: shoreTop - Math.round(Math.min(150, pond.h * 0.28)) },
    button,
    bucket: { x: first, y: rowY },
    bait: { x: first + button + GAP, y: rowY },
    dex: { x: first + (button + GAP) * 2, y: rowY },
    bin: { x: right - button / 2, y: rowY },
    reel: { x: w / 2, y: bottom - 6 - size / 2, size },
    junk: { x: right - 24, y: shoreTop + 24, dx: Math.min(44, (w - 160) / JUNK_SLOTS), dy: 0, perRow: JUNK_SLOTS },
    streak: { x: insets.left + EDGE + 42, y: shoreTop + 24 },
    top: { x: insets.left + 80, y: insets.top + EDGE, w: right - insets.left - 80, h: 56 },
    message: { x: w / 2, y: top + 6 },
    choice: { x: w / 2, bottom: insets.bottom + EDGE },
    fishScale: fishScaleFor(pond),
  };
}

/** 第 i 個垃圾放在岸上的哪裡：從右邊往左排，排滿一排往上疊 */
export function junkSlot(layout: PondLayout, i: number): Point {
  const k = i % JUNK_SLOTS;
  const { x, y, dx, dy, perRow } = layout.junk;
  return { x: x - (k % perRow) * dx, y: y - Math.floor(k / perRow) * dy };
}

/** 畫面上的點換成池塘正規化座標；不在水裡回傳 null，點在水邊就算最靠邊的位置 */
export function toPond(layout: PondLayout, px: number, py: number): Point | null {
  const { pond, water } = layout;
  if (px < water.x || px > water.x + water.w || py < water.y || py > water.y + water.h) return null;
  return {
    x: clamp((px - pond.x) / pond.w, 0, 1),
    y: clamp((py - pond.y) / pond.h, 0, 1),
  };
}

/**
 * 捲線時整個畫面要往上移多少，鉤子和魚才不會被捲線輪蓋住（橫拿時輪子在岸上，不用移）。
 * hookY 是鉤子在畫面上的位置。
 */
export function reelLift(layout: PondLayout, hookY: number): number {
  if (layout.landscape) return 0;
  const clear = layout.reel.y - layout.reel.size / 2 - 40 * layout.fishScale - 24;
  return Math.max(0, hookY - clear);
}
