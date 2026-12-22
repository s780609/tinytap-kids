/**
 * 哄睡覺的規則（純函式）：選動物 → 刷牙 → 換睡衣挑娃娃 → 聽故事 → 蓋被子 → 關燈 → 拍拍 → 晚安。
 * 越後面越暗、越小聲；到了晚安就停住，不會有下一輪。
 */
import type { PalId, Pt } from "./pals.ts";
import { distToMove } from "./bath.ts";

export const SLEEP_STEPS = ["brush", "dress", "book", "tuck", "light", "pat"] as const;
export type SleepStep = "pick" | (typeof SLEEP_STEPS)[number] | "night";

export const PAJAMAS = [
  { id: "star", name: "星星睡衣" },
  { id: "heart", name: "愛心睡衣" },
  { id: "dot", name: "點點睡衣" },
] as const;
export const TOYS = [
  { id: "teddy", name: "小熊娃娃" },
  { id: "bunny", name: "兔兔娃娃" },
  { id: "duck", name: "小鴨娃娃" },
] as const;
export type PajamaId = (typeof PAJAMAS)[number]["id"];
export type ToyId = (typeof TOYS)[number]["id"];

/** 每本四頁，最後一頁都睡著 */
export const BOOKS = [
  {
    id: "moon",
    name: "月亮找朋友",
    pages: ["月亮一個人，掛在天上。", "星星說：我來陪你！", "雲朵說：我也要來！", "大家靠在一起，睡著了。"],
  },
  {
    id: "fish",
    name: "小魚回家",
    pages: ["小魚在海裡，游來游去。", "天黑了，家在哪裡呢？", "燈籠魚說：我幫你照亮！", "小魚回到家，睡著了。"],
  },
  {
    id: "train",
    name: "小火車",
    pages: ["小火車，跑了一整天。", "載小豬回家，載小熊回家。", "山洞黑黑的，慢慢開。", "回到車庫，小火車睡著了。"],
  },
] as const;
export type BookId = (typeof BOOKS)[number]["id"];

/** 牙齒的位置（角色圖的座標）：上面四顆、下面四顆 */
export const TEETH: Pt[] = [99, 115].flatMap((y) => [73, 91, 109, 127].map((x) => ({ x, y })));
/** 牙刷多近算刷到、一顆要刷多長 */
export const BRUSH_REACH = 13;
const BRUSH_LEN = 36;
/** 只點一下也算刷了一小段 */
const TAP_LEN = 12;

/** 搖籃曲（布拉姆斯，已是公共財）：[音高, 幾拍]。拍一下響一個音，剩下的睡著後自己放完 */
export const LULLABY: readonly (readonly [number, number])[] = [
  [64, 0.5], [64, 0.5], [67, 2], [64, 0.5], [64, 0.5], [67, 2],
  [64, 0.5], [67, 0.5], [72, 1], [71, 1], [69, 1], [69, 1], [67, 1],
  [62, 0.5], [64, 0.5], [65, 1], [62, 1], [62, 0.5], [64, 0.5], [65, 2],
  [62, 0.5], [65, 0.5], [71, 0.5], [69, 0.5], [67, 1], [71, 1], [72, 2],
];
/** 拍幾下會睡著（剛好第一句唱完） */
export const PATS = 13;

export interface SleepState {
  pal: PalId | null;
  /** 每顆牙多乾淨，0～1 */
  teeth: number[];
  pajama: PajamaId | null;
  toy: ToyId | null;
  book: BookId | null;
  /** 看到第幾頁；等於頁數就是看完了 */
  page: number;
  tucked: boolean;
  dark: boolean;
  pats: number;
}

export const NEW_SLEEP: SleepState = {
  pal: null,
  teeth: TEETH.map(() => 0),
  pajama: null,
  toy: null,
  book: null,
  page: 0,
  tucked: false,
  dark: false,
  pats: 0,
};

export const bookOf = (id: BookId) => BOOKS.find((b) => b.id === id) ?? BOOKS[0];

export function stepOf(s: SleepState): SleepStep {
  if (!s.pal) return "pick";
  if (s.teeth.some((t) => t < 1)) return "brush";
  if (!s.pajama || !s.toy) return "dress";
  if (!s.book || s.page < bookOf(s.book).pages.length) return "book";
  if (!s.tucked) return "tuck";
  if (!s.dark) return "light";
  return s.pats < PATS ? "pat" : "night";
}

/** 牙刷從 a 刷到 b。剩最後一顆就自動好；沒刷到回傳原本的 state */
export function brush(s: SleepState, a: Pt, b: Pt): SleepState {
  if (stepOf(s) !== "brush") return s;
  const add = Math.max(TAP_LEN, Math.hypot(b.x - a.x, b.y - a.y)) / BRUSH_LEN;
  let hit = false;
  const teeth = s.teeth.map((t, i) => {
    if (t >= 1 || distToMove(TEETH[i], a, b) > BRUSH_REACH) return t;
    hit = true;
    return Math.min(1, t + add);
  });
  if (!hit) return s;
  return { ...s, teeth: teeth.filter((t) => t < 1).length <= 1 ? teeth.map(() => 1) : teeth };
}

export const wearPajama = (s: SleepState, pajama: PajamaId): SleepState => (stepOf(s) === "dress" ? { ...s, pajama } : s);
export const hugToy = (s: SleepState, toy: ToyId): SleepState => (stepOf(s) === "dress" ? { ...s, toy } : s);
export const openBook = (s: SleepState, book: BookId): SleepState => (stepOf(s) === "book" && !s.book ? { ...s, book, page: 0 } : s);
export const turnPage = (s: SleepState): SleepState => (stepOf(s) === "book" && s.book ? { ...s, page: s.page + 1 } : s);
export const tuckIn = (s: SleepState): SleepState => (stepOf(s) === "tuck" ? { ...s, tucked: true } : s);
export const lightOff = (s: SleepState): SleepState => (stepOf(s) === "light" ? { ...s, dark: true } : s);
export const pat = (s: SleepState): SleepState => (stepOf(s) === "pat" ? { ...s, pats: s.pats + 1 } : s);

/** 每一步的聲音大小（乘上設定的音量），只會越來越小 */
export const LOUD: Record<SleepStep, number> = { pick: 1, brush: 1, dress: 1, book: 0.85, tuck: 0.75, light: 0.65, pat: 0.55, night: 0.4 };
/** 每一步畫面多暗，只會越來越暗 */
export const DARK: Record<SleepStep, number> = { pick: 0, brush: 0, dress: 0.06, book: 0.12, tuck: 0.18, light: 0.24, pat: 0.5, night: 0.64 };
