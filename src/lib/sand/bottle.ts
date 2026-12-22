/**
 * 彩色沙瓶：選一個瓶子，一層一層倒彩色沙，用棒子畫花紋、搖一搖，最後蓋上蓋子。
 * 沙的動作跟玩沙沙一樣（sandGrid），瓶子外面全部是牆。純運算，方便測試。
 */
import {
  clearRegion,
  dyeOf,
  EMPTY,
  kindOf,
  LOOSE,
  makeRegion,
  markAll,
  stepRegion,
  tintOf,
  unionRegion,
  WALL,
  type Region,
  type SandGrid,
} from "./sandGrid.ts";
import { launch, stepSpray, type Grain } from "./spray.ts";

export const BOTTLE_COLS = 100;
export const BOTTLE_ROWS = 110;

type Point = readonly [number, number];

export interface BottleShape {
  id: string;
  label: string;
  /** 幾個多邊形疊在一起的外形（格） */
  outline: readonly (readonly Point[])[];
  /** 玻璃上的小臉（小熊），x、y 是兩眼中間 */
  face?: { x: number; y: number };
}

const CX = BOTTLE_COLS / 2;

/** n 越大越方：2 是橢圓，5 是圓角的罐子 */
const blob = (cx: number, cy: number, rx: number, ry: number, n = 2): Point[] =>
  Array.from({ length: 72 }, (_, i) => {
    const a = (i / 72) * Math.PI * 2;
    const c = Math.cos(a);
    const s = Math.sin(a);
    return [cx + Math.sign(c) * Math.abs(c) ** (2 / n) * rx, cy + Math.sign(s) * Math.abs(s) ** (2 / n) * ry] as const;
  });

const heart: Point[] = Array.from({ length: 90 }, (_, i) => {
  const t = (i / 90) * Math.PI * 2;
  const y = 13 * Math.cos(t) - 5 * Math.cos(2 * t) - 2 * Math.cos(3 * t) - Math.cos(4 * t);
  return [CX + 16 * Math.sin(t) ** 3 * 2.85, 50 - y * 3.2] as const;
});

const star: Point[] = Array.from({ length: 10 }, (_, i) => {
  const a = -Math.PI / 2 + (i * Math.PI) / 5;
  const r = i % 2 === 0 ? 51 : 31;
  return [CX + Math.cos(a) * r, 62 + Math.sin(a) * r] as const;
});

export const BOTTLES: BottleShape[] = [
  { id: "jar", label: "圓罐子", outline: [blob(CX, 60, 37, 46, 5)] },
  { id: "heart", label: "愛心", outline: [heart] },
  { id: "star", label: "星星", outline: [star] },
  {
    id: "bear",
    label: "小熊",
    outline: [blob(22, 24, 14, 14), blob(78, 24, 14, 14), blob(CX, 42, 36, 30), blob(CX, 82, 32, 25)],
    face: { x: CX, y: 42 },
  },
  { id: "gourd", label: "葫蘆", outline: [blob(CX, 34, 25, 23), blob(CX, 78, 38, 29)] },
  { id: "house", label: "小房子", outline: [[[CX, 10], [94, 50], [84, 50], [84, 106], [16, 106], [16, 50], [6, 50]]] },
];

export const SAND_DYES = [
  { label: "紅色", hex: "#F0525A" },
  { label: "橘色", hex: "#FF9142" },
  { label: "黃色", hex: "#FFD043" },
  { label: "綠色", hex: "#4CC27A" },
  { label: "藍色", hex: "#45B5F0" },
  { label: "紫色", hex: "#9C6BEA" },
  { label: "粉紅色", hex: "#FF8FBF" },
  { label: "白色", hex: "#FBF6EC" },
] as const;
/** 選這個的話倒一陣子就自動換顏色 */
export const RAINBOW = SAND_DYES.length;
const RAINBOW_TICKS = 45;

/** 顏色（0～7）加深淺（0～1）塞進格子裡色差和染色的四個位元 */
export const colorCell = (color: number, shade: number) => {
  const code = (color << 1) | shade;
  return LOOSE | ((code & 3) << 3) | ((code >> 2) << 6);
};
/** 0～15：顏色 × 2 ＋深淺 */
export const codeOf = (cell: number) => tintOf(cell) | (dyeOf(cell) << 2);

type Rand = () => number;

export interface Bottle {
  shape: BottleShape;
  grid: SandGrid;
  grains: Grain[];
  /** 每一欄最上面的瓶內格子；沒有瓶內格子的欄是 -1 */
  tops: Int16Array;
  /** 瓶子裡一共幾格 */
  room: number;
  /** 還要搖幾個 tick */
  shaking: number;
  shakes: number;
  tick: number;
  region: Region;
}

const POUR_PER_TICK = 8;
const POUR_WIDTH = 3;
const STEPS_PER_TICK = 3;
export const SHAKE_TICKS = 60;
/** 搖的時候每隔幾個 tick 把花紋推一下；一次最多推幾格 */
const WARP_EVERY = 5;
const WARP_STEP = 1.3;
const STICK_RADIUS = 5;
/** 棒子一次推幾格，以及顏色跟著走多少（不到 1，拖越遠越淡，畫出來才會尖尖的） */
export const STICK_STEP = 3;
const STICK_DRAG = 0.78;
/** 裝到這麼多就可以蓋蓋子；到 FULL 就算滿了 */
export const ENOUGH = 0.25;
export const FULL = 0.93;

function insidePolygon(poly: readonly Point[], x: number, y: number): boolean {
  let inside = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const [xi, yi] = poly[i];
    const [xj, yj] = poly[j];
    if (yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) inside = !inside;
  }
  return inside;
}

export const insideBottle = (shape: BottleShape, col: number, row: number) =>
  shape.outline.some((poly) => insidePolygon(poly, col + 0.5, row + 0.5));

interface Mold {
  cells: Uint8Array;
  tops: Int16Array;
  room: number;
}
const molds = new Map<string, Mold>();

/** 瓶子的外形只要算一次，架子上一次會畫很多瓶 */
function moldOf(shape: BottleShape): Mold {
  const cached = molds.get(shape.id);
  if (cached) return cached;
  const size = BOTTLE_COLS * BOTTLE_ROWS;
  const cells = new Uint8Array(size).fill(WALL);
  const tops = new Int16Array(BOTTLE_COLS).fill(-1);
  let room = 0;
  for (let r = 0; r < BOTTLE_ROWS; r++) {
    for (let c = 0; c < BOTTLE_COLS; c++) {
      if (!insideBottle(shape, c, r)) continue;
      cells[r * BOTTLE_COLS + c] = EMPTY;
      if (tops[c] < 0) tops[c] = r;
      room++;
    }
  }
  const mold = { cells, tops, room };
  molds.set(shape.id, mold);
  return mold;
}

export function createBottle(shape: BottleShape): Bottle {
  const { cells, tops, room } = moldOf(shape);
  return {
    shape,
    grid: { cols: BOTTLE_COLS, rows: BOTTLE_ROWS, cells: cells.slice(), motion: new Uint8Array(cells.length) },
    grains: [],
    tops,
    room,
    shaking: 0,
    shakes: 0,
    tick: 0,
    region: makeRegion(),
  };
}

const isGrain = (cell: number) => kindOf(cell) === LOOSE;

/** 裝了幾成（0～1），還在空中的也算 */
export function fillOf(b: Bottle): number {
  let n = b.grains.length;
  for (const v of b.grid.cells) if (isGrain(v)) n++;
  return n / b.room;
}

/** 吸管口在哪裡：跟著手指左右走，但不會跑出瓶子 */
export function spoutAt(b: Bottle, x: number): { x: number; y: number } {
  const lo = b.tops.findIndex((t) => t >= 0) + 3;
  const hi = b.tops.findLastIndex((t) => t >= 0) - 3;
  const col = Math.max(lo, Math.min(hi, Math.floor(x)));
  return { x: col + 0.5, y: b.tops[col] + 1.5 };
}

/** 從 x 的上方倒一個 tick 的沙；那裡已經滿到瓶頂就倒不進去，回傳 0 */
export function pourBottle(b: Bottle, x: number, color: number, rand: Rand): number {
  const spout = spoutAt(b, x);
  const { cells } = b.grid;
  const dye = color === RAINBOW ? Math.floor(b.tick / RAINBOW_TICKS) % SAND_DYES.length : color;
  let added = 0;
  for (let k = 0; k < POUR_PER_TICK; k++) {
    const gx = spout.x + (rand() - 0.5) * POUR_WIDTH;
    const col = Math.floor(gx);
    // 吸管口往下兩格內要是空的，不然沙會擠在瓶頂外面
    const row = Math.floor(spout.y) + 1;
    if (cells[row * BOTTLE_COLS + col] !== EMPTY || cells[(row - 1) * BOTTLE_COLS + col] !== EMPTY) continue;
    launch(b.grains, b.grid, { x: gx, y: row + rand() * 0.9, vx: (rand() - 0.5) * 0.2, vy: 0.6 + rand() * 0.6, cell: colorCell(dye, rand() < 0.5 ? 0 : 1) }, b.region);
    added++;
  }
  return added;
}

/** 把每一粒沙的顏色換成 (c - dx, r - dy) 那一粒的，像把花紋推過去；那裡沒有沙就不變 */
function warp(b: Bottle, c0: number, r0: number, c1: number, r1: number, push: (c: number, r: number) => readonly [number, number] | null): void {
  const { cells } = b.grid;
  const before = cells.slice();
  for (let r = Math.max(0, r0); r <= Math.min(BOTTLE_ROWS - 1, r1); r++) {
    for (let c = Math.max(0, c0); c <= Math.min(BOTTLE_COLS - 1, c1); c++) {
      const i = r * BOTTLE_COLS + c;
      if (!isGrain(before[i])) continue;
      const d = push(c, r);
      if (!d) continue;
      const sc = Math.round(c - d[0]);
      const sr = Math.round(r - d[1]);
      if (sc < 0 || sc >= BOTTLE_COLS || sr < 0 || sr >= BOTTLE_ROWS) continue;
      const from = before[sr * BOTTLE_COLS + sc];
      if (isGrain(from)) cells[i] = from;
    }
  }
}

/** 棒子貼著玻璃從 (x1, y1) 畫到 (x2, y2)：把沿路的顏色拖著走 */
export function stirBottle(b: Bottle, x1: number, y1: number, x2: number, y2: number): void {
  const dist = Math.hypot(x2 - x1, y2 - y1);
  const steps = Math.round(dist / STICK_STEP);
  const dx = (x2 - x1) / (steps || 1);
  const dy = (y2 - y1) / (steps || 1);
  const R = STICK_RADIUS;
  for (let s = 1; s <= steps; s++) {
    const x = x1 + dx * s;
    const y = y1 + dy * s;
    warp(b, Math.floor(x - R), Math.floor(y - R), Math.ceil(x + R), Math.ceil(y + R), (c, r) => {
      const k = 1 - ((c + 0.5 - x) ** 2 + (r + 0.5 - y) ** 2) / (R * R);
      return k > 0 ? [dx * k * STICK_DRAG, dy * k * STICK_DRAG] : null;
    });
  }
}

/** 搖一搖：每次的波浪都不太一樣 */
export function shakeBottle(b: Bottle): void {
  if (b.shaking > 0) return;
  b.shaking = SHAKE_TICKS;
  b.shakes++;
}

function shakeTick(b: Bottle, rand: Rand): void {
  const { cells, motion } = b.grid;
  // 表面的沙被搖得滾來滾去，沙堆慢慢變平
  for (let c = 0; c < BOTTLE_COLS; c++) {
    for (let r = Math.max(1, b.tops[c]); r < BOTTLE_ROWS; r++) {
      const i = r * BOTTLE_COLS + c;
      if (!isGrain(cells[i])) continue;
      if (cells[i - BOTTLE_COLS] === EMPTY && rand() < 0.5) motion[i] = 32 | (rand() < 0.5 ? 128 : 0);
      break;
    }
  }
  markAll(b.region, b.grid);
  if (b.shaking % WARP_EVERY !== 0) return;
  const wave = 22 + (b.shakes % 3) * 9;
  const phase = b.shakes * 1.9;
  warp(b, 0, 0, BOTTLE_COLS - 1, BOTTLE_ROWS - 1, (c, r) => [
    WARP_STEP * 0.6 * Math.sin((r / wave) * Math.PI * 2 + phase * 2),
    WARP_STEP * Math.sin((c / wave) * Math.PI * 2 + phase),
  ]);
}

/** 模擬一個 tick（60 tick/秒） */
export function stepBottle(b: Bottle, rand: Rand): void {
  if (b.shaking > 0) {
    b.shaking--;
    shakeTick(b, rand);
  }
  stepSpray(b.grains, b.grid, rand, b.region);
  // 那一欄滿到瓶頂、塞不進去的沙會停在半空（速度是 0）：算滿出來，不要了
  let keep = 0;
  for (const p of b.grains) if (p.vx !== 0 || p.vy !== 0) b.grains[keep++] = p;
  b.grains.length = keep;
  const next = makeRegion();
  for (let s = 0; s < STEPS_PER_TICK; s++) {
    clearRegion(next);
    stepRegion(b.grid, b.region, rand, next);
    clearRegion(b.region);
    unionRegion(b.region, next);
  }
  b.tick++;
}

/** 空中的沙全部落定（蓋蓋子、記住上一步之前用） */
export function settleBottle(b: Bottle, rand: Rand): void {
  b.shaking = 0;
  for (let i = 0; i < 600 && (b.grains.length > 0 || b.region.c1 >= b.region.c0); i++) stepBottle(b, rand);
}

// ---------- 存起來 ----------

/** 瓶子裡每一格一個字：'.' 是空的，其他是 16 進位的顏色碼。瓶子外面不存。 */
export function encodeSand(b: Bottle): string {
  let out = "";
  for (let i = 0; i < b.grid.cells.length; i++) {
    const v = b.grid.cells[i];
    if (v === WALL) continue;
    out += isGrain(v) ? codeOf(v).toString(16) : ".";
  }
  return out;
}

/** 把 encodeSand 的字串放回瓶子；長度或內容不對就回傳 false，瓶子不變 */
export function decodeSand(b: Bottle, text: string): boolean {
  if (text.length !== b.room || !/^[0-9a-f.]*$/.test(text)) return false;
  let k = 0;
  const { cells, motion } = b.grid;
  for (let i = 0; i < cells.length; i++) {
    if (cells[i] === WALL) continue;
    const ch = text[k++];
    const code = parseInt(ch, 16);
    cells[i] = ch === "." ? EMPTY : colorCell(code >> 1, code & 1);
  }
  motion.fill(0);
  b.grains.length = 0;
  b.shaking = 0;
  markAll(b.region, b.grid);
  return true;
}
