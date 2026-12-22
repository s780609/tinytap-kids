/**
 * 沙子機關：桶子一直倒沙，畫木板把沙引到小桶子裡。
 * 零件有木板、水車（沙的重量推著轉，轉夠了就開門）、染色圈、小桶子。
 * 盤面固定 BOARD_COLS × BOARD_ROWS 格，畫面再縮放，所以每一關在每台裝置上都一樣。
 * 純運算，方便測試每一關真的過得了。
 */
import {
  clearRegion,
  DYE_COUNT,
  dyeOf,
  EMPTY,
  kindOf,
  LOOSE,
  makeRegion,
  markAll,
  markRegion,
  stepRegion,
  TINT_COUNT,
  unionRegion,
  WALL,
  type SandGrid,
} from "./sandGrid.ts";
import { launch, settle, stepSpray, type Grain } from "./spray.ts";

export const BOARD_COLS = 120;
export const BOARD_ROWS = 150;

/** 一條木板（格），從 (x1, y1) 到 (x2, y2) */
export interface Plank {
  x1: number;
  y1: number;
  x2: number;
  y2: number;
}
/** 上面倒沙的桶子；dye 是沙的顏色（0 = 原色） */
export interface Hopper {
  x: number;
  dye?: number;
}
/** 小桶子：x 是中心、y 是桶底；有 dye 的只收那個顏色的沙 */
export interface Bucket {
  x: number;
  y: number;
  w: number;
  h: number;
  dye?: number;
}
export interface Wheel {
  x: number;
  y: number;
  r: number;
}
/** 門：第 wheel 個水車轉夠了就打開 */
export interface Gate extends Plank {
  wheel: number;
}
/** 染色圈：沙從中間穿過去就染成 dye 的顏色 */
export interface Dyer {
  x: number;
  y: number;
  w: number;
  dye: number;
}
export interface MachineParts {
  hoppers: Hopper[];
  buckets: Bucket[];
  wheels?: Wheel[];
  gates?: Gate[];
  dyers?: Dyer[];
  /** 本來就釘在盤面上、拿不掉的木板 */
  fixed?: Plank[];
}

export interface WheelState {
  angle: number;
  speed: number;
  /** 一共轉了多少（弧度） */
  turned: number;
  done: boolean;
}
export interface BucketState {
  /** 0～1，裝到線就是 1 */
  fill: number;
  done: boolean;
}

export interface Machine {
  parts: MachineParts;
  planks: Plank[];
  grid: SandGrid;
  grains: Grain[];
  wheels: WheelState[];
  buckets: BucketState[];
  /** 這一 tick 發生的事，畫面拿去配音效和動畫 */
  events: MachineEvent[];
  /** 還沒畫到畫面上的範圍 */
  dirty: ReturnType<typeof makeRegion>;
  pouring: boolean;
  tick: number;
  won: boolean;
}
export type MachineEvent = { type: "bucket" | "wheel" | "wrong"; index: number } | { type: "win" };

type Rand = () => number;

const PLANK_THICK = 2.6;
/** 木板最短、最長（格） */
export const PLANK_MIN = 10;
export const PLANK_MAX = 90;
/** 桶口以上不能放東西 */
export const TOP_CLEAR = 20;
export const HOPPER_MOUTH = 13;
const GRAINS_PER_TICK = 2;
const STEPS_PER_TICK = 3;
export const BUCKET_WALL = 2;
/** 桶子裡的沙佔滿這麼多就算滿（沙是一座小山，不會真的填到角落） */
const BUCKET_GOAL = 0.72;
export const WHEEL_BLADES = 6;
/** 水車要轉幾圈才算完成 */
export const WHEEL_TURNS = 3;
export const WHEEL_GOAL = WHEEL_TURNS * Math.PI * 2;
const WHEEL_PUSH = 0.000022;
const WHEEL_DRAG = 0.965;
const WHEEL_MAX = 0.075;
const WHEEL_LOAD = 6;
const DYER_H = 8;

export const bucketRect = (b: Bucket) => ({
  c0: Math.round(b.x - b.w / 2),
  c1: Math.round(b.x - b.w / 2) + b.w - 1,
  r0: b.y - b.h + 1,
  r1: b.y,
});

/** 走過一條線附近的格子 */
function eachPlankCell(p: Plank, visit: (index: number) => void): void {
  const half = PLANK_THICK / 2;
  const dx = p.x2 - p.x1;
  const dy = p.y2 - p.y1;
  const len2 = dx * dx + dy * dy || 1;
  const c0 = Math.max(0, Math.floor(Math.min(p.x1, p.x2) - half));
  const c1 = Math.min(BOARD_COLS - 1, Math.ceil(Math.max(p.x1, p.x2) + half));
  const r0 = Math.max(0, Math.floor(Math.min(p.y1, p.y2) - half));
  const r1 = Math.min(BOARD_ROWS - 1, Math.ceil(Math.max(p.y1, p.y2) + half));
  for (let r = r0; r <= r1; r++) {
    for (let c = c0; c <= c1; c++) {
      const t = Math.max(0, Math.min(1, ((c + 0.5 - p.x1) * dx + (r + 0.5 - p.y1) * dy) / len2));
      if (Math.hypot(c + 0.5 - p.x1 - dx * t, r + 0.5 - p.y1 - dy * t) <= half) visit(r * BOARD_COLS + c);
    }
  }
}

/** 水車的葉片：從中心往外的六條線 */
export function wheelBlades(w: Wheel, angle: number): Plank[] {
  return Array.from({ length: WHEEL_BLADES }, (_, k) => {
    const a = angle + (k * Math.PI * 2) / WHEEL_BLADES;
    return { x1: w.x, y1: w.y, x2: w.x + Math.cos(a) * w.r, y2: w.y + Math.sin(a) * w.r };
  });
}

export function createMachine(parts: MachineParts, planks: Plank[] = []): Machine {
  const size = BOARD_COLS * BOARD_ROWS;
  const m: Machine = {
    parts,
    planks,
    grid: {
      cols: BOARD_COLS,
      rows: BOARD_ROWS,
      cells: new Uint8Array(size),
      motion: new Uint8Array(size),
      slide: new Int8Array(size),
    },
    grains: [],
    wheels: (parts.wheels ?? []).map(() => ({ angle: Math.PI / 12, speed: 0, turned: 0, done: false })),
    buckets: parts.buckets.map(() => ({ fill: 0, done: false })),
    events: [],
    dirty: makeRegion(),
    pouring: true,
    tick: 0,
    won: false,
  };
  rebuild(m);
  return m;
}

/** 木板、門、水車有變：重新決定哪些格子是牆。原本在那裡的沙被頂到上面。 */
export function rebuild(m: Machine): void {
  const { cells, motion } = m.grid;
  const slide = m.grid.slide!;
  const wall = new Uint8Array(cells.length);
  slide.fill(0);
  const line = (p: Plank) => {
    const dx = p.x2 - p.x1;
    const dy = p.y2 - p.y1;
    const tilt = Math.abs(dy) < 0.06 * Math.abs(dx) || Math.abs(dx) < 1 ? 0 : Math.sign(dx * dy);
    eachPlankCell(p, (i) => {
      wall[i] = 1;
      slide[i] = tilt;
    });
  };
  for (const p of m.parts.fixed ?? []) line(p);
  for (const p of m.planks) line(p);
  for (const g of m.parts.gates ?? []) if (!m.wheels[g.wheel]?.done) line(g);
  for (const b of m.parts.buckets) {
    const { c0, c1, r0, r1 } = bucketRect(b);
    for (let r = r0; r <= r1; r++) {
      for (let c = c0; c <= c1; c++) {
        if (r > r1 - BUCKET_WALL || c < c0 + BUCKET_WALL || c > c1 - BUCKET_WALL) wall[r * BOARD_COLS + c] = 1;
      }
    }
  }
  (m.parts.wheels ?? []).forEach((w, k) => {
    for (const blade of wheelBlades(w, m.wheels[k].angle)) eachPlankCell(blade, (i) => (wall[i] = 1));
  });

  const pushed: [number, number][] = [];
  for (let i = 0; i < cells.length; i++) {
    if (wall[i]) {
      if (cells[i] !== WALL && cells[i] !== EMPTY) pushed.push([i, cells[i]]);
      cells[i] = WALL;
      motion[i] = 0;
    } else if (cells[i] === WALL) {
      cells[i] = EMPTY;
    }
  }
  for (const [i, v] of pushed) settle(m.grid, i % BOARD_COLS, Math.floor(i / BOARD_COLS), v, 0);
  markAll(m.dirty, m.grid);
  markAll(sim(m), m.grid);
}

/** 下一步模擬要掃的範圍；跟著機關走，不放進公開的狀態裡 */
const regions = new WeakMap<Machine, ReturnType<typeof makeRegion>>();
function sim(m: Machine) {
  let region = regions.get(m);
  if (!region) regions.set(m, (region = makeRegion()));
  return region;
}

/** 水車：葉片上的沙有多重、離中心多遠，決定往哪邊轉 */
function stepWheel(m: Machine, k: number): void {
  const w = m.parts.wheels![k];
  const s = m.wheels[k];
  const { cells } = m.grid;
  const old = new Set<number>();
  for (const blade of wheelBlades(w, s.angle)) eachPlankCell(blade, (i) => old.add(i));
  let push = 0;
  for (const i of old) {
    const up = i - BOARD_COLS;
    if (up < 0 || old.has(up)) continue;
    const dx = (i % BOARD_COLS) + 0.5 - w.x;
    for (let j = up, n = 0; j >= 0 && n < WHEEL_LOAD && kindOf(cells[j]) === LOOSE; j -= BOARD_COLS, n++) push += dx;
  }
  s.speed = Math.max(-WHEEL_MAX, Math.min(WHEEL_MAX, (s.speed + push * WHEEL_PUSH) * WHEEL_DRAG));
  if (Math.abs(s.speed) < 0.0004) return;
  s.angle += s.speed;
  s.turned += Math.abs(s.speed);

  const now = new Set<number>();
  for (const blade of wheelBlades(w, s.angle)) eachPlankCell(blade, (i) => now.add(i));
  for (const i of old) if (!now.has(i)) cells[i] = EMPTY;
  const dirty = sim(m);
  for (const i of now) {
    const v = cells[i];
    cells[i] = WALL;
    if (v === EMPTY || v === WALL) continue;
    // 被葉片掃到的沙：順著轉的方向推出去
    m.grid.motion[i] = 0;
    const x = (i % BOARD_COLS) + 0.5;
    const y = Math.floor(i / BOARD_COLS) + 0.5;
    const tx = -(y - w.y) * s.speed;
    const ty = (x - w.x) * s.speed;
    const len = Math.hypot(tx, ty) || 1;
    launch(m.grains, m.grid, { x: x + (tx / len) * 2.5, y: y + (ty / len) * 2.5, vx: tx, vy: ty, cell: v }, dirty);
  }
  const r = Math.ceil(w.r) + 3;
  markRegion(dirty, Math.max(0, w.x - r), Math.max(0, w.y - r), Math.min(BOARD_COLS - 1, w.x + r), Math.min(BOARD_ROWS - 1, w.y + r));
  if (!s.done && s.turned >= WHEEL_GOAL) {
    s.done = true;
    m.events.push({ type: "wheel", index: k });
    if (m.parts.gates?.some((g) => g.wheel === k)) rebuild(m);
  }
}

function stepBuckets(m: Machine): void {
  const { cells } = m.grid;
  m.parts.buckets.forEach((b, k) => {
    const s = m.buckets[k];
    const { c0, c1, r0, r1 } = bucketRect(b);
    let n = 0;
    for (let r = r0; r <= r1 - BUCKET_WALL; r++) {
      for (let c = c0 + BUCKET_WALL; c <= c1 - BUCKET_WALL; c++) {
        const i = r * BOARD_COLS + c;
        if (kindOf(cells[i]) !== LOOSE) continue;
        if (b.dye !== undefined && dyeOf(cells[i]) !== b.dye) {
          // 顏色不對的不收：直接不見，桶子才不會被塞滿
          cells[i] = EMPTY;
          markRegion(sim(m), c, r, c, r);
          if (m.tick % 24 === 0) m.events.push({ type: "wrong", index: k });
        } else n++;
      }
    }
    const room = (b.w - BUCKET_WALL * 2) * (b.h - BUCKET_WALL);
    s.fill = s.done ? 1 : Math.min(1, n / (room * BUCKET_GOAL));
    if (!s.done && s.fill >= 1) {
      s.done = true;
      m.events.push({ type: "bucket", index: k });
    }
  });
}

/** 模擬一個 tick（60 tick/秒）。發生的事放在 m.events，下一次呼叫前要自己拿走。 */
export function stepMachine(m: Machine, rand: Rand): void {
  m.events.length = 0;
  const g = m.grid;
  const { cells } = g;
  const region = sim(m);
  if (m.pouring) {
    for (const h of m.parts.hoppers) {
      for (let k = 0; k < GRAINS_PER_TICK; k++) {
        const cell = LOOSE | (Math.floor(rand() * TINT_COUNT) << 3) | ((h.dye ?? 0) << 6);
        const x = h.x + (rand() - 0.5) * 4;
        launch(m.grains, g, { x, y: HOPPER_MOUTH + rand(), vx: (rand() - 0.5) * 0.15, vy: 0.6 + rand() * 0.6, cell }, region);
      }
    }
  }
  m.parts.wheels?.forEach((_, k) => stepWheel(m, k));
  stepSpray(m.grains, g, rand, region);
  const next = makeRegion();
  for (let s = 0; s < STEPS_PER_TICK; s++) {
    unionRegion(m.dirty, region);
    clearRegion(next);
    stepRegion(g, region, rand, next);
    clearRegion(region);
    unionRegion(region, next);
  }
  for (const d of m.parts.dyers ?? []) {
    const c0 = Math.max(0, Math.round(d.x - d.w / 2));
    const c1 = Math.min(BOARD_COLS - 1, Math.round(d.x + d.w / 2));
    for (let r = d.y - DYER_H / 2; r < d.y + DYER_H / 2; r++) {
      for (let c = c0; c <= c1; c++) {
        const i = r * BOARD_COLS + c;
        if (kindOf(cells[i]) === LOOSE) cells[i] = (cells[i] & 63) | (d.dye << 6);
      }
    }
    for (const p of m.grains) {
      if (p.x >= c0 && p.x <= c1 + 1 && Math.abs(p.y - d.y) <= DYER_H / 2 + 4) p.cell = (p.cell & 63) | (d.dye << 6);
    }
  }
  // 掉到最底下的沙流走，盤面才不會被塞滿
  const last = (BOARD_ROWS - 1) * BOARD_COLS;
  for (let i = last; i < cells.length; i++) {
    if (kindOf(cells[i]) !== LOOSE) continue;
    cells[i] = EMPTY;
    markRegion(region, i - last, BOARD_ROWS - 1, i - last, BOARD_ROWS - 1);
  }
  stepBuckets(m);
  unionRegion(m.dirty, region);
  if (!m.won && isDone(m)) {
    m.won = true;
    m.events.push({ type: "win" });
  }
  m.tick++;
}

/** 桶子都滿了、水車都轉夠了 */
export const isDone = (m: Machine) =>
  m.buckets.length + m.wheels.length > 0 && m.buckets.every((b) => b.done) && m.wheels.every((w) => w.done);

// ---------- 畫木板 ----------

const pointToPlank = (x: number, y: number, p: Plank) => {
  const dx = p.x2 - p.x1;
  const dy = p.y2 - p.y1;
  const t = Math.max(0, Math.min(1, ((x - p.x1) * dx + (y - p.y1) * dy) / (dx * dx + dy * dy || 1)));
  return Math.hypot(x - p.x1 - dx * t, y - p.y1 - dy * t);
};

/** 這個點可不可以放木板：不能擋到倒沙的桶口、水車和小桶子 */
export function canPlace(parts: MachineParts, x: number, y: number): boolean {
  if (x < 1 || x > BOARD_COLS - 1 || y < TOP_CLEAR || y > BOARD_ROWS - 3) return false;
  if (parts.wheels?.some((w) => Math.hypot(x - w.x, y - w.y) < w.r + 3)) return false;
  return !parts.buckets.some((b) => {
    const { c0, c1, r0, r1 } = bucketRect(b);
    return x > c0 - 2 && x < c1 + 3 && y > r0 - 2 && y < r1 + 2;
  });
}

/**
 * 把手指畫的線變成可以放的木板：太長就縮短，碰到水車或桶子就停在前面。
 * 起點就不能放、或剩下的太短，回傳 null。
 */
export function fitPlank(parts: MachineParts, x1: number, y1: number, x2: number, y2: number): Plank | null {
  const cx = Math.max(1, Math.min(BOARD_COLS - 1, x1));
  const cy = Math.max(TOP_CLEAR, Math.min(BOARD_ROWS - 3, y1));
  if (!canPlace(parts, cx, cy)) return null;
  const len = Math.hypot(x2 - cx, y2 - cy);
  const ux = (x2 - cx) / (len || 1);
  const uy = (y2 - cy) / (len || 1);
  let ok = 0;
  for (let d = 1; d <= Math.min(len, PLANK_MAX); d++) {
    if (!canPlace(parts, cx + ux * d, cy + uy * d)) break;
    ok = d;
  }
  return ok < PLANK_MIN ? null : { x1: cx, y1: cy, x2: cx + ux * ok, y2: cy + uy * ok };
}

/** 點到哪一條木板（離得最近、而且夠近的）；沒有就 -1 */
export function plankAt(planks: readonly Plank[], x: number, y: number, reach: number): number {
  let best = -1;
  let near = reach;
  planks.forEach((p, i) => {
    const d = pointToPlank(x, y, p);
    if (d <= near) {
      near = d;
      best = i;
    }
  });
  return best;
}

/** 用幾條木板過關換幾顆星：不超過 par 三顆，多一條兩顆，再多一顆 */
export const starsFor = (used: number, par: number) => (used <= par ? 3 : used === par + 1 ? 2 : 1);

export const DYES = Array.from({ length: DYE_COUNT }, (_, i) => i + 1);

// ---------- 自己蓋 ----------

export type PartKind = "wheel" | "bucket" | "dyer";
/** 每種零件最多幾個；再放就換掉最早放的 */
export const PART_LIMIT: Record<PartKind, number> = { wheel: 3, bucket: 3, dyer: 3 };
export const BUILD_PLANKS = 10;
const NEW_WHEEL_R = 14;
const NEW_BUCKET = { w: 28, h: 22 };
const NEW_DYER_W = 24;

/** 零件大概佔多大（中心與半寬、半高），用來判斷重疊和點到誰 */
const boxes = (parts: MachineParts) => [
  ...(parts.wheels ?? []).map((w, index) => ({ kind: "wheel" as const, index, x: w.x, y: w.y, hw: w.r, hh: w.r })),
  ...parts.buckets.map((b, index) => ({ kind: "bucket" as const, index, x: b.x, y: b.y - b.h / 2, hw: b.w / 2, hh: b.h / 2 })),
  ...(parts.dyers ?? []).map((d, index) => ({ kind: "dyer" as const, index, x: d.x, y: d.y, hw: d.w / 2, hh: DYER_H / 2 })),
];

const clampTo = (v: number, lo: number, hi: number) => Math.round(Math.max(lo, Math.min(hi, v)));

/** 在 (x, y) 放一個零件；跟別的零件疊在一起就不放，回傳 false。擋到的木板會拿掉。 */
export function addPart(m: Machine, kind: PartKind, x: number, y: number, dye = 1): boolean {
  const half = kind === "wheel" ? [NEW_WHEEL_R, NEW_WHEEL_R] : kind === "bucket" ? [NEW_BUCKET.w / 2, NEW_BUCKET.h / 2] : [NEW_DYER_W / 2, DYER_H / 2];
  const px = clampTo(x, half[0] + 2, BOARD_COLS - half[0] - 2);
  const py = clampTo(y, TOP_CLEAR + half[1] + 2, BOARD_ROWS - half[1] - 3);
  const parts = m.parts;
  const wheels = (parts.wheels ??= []);
  const dyers = (parts.dyers ??= []);
  const full = { wheel: wheels, bucket: parts.buckets, dyer: dyers }[kind].length >= PART_LIMIT[kind];
  const clash = boxes(parts).some(
    (b) =>
      !(full && b.kind === kind && b.index === 0) && Math.abs(b.x - px) < b.hw + half[0] + 1 && Math.abs(b.y - py) < b.hh + half[1] + 1
  );
  if (clash) return false;
  if (full) dropPart(m, kind, 0);
  if (kind === "wheel") {
    wheels.push({ x: px, y: py, r: NEW_WHEEL_R });
    m.wheels.push({ angle: Math.PI / 12, speed: 0, turned: 0, done: false });
  } else if (kind === "bucket") {
    parts.buckets.push({ x: px, y: py + NEW_BUCKET.h / 2, ...NEW_BUCKET });
    m.buckets.push({ fill: 0, done: false });
  } else {
    dyers.push({ x: px, y: py, w: NEW_DYER_W, dye });
  }
  m.planks = m.planks.filter((p) => {
    for (let t = 0; t <= 1; t += 0.05) if (!canPlace(parts, p.x1 + (p.x2 - p.x1) * t, p.y1 + (p.y2 - p.y1) * t)) return false;
    return true;
  });
  rebuild(m);
  return true;
}

function dropPart(m: Machine, kind: PartKind, index: number): void {
  if (kind === "wheel") {
    m.parts.wheels!.splice(index, 1);
    m.wheels.splice(index, 1);
  } else if (kind === "bucket") {
    m.parts.buckets.splice(index, 1);
    m.buckets.splice(index, 1);
  } else {
    m.parts.dyers!.splice(index, 1);
  }
}

/** 拿掉點到的零件；沒點到回傳 false */
export function removePartAt(m: Machine, x: number, y: number): boolean {
  const hit = boxes(m.parts).find((b) => Math.abs(b.x - x) <= b.hw + 2 && Math.abs(b.y - y) <= b.hh + 2);
  if (!hit) return false;
  dropPart(m, hit.kind, hit.index);
  rebuild(m);
  return true;
}

/** 把滿了的桶子倒空，再裝一次（自己蓋的時候不會結束） */
export function emptyBucket(m: Machine, index: number): void {
  const { c0, c1, r0, r1 } = bucketRect(m.parts.buckets[index]);
  for (let r = r0; r <= r1 - BUCKET_WALL; r++) {
    for (let c = c0 + BUCKET_WALL; c <= c1 - BUCKET_WALL; c++) {
      const i = r * BOARD_COLS + c;
      if (kindOf(m.grid.cells[i]) === LOOSE) m.grid.cells[i] = EMPTY;
    }
  }
  markRegion(sim(m), c0, r0, c1, r1);
  m.buckets[index] = { fill: 0, done: false };
}
