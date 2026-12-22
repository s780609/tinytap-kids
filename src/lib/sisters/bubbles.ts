/**
 * 泡泡動物的規則：動物坐在泡泡裡慢慢飄上來，戳破就掉到草地上；六隻到齊唱完歌，泡泡再接牠們回去。
 * 沒戳到的泡泡飄到上面就慢慢往下飄，永遠不會錯過。座標是 CSS px，h 是草地的高度線。
 */
export interface BubbleSet {
  id: string;
  name: string;
  /** 對應 components/svg/animals 的 name，叫聲用動物鍵盤的 */
  animals: string[];
}

export const BUBBLE_SETS: BubbleSet[] = [
  { id: "friends", name: "好朋友", animals: ["cat", "dog", "duck", "elephant", "lion", "mouse"] },
  { id: "farm", name: "農場", animals: ["cow", "pig", "sheep", "chicken", "horse", "rabbit"] },
  { id: "jungle", name: "叢林", animals: ["monkey", "tiger", "panda", "hippo", "bear", "fox"] },
];
export const TEAM = 6;

export interface Bubble {
  id: number;
  /** null 是吹出來的小泡泡 */
  animal: string | null;
  lane: number;
  /** 左右搖擺的中心 */
  bx: number;
  x: number;
  y: number;
  r: number;
  /** 往上是正的 */
  vy: number;
  /** 1 往上飄、-1 往下飄 */
  dir: 1 | -1;
  sway: number;
  phase: number;
}

export interface BubbleWorld {
  w: number;
  h: number;
  /** 左上角返回鍵的下緣，泡泡不會飄到它底下 */
  roof: number;
  t: number;
  nextId: number;
  bubbles: Bubble[];
  /** 還沒出場的動物 */
  queue: string[];
  /** 幾秒後才放下一顆 */
  wait: number;
}

type Rand = () => number;

/** 飄過整個畫面要幾秒 */
const CROSS_S = 10;
const GAP_S = 0.6;
export const MAX_TINY = 16;
/** 手指離泡泡邊緣多近也算戳到 */
export const FORGIVE = 16;

export const lanesOf = (w: number) => Math.max(2, Math.min(4, Math.floor(w / 118)));
export const radiusOf = (w: number, h: number) => Math.max(44, Math.min(92, (w / lanesOf(w)) * 0.45, h * 0.19));

function shuffle<T>(list: readonly T[], rand: Rand): T[] {
  const a = [...list];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.min(i, Math.floor(rand() * (i + 1)));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

const speedOf = (h: number, r: number) => (h + r * 2) / CROSS_S;
/** 返回鍵的右緣再多一點 */
const CORNER = 124;
/** 泡泡中心最高、最低可以到哪裡 */
export const ceilingOf = (s: BubbleWorld, b: Bubble) => b.r + (b.bx - b.sway - b.r < CORNER ? s.roof : 10);
const floorOf = (s: BubbleWorld, b: Bubble) => s.h - b.r * 0.8;

const riders = (s: BubbleWorld) => s.bubbles.filter((b) => b.animal !== null);

function launch(s: BubbleWorld, y: number, rand: Rand) {
  const lanes = lanesOf(s.w);
  const busy = new Set(riders(s).map((b) => b.lane));
  const free = Array.from({ length: lanes }, (_, i) => i).filter((i) => !busy.has(i));
  const animal = s.queue[0];
  if (!animal || free.length === 0) return;
  s.queue = s.queue.slice(1);
  const lane = free[Math.min(free.length - 1, Math.floor(rand() * free.length))];
  const r = radiusOf(s.w, s.h);
  const bx = ((lane + 0.5) * s.w) / lanes;
  s.bubbles.push({
    id: s.nextId++,
    animal,
    lane,
    bx,
    x: bx,
    y,
    r,
    vy: speedOf(s.h, r),
    dir: 1,
    sway: Math.max(4, s.w / lanes / 2 - r),
    phase: rand() * Math.PI * 2,
  });
}

export function newWorld(w: number, h: number, set: BubbleSet, rand: Rand, roof = 76): BubbleWorld {
  const s: BubbleWorld = { w, h, roof, t: 0, nextId: 1, bubbles: [], queue: shuffle(set.animals, rand), wait: GAP_S };
  // 一開始就看得到，不用等它飄上來
  for (let i = 0; i < lanesOf(w); i++) launch(s, h * (0.5 + 0.22 * (i % 3)), rand);
  for (const b of s.bubbles) b.y = Math.max(b.y, ceilingOf(s, b));
  return s;
}

/** 轉向或視窗變大小：留在原本的比例位置 */
export function resize(s: BubbleWorld, w: number, h: number) {
  if (w === s.w && h === s.h) return;
  const lanes = lanesOf(w);
  const used = new Set<number>();
  for (const b of s.bubbles) {
    b.y *= h / s.h;
    if (b.animal === null) {
      b.bx *= w / s.w;
      continue;
    }
    let lane = Math.min(lanes - 1, b.lane);
    while (used.has(lane) && used.size < lanes) lane = (lane + 1) % lanes;
    used.add(lane);
    b.lane = lane;
    b.r = radiusOf(w, h);
    b.bx = ((lane + 0.5) * w) / lanes;
    b.sway = Math.max(4, w / lanes / 2 - b.r);
  }
  s.w = w;
  s.h = h;
}

/** 往前 dt 秒；泡泡多了或少了回傳 true */
export function step(s: BubbleWorld, dt: number, rand: Rand): boolean {
  const before = s.nextId;
  const count = s.bubbles.length;
  s.t += dt;
  s.wait -= dt;
  for (const b of s.bubbles) {
    b.y -= b.vy * dt;
    b.x = b.bx + Math.sin(s.t * 1.3 + b.phase) * b.sway;
    if (b.animal === null) continue;
    // 飄到上面就慢慢往下，到下面再往上
    if (b.y < ceilingOf(s, b)) b.dir = -1;
    else if (b.y > floorOf(s, b)) b.dir = 1;
    b.vy += (b.dir * speedOf(s.h, b.r) - b.vy) * Math.min(1, dt * 4);
  }
  s.bubbles = s.bubbles.filter((b) => b.animal !== null || b.y > -b.r);
  if (s.wait <= 0 && s.queue.length > 0 && riders(s).length < lanesOf(s.w)) {
    launch(s, s.h + radiusOf(s.w, s.h), rand);
    s.wait = GAP_S;
  }
  return s.nextId !== before || s.bubbles.length !== count;
}

/** 在空的地方吹一顆小泡泡 */
export function blow(s: BubbleWorld, x: number, y: number, rand: Rand): boolean {
  if (s.bubbles.filter((b) => b.animal === null).length >= MAX_TINY) return false;
  const r = 12 + rand() * 16;
  s.bubbles.push({ id: s.nextId++, animal: null, lane: -1, bx: x, x, y, r, vy: 90 + rand() * 70, dir: 1, sway: 10 + rand() * 14, phase: -s.t * 1.3 });
  return true;
}

/** 手指碰到的泡泡，動物優先；ridersOnly：滑過去的時候只戳動物的 */
export function hit(s: BubbleWorld, x: number, y: number, ridersOnly = false): Bubble | null {
  let best: Bubble | null = null;
  let far = Infinity;
  for (const b of s.bubbles) {
    if (ridersOnly && b.animal === null) continue;
    const d = Math.hypot(b.x - x, b.y - y) - b.r + (b.animal === null ? 1000 : 0);
    if (Math.hypot(b.x - x, b.y - y) <= b.r + FORGIVE && d < far) {
      far = d;
      best = b;
    }
  }
  return best;
}

export function pop(s: BubbleWorld, id: number): Bubble | null {
  const b = s.bubbles.find((x) => x.id === id) ?? null;
  if (b) s.bubbles = s.bubbles.filter((x) => x.id !== id);
  return b;
}

/** 掉到最近的空位；centers 是每個位子的中心 */
export function nearestFree(taken: readonly boolean[], centers: readonly { x: number; y: number }[], x: number): number {
  let best = -1;
  centers.forEach((c, i) => {
    if (taken[i]) return;
    // 差不多近的話先站前排（下面那排）
    const d = (k: number) => Math.abs(centers[k].x - x) - centers[k].y * 0.1;
    if (best < 0 || d(i) < d(best)) best = i;
  });
  return best;
}
