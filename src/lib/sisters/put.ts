/**
 * 放進去的規則（純函式）：東西一樣一樣放進容器，放哪裡都對；滿了倒出來，換下一種容器。
 */
import { PALS, pick, type PalId, type Pt } from "./pals.ts";

export const THINGS = {
  ball: "球球",
  car: "車車",
  blocks: "積木",
  duck: "小鴨",
  rocket: "火箭",
  drum: "小鼓",
  circle: "圓形",
  square: "方形",
  triangle: "三角形",
  star: "星星",
  apple: "蘋果",
  banana: "香蕉",
  strawberry: "草莓",
  watermelon: "西瓜",
  corn: "玉米",
  carrot: "紅蘿蔔",
  coin: "金幣",
} as const;
export type ThingId = keyof typeof THINGS;

export interface BoxInfo {
  id: "toys" | "shapes" | "basket" | "bank";
  title: string;
  says: string;
  /** 從哪些東西裡挑、要放幾樣 */
  pool: readonly ThingId[];
  count: number;
}

export const BOXES: readonly BoxInfo[] = [
  { id: "toys", title: "玩具箱", says: "玩具放進箱子裡", pool: ["ball", "car", "duck", "blocks", "rocket", "drum"], count: 5 },
  { id: "shapes", title: "形狀盒", says: "形狀放進洞洞裡", pool: ["circle", "square", "triangle", "star"], count: 4 },
  { id: "basket", title: "小籃子", says: "好吃的放進籃子裡", pool: ["apple", "banana", "strawberry", "watermelon", "corn", "carrot"], count: 5 },
  { id: "bank", title: "小豬撲滿", says: "金幣放進小豬裡", pool: ["coin"], count: 5 },
];
export type BoxId = BoxInfo["id"];

/** 圖的大小（動物在後面、容器在前面） */
export const PUT_W = 300;
export const PUT_H = 330;
/** 東西要飛到哪裡：箱口、籃口、撲滿的投幣口；形狀各有自己的洞 */
export const OPENING: Record<Exclude<BoxId, "shapes">, Pt> = {
  toys: { x: 150, y: 184 },
  basket: { x: 150, y: 190 },
  bank: { x: 150, y: 184 },
};
export const HOLE: Partial<Record<ThingId, Pt>> = {
  circle: { x: 92, y: 216 },
  square: { x: 208, y: 216 },
  triangle: { x: 92, y: 284 },
  star: { x: 208, y: 284 },
};

export interface PutState {
  box: BoxId;
  pal: PalId;
  things: { key: number; id: ThingId; done: boolean }[];
  /** 放進去的順序 */
  order: number[];
}

type Rand = () => number;

export const boxOf = (id: BoxId) => BOXES.find((b) => b.id === id) ?? BOXES[0];

export function newPut(prev: PutState | null, rand: Rand): PutState {
  // 容器照順序輪，裡面的東西和動物每次不一樣
  const i = prev ? BOXES.findIndex((b) => b.id === prev.box) + 1 : 0;
  const box = BOXES[i % BOXES.length];
  const pal = pick(
    PALS.filter((p) => p.id !== prev?.pal),
    rand()
  ).id;
  const from = Math.floor(rand() * box.pool.length);
  const things = Array.from({ length: box.count }, (_, k) => ({ key: k, id: box.pool[(from + k) % box.pool.length], done: false }));
  return { box: box.id, pal, things, order: [] };
}

export function putIn(s: PutState, key: number): PutState {
  if (!s.things.some((t) => t.key === key && !t.done)) return s;
  return { ...s, things: s.things.map((t) => (t.key === key ? { ...t, done: true } : t)), order: [...s.order, key] };
}

export const allIn = (s: PutState) => s.things.every((t) => t.done);

/** 這樣東西該飛去哪裡（圖的座標） */
export function goesTo(s: PutState, id: ThingId): Pt {
  return s.box === "shapes" ? (HOLE[id] ?? HOLE.circle!) : OPENING[s.box];
}
