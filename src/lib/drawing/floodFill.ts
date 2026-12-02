/**
 * 填色桶：從一點開始，把顏色相近、連在一起的區域找出來。
 * 直接處理 ImageData 的 RGBA 位元組，純運算，方便測試。
 */

export interface FillOptions {
  /** 顏色差多少以內算同一塊（0～255，比的是預乘透明度後各通道的最大差） */
  tolerance?: number;
  /** 跟圖一樣大的遮罩，非 0 的像素是線條，填色不會穿過去 */
  barrier?: Uint8Array | null;
  /** 找到的區域往外長幾個像素，蓋掉筆跡邊緣半透明的毛邊（可以長到線條底下） */
  grow?: number;
  /** 起點剛好點在線條上時，往外找幾個像素內最近的空位當起點 */
  seedSearch?: number;
}

export interface FillRegion {
  /** 跟圖一樣大，1 = 要填色的像素 */
  mask: Uint8Array;
  /** 要填色的像素的範圍（含兩端） */
  x0: number;
  y0: number;
  x1: number;
  y1: number;
  count: number;
}

/** 起點在線條上時，在 radius 內找最近的不是線條的像素；找不到回傳 -1 */
function nearestOpen(
  barrier: Uint8Array,
  w: number,
  h: number,
  sx: number,
  sy: number,
  radius: number
): number {
  let best = -1;
  let bestD = Infinity;
  for (let y = Math.max(0, sy - radius); y <= Math.min(h - 1, sy + radius); y++) {
    for (let x = Math.max(0, sx - radius); x <= Math.min(w - 1, sx + radius); x++) {
      if (barrier[y * w + x] !== 0) continue;
      const d = (x - sx) * (x - sx) + (y - sy) * (y - sy);
      if (d < bestD) {
        bestD = d;
        best = y * w + x;
      }
    }
  }
  return best;
}

/**
 * 找出從 (sx, sy) 開始要填色的區域；起點在圖外、或被線條包住找不到空位時回傳 null。
 * 不會改動 data。
 */
export function floodFill(
  data: Uint8ClampedArray | Uint8Array,
  w: number,
  h: number,
  sx: number,
  sy: number,
  options: FillOptions = {}
): FillRegion | null {
  const { tolerance = 40, barrier = null, grow = 0, seedSearch = 0 } = options;
  sx = Math.floor(sx);
  sy = Math.floor(sy);
  if (sx < 0 || sy < 0 || sx >= w || sy >= h) return null;
  let seed = sy * w + sx;
  if (barrier && barrier[seed] !== 0) {
    seed = seedSearch > 0 ? nearestOpen(barrier, w, h, sx, sy, seedSearch) : -1;
    if (seed < 0) return null;
  }

  // 用預乘透明度的顏色比較：完全透明的像素不管 RGB 是什麼都算一樣
  const sa = data[seed * 4 + 3];
  const sr = (data[seed * 4] * sa) / 255;
  const sg = (data[seed * 4 + 1] * sa) / 255;
  const sb = (data[seed * 4 + 2] * sa) / 255;
  const mask = new Uint8Array(w * h);
  const matches = (i: number) => {
    if (mask[i] !== 0 || (barrier !== null && barrier[i] !== 0)) return false;
    const o = i * 4;
    const a = data[o + 3];
    if (Math.abs(a - sa) > tolerance) return false;
    const k = a / 255;
    return (
      Math.abs(data[o] * k - sr) <= tolerance &&
      Math.abs(data[o + 1] * k - sg) <= tolerance &&
      Math.abs(data[o + 2] * k - sb) <= tolerance
    );
  };

  let x0 = w;
  let y0 = h;
  let x1 = -1;
  let y1 = -1;
  let count = 0;
  // 掃描線填色：一次填一整段橫線，再把上下兩列接得到的段落排進去
  const stack: number[] = [seed];
  while (stack.length > 0) {
    const i = stack.pop() as number;
    if (!matches(i)) continue;
    const y = Math.floor(i / w);
    const row = y * w;
    let xl = i - row;
    let xr = xl;
    while (xl > 0 && matches(row + xl - 1)) xl--;
    while (xr < w - 1 && matches(row + xr + 1)) xr++;
    for (let x = xl; x <= xr; x++) mask[row + x] = 1;
    count += xr - xl + 1;
    if (xl < x0) x0 = xl;
    if (xr > x1) x1 = xr;
    if (y < y0) y0 = y;
    if (y > y1) y1 = y;
    for (const ny of [y - 1, y + 1]) {
      if (ny < 0 || ny >= h) continue;
      const nrow = ny * w;
      let inRun = false;
      for (let x = xl; x <= xr; x++) {
        const ok = matches(nrow + x);
        if (ok && !inRun) stack.push(nrow + x);
        inRun = ok;
      }
    }
  }
  if (count === 0) return null;

  for (let pass = 0; pass < grow; pass++) {
    const gx0 = Math.max(0, x0 - 1);
    const gy0 = Math.max(0, y0 - 1);
    const gx1 = Math.min(w - 1, x1 + 1);
    const gy1 = Math.min(h - 1, y1 + 1);
    const added: number[] = [];
    for (let y = gy0; y <= gy1; y++) {
      for (let x = gx0; x <= gx1; x++) {
        const i = y * w + x;
        if (mask[i] !== 0) continue;
        if (
          (x > 0 && mask[i - 1] === 1) ||
          (x < w - 1 && mask[i + 1] === 1) ||
          (y > 0 && mask[i - w] === 1) ||
          (y < h - 1 && mask[i + w] === 1)
        ) {
          added.push(i);
        }
      }
    }
    for (const i of added) mask[i] = 1;
    count += added.length;
    x0 = gx0;
    y0 = gy0;
    x1 = gx1;
    y1 = gy1;
  }
  return { mask, x0, y0, x1, y1, count };
}

/** 把 region 標出來的像素塗成 (r, g, b, a)。 */
export function paintRegion(
  data: Uint8ClampedArray | Uint8Array,
  w: number,
  region: FillRegion,
  r: number,
  g: number,
  b: number,
  a = 255
): void {
  for (let y = region.y0; y <= region.y1; y++) {
    for (let x = region.x0; x <= region.x1; x++) {
      const i = y * w + x;
      if (region.mask[i] === 0) continue;
      const o = i * 4;
      data[o] = r;
      data[o + 1] = g;
      data[o + 2] = b;
      data[o + 3] = a;
    }
  }
}

/** 起點的顏色是不是已經跟要填的顏色一樣（一樣就不用填了）。 */
export function sameColorAt(
  data: Uint8ClampedArray | Uint8Array,
  w: number,
  x: number,
  y: number,
  r: number,
  g: number,
  b: number,
  a = 255
): boolean {
  const o = (Math.floor(y) * w + Math.floor(x)) * 4;
  return data[o] === r && data[o + 1] === g && data[o + 2] === b && data[o + 3] === a;
}
