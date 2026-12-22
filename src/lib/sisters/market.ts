/**
 * 小小超市的規則（純函式）：照清單找東西 → 一樣一樣刷 → 數金幣付錢。
 * 每樣一塊錢，所以刷了幾樣就付幾個金幣；拿錯、拿太多只是放回去，不會輸。
 */
import { FOODS, type FoodId } from "./feed.ts";
import { PALS, pick, type PalId, type Pt } from "./pals.ts";

export type GoodsId = Exclude<FoodId, "bone" | "bamboo"> | "bread" | "egg" | "paper";

/** 量詞：兩「根」香蕉、一「瓶」牛奶 */
const UNIT: Record<GoodsId, string> = {
  carrot: "根",
  honey: "罐",
  fish: "條",
  banana: "根",
  corn: "根",
  strawberry: "顆",
  apple: "顆",
  watermelon: "片",
  milk: "瓶",
  cookie: "片",
  bread: "個",
  egg: "顆",
  paper: "捲",
};
export const GOODS = Object.keys(UNIT) as GoodsId[];
const EXTRA: Partial<Record<GoodsId, string>> = { bread: "麵包", egg: "雞蛋", paper: "衛生紙" };

export const goodsName = (id: GoodsId): string => EXTRA[id] ?? FOODS.find((f) => f.id === id)?.name ?? "";
const NUMBERS = ["零", "一", "兩", "三", "四", "五", "六"];
/** 「兩顆蘋果」 */
export const countOf = (id: GoodsId, n: number) => `${NUMBERS[n]}${UNIT[id]}${goodsName(id)}`;
/** 數數用的「二」，跟「兩顆」不一樣 */
export const numberWord = (n: number) => (n === 2 ? "二" : NUMBERS[n]);
/** 「兩塊錢」 */
export const money = (n: number) => `${NUMBERS[n]}塊錢`;

export const SHELF = 6;
export const MAX_COINS = 6;
/** 第一位客人最簡單，之後三種東西 */
const ORDERS: readonly (readonly (readonly number[])[])[] = [
  [[2, 1]],
  [
    [1, 1, 1],
    [2, 1, 1],
  ],
  [
    [2, 1, 1],
    [2, 2, 1],
    [3, 1, 1],
    [1, 2, 3],
    [2, 2, 2],
  ],
];

export interface MarketState {
  pal: PalId;
  /** 第幾位客人（從 0 開始） */
  served: number;
  list: { id: GoodsId; need: number; got: number }[];
  shelf: GoodsId[];
  /** 推車裡的，照放進去的順序 */
  cart: { key: number; id: GoodsId; scanned: boolean }[];
  paid: number;
}
export type MarketStep = "shop" | "scan" | "pay" | "done";

type Rand = () => number;

/** 從清單裡抽 n 樣不重複的 */
function draw<T>(from: readonly T[], n: number, rand: Rand): T[] {
  const rest = [...from];
  return Array.from({ length: n }, () => rest.splice(rest.indexOf(pick(rest, rand())), 1)[0]);
}

export function newCustomer(prev: MarketState | null, rand: Rand): MarketState {
  const served = prev ? prev.served + 1 : 0;
  const order = pick(ORDERS[Math.min(served, ORDERS.length - 1)], rand());
  const wants = draw(GOODS, order.length, rand);
  const others = draw(
    GOODS.filter((g) => !wants.includes(g)),
    SHELF - wants.length,
    rand
  );
  return {
    pal: pick(
      PALS.filter((p) => p.id !== prev?.pal),
      rand()
    ).id,
    served,
    list: wants.map((id, i) => ({ id, need: order[i], got: 0 })),
    shelf: draw([...wants, ...others], SHELF, rand),
    cart: [],
    paid: 0,
  };
}

export const price = (s: MarketState) => s.list.reduce((n, x) => n + x.need, 0);
export const scannedCount = (s: MarketState) => s.cart.filter((c) => c.scanned).length;

export function stepOf(s: MarketState): MarketStep {
  if (s.list.some((x) => x.got < x.need)) return "shop";
  if (s.cart.some((c) => !c.scanned)) return "scan";
  return s.paid < price(s) ? "pay" : "done";
}

/** ok：放進推車；extra：這樣夠了；no：清單上沒有 */
export function take(s: MarketState, id: GoodsId): { state: MarketState; result: "ok" | "extra" | "no" } {
  const want = s.list.find((x) => x.id === id);
  if (!want) return { state: s, result: "no" };
  if (want.got >= want.need) return { state: s, result: "extra" };
  return {
    state: {
      ...s,
      list: s.list.map((x) => (x.id === id ? { ...x, got: x.got + 1 } : x)),
      cart: [...s.cart, { key: s.cart.length, id, scanned: false }],
    },
    result: "ok",
  };
}

export function scan(s: MarketState, key: number): MarketState {
  if (stepOf(s) !== "scan" || !s.cart.some((c) => c.key === key && !c.scanned)) return s;
  return { ...s, cart: s.cart.map((c) => (c.key === key ? { ...c, scanned: true } : c)) };
}

export const pay = (s: MarketState): MarketState => (stepOf(s) === "pay" ? { ...s, paid: s.paid + 1 } : s);

/** 客人說的話：「兔兔要買兩顆蘋果，一瓶牛奶」 */
export const wish = (s: MarketState) => s.list.map((x) => countOf(x.id, x.need)).join("，");

// ---------- 圖上的位置（300 × 330，動物在後面、推車或櫃台在前面） ----------

export const CART_AT: Pt = { x: 150, y: 184 };
export const SCANNER_AT: Pt = { x: 118, y: 196 };
/** 第 i 個金幣放哪裡（一共 n 個） */
export const coinAt = (i: number, n: number): Pt => ({ x: 176 + (i % 3) * 38, y: n > 3 ? 254 + Math.floor(i / 3) * 38 : 273 });
