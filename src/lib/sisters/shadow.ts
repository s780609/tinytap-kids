/**
 * 找影子的規則（純函式）：把東西放到自己的影子上；每隔幾關猜一次布後面是誰。
 * 輪廓太像的（like 相同）不會在同一關出現。
 */
import { pick } from "./pals.ts";

export type ShadowKind = "toy" | "food" | "wear" | "animal";

interface Entry {
  name: string;
  kind: ShadowKind;
  like?: string;
  /** 猜猜看的提示 */
  clue?: string;
}

export const SHADOWS = {
  car: { name: "車車", kind: "toy" },
  blocks: { name: "積木", kind: "toy" },
  rocket: { name: "火箭", kind: "toy" },
  drum: { name: "小鼓", kind: "toy" },
  teddy: { name: "小熊娃娃", kind: "toy" },
  apple: { name: "蘋果", kind: "food", like: "round" },
  strawberry: { name: "草莓", kind: "food", like: "round" },
  banana: { name: "香蕉", kind: "food" },
  watermelon: { name: "西瓜", kind: "food" },
  corn: { name: "玉米", kind: "food" },
  carrot: { name: "紅蘿蔔", kind: "food" },
  crown: { name: "皇冠", kind: "wear" },
  shades: { name: "太陽眼鏡", kind: "wear" },
  scarf: { name: "圍巾", kind: "wear" },
  gown: { name: "蓬蓬裙", kind: "wear" },
  wand: { name: "魔法棒", kind: "wear" },
  cap: { name: "鴨舌帽", kind: "wear", like: "hat" },
  strawhat: { name: "草帽", kind: "wear", like: "hat" },
  rabbit: { name: "兔子", kind: "animal", clue: "耳朵長長的" },
  elephant: { name: "大象", kind: "animal", clue: "鼻子長長的" },
  giraffe: { name: "長頸鹿", kind: "animal", clue: "脖子長長的" },
  mouse: { name: "老鼠", kind: "animal", like: "ears", clue: "耳朵大大圓圓的，還有細細的尾巴" },
  monkey: { name: "猴子", kind: "animal", like: "ears", clue: "耳朵圓圓的，在頭的兩邊" },
  duck: { name: "鴨子", kind: "animal", like: "bird", clue: "嘴巴扁扁的" },
  chicken: { name: "母雞", kind: "animal", like: "bird", clue: "頭上有雞冠" },
  sheep: { name: "綿羊", kind: "animal", like: "fluffy", clue: "身上的毛捲捲的" },
  lion: { name: "獅子", kind: "animal", like: "fluffy", clue: "頭上有一圈毛" },
  cow: { name: "牛", kind: "animal", like: "horns", clue: "頭上有兩隻角" },
  goat: { name: "山羊", kind: "animal", like: "horns", clue: "頭上有彎彎的角" },
  cat: { name: "貓咪", kind: "animal", like: "pointy", clue: "耳朵尖尖的，還有尾巴" },
  fox: { name: "狐狸", kind: "animal", like: "pointy", clue: "耳朵尖尖的，下巴也尖尖的" },
} as const satisfies Record<string, Entry>;

export type ShadowId = keyof typeof SHADOWS;
export const SHADOW_IDS = Object.keys(SHADOWS) as ShadowId[];
export const infoOf = (id: ShadowId): Entry => SHADOWS[id];

export interface ShadowRound {
  /** 第幾關，從 0 開始 */
  n: number;
  mode: "match" | "guess";
  /** 牆上的影子；猜猜看只有一個 */
  shadows: ShadowId[];
  /** 架子上的東西 */
  items: ShadowId[];
  found: ShadowId[];
}

type Plan = { mode: "match" | "guess"; kinds: readonly ShadowKind[]; count: number };
/** 前兩關三個，之後四個；最後五關一直輪 */
const PLANS: readonly Plan[] = [
  { mode: "match", kinds: ["toy"], count: 3 },
  { mode: "match", kinds: ["animal"], count: 3 },
  { mode: "guess", kinds: ["animal"], count: 3 },
  { mode: "match", kinds: ["food"], count: 4 },
  { mode: "match", kinds: ["animal"], count: 4 },
  { mode: "guess", kinds: ["animal"], count: 3 },
  { mode: "match", kinds: ["wear"], count: 4 },
  { mode: "match", kinds: ["toy", "food", "wear", "animal"], count: 4 },
];
const LOOP = 5;
export const planOf = (n: number): Plan => PLANS[n < PLANS.length ? n : PLANS.length - LOOP + ((n - PLANS.length) % LOOP)];

type Rand = () => number;

function shuffle<T>(list: readonly T[], rand: Rand): T[] {
  const a = [...list];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.min(i, Math.floor(rand() * (i + 1)));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

export function newRound(prev: ShadowRound | null, rand: Rand): ShadowRound {
  const n = prev ? prev.n + 1 : 0;
  const plan = planOf(n);
  const pool = shuffle(
    SHADOW_IDS.filter((id) => plan.kinds.includes(infoOf(id).kind)),
    rand
  );
  // 上一關剛出現的排到後面
  const old = prev?.items ?? [];
  pool.sort((a, b) => Number(old.includes(a)) - Number(old.includes(b)));
  const items: ShadowId[] = [];
  for (const id of pool) {
    const { like } = infoOf(id);
    if (items.length < plan.count && !(like && items.some((x) => infoOf(x).like === like))) items.push(id);
  }
  if (plan.mode === "guess") return { n, mode: "guess", shadows: [pick(items, rand())], items: shuffle(items, rand), found: [] };
  let shadows = shuffle(items, rand);
  // 影子和東西不要剛好排成一樣的順序
  if (shadows.every((x, i) => x === items[i])) shadows = [...shadows.slice(1), shadows[0]];
  return { n, mode: "match", shadows, items, found: [] };
}

/** 找到了；不是牆上的或找過了就不變 */
export const find = (r: ShadowRound, id: ShadowId): ShadowRound =>
  r.shadows.includes(id) && !r.found.includes(id) ? { ...r, found: [...r.found, id] } : r;
export const allFound = (r: ShadowRound) => r.found.length === r.shadows.length;

export interface Circle {
  id: ShadowId;
  x: number;
  y: number;
  r: number;
}
/** 放手的位置算哪一個影子：碰到自己的影子就優先算對，旁邊一點也算；都沒碰到是 null */
export function shadowAt(circles: readonly Circle[], item: ShadowId, x: number, y: number): ShadowId | null {
  const near = circles
    .map((c) => ({ id: c.id, d: Math.hypot(c.x - x, c.y - y) / c.r }))
    .filter((c) => c.d <= 1.25)
    .sort((a, b) => a.d - b.d);
  return near.find((c) => c.id === item && c.d <= 1)?.id ?? near[0]?.id ?? null;
}
