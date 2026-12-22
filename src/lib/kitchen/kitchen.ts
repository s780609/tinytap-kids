/**
 * 小小廚房：料理、配料與擺放規則（純函式，方便測試）。
 * 料理畫在 200×200 的座標裡，配料只能放在料理表面（一個橢圓）上。
 * 配料的圖在 components/toddler/kitchen/KitchenArt.tsx（id 對應）。
 * 另外有「客人點餐」的出題與檢查、作品收藏的存檔格式。
 */

import { rand } from "../tank/rng.ts";

export type ToppingId =
  // 甜點
  | "strawberry"
  | "blueberry"
  | "banana"
  | "kiwi"
  | "chocChip"
  | "sprinkles"
  | "cream"
  | "mint"
  | "butter"
  | "syrup"
  | "chocSauce"
  | "honey"
  | "cherry"
  | "heart"
  | "star"
  | "rosette"
  | "candlePink"
  | "candleBlue"
  | "candleYellow"
  | "candleGreen"
  // 披薩
  | "pepperoni"
  | "pepper"
  | "mushroom"
  | "pineapple"
  | "corn"
  | "olive"
  | "tomato"
  | "shrimp"
  | "cheese"
  | "ham"
  | "basil"
  | "onion"
  // 聖代
  | "scoopVanilla"
  | "scoopStrawberry"
  | "scoopChoco"
  | "scoopMint"
  | "wafer"
  // 漢堡
  | "patty"
  | "egg"
  | "lettuce"
  | "cheeseSlice"
  | "pickle"
  | "bacon"
  | "ketchup"
  | "mustard";

export type ToppingSound = "pop" | "bubble" | "sand";

export interface Topping {
  id: ToppingId;
  name: string;
  /** 0 = 醬料、起司，鋪在最底下；1 = 一般配料 */
  layer: 0 | 1;
  /** 放上去時隨機轉個角度 */
  spin: boolean;
  sound: ToppingSound;
  candle?: boolean;
  /** 放上去時的大小倍數（漢堡肉、生菜這種大片的比較大） */
  size?: number;
}

const t = (id: ToppingId, name: string, opts: Partial<Omit<Topping, "id" | "name">> = {}): Topping => ({
  id,
  name,
  layer: 1,
  spin: true,
  sound: "pop",
  ...opts,
});

export const TOPPINGS: Record<ToppingId, Topping> = {
  strawberry: t("strawberry", "草莓"),
  blueberry: t("blueberry", "藍莓"),
  banana: t("banana", "香蕉"),
  kiwi: t("kiwi", "奇異果"),
  chocChip: t("chocChip", "巧克力豆"),
  sprinkles: t("sprinkles", "彩色糖", { sound: "sand" }),
  cream: t("cream", "鮮奶油", { spin: false, sound: "bubble" }),
  mint: t("mint", "薄荷葉"),
  butter: t("butter", "奶油"),
  syrup: t("syrup", "楓糖漿", { layer: 0, sound: "bubble" }),
  chocSauce: t("chocSauce", "巧克力醬", { layer: 0, sound: "bubble" }),
  honey: t("honey", "蜂蜜", { layer: 0, sound: "bubble" }),
  cherry: t("cherry", "櫻桃", { spin: false }),
  heart: t("heart", "愛心糖"),
  star: t("star", "星星糖"),
  rosette: t("rosette", "奶油花", { spin: false, sound: "bubble" }),
  candlePink: t("candlePink", "粉紅蠟燭", { spin: false, candle: true }),
  candleBlue: t("candleBlue", "藍色蠟燭", { spin: false, candle: true }),
  candleYellow: t("candleYellow", "黃色蠟燭", { spin: false, candle: true }),
  candleGreen: t("candleGreen", "綠色蠟燭", { spin: false, candle: true }),
  pepperoni: t("pepperoni", "香腸"),
  pepper: t("pepper", "青椒"),
  mushroom: t("mushroom", "蘑菇"),
  pineapple: t("pineapple", "鳳梨"),
  corn: t("corn", "玉米"),
  olive: t("olive", "橄欖"),
  tomato: t("tomato", "番茄"),
  shrimp: t("shrimp", "蝦子"),
  cheese: t("cheese", "起司", { layer: 0, sound: "sand" }),
  ham: t("ham", "火腿"),
  basil: t("basil", "九層塔"),
  onion: t("onion", "洋蔥"),
  scoopVanilla: t("scoopVanilla", "香草冰淇淋", { spin: false, sound: "bubble", size: 1.3 }),
  scoopStrawberry: t("scoopStrawberry", "草莓冰淇淋", { spin: false, sound: "bubble", size: 1.3 }),
  scoopChoco: t("scoopChoco", "巧克力冰淇淋", { spin: false, sound: "bubble", size: 1.3 }),
  scoopMint: t("scoopMint", "薄荷冰淇淋", { spin: false, sound: "bubble", size: 1.3 }),
  wafer: t("wafer", "威化餅"),
  patty: t("patty", "漢堡肉", { layer: 0, spin: false, size: 2.2 }),
  egg: t("egg", "荷包蛋", { size: 1.4 }),
  lettuce: t("lettuce", "生菜", { layer: 0, size: 2 }),
  cheeseSlice: t("cheeseSlice", "起司片", { size: 1.5 }),
  pickle: t("pickle", "小黃瓜"),
  bacon: t("bacon", "培根"),
  ketchup: t("ketchup", "番茄醬", { layer: 0, sound: "bubble" }),
  mustard: t("mustard", "黃芥末", { layer: 0, sound: "bubble" }),
};

/** 料理表面：配料只能放在這個橢圓裡 */
export interface Region {
  cx: number;
  cy: number;
  rx: number;
  ry: number;
}

export type DishId = "pancake" | "cake" | "pizza" | "sundae" | "burger";

export interface Dish {
  id: DishId;
  title: string;
  region: Region;
  left: ToppingId[];
  right: ToppingId[];
  bottom: ToppingId[];
}

export const DISHES: Dish[] = [
  {
    id: "pancake",
    title: "鬆餅",
    region: { cx: 100, cy: 92, rx: 60, ry: 21 },
    left: ["strawberry", "blueberry", "banana", "kiwi"],
    right: ["chocChip", "sprinkles", "cream", "mint"],
    bottom: ["butter", "syrup", "chocSauce", "honey"],
  },
  {
    id: "cake",
    title: "生日蛋糕",
    region: { cx: 100, cy: 86, rx: 62, ry: 20 },
    left: ["candlePink", "candleBlue", "candleYellow", "candleGreen"],
    right: ["strawberry", "cherry", "heart", "star"],
    bottom: ["rosette", "cream", "sprinkles", "chocChip", "blueberry"],
  },
  {
    id: "pizza",
    title: "披薩",
    region: { cx: 100, cy: 100, rx: 66, ry: 66 },
    left: ["pepperoni", "pepper", "mushroom", "pineapple"],
    right: ["corn", "olive", "tomato", "shrimp"],
    bottom: ["cheese", "ham", "basil", "onion"],
  },
  {
    id: "sundae",
    title: "冰淇淋聖代",
    region: { cx: 100, cy: 80, rx: 56, ry: 26 },
    left: ["scoopVanilla", "scoopStrawberry", "scoopChoco", "scoopMint"],
    right: ["cherry", "wafer", "banana", "blueberry"],
    bottom: ["chocSauce", "honey", "sprinkles", "cream"],
  },
  {
    id: "burger",
    title: "漢堡",
    region: { cx: 100, cy: 110, rx: 64, ry: 24 },
    left: ["patty", "egg", "lettuce", "cheeseSlice"],
    right: ["tomato", "onion", "pickle", "bacon"],
    bottom: ["ketchup", "mustard", "ham", "mushroom"],
  },
];

export function getDish(id: DishId): Dish {
  const d = DISHES.find((x) => x.id === id);
  if (!d) throw new Error(`沒有這道料理：${id}`);
  return d;
}

/** 這道料理的全部配料，照架子上的順序 */
export function trayOf(dish: Dish): ToppingId[] {
  return [...dish.left, ...dish.right, ...dish.bottom];
}

export interface Placed {
  /** 流水號，當 React key */
  key: number;
  topping: ToppingId;
  x: number;
  y: number;
  rot: number;
  scale: number;
}

/** 一道料理最多幾個配料，超過就把最早放的拿掉（蠟燭不會被拿掉） */
export const MAX_ITEMS = 60;
export const MAX_CANDLES = 10;

/** 點到橢圓中心的「標準化距離」：1 剛好在邊上 */
function norm(r: Region, x: number, y: number): number {
  return Math.hypot((x - r.cx) / r.rx, (y - r.cy) / r.ry);
}

/** 拖到料理上（邊緣外一點點也算）才放得下去 */
export function acceptsDrop(r: Region, x: number, y: number, slack = 0.35): boolean {
  return norm(r, x, y) <= 1 + slack;
}

/** 把點拉回橢圓裡 */
export function clampToRegion(r: Region, x: number, y: number): { x: number; y: number } {
  const d = norm(r, x, y);
  if (d <= 1) return { x, y };
  return { x: r.cx + (x - r.cx) / d, y: r.cy + (y - r.cy) / d };
}

/** 料理上隨便一個位置（u、v 是 0～1 的亂數），離邊緣留一點 */
export function spotIn(r: Region, u: number, v: number): { x: number; y: number } {
  const d = Math.sqrt(u) * 0.85;
  const a = v * Math.PI * 2;
  return { x: r.cx + Math.cos(a) * d * r.rx, y: r.cy + Math.sin(a) * d * r.ry };
}

export function candleCount(items: Placed[]): number {
  return items.filter((p) => TOPPINGS[p.topping].candle).length;
}

/**
 * 放上一個配料，回傳新的陣列；蠟燭滿了回傳 null。
 * 配料太多時拿掉最早放的非蠟燭配料。
 */
export function addItem(items: Placed[], item: Placed): Placed[] | null {
  if (TOPPINGS[item.topping].candle && candleCount(items) >= MAX_CANDLES) return null;
  const next = [...items, item];
  if (next.length > MAX_ITEMS) {
    const idx = next.findIndex((p) => !TOPPINGS[p.topping].candle);
    if (idx >= 0) next.splice(idx, 1);
  }
  return next;
}

/** 「上一步」：拿掉最後放的那個 */
export function undoItem(items: Placed[]): Placed[] {
  return items.slice(0, -1);
}

/** 火焰離蠟燭底部多高、手指離火焰多近就算點到（小手指點不準，抓寬一點） */
const FLAME_Y = 38;
const FLAME_REACH = 30;

/** 手指在 (x, y) 會吹熄哪根還亮著的蠟燭：最近的那根，太遠就沒有 */
export function candleAt(items: Placed[], lit: number[], x: number, y: number): number | null {
  let best: number | null = null;
  let bestD = FLAME_REACH;
  for (const p of items) {
    if (!lit.includes(p.key)) continue;
    // 蠟燭很高，點到蠟燭身體也算
    const top = p.y - FLAME_Y * p.scale;
    const d = Math.hypot(x - p.x, y - Math.max(top, Math.min(p.y, y)));
    if (d < bestD) {
      best = p.key;
      bestD = d;
    }
  }
  return best;
}

/** 畫的順序：醬料在最下面，其餘由後（y 小）往前（y 大）疊 */
export function drawOrder(items: Placed[]): Placed[] {
  return [...items].sort((a, b) => TOPPINGS[a.topping].layer - TOPPINGS[b.topping].layer || a.y - b.y);
}

/** 生日快樂歌（公版），3/4 拍，第一小節是弱起 */
export const HAPPY_BIRTHDAY = {
  bpm: 110,
  melody:
    "G4:0.75 G4:0.25 | A4 G4 C5 | B4:2 G4:0.75 G4:0.25 | A4 G4 D5 | C5:2 G4:0.75 G4:0.25 | " +
    "G5 E5 C5 | B4 A4 F5:0.75 F5:0.25 | E5 C5 D5 | C5:3",
};

// ---------- 客人點餐 ----------

export type CustomerId = "bear" | "rabbit" | "cat" | "pig";

export const CUSTOMERS: { id: CustomerId; name: string }[] = [
  { id: "bear", name: "小熊" },
  { id: "rabbit", name: "小兔" },
  { id: "cat", name: "小貓" },
  { id: "pig", name: "小豬" },
];

export interface Order {
  customer: CustomerId;
  dish: DishId;
  /** 想要的配料（不會有蠟燭） */
  want: ToppingId[];
}

/** 前 4 位客人只點 2 樣配料，之後點 3 樣 */
export function wantCount(served: number): number {
  return served < 4 ? 2 : 3;
}

function pickFrom<T>(state: { seed: number }, arr: readonly T[]): T {
  return arr[Math.floor(rand(state) * arr.length)];
}

/** 出一張點菜單：換一位客人、換一道料理，想要的配料不重複 */
export function makeOrder(state: { seed: number }, served: number, prev?: Order | null): Order {
  let customer = pickFrom(state, CUSTOMERS).id;
  for (let i = 0; i < 8 && prev && customer === prev.customer; i++) customer = pickFrom(state, CUSTOMERS).id;
  let dish = pickFrom(state, DISHES);
  for (let i = 0; i < 8 && prev && dish.id === prev.dish; i++) dish = pickFrom(state, DISHES);
  const pool = trayOf(dish).filter((id) => !TOPPINGS[id].candle);
  const want: ToppingId[] = [];
  const n = Math.min(wantCount(served), pool.length);
  while (want.length < n) {
    const id = pickFrom(state, pool);
    if (!want.includes(id)) want.push(id);
  }
  return { customer, dish: dish.id, want };
}

/** 料理上已經有哪些想要的配料、還缺哪些 */
export function orderStatus(order: Order, items: Placed[]): { have: ToppingId[]; missing: ToppingId[]; complete: boolean } {
  const on = new Set(items.map((p) => p.topping));
  const have = order.want.filter((id) => on.has(id));
  const missing = order.want.filter((id) => !on.has(id));
  return { have, missing, complete: missing.length === 0 };
}

function joinNames(ids: ToppingId[]): string {
  const names = ids.map((id) => TOPPINGS[id].name);
  if (names.length <= 1) return names.join("");
  return `${names.slice(0, -1).join("、")}和${names[names.length - 1]}`;
}

/** 客人點菜時說的話 */
export function orderText(order: Order): string {
  return `我想要${getDish(order.dish).title}，上面要有${joinNames(order.want)}！`;
}

/** 客人拿到料理時說的話：做對很開心，少了也不會生氣 */
export function thanksText(order: Order, items: Placed[]): string {
  const { complete, missing } = orderStatus(order, items);
  return complete ? "哇！就是我想要的！謝謝你，好好吃！" : `謝謝你！好好吃！下次可以加${joinNames(missing)}喔！`;
}

// ---------- 存檔：點餐紀錄與作品收藏 ----------

export const STATS_KEY = "tinytap-kitchen-stats";
export const GALLERY_KEY = "tinytap-kitchen-gallery";
/** 作品最多留幾個（新的在前面） */
export const GALLERY_MAX = 24;

export interface KitchenStats {
  /** 送了幾份餐 */
  served: number;
  /** 其中完全照點的做 */
  perfect: number;
}

export function emptyStats(): KitchenStats {
  return { served: 0, perfect: 0 };
}

const isCount = (v: unknown): v is number => typeof v === "number" && Number.isFinite(v) && v >= 0;

export function parseStats(raw: unknown): KitchenStats {
  const out = emptyStats();
  if (typeof raw !== "object" || raw === null) return out;
  const r = raw as Record<string, unknown>;
  if (isCount(r.served)) out.served = Math.floor(r.served);
  if (isCount(r.perfect)) out.perfect = Math.min(out.served, Math.floor(r.perfect));
  return out;
}

export function recordServe(s: KitchenStats, perfect: boolean): KitchenStats {
  return { served: s.served + 1, perfect: s.perfect + (perfect ? 1 : 0) };
}

/** 收藏的作品：配料存成 [配料, x, y, 角度, 大小]，省空間 */
export interface Creation {
  id: number;
  dish: DishId;
  items: [ToppingId, number, number, number, number][];
}

const r1 = (v: number) => Math.round(v * 10) / 10;

export function toCreation(id: number, dish: DishId, items: Placed[]): Creation {
  return { id, dish, items: items.map((p) => [p.topping, r1(p.x), r1(p.y), Math.round(p.rot), Math.round(p.scale * 100) / 100]) };
}

export function creationItems(c: Creation): Placed[] {
  return c.items.map(([topping, x, y, rot, scale], i) => ({ key: i + 1, topping, x, y, rot, scale }));
}

/** 新作品放最前面，超過上限把最舊的拿掉 */
export function addCreation(list: Creation[], c: Creation): Creation[] {
  return [c, ...list.filter((x) => x.id !== c.id)].slice(0, GALLERY_MAX);
}

export function removeCreation(list: Creation[], id: number): Creation[] {
  return list.filter((c) => c.id !== id);
}

/** 讀 localStorage 的作品；壞掉的作品或配料直接略過 */
export function parseGallery(raw: unknown): Creation[] {
  if (!Array.isArray(raw)) return [];
  const out: Creation[] = [];
  for (const c of raw) {
    if (typeof c !== "object" || c === null) continue;
    const { id, dish, items } = c as Record<string, unknown>;
    if (!isCount(id) || !DISHES.some((d) => d.id === dish) || !Array.isArray(items)) continue;
    const ok = items.filter(
      (it): it is Creation["items"][number] =>
        Array.isArray(it) &&
        it.length === 5 &&
        typeof it[0] === "string" &&
        it[0] in TOPPINGS &&
        it.slice(1).every((v) => typeof v === "number" && Number.isFinite(v))
    );
    if (ok.length === 0) continue;
    out.push({ id, dish: dish as DishId, items: ok.slice(0, MAX_ITEMS) });
    if (out.length >= GALLERY_MAX) break;
  }
  return out;
}
