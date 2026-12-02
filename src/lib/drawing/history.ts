/**
 * 畫畫板的撤銷 / 重做：每一筆只存「被改到的那一小塊」改之前的樣子，
 * 而不是整張畫布，再用總位元組數和筆數兩個上限把最舊的丟掉。
 * 像素資料的型別由呼叫端決定（瀏覽器裡是 ImageData），這裡只管帳。
 */

export interface Rect {
  x: number;
  y: number;
  w: number;
  h: number;
}

export interface Patch<T> extends Rect {
  /** 這一塊在動手之前的像素 */
  pixels: T;
  /** 佔多少位元組（w × h × 4） */
  bytes: number;
}

export interface History<T> {
  undo: Patch<T>[];
  redo: Patch<T>[];
}

export interface HistoryLimits {
  maxEntries: number;
  maxBytes: number;
}

export const createHistory = <T>(): History<T> => ({ undo: [], redo: [] });

export const historyBytes = <T>(h: History<T>) =>
  h.undo.reduce((n, p) => n + p.bytes, 0) + h.redo.reduce((n, p) => n + p.bytes, 0);

export const canUndo = <T>(h: History<T>) => h.undo.length > 0;
export const canRedo = <T>(h: History<T>) => h.redo.length > 0;

/** 超過上限就從最舊的撤銷紀錄開始丟，最新的一筆一定留著。回傳丟掉幾筆。 */
function trim<T>(h: History<T>, limits: HistoryLimits): number {
  let dropped = 0;
  let bytes = historyBytes(h);
  while (
    h.undo.length > 1 &&
    (h.undo.length + h.redo.length > limits.maxEntries || bytes > limits.maxBytes)
  ) {
    bytes -= (h.undo.shift() as Patch<T>).bytes;
    dropped++;
  }
  return dropped;
}

/** 記下新的一筆（畫了新的東西，之前的重做紀錄就作廢）。回傳因為超過上限被丟掉的筆數。 */
export function record<T>(h: History<T>, patch: Patch<T>, limits: HistoryLimits): number {
  h.redo.length = 0;
  h.undo.push(patch);
  return trim(h, limits);
}

/**
 * 撤銷一步：capture 會被叫來抓同一塊「現在」的像素（存起來給重做用），
 * 回傳要貼回畫布的那一塊；沒有東西可以撤銷時回傳 null。
 */
export function stepBack<T>(
  h: History<T>,
  capture: (rect: Rect) => Patch<T>
): Patch<T> | null {
  const patch = h.undo.pop();
  if (!patch) return null;
  h.redo.push(capture(patch));
  return patch;
}

/** 重做一步，跟 stepBack 相反。 */
export function stepForward<T>(
  h: History<T>,
  capture: (rect: Rect) => Patch<T>
): Patch<T> | null {
  const patch = h.redo.pop();
  if (!patch) return null;
  h.undo.push(capture(patch));
  return patch;
}

export function clearHistory<T>(h: History<T>): void {
  h.undo.length = 0;
  h.redo.length = 0;
}

/** 髒區域（含兩端的浮點座標範圍）；minX > maxX 代表空的 */
export interface Bounds {
  minX: number;
  minY: number;
  maxX: number;
  maxY: number;
}

export const emptyBounds = (): Bounds => ({
  minX: Infinity,
  minY: Infinity,
  maxX: -Infinity,
  maxY: -Infinity,
});

/** 把以 (x, y) 為中心、半徑 pad 的範圍併進 bounds */
export function growBounds(b: Bounds, x: number, y: number, pad: number): void {
  if (x - pad < b.minX) b.minX = x - pad;
  if (y - pad < b.minY) b.minY = y - pad;
  if (x + pad > b.maxX) b.maxX = x + pad;
  if (y + pad > b.maxY) b.maxY = y + pad;
}

/**
 * 把 bounds（CSS px）換成畫布像素的整數矩形：乘上 scale、往外取整、裁在 width × height 內。
 * 空的或完全在畫布外回傳 null。
 */
export function boundsToRect(
  b: Bounds,
  scale: number,
  width: number,
  height: number
): Rect | null {
  if (b.minX > b.maxX || b.minY > b.maxY) return null;
  const x0 = Math.max(0, Math.floor(b.minX * scale));
  const y0 = Math.max(0, Math.floor(b.minY * scale));
  const x1 = Math.min(width, Math.ceil(b.maxX * scale));
  const y1 = Math.min(height, Math.ceil(b.maxY * scale));
  if (x1 <= x0 || y1 <= y0) return null;
  return { x: x0, y: y0, w: x1 - x0, h: y1 - y0 };
}
