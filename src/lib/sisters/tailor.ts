/**
 * 小小裁縫的規則（純函式）：選款式和布 → 沿線剪 → 一針一針縫 → 貼裝飾 → 給動物穿。
 * 座標跟角色圖一樣（0~200 × 0~240），所以剪出來的形狀就是穿上去的樣子。
 * 剪歪了不會壞、停下來再接著剪；針孔照順序，沒有時限。
 */
import type { Pt } from "./pals.ts";

export const STYLES = [
  { id: "dress", name: "洋裝", slot: "body" },
  { id: "shirt", name: "上衣", slot: "body" },
  { id: "cape", name: "斗篷", slot: "over" },
  { id: "hat", name: "帽子", slot: "head" },
] as const;
export type StyleId = (typeof STYLES)[number]["id"];
export type WearSlot = (typeof STYLES)[number]["slot"];
export const styleOf = (id: StyleId) => STYLES.find((s) => s.id === id) ?? STYLES[0];

export const CLOTHS = ["粉紅點點", "藍色條紋", "黃色星星", "綠色格子", "紫色愛心", "彩虹"] as const;
export const DECOS = ["釦子", "蝴蝶結", "星星", "愛心", "小花", "毛球"] as const;
export const MAX_DECOS = 12;
export const MAX_CLOSET = 12;

export interface Deco {
  kind: number;
  x: number;
  y: number;
}
/** 做好的一件 */
export interface Garment {
  style: StyleId;
  cloth: number;
  decos: Deco[];
}

// ---------- 紙樣 ----------

/** 一段：到哪裡、（彎的話）拉向哪裡 */
type Seg = [Pt, Pt?];
const p = (x: number, y: number): Pt => ({ x, y });

const PATTERNS: Record<StyleId, { from: Pt; segs: Seg[] }> = {
  dress: {
    from: p(100, 140),
    segs: [
      [p(126, 124), p(118, 140)],
      [p(141, 131)],
      [p(131, 164), p(139, 148)],
      [p(168, 206), p(144, 186)],
      [p(32, 206), p(100, 226)],
      [p(69, 164), p(56, 186)],
      [p(59, 131), p(61, 148)],
      [p(74, 124)],
      [p(100, 140), p(82, 140)],
    ],
  },
  shirt: {
    from: p(100, 140),
    segs: [
      [p(126, 124), p(118, 140)],
      [p(142, 131)],
      [p(150, 196), p(147, 162)],
      [p(50, 196), p(100, 208)],
      [p(58, 131), p(53, 162)],
      [p(74, 124)],
      [p(100, 140), p(82, 140)],
    ],
  },
  cape: {
    from: p(100, 136),
    segs: [
      [p(128, 122), p(118, 136)],
      [p(170, 206), p(164, 148)],
      [p(124, 212), p(147, 226)],
      [p(76, 212), p(100, 228)],
      [p(30, 206), p(53, 226)],
      [p(72, 122), p(36, 148)],
      [p(100, 136), p(82, 136)],
    ],
  },
  hat: {
    from: p(100, -32),
    segs: [
      [p(142, 32), p(141, -28)],
      [p(166, 50), p(162, 36)],
      [p(34, 50), p(100, 30)],
      [p(58, 32), p(38, 36)],
      [p(100, -32), p(59, -28)],
    ],
  },
};

const dist = (a: Pt, b: Pt) => Math.hypot(a.x - b.x, a.y - b.y);

/** 紙樣上的點，每隔約 STEP 一個，順時針、頭尾不重複 */
export const STEP = 4;
function sample(id: StyleId): Pt[] {
  const { from, segs } = PATTERNS[id];
  const fine: Pt[] = [from];
  let at = from;
  for (const [to, via] of segs) {
    for (let i = 1; i <= 40; i++) {
      const t = i / 40;
      const c = via ?? p((at.x + to.x) / 2, (at.y + to.y) / 2);
      fine.push(p((1 - t) ** 2 * at.x + 2 * (1 - t) * t * c.x + t * t * to.x, (1 - t) ** 2 * at.y + 2 * (1 - t) * t * c.y + t * t * to.y));
    }
    at = to;
  }
  const total = fine.reduce((n, q, i) => (i ? n + dist(q, fine[i - 1]) : 0), 0);
  const count = Math.round(total / STEP);
  const out: Pt[] = [];
  let walked = 0;
  for (let i = 1; i < fine.length && out.length < count; i++) {
    const d = dist(fine[i], fine[i - 1]);
    while (out.length < count && out.length * (total / count) <= walked + d) {
      const t = d ? (out.length * (total / count) - walked) / d : 0;
      out.push(p(fine[i - 1].x + (fine[i].x - fine[i - 1].x) * t, fine[i - 1].y + (fine[i].y - fine[i - 1].y) * t));
    }
    walked += d;
  }
  return out;
}

export const OUTLINE: Record<StyleId, Pt[]> = {
  dress: sample("dress"),
  shirt: sample("shirt"),
  cape: sample("cape"),
  hat: sample("hat"),
};

/** 點在紙樣裡面嗎 */
export function inside(id: StyleId, q: Pt): boolean {
  const o = OUTLINE[id];
  let hit = false;
  for (let i = 0, j = o.length - 1; i < o.length; j = i++) {
    if (o[i].y > q.y !== o[j].y > q.y && q.x < ((o[j].x - o[i].x) * (q.y - o[i].y)) / (o[j].y - o[i].y) + o[i].x) hit = !hit;
  }
  return hit;
}

/** 左右對稱的針孔：左邊往下、（中間）、右邊往上 */
const seam = (left: [number, number][], mid: [number, number][] = []): Pt[] => [
  ...left.map(([x, y]) => p(x, y)),
  ...mid.map(([x, y]) => p(x, y)),
  ...left.toReversed().map(([x, y]) => p(200 - x, y)),
];

/** 針孔照真的縫線排：沿著兩側和下襬，每個都離得夠開、手指點得準 */
export const HOLE_AT: Record<StyleId, Pt[]> = {
  dress: seam([[74, 140], [76, 160], [66, 178], [52, 195], [75, 205]], [[100, 208]]),
  shirt: seam([[70, 140], [66, 161], [62, 181], [80, 193]], [[100, 195]]),
  cape: seam([[78, 138], [62, 154], [50, 172], [42, 194], [64, 208], [88, 212]]),
  hat: [
    ...seam([[52, 42], [66, 20], [73, -2]], [[100, -20]]),
    p(120, 36),
    p(100, 34),
    p(80, 36),
  ],
};

// ---------- 做衣服 ----------

export interface Job extends Garment {
  /** 剪到第幾點 */
  cut: number;
  /** 往哪邊剪：1 順時針、-1 逆時針、0 還沒開始 */
  dir: -1 | 0 | 1;
  /** 縫了幾針 */
  sewn: number;
}

export const newJob = (style: StyleId, cloth: number): Job => ({ style, cloth, decos: [], cut: 0, dir: 0, sewn: 0 });

/** 手指離線多遠還算在剪；一次最多往前看多遠（不會抄近路跳到對面） */
export const CUT_REACH = 26;
const LOOK = 11;
const TURN = 9;
/** 點一下剪刀也會剪一小段 */
export const SNIP = 4;

export const isCut = (j: Job) => j.cut >= OUTLINE[j.style].length;

const pointAt = (j: Job, k: number, dir: number) => {
  const o = OUTLINE[j.style];
  return o[(((k * dir) % o.length) + o.length) % o.length];
};

/** 剪刀現在在哪、朝哪個方向（度） */
export function scissorsAt(j: Job): Pt & { angle: number } {
  const dir = j.dir || 1;
  const a = pointAt(j, j.cut, dir);
  const b = pointAt(j, j.cut + 3, dir);
  return { ...a, angle: (Math.atan2(b.y - a.y, b.x - a.x) * 180) / Math.PI };
}

/** 手指在 q：剪刀沿著線走到離手指最近的地方，只會往前 */
export function cutTo(j: Job, q: Pt): Job {
  const n = OUTLINE[j.style].length;
  if (isCut(j)) return j;
  let best = { k: j.cut, dir: j.dir, d: dist(pointAt(j, j.cut, j.dir || 1), q) };
  // 剛開始那一小段手會晃，這時候改往另一邊剪也可以
  for (const dir of j.cut < TURN ? ([1, -1] as const) : [j.dir]) {
    for (let k = j.cut + 1; k <= Math.min(n, j.cut + LOOK); k++) {
      const d = dist(pointAt(j, k, dir), q);
      if (d < best.d) best = { k, dir, d };
    }
  }
  if (best.d > CUT_REACH || best.k === j.cut) return j;
  // 回到起點附近就算剪完，不用對得很準
  return { ...j, cut: best.k >= n - 3 ? n : best.k, dir: best.dir };
}

/** 在剪刀附近點一下：往前剪一小段 */
export function snip(j: Job, q: Pt | null): Job {
  if (isCut(j) || (q && dist(scissorsAt(j), q) > CUT_REACH)) return j;
  const n = OUTLINE[j.style].length;
  const cut = j.cut + SNIP;
  return { ...j, cut: cut >= n - 3 ? n : cut, dir: j.dir || 1 };
}

export const SEW_REACH = 20;
export const isSewn = (j: Job) => j.sewn >= HOLE_AT[j.style].length;

/** 點到（或滑過）下一個針孔就縫一針；q 是 null 就直接縫（鍵盤） */
export function sewAt(j: Job, q: Pt | null): Job {
  if (isSewn(j) || (q && dist(HOLE_AT[j.style][j.sewn], q) > SEW_REACH)) return j;
  return { ...j, sewn: j.sewn + 1 };
}

/** 只點一下裝飾時自動貼在哪 */
const CENTER: Record<StyleId, Pt> = { dress: p(100, 180), shirt: p(100, 168), cape: p(100, 178), hat: p(100, 12) };
const AUTO: Pt[] = [p(0, 0), p(-20, -4), p(20, -4), p(-10, 16), p(10, 16), p(0, -20)];

/** 貼上裝飾：貼到外面就往中間靠，直到落在衣服上 */
export function decorate(j: Job, kind: number, at: Pt | null): Job {
  if (j.decos.length >= MAX_DECOS) return j;
  const c = CENTER[j.style];
  const auto = AUTO[j.decos.length % AUTO.length];
  let q = at ?? p(c.x + auto.x, c.y + auto.y);
  for (let i = 0; i < 60 && !inside(j.style, q); i++) q = p(q.x + (c.x - q.x) * 0.08, q.y + (c.y - q.y) * 0.08);
  return { ...j, decos: [...j.decos, { kind, x: Math.round(q.x), y: Math.round(q.y) }] };
}

// ---------- 衣櫃 ----------

export const CLOSET_KEY = "tinytap-tailor-closet";
export const hang = (closet: Garment[], j: Garment): Garment[] => [{ style: j.style, cloth: j.cloth, decos: j.decos }, ...closet].slice(0, MAX_CLOSET);

/** 身上穿著哪幾件（衣櫃裡的第幾件）：同一個位置換掉，再點一次脫掉 */
export function putOn(closet: Garment[], on: number[], i: number): number[] {
  if (on.includes(i)) return on.filter((x) => x !== i);
  const slot = styleOf(closet[i].style).slot;
  return [...on.filter((x) => styleOf(closet[x].style).slot !== slot), i];
}

const isIndex = (v: unknown, n: number): v is number => Number.isInteger(v) && (v as number) >= 0 && (v as number) < n;

/** 存檔壞掉或看不懂的就丟掉那一件 */
export function parseCloset(raw: unknown): Garment[] {
  if (!Array.isArray(raw)) return [];
  return raw
    .filter(
      (g): g is Garment =>
        !!g &&
        STYLES.some((s) => s.id === g.style) &&
        isIndex(g.cloth, CLOTHS.length) &&
        Array.isArray(g.decos) &&
        g.decos.every((d: Deco | null) => !!d && isIndex(d.kind, DECOS.length) && Number.isFinite(d.x) && Number.isFinite(d.y))
    )
    .map((g) => ({ style: g.style, cloth: g.cloth, decos: g.decos.slice(0, MAX_DECOS) }))
    .slice(0, MAX_CLOSET);
}
