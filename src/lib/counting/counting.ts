/**
 * 數一數：可以數的東西、關卡、出題與進度（純函式，方便測試）。
 * 四種玩法：數數量（count）、哪邊多（compare）、拿幾個（give）、加加看（plus），
 * 各有 5 以內與 10 以內兩關。圖在 components/toddler/counting/CountingArt.tsx（id 對應）。
 */

import { splitRows } from "../memory/deck.ts";
import { rand, randInt } from "../tank/rng.ts";

export type Rng = { seed: number };

// ---------- 可以數的東西 ----------

export type KindId =
  | "apple"
  | "banana"
  | "grape"
  | "orange"
  | "strawberry"
  | "star"
  | "fish"
  | "duck"
  | "balloon"
  | "flower"
  | "car"
  | "cookie";

export interface Kind {
  id: KindId;
  label: string;
  /** 量詞：顆、根、隻… */
  unit: string;
}

export const KINDS: Kind[] = [
  { id: "apple", label: "蘋果", unit: "顆" },
  { id: "banana", label: "香蕉", unit: "根" },
  { id: "grape", label: "葡萄", unit: "串" },
  { id: "orange", label: "橘子", unit: "顆" },
  { id: "strawberry", label: "草莓", unit: "顆" },
  { id: "star", label: "星星", unit: "顆" },
  { id: "fish", label: "小魚", unit: "條" },
  { id: "duck", label: "小鴨", unit: "隻" },
  { id: "balloon", label: "氣球", unit: "顆" },
  { id: "flower", label: "小花", unit: "朵" },
  { id: "car", label: "車車", unit: "輛" },
  { id: "cookie", label: "餅乾", unit: "塊" },
];

export function getKind(id: KindId): Kind {
  const k = KINDS.find((x) => x.id === id);
  if (!k) throw new Error(`沒有這種東西：${id}`);
  return k;
}

const NUMBER_WORDS = ["零", "一", "二", "三", "四", "五", "六", "七", "八", "九", "十"];

/** 1 → 「一」…10 → 「十」，唸數字用 */
export function numberWord(n: number): string {
  return NUMBER_WORDS[n] ?? String(n);
}

/** 「兩顆蘋果」「五隻小鴨」：後面接量詞時 2 要唸「兩」 */
export function countPhrase(n: number, kind: Kind): string {
  return `${n === 2 ? "兩" : numberWord(n)}${kind.unit}${kind.label}`;
}

// ---------- 關卡 ----------

export type Mode = "count" | "compare" | "give" | "plus";

export type LevelId = "count5" | "more5" | "give5" | "plus1" | "count10" | "more10" | "give10" | "plus10";

export interface Level {
  id: LevelId;
  mode: Mode;
  title: string;
  /** 答案（或每一邊的數量）的範圍 */
  min: number;
  max: number;
  /** 過關拿到的貼紙 */
  sticker: KindId;
}

/** 第一關跟原本的玩法一樣（1～5 選數字），後面的關卡才慢慢變難 */
export const LEVELS: Level[] = [
  { id: "count5", mode: "count", title: "數到 5", min: 1, max: 5, sticker: "apple" },
  { id: "more5", mode: "compare", title: "哪邊多", min: 1, max: 5, sticker: "duck" },
  { id: "give5", mode: "give", title: "拿幾個", min: 1, max: 5, sticker: "cookie" },
  { id: "plus1", mode: "plus", title: "再多一個", min: 2, max: 6, sticker: "balloon" },
  { id: "count10", mode: "count", title: "數到 10", min: 4, max: 10, sticker: "star" },
  { id: "more10", mode: "compare", title: "哪邊多 10", min: 3, max: 10, sticker: "fish" },
  { id: "give10", mode: "give", title: "拿更多", min: 5, max: 9, sticker: "flower" },
  { id: "plus10", mode: "plus", title: "加加看", min: 3, max: 10, sticker: "car" },
];

/** 畫面上一堆東西最多幾個 */
export const MAX_ITEMS = 10;

/** 一關幾題 */
export const ROUNDS_PER_LEVEL = 5;

export function getLevel(id: LevelId): Level {
  const l = LEVELS.find((x) => x.id === id);
  if (!l) throw new Error(`沒有這一關：${id}`);
  return l;
}

/** 下一關；最後一關回傳 null */
export function nextLevelId(id: LevelId): LevelId | null {
  const i = LEVELS.findIndex((l) => l.id === id);
  return LEVELS[i + 1]?.id ?? null;
}

// ---------- 排版 ----------

/** 3 個以內排一排；4～10 個分成差不多長的兩排（每排最多 5 個），比較好數 */
export function layoutRows(n: number): number[] {
  if (n <= 0) return [];
  if (n <= 3) return [n];
  if (n <= 10) {
    const top = Math.ceil(n / 2);
    return [top, n - top];
  }
  const rows: number[] = [];
  for (let left = n; left > 0; left -= 5) rows.push(Math.min(5, left));
  return rows;
}

// ---------- 出題 ----------

export interface CountRound {
  mode: "count";
  kind: KindId;
  count: number;
  options: number[];
  answer: number;
}

export interface CompareRound {
  mode: "compare";
  left: { kind: KindId; count: number };
  right: { kind: KindId; count: number };
  answer: "left" | "right";
}

export interface GiveRound {
  mode: "give";
  kind: KindId;
  /** 要拿幾個 */
  target: number;
  /** 桌上一共有幾個可以拿 */
  pile: number;
}

export interface PlusRound {
  mode: "plus";
  kind: KindId;
  a: number;
  b: number;
  options: number[];
  answer: number;
}

export type Round = CountRound | CompareRound | GiveRound | PlusRound;

function pick<T>(state: Rng, arr: readonly T[]): T {
  return arr[Math.floor(rand(state) * arr.length)];
}

function shuffle<T>(state: Rng, arr: readonly T[]): T[] {
  const out = [...arr];
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(rand(state) * (i + 1));
    [out[i], out[j]] = [out[j], out[i]];
  }
  return out;
}

/**
 * 選項：一定有正確答案，其他是 [lo, hi] 裡不重複的數字，順序打亂。
 * near = true 時優先挑答案旁邊的數字（比較難分辨）。
 */
export function makeOptions(state: Rng, answer: number, lo: number, hi: number, n = 3, near = false): number[] {
  const others: number[] = [];
  for (let v = lo; v <= hi; v++) if (v !== answer) others.push(v);
  let pool = shuffle(state, others);
  if (near) pool = pool.sort((a, b) => Math.abs(a - answer) - Math.abs(b - answer));
  return shuffle(state, [answer, ...pool.slice(0, n - 1)]);
}

/** 用來避免連續兩題一模一樣的答案 */
export function roundKey(r: Round): string {
  switch (r.mode) {
    case "count":
      return `count:${r.count}`;
    case "compare":
      return `compare:${r.left.count}:${r.right.count}`;
    case "give":
      return `give:${r.target}`;
    case "plus":
      return `plus:${r.a}+${r.b}`;
  }
}

function buildRound(level: Level, state: Rng): Round {
  const kind = pick(state, KINDS).id;
  const big = level.max > 6;
  switch (level.mode) {
    case "count": {
      const count = randInt(state, level.min, level.max);
      return { mode: "count", kind, count, answer: count, options: makeOptions(state, count, 1, level.max, 3, big) };
    }
    case "compare": {
      // 5 以內至少差 2 個，一眼看得出來；10 以內差 1 個也會出
      const minDiff = big ? 1 : 2;
      let a = randInt(state, level.min, level.max);
      let b = randInt(state, level.min, level.max);
      while (Math.abs(a - b) < minDiff) {
        a = randInt(state, level.min, level.max);
        b = randInt(state, level.min, level.max);
      }
      let other = pick(state, KINDS).id;
      while (other === kind) other = pick(state, KINDS).id;
      return {
        mode: "compare",
        left: { kind, count: a },
        right: { kind: other, count: b },
        answer: a > b ? "left" : "right",
      };
    }
    case "give": {
      // 桌上的東西一定比要拿的多（最多 10 個），不然全部點完就好了
      const target = randInt(state, level.min, level.max);
      const pile = Math.min(MAX_ITEMS, target + randInt(state, 1, 3));
      return { mode: "give", kind, target, pile };
    }
    case "plus": {
      const answer = randInt(state, level.min, level.max);
      // 「再多一個」固定加 1；「加加看」兩邊都至少 1 個、每邊最多 5 個
      const b = big ? randInt(state, Math.max(1, answer - 5), Math.min(5, answer - 1)) : 1;
      return {
        mode: "plus",
        kind,
        a: answer - b,
        b,
        answer,
        options: makeOptions(state, answer, Math.max(1, answer - 3), Math.min(10, answer + 3), 3, true),
      };
    }
  }
}

/** 出一題；有給上一題時盡量不要出一樣的 */
export function makeRound(level: Level, state: Rng, prev?: Round | null): Round {
  let r = buildRound(level, state);
  for (let i = 0; i < 8 && prev && roundKey(r) === roundKey(prev); i++) r = buildRound(level, state);
  return r;
}

// ---------- 進度（星星與貼紙） ----------

export interface Progress {
  /** 總共答對幾題 */
  stars: number;
  /** 每一關過了幾次（有過就有貼紙） */
  done: Partial<Record<LevelId, number>>;
  /** 上次玩到哪一關，下次進來接著玩 */
  last: LevelId;
}

export const PROGRESS_KEY = "tinytap-counting";

export function emptyProgress(): Progress {
  return { stars: 0, done: {}, last: "count5" };
}

const isCount = (v: unknown): v is number => typeof v === "number" && Number.isFinite(v) && v >= 0;

/** 把 localStorage 讀出來的東西整理成 Progress；壞掉的欄位用預設值 */
export function parseProgress(raw: unknown): Progress {
  const out = emptyProgress();
  if (typeof raw !== "object" || raw === null) return out;
  const p = raw as Record<string, unknown>;
  if (isCount(p.stars)) out.stars = Math.floor(p.stars);
  if (typeof p.done === "object" && p.done !== null) {
    const done = p.done as Record<string, unknown>;
    for (const l of LEVELS) {
      const v = done[l.id];
      if (isCount(v) && v > 0) out.done[l.id] = Math.floor(v);
    }
  }
  if (LEVELS.some((l) => l.id === p.last)) out.last = p.last as LevelId;
  return out;
}

export function addStar(p: Progress): Progress {
  return { ...p, stars: p.stars + 1 };
}

export function completeLevel(p: Progress, id: LevelId): Progress {
  return { ...p, done: { ...p.done, [id]: (p.done[id] ?? 0) + 1 } };
}

export function stickerCount(p: Progress): number {
  return LEVELS.filter((l) => (p.done[l.id] ?? 0) > 0).length;
}

// ---------- 畫面大小與要唸的話 ----------

/**
 * 在 w×h 的框裡排 cols×rows 格東西，每個東西可以多大（留一點間隔）。
 * 最小 28px（還點得到），最大 max（大螢幕不要大得誇張）；fill 是東西佔一格的多少。
 */
export function fitSize(w: number, h: number, cols: number, rows: number, max = 120, fill = 0.8): number {
  if (w <= 0 || h <= 0 || cols <= 0 || rows <= 0) return 28;
  const s = Math.min(w / cols, h / rows) * fill;
  return Math.max(28, Math.min(max, Math.floor(s)));
}

/** 每排最多幾個（一隻手的手指數，比較好數） */
const PER_ROW = 5;
/** 多排一排要大超過這個比例才值得：同樣大小時，排數少的比較好數 */
const EXTRA_ROW_GAIN = 1.1;

/** 照框的形狀挑排法：直的框排成好幾排、橫的框排成一長條，東西畫到最大 */
export function arrange(n: number, w: number, h: number, max = 190): { rows: number[]; size: number } {
  let best = { rows: layoutRows(n), size: 28 };
  let bestScore = 0;
  for (let r = 1; r <= Math.min(4, n); r++) {
    const rows = splitRows(n, r);
    const cols = Math.max(...rows);
    if (cols > PER_ROW) continue;
    const size = fitSize(w, h, cols, r, max, 0.86);
    if (size > bestScore * (bestScore ? EXTRA_ROW_GAIN : 1)) {
      best = { rows, size };
      bestScore = size;
    }
  }
  return best;
}

/** 骰子點：數字底下畫同樣數量的點點，一排最多 5 個 */
export function dotRows(n: number): number[] {
  return n <= PER_ROW ? (n > 0 ? [n] : []) : [PER_ROW, n - PER_ROW];
}

/** 題目怎麼問（唸出來用國字；digits = true 時數字用阿拉伯數字，給畫面顯示） */
export function askText(r: Round, digits = false): string {
  switch (r.mode) {
    case "count": {
      const k = getKind(r.kind);
      return `有幾${k.unit}${k.label}？`;
    }
    case "compare":
      return "哪一邊比較多？";
    case "give": {
      const k = getKind(r.kind);
      return digits ? `拿 ${r.target} ${k.unit}${k.label}放到盤子上` : `拿${countPhrase(r.target, k)}放到盤子上`;
    }
    case "plus": {
      const k = getKind(r.kind);
      return `一共有幾${k.unit}${k.label}？`;
    }
  }
}

/** 答對時唸的話 */
export function cheerText(r: Round): string {
  switch (r.mode) {
    case "count":
      return `${countPhrase(r.count, getKind(r.kind))}！`;
    case "compare": {
      const win = r.answer === "left" ? r.left : r.right;
      return `對！${countPhrase(win.count, getKind(win.kind))}比較多！`;
    }
    case "give":
      return `拿好了，${countPhrase(r.target, getKind(r.kind))}！`;
    case "plus":
      return `${numberWord(r.a)}加${numberWord(r.b)}等於${numberWord(r.answer)}！`;
  }
}

/** 這一題畫面上一共有幾個可以點來數的東西（拿幾個的是桌上那一堆） */
export function itemTotal(r: Round): number {
  switch (r.mode) {
    case "count":
      return r.count;
    case "compare":
      return r.left.count + r.right.count;
    case "give":
      return r.pile;
    case "plus":
      return r.a + r.b;
  }
}
