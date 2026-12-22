/**
 * 沙子機關：桶子一直倒沙，畫木板把沙引到小桶子裡。
 * 零件有木板、水車（沙的重量推著轉，轉夠了就開門）、染色圈、小桶子、
 * 彈簧床（把沙彈起來）、風扇（把沙吹到旁邊）、傳送門（從一個圈進去、另一個圈出來）。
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
/** 彈簧床：沙落在上面就彈起來；dir 是往左（-1）、往上（0）還是往右（1）彈 */
export interface Pad {
  x: number;
  y: number;
  w: number;
  dir: number;
}
/** 風扇：往 dir 那邊吹 len 格遠，碰到牆就停 */
export interface Fan {
  x: number;
  y: number;
  dir: number;
  len: number;
}
/** 傳送門：從 (x, y) 進去、從 (x2, y2) 掉出來 */
export interface Portal {
  x: number;
  y: number;
  x2: number;
  y2: number;
  w: number;
}
export interface MachineParts {
  hoppers: Hopper[];
  buckets: Bucket[];
  wheels?: Wheel[];
  gates?: Gate[];
  dyers?: Dyer[];
  pads?: Pad[];
  fans?: Fan[];
  portals?: Portal[];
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
  /** 彈簧床上次彈沙是第幾個 tick（畫面拿去做動畫） */
  bounced: number;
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
const PAD_H = 8;
/** 彈起來的速度（格／tick）：大約彈 50 格高 */
const PAD_LIFT = 5.3;
const PAD_SIDE = 1.15;
/** 風扇是邊長 FAN_HALF * 2 的方塊，風的上下寬度也一樣 */
export const FAN_HALF = 7;
const FAN_SPEED = 2.1;
const FAN_PUSH = 0.45;
/** 被風托著，掉得比較慢 */
const FAN_FALL = 1.5;
const PORTAL_H = 6;
/** 掉得最快的沙一個 tick 會跨 9 格，入口往下要看這麼深才不會漏掉 */
const PORTAL_DEPTH = 10;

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
    bounced: -1000,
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

  const block = (c0: number, r0: number, c1: number, r1: number) => {
    for (let r = Math.max(0, r0); r <= Math.min(BOARD_ROWS - 1, r1); r++) {
      for (let c = Math.max(0, c0); c <= Math.min(BOARD_COLS - 1, c1); c++) wall[r * BOARD_COLS + c] = 1;
    }
  };
  for (const d of m.parts.pads ?? []) block(d.x - Math.floor(d.w / 2), d.y, d.x + Math.floor(d.w / 2), d.y + PAD_H - 1);
  for (const f of m.parts.fans ?? []) block(f.x - FAN_HALF, f.y - FAN_HALF, f.x + FAN_HALF - 1, f.y + FAN_HALF - 1);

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

/** 把格子裡的沙拿起來，變成飛在空中的沙 */
function lift(m: Machine, i: number, x: number, y: number, vx: number, vy: number): void {
  const { cells, motion } = m.grid;
  const cell = cells[i];
  cells[i] = EMPTY;
  motion[i] = 0;
  const c = i % BOARD_COLS;
  const r = Math.floor(i / BOARD_COLS);
  markRegion(sim(m), c, r, c, r);
  launch(m.grains, m.grid, { x, y, vx, vy, cell }, sim(m));
}

function stepPads(m: Machine, rand: Rand): void {
  const { cells } = m.grid;
  for (const d of m.parts.pads ?? []) {
    const half = Math.floor(d.w / 2);
    for (let c = d.x - half; c <= d.x + half; c++) {
      const i = (d.y - 1) * BOARD_COLS + c;
      if (kindOf(cells[i]) !== LOOSE) continue;
      lift(m, i, c + 0.5, d.y - 0.5, d.dir * PAD_SIDE * (0.92 + rand() * 0.16) + (rand() - 0.5) * 0.12, -PAD_LIFT * (0.95 + rand() * 0.1));
      m.bounced = m.tick;
    }
  }
}

function stepFans(m: Machine): void {
  const { cells } = m.grid;
  for (const f of m.parts.fans ?? []) {
    /** 每一排的風吹到哪一欄，木板擋得住 */
    const reach: number[] = [];
    for (let r = f.y - FAN_HALF; r < f.y + FAN_HALF; r++) {
      let c = f.dir > 0 ? f.x + FAN_HALF : f.x - FAN_HALF - 1;
      for (let n = 0; n < f.len && c >= 0 && c < BOARD_COLS; n++, c += f.dir) {
        const i = r * BOARD_COLS + c;
        if (cells[i] === WALL) break;
        // 正在往下掉的沙才吹得動；躺在木板上的不會
        if (kindOf(cells[i]) === LOOSE && cells[i + BOARD_COLS] === EMPTY) lift(m, i, c + 0.5, r + 0.5, 0, FAN_FALL);
      }
      reach.push(c);
    }
    for (const p of m.grains) {
      const k = Math.floor(p.y) - (f.y - FAN_HALF);
      if (k < 0 || k >= reach.length || (p.x - f.x) * f.dir < 0 || (reach[k] - p.x) * f.dir < 0) continue;
      p.vx += Math.max(-FAN_PUSH, Math.min(FAN_PUSH, f.dir * FAN_SPEED - p.vx));
      p.vy = Math.min(p.vy, FAN_FALL);
    }
  }
}

function stepPortals(m: Machine, rand: Rand): void {
  const { cells } = m.grid;
  for (const d of m.parts.portals ?? []) {
    const half = d.w / 2;
    const c0 = Math.max(0, Math.round(d.x - half));
    const c1 = Math.min(BOARD_COLS - 1, Math.round(d.x + half) - 1);
    /** 出來的位置：左右照原樣，集中一點才不會擦到旁邊 */
    const out = (x: number) => d.x2 + (x - d.x) * 0.6;
    for (let r = d.y; r < Math.min(BOARD_ROWS, d.y + PORTAL_DEPTH); r++) {
      for (let c = c0; c <= c1; c++) {
        const i = r * BOARD_COLS + c;
        if (kindOf(cells[i]) === LOOSE) lift(m, i, out(c + 0.5), d.y2 + rand(), 0, 0.8);
      }
    }
    for (const p of m.grains) {
      if (p.vy <= 0 || p.x < c0 || p.x > c1 + 1 || p.y < d.y - PORTAL_H / 2 || p.y > d.y + PORTAL_DEPTH) continue;
      p.x = out(p.x);
      p.y = d.y2 + rand();
      p.vx *= 0.2;
      p.vy = 0.8;
    }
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
  stepPads(m, rand);
  stepFans(m);
  stepPortals(m, rand);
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

/** 這個點可不可以放木板：不能擋到倒沙的桶口、水車、小桶子和其他零件 */
export function canPlace(parts: MachineParts, x: number, y: number): boolean {
  if (x < 1 || x > BOARD_COLS - 1 || y < TOP_CLEAR || y > BOARD_ROWS - 3) return false;
  if (parts.wheels?.some((w) => Math.hypot(x - w.x, y - w.y) < w.r + 3)) return false;
  const near = (cx: number, cy: number, hw: number, hh: number) => Math.abs(x - cx) < hw + 2 && Math.abs(y - cy) < hh + 2;
  if (parts.fans?.some((f) => near(f.x, f.y, FAN_HALF, FAN_HALF))) return false;
  if (parts.pads?.some((d) => near(d.x, d.y + PAD_H / 2, d.w / 2, PAD_H / 2))) return false;
  if (parts.portals?.some((d) => near(d.x, d.y, d.w / 2, PORTAL_H / 2) || near(d.x2, d.y2, d.w / 2, PORTAL_H / 2))) return false;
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

export type PartKind = "wheel" | "bucket" | "dyer" | "pad" | "fan" | "portal";
/** 每種零件最多幾個；再放就換掉最早放的。傳送門只有一對，再點就搬出口。 */
export const PART_LIMIT: Record<PartKind, number> = { wheel: 3, bucket: 3, dyer: 3, pad: 3, fan: 3, portal: 1 };
export const BUILD_PLANKS = 10;
const NEW_WHEEL_R = 14;
const NEW_BUCKET = { w: 28, h: 22 };
const NEW_DYER_W = 24;
const NEW_PAD_W = 22;
const NEW_FAN_LEN = 60;
const NEW_PORTAL_W = 22;
/** 新零件的半寬、半高 */
const NEW_SIZE: Record<PartKind, readonly [number, number]> = {
  wheel: [NEW_WHEEL_R, NEW_WHEEL_R],
  bucket: [NEW_BUCKET.w / 2, NEW_BUCKET.h / 2],
  dyer: [NEW_DYER_W / 2, DYER_H / 2],
  pad: [NEW_PAD_W / 2, PAD_H / 2],
  fan: [FAN_HALF, FAN_HALF],
  portal: [NEW_PORTAL_W / 2, PORTAL_H / 2],
};

const listOf = (parts: MachineParts, kind: PartKind): unknown[] =>
  ({
    wheel: () => (parts.wheels ??= []),
    bucket: () => parts.buckets,
    dyer: () => (parts.dyers ??= []),
    pad: () => (parts.pads ??= []),
    fan: () => (parts.fans ??= []),
    portal: () => (parts.portals ??= []),
  })[kind]();

interface Box {
  kind: PartKind;
  index: number;
  x: number;
  y: number;
  hw: number;
  hh: number;
}
/** 零件大概佔多大（中心與半寬、半高），用來判斷重疊和點到誰。傳送門有進、出兩個。 */
const boxes = (parts: MachineParts): Box[] => [
  ...(parts.wheels ?? []).map((w, index) => ({ kind: "wheel" as const, index, x: w.x, y: w.y, hw: w.r, hh: w.r })),
  ...parts.buckets.map((b, index) => ({ kind: "bucket" as const, index, x: b.x, y: b.y - b.h / 2, hw: b.w / 2, hh: b.h / 2 })),
  ...(parts.dyers ?? []).map((d, index) => ({ kind: "dyer" as const, index, x: d.x, y: d.y, hw: d.w / 2, hh: DYER_H / 2 })),
  ...(parts.pads ?? []).map((d, index) => ({ kind: "pad" as const, index, x: d.x, y: d.y + PAD_H / 2, hw: d.w / 2, hh: PAD_H / 2 })),
  ...(parts.fans ?? []).map((f, index) => ({ kind: "fan" as const, index, x: f.x, y: f.y, hw: FAN_HALF, hh: FAN_HALF })),
  ...(parts.portals ?? []).flatMap((d, index) => [
    { kind: "portal" as const, index, x: d.x, y: d.y, hw: d.w / 2, hh: PORTAL_H / 2 },
    { kind: "portal" as const, index, x: d.x2, y: d.y2, hw: d.w / 2, hh: PORTAL_H / 2 },
  ]),
];

const clampTo = (v: number, lo: number, hi: number) => Math.round(Math.max(lo, Math.min(hi, v)));

/** 零件放進盤面裡的位置；跟 others 疊在一起就回傳 null */
function spotFor(kind: PartKind, x: number, y: number, others: readonly Box[]): { x: number; y: number } | null {
  const [hw, hh] = NEW_SIZE[kind];
  const px = clampTo(x, hw + 2, BOARD_COLS - hw - 2);
  const py = clampTo(y, TOP_CLEAR + hh + 2, BOARD_ROWS - hh - 3);
  return others.some((b) => Math.abs(b.x - px) < b.hw + hw + 1 && Math.abs(b.y - py) < b.hh + hh + 1) ? null : { x: px, y: py };
}

/** 傳送門：第一次點放入口、出口自動找位子；之後再點是搬出口（入口要搬就拿掉重放） */
function placePortal(parts: MachineParts, x: number, y: number): boolean {
  const list = (parts.portals ??= []);
  const others = boxes(parts).filter((b) => b.kind !== "portal");
  const old = list[0];
  const box = (px: number, py: number): Box => ({ kind: "portal", index: 0, x: px, y: py, hw: NEW_PORTAL_W / 2, hh: PORTAL_H / 2 });
  if (old) {
    const spot = spotFor("portal", x, y, [...others, box(old.x, old.y)]);
    if (!spot) return false;
    list[0] = { ...old, x2: spot.x, y2: spot.y };
    return true;
  }
  const spot = spotFor("portal", x, y, others);
  if (!spot) return false;
  const taken = [...others, box(spot.x, spot.y)];
  for (const py of [100, 70, 40, 125]) {
    for (const px of [BOARD_COLS - spot.x, 25, 60, 95]) {
      const exit = spotFor("portal", px, py, taken);
      if (!exit) continue;
      list.push({ ...spot, x2: exit.x, y2: exit.y, w: NEW_PORTAL_W });
      return true;
    }
  }
  return false;
}

/** 在 (x, y) 放一個零件；跟別的零件疊在一起就不放，回傳 false。擋到的木板會拿掉。 */
export function addPart(m: Machine, kind: PartKind, x: number, y: number, dye = 1): boolean {
  const { parts } = m;
  if (kind === "portal") {
    if (!placePortal(parts, x, y)) return false;
  } else {
    const list = listOf(parts, kind);
    const full = list.length >= PART_LIMIT[kind];
    const spot = spotFor(kind, x, y, boxes(parts).filter((b) => !(full && b.kind === kind && b.index === 0)));
    if (!spot) return false;
    if (full) dropPart(m, kind, 0);
    // 風扇和彈簧床先朝中間，再點一下就換邊
    const dir = spot.x < BOARD_COLS / 2 ? 1 : -1;
    if (kind === "wheel") {
      list.push({ ...spot, r: NEW_WHEEL_R });
      m.wheels.push({ angle: Math.PI / 12, speed: 0, turned: 0, done: false });
    } else if (kind === "bucket") {
      list.push({ x: spot.x, y: spot.y + NEW_BUCKET.h / 2, ...NEW_BUCKET });
      m.buckets.push({ fill: 0, done: false });
    } else if (kind === "dyer") list.push({ ...spot, w: NEW_DYER_W, dye });
    else if (kind === "pad") list.push({ x: spot.x, y: spot.y - PAD_H / 2, w: NEW_PAD_W, dir });
    else list.push({ ...spot, dir, len: NEW_FAN_LEN });
  }
  m.planks = m.planks.filter((p) => {
    for (let t = 0; t <= 1; t += 0.05) if (!canPlace(parts, p.x1 + (p.x2 - p.x1) * t, p.y1 + (p.y2 - p.y1) * t)) return false;
    return true;
  });
  rebuild(m);
  return true;
}

function dropPart(m: Machine, kind: PartKind, index: number): void {
  listOf(m.parts, kind).splice(index, 1);
  if (kind === "wheel") m.wheels.splice(index, 1);
  if (kind === "bucket") m.buckets.splice(index, 1);
}

const partAt = (parts: MachineParts, x: number, y: number) => boxes(parts).find((b) => Math.abs(b.x - x) <= b.hw + 2 && Math.abs(b.y - y) <= b.hh + 2);

/** 點到風扇或彈簧床就換方向；點到別的回傳 false */
export function turnPartAt(m: Machine, x: number, y: number): boolean {
  const hit = partAt(m.parts, x, y);
  if (hit?.kind === "fan") {
    const fan = m.parts.fans![hit.index];
    fan.dir = -fan.dir;
    return true;
  }
  if (hit?.kind === "pad") {
    const pad = m.parts.pads![hit.index];
    pad.dir = pad.dir === 1 ? -1 : pad.dir + 1;
    return true;
  }
  return false;
}

/** 拿掉點到的零件；沒點到回傳 false */
export function removePartAt(m: Machine, x: number, y: number): boolean {
  const hit = partAt(m.parts, x, y);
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
