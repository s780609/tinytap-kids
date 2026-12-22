/**
 * 疊高高的規則：五樣東西隨便疊，最後放上頂端，再推倒。怎麼疊都對，歪了會自己扶正。
 * 座標是圖的座標（地面 y = GROUND，往上變小）。
 */
import { PALS, pick, type PalId } from "./pals.ts";

export const STACK_W = 340;
export const STACK_H = 400;
export const GROUND = 388;
/** 塔的中間；右邊站著一隻動物在看 */
export const MID = 126;
export const PAL_X = 238;
export const PAL_TALL = 143;

export const STACKS = [
  { id: "blocks", name: "積木", says: "積木疊高高！", base: 0, rise: 50, stand: 36, ids: ["cube", "arch", "drum", "dots", "star"], top: "roof", sound: "wood" },
  { id: "burger", name: "大漢堡", says: "來疊一個大漢堡！", base: 38, rise: 40, stand: 48, ids: ["lettuce", "tomato", "cheese", "patty", "egg"], top: "bun", sound: "soft" },
  { id: "cake", name: "蛋糕", says: "蛋糕疊高高！", base: 26, rise: 46, stand: 40, ids: ["berry", "choco", "matcha", "lemon", "grape"], top: "cherry", sound: "soft" },
  { id: "animals", name: "疊羅漢", says: "動物要疊羅漢！", base: 74, rise: 48, stand: 0, ids: ["cat", "panda", "pig", "bear", "monkey"], top: "duck", sound: "soft" },
] as const;
export type StackSet = (typeof STACKS)[number];
export type StackId = StackSet["id"];
export type PieceId = StackSet["ids"][number] | StackSet["top"];
export const setOf = (id: StackId): StackSet => STACKS.find((s) => s.id === id) ?? STACKS[0];

export const PIECES: Record<PieceId, string> = {
  cube: "紅色積木",
  arch: "藍色積木",
  drum: "黃色積木",
  dots: "綠色積木",
  star: "紫色積木",
  roof: "屋頂",
  lettuce: "生菜",
  tomato: "番茄",
  cheese: "起司",
  patty: "肉排",
  egg: "荷包蛋",
  bun: "麵包",
  berry: "草莓蛋糕",
  choco: "巧克力蛋糕",
  matcha: "抹茶蛋糕",
  lemon: "檸檬蛋糕",
  grape: "葡萄蛋糕",
  cherry: "櫻桃",
  cat: "貓咪",
  panda: "熊貓",
  pig: "小豬",
  bear: "小熊",
  monkey: "小猴子",
  duck: "小鴨",
};

export interface StackState {
  set: StackId;
  pal: PalId;
  /** 疊上去的，從下面數；dx 是剛放下時歪多少 */
  tower: { id: PieceId; dx: number }[];
  /** 桌上三個位子 */
  slots: (PieceId | null)[];
  /** 還沒拿出來的 */
  rest: PieceId[];
}

type Rand = () => number;
export const SLOTS = 3;
/** 五樣加上頂端 */
export const FULL = 6;

export function newStack(prev: StackState | null, rand: Rand): StackState {
  const i = prev ? STACKS.findIndex((s) => s.id === prev.set) + 1 : 0;
  const set = STACKS[i % STACKS.length];
  const ids: PieceId[] = [...set.ids];
  for (let k = ids.length - 1; k > 0; k--) {
    const j = Math.min(k, Math.floor(rand() * (k + 1)));
    [ids[k], ids[j]] = [ids[j], ids[k]];
  }
  // 疊羅漢的動物不要跟旁邊看的一樣
  const pals = PALS.filter((p) => p.id !== prev?.pal && !(ids as string[]).includes(p.id));
  return { set: set.id, pal: pick(pals, rand()).id, tower: [], slots: ids.slice(0, SLOTS), rest: ids.slice(SLOTS) };
}

export function put(s: StackState, slot: number, dx: number): StackState {
  const id = s.slots[slot];
  if (!id) return s;
  const tower = [...s.tower, { id, dx: Math.max(-46, Math.min(46, dx)) }];
  const slots = s.slots.map((x, i) => (i === slot ? (s.rest[0] ?? null) : x));
  const rest = s.rest.slice(1);
  // 五樣都疊好了，才拿出最上面那一個
  if (tower.length === FULL - 1) return { ...s, tower, slots: [null, setOf(s.set).top, null], rest: [] };
  return { ...s, tower, slots, rest };
}

export const isFull = (s: StackState) => s.tower.length === FULL;
/** 第 i 個的底部在哪裡 */
export function yOf(set: StackId, i: number): number {
  const { base, rise } = setOf(set);
  return GROUND - base - i * rise;
}
/** 剛放上這一個，就比旁邊的動物高了 */
export const passes = (s: StackState) => {
  const y = GROUND - PAL_TALL;
  const n = s.tower.length;
  return n > 0 && yOf(s.set, n) < y && yOf(s.set, n - 1) >= y;
};

/** 推倒之後第 i 個滾到哪裡：直的橫的交錯，上面的滾得遠，頂端翻一圈坐回最上面；都不會滾出畫面 */
export function fallTo(set: StackId, i: number, dir: 1 | -1): { dx: number; dy: number; turn: number } {
  const last = i === FULL - 1;
  const upright = !last && i % 2 === 0;
  const room = (dir > 0 ? STACK_W - MID : MID) - (upright ? 40 : 78);
  // 立起來的比較高，要墊高才不會陷進地板
  const lift = last ? setOf(set).rise : upright ? setOf(set).stand : 0;
  return { dx: (dir * room * (i + 1)) / FULL, dy: GROUND - lift - yOf(set, i), turn: dir * (last ? 360 : upright ? 90 : 180) };
}
