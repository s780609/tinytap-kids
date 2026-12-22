/**
 * 餵動物的規則（純函式）：桌上永遠有三樣食物，吃什麼都對；吃滿 FULL 個就飽，換下一隻。
 */
import { PALS, pick, type PalId } from "./pals.ts";

export const FOODS = [
  { id: "carrot", name: "紅蘿蔔" },
  { id: "honey", name: "蜂蜜" },
  { id: "fish", name: "小魚" },
  { id: "bone", name: "骨頭餅乾" },
  { id: "bamboo", name: "竹子" },
  { id: "banana", name: "香蕉" },
  { id: "corn", name: "玉米" },
  { id: "strawberry", name: "草莓" },
  { id: "apple", name: "蘋果" },
  { id: "watermelon", name: "西瓜" },
  { id: "milk", name: "牛奶" },
  { id: "cookie", name: "餅乾" },
] as const;

export type FoodId = (typeof FOODS)[number]["id"];

export const FAVORITE: Record<PalId, FoodId> = {
  rabbit: "carrot",
  bear: "honey",
  cat: "fish",
  dog: "bone",
  panda: "bamboo",
  monkey: "banana",
  pig: "corn",
  fox: "strawberry",
};

/** 吃幾個就飽 */
export const FULL = 5;
const SLOTS = 3;

export interface FeedState {
  pal: PalId;
  /** 桌上的三樣；key 每換一次都不一樣 */
  slots: { key: number; food: FoodId }[];
  eaten: number;
}

type Rand = () => number;

export const isFull = (s: FeedState) => s.eaten >= FULL;

export function foodName(id: FoodId): string {
  return FOODS.find((f) => f.id === id)?.name ?? "";
}

/** 補一樣桌上沒有的食物；桌上沒有最愛的就一定補最愛的 */
function fill(pal: PalId, others: FoodId[], last: FoodId | null, rand: Rand): FoodId {
  const fav = FAVORITE[pal];
  // 剛吃掉最愛的就先換別的，下一次再補，才不會一直吃同一樣
  if (!others.includes(fav) && last !== fav) return fav;
  return pick(FOODS.filter((f) => !others.includes(f.id) && f.id !== last && f.id !== fav), rand()).id;
}

/** 下一隻肚子餓的動物，不會跟上一隻一樣 */
export function newGuest(prev: PalId | null, rand: Rand): FeedState {
  const pal = pick(PALS.filter((p) => p.id !== prev), rand()).id;
  const foods: FoodId[] = [];
  while (foods.length < SLOTS) foods.push(fill(pal, foods, null, rand));
  // 最愛的不要每次都在同一格
  const at = Math.min(SLOTS - 1, Math.floor(rand() * SLOTS));
  [foods[0], foods[at]] = [foods[at], foods[0]];
  return { pal, eaten: 0, slots: foods.map((food, key) => ({ key, food })) };
}

/** 吃掉 key 那一樣，桌上馬上補一樣新的。已經飽了、或那一樣已經被吃掉（多指）就不變 */
export function eat(s: FeedState, key: number, rand: Rand): { state: FeedState; food: FoodId | null; favorite: boolean } {
  const i = s.slots.findIndex((x) => x.key === key);
  if (i < 0 || isFull(s)) return { state: s, food: null, favorite: false };
  const food = s.slots[i].food;
  const others = s.slots.filter((_, j) => j !== i).map((x) => x.food);
  const next = { key: Math.max(...s.slots.map((x) => x.key)) + 1, food: fill(s.pal, others, food, rand) };
  return {
    state: { ...s, eaten: s.eaten + 1, slots: s.slots.map((x, j) => (j === i ? next : x)) },
    food,
    favorite: food === FAVORITE[s.pal],
  };
}
