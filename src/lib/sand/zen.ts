/**
 * 沙畫：從上往下看一整盤沙。每一格記高度（1 是鋪平的沙面）和顏色，
 * 畫線會把沙挖開、推到兩邊，太陡就塌下來，所以不管怎麼畫，沙都不會變多變少。純運算，方便測試。
 */
export const TRAY_COLS = 240;
export const TRAY_ROWS = 300;
const SIZE = TRAY_COLS * TRAY_ROWS;

/** 挖得最深剩下多少沙 */
const FLOOR = 0.12;
/** 相鄰兩格高度差超過這樣就會塌 */
const STEEP = 0.2;
const SLUMP = 0.24;

type Rand = () => number;

export interface Area {
  c0: number;
  r0: number;
  c1: number;
  r1: number;
}

export interface Zen {
  height: Float32Array;
  /** 0 是原本的沙，1 以上是彩色沙 */
  color: Uint8Array;
  /** 還沒重畫的範圍；沒有就是 null */
  dirty: Area | null;
  /** 可能還會塌的範圍 */
  loose: Area | null;
  /** 正在散開的水波 */
  ripples: Ripple[];
}

export interface Ripple {
  x: number;
  y: number;
  /** 石頭的半寬、半高 */
  rx: number;
  ry: number;
  /** 已經散開幾格 */
  reach: number;
}

const clamp = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, v));
const grow = (a: Area | null, b: Area): Area => (a ? { c0: Math.min(a.c0, b.c0), r0: Math.min(a.r0, b.r0), c1: Math.max(a.c1, b.c1), r1: Math.max(a.r1, b.r1) } : { ...b });

function touch(z: Zen, x0: number, y0: number, x1: number, y1: number): Area {
  const area = {
    c0: clamp(Math.floor(x0), 0, TRAY_COLS - 1),
    r0: clamp(Math.floor(y0), 0, TRAY_ROWS - 1),
    c1: clamp(Math.ceil(x1), 0, TRAY_COLS - 1),
    r1: clamp(Math.ceil(y1), 0, TRAY_ROWS - 1),
  };
  z.dirty = grow(z.dirty, area);
  z.loose = grow(z.loose, area);
  return area;
}

export function createZen(rand: Rand): Zen {
  const z: Zen = { height: new Float32Array(SIZE), color: new Uint8Array(SIZE), dirty: null, loose: null, ripples: [] };
  freshSand(z, rand);
  return z;
}

/** 換一盤鋪平的新沙 */
export function freshSand(z: Zen, rand: Rand): void {
  for (let i = 0; i < SIZE; i++) z.height[i] = 0.97 + rand() * 0.06;
  z.color.fill(0);
  z.ripples.length = 0;
  touch(z, 0, 0, TRAY_COLS, TRAY_ROWS);
}

export const totalSand = (z: Zen) => z.height.reduce((a, b) => a + b, 0);

/**
 * 在 (x, y) 壓一個半徑 r 的圓坑，挖出來的沙堆到外圈。
 * (dx, dy) 是手指走的方向：前面和兩旁堆得多，後面不堆，才會拖出乾淨的溝。
 */
function dig(z: Zen, x: number, y: number, r: number, depth: number, dx: number, dy: number, rand: Rand): void {
  const { height, color } = z;
  const outer = r * 1.7 + 1;
  const { c0, r0, c1, r1 } = touch(z, x - outer, y - outer, x + outer, y + outer);
  let dug = 0;
  let room = 0;
  const share = (ex: number, ey: number, d: number) => {
    if (d <= r || d > outer) return 0;
    const ahead = (ex * dx + ey * dy) / d;
    return ahead < -0.25 ? 0 : (1 - (d - r) / (outer - r)) * (ahead + 0.6);
  };
  for (let row = r0; row <= r1; row++) {
    for (let c = c0; c <= c1; c++) {
      const ex = c + 0.5 - x;
      const ey = row + 0.5 - y;
      const d = Math.hypot(ex, ey);
      room += share(ex, ey, d);
      if (d > r) continue;
      const i = row * TRAY_COLS + c;
      const bottom = Math.max(FLOOR, 1 - depth * (1 - (d / r) ** 2));
      if (height[i] <= bottom) continue;
      dug += height[i] - bottom;
      height[i] = bottom;
    }
  }
  if (dug === 0) return;
  if (room === 0) {
    // 整圈都在盤子外面：沙留在原地
    const at = clamp(Math.floor(y), 0, TRAY_ROWS - 1) * TRAY_COLS + clamp(Math.floor(x), 0, TRAY_COLS - 1);
    height[at] += dug;
    return;
  }
  for (let row = r0; row <= r1; row++) {
    for (let c = c0; c <= c1; c++) {
      const ex = c + 0.5 - x;
      const ey = row + 0.5 - y;
      const d = Math.hypot(ex, ey);
      const k = share(ex, ey, d);
      if (k === 0) continue;
      const i = row * TRAY_COLS + c;
      const add = (dug * k) / room;
      height[i] += add;
      // 推過來的沙帶著原本的顏色
      if (rand() > add * 2.5) continue;
      const sc = clamp(Math.floor(x + (ex / d) * r * 0.8), 0, TRAY_COLS - 1);
      const sr = clamp(Math.floor(y + (ey / d) * r * 0.8), 0, TRAY_ROWS - 1);
      color[i] = color[sr * TRAY_COLS + sc];
    }
  }
}

/** 沿著一條線每隔 gap 格做一次 */
function along(x1: number, y1: number, x2: number, y2: number, gap: number, visit: (x: number, y: number, dx: number, dy: number) => void): void {
  const dist = Math.hypot(x2 - x1, y2 - y1);
  const steps = Math.max(1, Math.round(dist / gap));
  const dx = dist ? (x2 - x1) / dist : 0;
  const dy = dist ? (y2 - y1) / dist : 0;
  for (let s = 1; s <= steps; s++) visit(x1 + ((x2 - x1) * s) / steps, y1 + ((y2 - y1) * s) / steps, dx, dy);
}

export type Pen = "finger" | "stick" | "rake" | "brush";
export const PEN_RADIUS: Record<Pen, number> = { finger: 6.5, stick: 2.6, rake: 2.6, brush: 15 };
const PEN_DEPTH = 0.8;
/** 耙子的齒，離中間幾格 */
export const RAKE_TINES = [-15, -7.5, 0, 7.5, 15];

/**
 * 用工具從 (x1, y1) 畫到 (x2, y2)。(dirX, dirY) 是耙子現在朝的方向（單位向量），
 * (fromX, fromY) 是上一段的方向：轉彎時每一根齒都接得起來。
 */
export function strokeZen(z: Zen, pen: Pen, x1: number, y1: number, x2: number, y2: number, dirX: number, dirY: number, rand: Rand, fromX = dirX, fromY = dirY): void {
  if (pen === "brush") return along(x1, y1, x2, y2, 4, (x, y) => smooth(z, x, y, PEN_RADIUS.brush, rand));
  const r = PEN_RADIUS[pen];
  for (const t of pen === "rake" ? RAKE_TINES : [0]) {
    along(x1 - fromY * t, y1 + fromX * t, x2 - dirY * t, y2 + dirX * t, Math.max(1, r * 0.45), (x, y, dx, dy) => {
      if (x > -r && y > -r && x < TRAY_COLS + r && y < TRAY_ROWS + r) dig(z, x, y, r, PEN_DEPTH, dx, dy, rand);
    });
  }
}

/** 刷子：把圓圈裡的沙往平均的高度抹平，總量不變 */
function smooth(z: Zen, x: number, y: number, r: number, rand: Rand): void {
  const { height } = z;
  const { c0, r0, c1, r1 } = touch(z, x - r, y - r, x + r, y + r);
  let sum = 0;
  let weight = 0;
  const each = (visit: (i: number, k: number) => void) => {
    for (let row = r0; row <= r1; row++) {
      for (let c = c0; c <= c1; c++) {
        const k = 1 - ((c + 0.5 - x) ** 2 + (row + 0.5 - y) ** 2) / (r * r);
        if (k > 0) visit(row * TRAY_COLS + c, Math.min(1, k * 1.5) * 0.45);
      }
    }
  };
  each((i, k) => {
    sum += height[i] * k;
    weight += k;
  });
  if (weight === 0) return;
  const mean = sum / weight;
  each((i, k) => (height[i] += (mean - height[i]) * k + (rand() - 0.5) * 0.012));
}

/** 撒彩色沙：每一粒落在手指附近，蓋掉下面的顏色，也會慢慢堆高一點 */
export function sprinkle(z: Zen, x: number, y: number, color: number, grains: number, rand: Rand): void {
  const spread = 13;
  touch(z, x - spread, y - spread, x + spread, y + spread);
  for (let n = 0; n < grains; n++) {
    const a = rand() * Math.PI * 2;
    const d = (rand() + rand()) * 0.5 * spread;
    const c = Math.floor(x + Math.cos(a) * d);
    const r = Math.floor(y + Math.sin(a) * d);
    if (c < 0 || r < 0 || c >= TRAY_COLS || r >= TRAY_ROWS) continue;
    const i = r * TRAY_COLS + c;
    z.color[i] = color;
    if (z.height[i] < 1.5) z.height[i] += 0.03;
  }
}

// ---------- 壓印 ----------

const circle = (u: number, v: number, cx: number, cy: number, rx: number, ry = rx) => ((u - cx) / rx) ** 2 + ((v - cy) / ry) ** 2 <= 1;

/** 印章的形狀，u、v 都是 -1～1，v 往下 */
export const STAMPS = [
  { id: "heart", label: "愛心", inside: (u: number, v: number) => (u * u * 1.35 + v * v * 1.35 - 0.62 + 0.12) ** 3 - u * u * 2.1 * (-v + 0.05) ** 3 <= 0 },
  {
    id: "star",
    label: "星星",
    inside: (u: number, v: number) => {
      const a = Math.abs((((Math.atan2(u, -v) / (Math.PI * 2)) * 5 + 5.5) % 1) - 0.5) * 2; // 0 在尖角、1 在凹角
      return Math.hypot(u, v) <= 0.98 - 0.52 * Math.min(1, a * 1.02) ** 0.8;
    },
  },
  {
    id: "paw",
    label: "貓掌",
    inside: (u: number, v: number) =>
      circle(u, v, 0, 0.38, 0.52, 0.44) || circle(u, v, -0.68, -0.08, 0.2, 0.27) || circle(u, v, -0.26, -0.52, 0.21, 0.29) || circle(u, v, 0.26, -0.52, 0.21, 0.29) || circle(u, v, 0.68, -0.08, 0.2, 0.27),
  },
  {
    id: "foot",
    label: "小腳丫",
    inside: (u: number, v: number) =>
      circle(u, v, 0.04, -0.12, 0.44, 0.42) ||
      circle(u, v, 0.02, 0.6, 0.31, 0.36) ||
      (Math.abs(u - 0.05) < 0.27 && v > -0.1 && v < 0.6) ||
      circle(u, v, -0.36, -0.72, 0.17, 0.2) ||
      circle(u, v, -0.04, -0.78, 0.12, 0.14) ||
      circle(u, v, 0.22, -0.71, 0.11, 0.13) ||
      circle(u, v, 0.43, -0.58, 0.1, 0.12),
  },
  {
    id: "flower",
    label: "小花",
    inside: (u: number, v: number) => {
      const d = Math.hypot(u, v);
      return d > 0.2 && d <= 0.62 + 0.34 * Math.cos(5 * Math.atan2(u, -v));
    },
  },
] as const;
export type StampId = (typeof STAMPS)[number]["id"];
export const STAMP_RADIUS = 24;

/** 蓋一個印：裡面壓下去，擠出來的沙堆在邊緣 */
export function stampZen(z: Zen, id: StampId, x: number, y: number): void {
  const { inside } = STAMPS.find((s) => s.id === id)!;
  const R = STAMP_RADIUS;
  const rim = 3;
  const { c0, r0, c1, r1 } = touch(z, x - R - rim, y - R - rim, x + R + rim, y + R + rim);
  const w = c1 - c0 + 1;
  const mask = new Uint8Array(w * (r1 - r0 + 1));
  for (let r = r0; r <= r1; r++) for (let c = c0; c <= c1; c++) if (inside((c + 0.5 - x) / R, (r + 0.5 - y) / R)) mask[(r - r0) * w + c - c0] = 1;
  let dug = 0;
  const edge: number[] = [];
  for (let r = r0; r <= r1; r++) {
    for (let c = c0; c <= c1; c++) {
      const i = r * TRAY_COLS + c;
      const m = (r - r0) * w + c - c0;
      if (mask[m]) {
        const low = Math.min(z.height[i], 0.35);
        dug += z.height[i] - low;
        z.height[i] = low;
        continue;
      }
      let near = false;
      for (let a = -rim; a <= rim && !near; a++) {
        for (let b = -rim; b <= rim && !near; b++) {
          if (a * a + b * b > rim * rim || r + a < r0 || r + a > r1 || c + b < c0 || c + b > c1) continue;
          near = mask[m + a * w + b] === 1;
        }
      }
      if (near) edge.push(i);
    }
  }
  // 邊緣堆不下那麼多：剩下的壓實在底下，這是唯一會讓沙看起來變少的地方
  const add = Math.min(0.3, dug / (edge.length || 1));
  for (const i of edge) z.height[i] += add;
}

// ---------- 石頭的水波 ----------

const RIPPLE_WAVE = 7;
const RIPPLE_RINGS = 3;
const RIPPLE_SPEED = 0.55;
export const RIPPLE_REACH = RIPPLE_WAVE * RIPPLE_RINGS;

/** 石頭放下來，沙上慢慢散開一圈一圈的水波 */
export function dropStone(z: Zen, x: number, y: number, rx: number, ry: number): void {
  z.ripples.push({ x, y, rx, ry, reach: 0 });
}

function stepRipple(z: Zen, p: Ripple): void {
  const from = p.reach;
  p.reach = Math.min(RIPPLE_REACH, p.reach + RIPPLE_SPEED);
  const { c0, r0, c1, r1 } = touch(z, p.x - p.rx - p.reach - 1, p.y - p.ry - p.reach - 1, p.x + p.rx + p.reach + 1, p.y + p.ry + p.reach + 1);
  for (let r = r0; r <= r1; r++) {
    for (let c = c0; c <= c1; c++) {
      const ex = c + 0.5 - p.x;
      const ey = r + 0.5 - p.y;
      const d = Math.hypot(ex, ey);
      const edge = d === 0 ? 0 : 1 / Math.hypot(ex / d / p.rx, ey / d / p.ry);
      const out = d - edge;
      if (out < from || out >= p.reach) continue;
      z.height[r * TRAY_COLS + c] = 1 - 0.42 * Math.sin((out / RIPPLE_WAVE) * Math.PI * 2);
    }
  }
}

// ---------- 每一步 ----------

/** 太陡的地方塌下來一點 */
function slump(z: Zen): void {
  const area = z.loose;
  if (!area) return;
  const { height } = z;
  let next: Area | null = null;
  const c0 = Math.max(0, area.c0 - 1);
  const r0 = Math.max(0, area.r0 - 1);
  const c1 = Math.min(TRAY_COLS - 1, area.c1 + 1);
  const r1 = Math.min(TRAY_ROWS - 1, area.r1 + 1);
  for (let r = r0; r <= r1; r++) {
    for (let c = c0; c <= c1; c++) {
      const i = r * TRAY_COLS + c;
      for (const [j, ok] of [[i + 1, c < TRAY_COLS - 1], [i + TRAY_COLS, r < TRAY_ROWS - 1]] as const) {
        if (!ok) continue;
        const diff = height[i] - height[j];
        const over = Math.abs(diff) - STEEP;
        if (over <= 0.004) continue;
        const move = Math.sign(diff) * over * SLUMP;
        height[i] -= move;
        height[j] += move;
        next = grow(next, { c0: c, r0: r, c1: Math.min(TRAY_COLS - 1, c + 1), r1: Math.min(TRAY_ROWS - 1, r + 1) });
      }
    }
  }
  z.loose = next;
  if (next) z.dirty = grow(z.dirty, next);
}

export function stepZen(z: Zen): void {
  for (const p of z.ripples) stepRipple(z, p);
  z.ripples = z.ripples.filter((p) => p.reach < RIPPLE_REACH);
  slump(z);
  slump(z);
}

// ---------- 擺飾 ----------

export const PROPS = [
  { id: "stone", label: "石頭", rx: 15, ry: 12, ripple: true },
  { id: "rock", label: "大石頭", rx: 24, ry: 19, ripple: true },
  { id: "shell", label: "貝殼", rx: 14, ry: 13, ripple: false },
  { id: "starfish", label: "海星", rx: 17, ry: 17, ripple: false },
  { id: "leaf", label: "葉子", rx: 18, ry: 10, ripple: false },
  { id: "bloom", label: "花", rx: 13, ry: 13, ripple: false },
] as const;
export type PropId = (typeof PROPS)[number]["id"];
export interface Prop {
  id: PropId;
  x: number;
  y: number;
  /** 轉幾度（弧度），同一種擺飾才不會長得一模一樣 */
  turn: number;
}
export const PROP_LIMIT = 16;
export const propInfo = (id: PropId) => PROPS.find((p) => p.id === id)!;

/** 點到哪一個擺飾（上面的先），沒有就 -1 */
export function propAt(props: readonly Prop[], x: number, y: number, reach: number): number {
  for (let i = props.length - 1; i >= 0; i--) {
    const p = props[i];
    const { rx, ry } = propInfo(p.id);
    if (Math.hypot(p.x - x, p.y - y) <= Math.max(rx, ry) + reach) return i;
  }
  return -1;
}

export const onTray = (x: number, y: number) => x >= 0 && y >= 0 && x <= TRAY_COLS && y <= TRAY_ROWS;
