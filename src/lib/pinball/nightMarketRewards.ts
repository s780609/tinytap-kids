/**
 * 夜市彈珠台的計分與貼紙（純函式，方便測試）。
 * 每顆彈珠落格都會拿到那一格的小獎品貼紙；連續進同一格、彩虹彈珠、一局把七格都進過，各有一張特別貼紙。
 * 貼紙收集簿存在 localStorage，只記每張貼紙拿過幾次。
 */

import { SLOT_COUNT } from "./nightMarketPhysics.ts";

export interface StickerDef {
  id: string;
  emoji: string;
  name: string;
}

/** 每一格的小獎品（索引 = 格子編號，左右對稱的格子給不同的獎品） */
export const SLOT_STICKERS: readonly StickerDef[] = [
  { id: "balloon", emoji: "🎈", name: "氣球" },
  { id: "lollipop", emoji: "🍭", name: "棒棒糖" },
  { id: "tanghulu", emoji: "🍡", name: "糖葫蘆" },
  { id: "bear", emoji: "🧸", name: "熊熊玩偶" },
  { id: "shaved-ice", emoji: "🍧", name: "剉冰" },
  { id: "corn", emoji: "🌽", name: "烤玉米" },
  { id: "pinwheel", emoji: "🎐", name: "風鈴" },
];

/** 特別貼紙 */
export const SPECIAL_STICKERS = {
  combo: { id: "fireworks", emoji: "🎆", name: "連發煙火" },
  lucky: { id: "rainbow", emoji: "🌈", name: "彩虹彈珠" },
  allSlots: { id: "lantern", emoji: "🏮", name: "七格大燈籠" },
} as const satisfies Record<string, StickerDef>;

export const ALL_STICKERS: readonly StickerDef[] = [
  ...SLOT_STICKERS,
  SPECIAL_STICKERS.combo,
  SPECIAL_STICKERS.lucky,
  SPECIAL_STICKERS.allSlots,
];

export const STICKER_BY_ID: ReadonlyMap<string, StickerDef> = new Map(
  ALL_STICKERS.map((s) => [s.id, s])
);

/** 連續進同一格的倍率最多到這裡 */
export const MAX_STREAK = 3;

/** 一局之內的連發與七格紀錄 */
export interface RoundState {
  lastSlot: number | null;
  /** 連續進同一格幾次（第一次是 1） */
  streak: number;
  slotsHit: boolean[];
}

export function createRound(): RoundState {
  return { lastSlot: null, streak: 0, slotsHit: Array.from({ length: SLOT_COUNT }, () => false) };
}

export interface Landing {
  /** 這顆實際得到的分數 */
  points: number;
  /** 倍率：連發（最多 ×3）再乘彩虹彈珠的 ×2 */
  mult: number;
  streak: number;
  /** 這顆拿到的貼紙 id（第一張一定是那一格的獎品） */
  stickers: string[];
}

/** 一顆彈珠落進 slot 格（基本分 base）；lucky = 彩虹彈珠。會更新 round */
export function scoreLanding(
  round: RoundState,
  slot: number,
  base: number,
  lucky: boolean
): Landing {
  round.streak = round.lastSlot === slot ? round.streak + 1 : 1;
  round.lastSlot = slot;
  const mult = Math.min(MAX_STREAK, round.streak) * (lucky ? 2 : 1);
  const stickers = [SLOT_STICKERS[slot].id];
  if (round.streak >= 2) stickers.push(SPECIAL_STICKERS.combo.id);
  if (lucky) stickers.push(SPECIAL_STICKERS.lucky.id);
  const firstAll = !round.slotsHit.every(Boolean);
  round.slotsHit[slot] = true;
  if (firstAll && round.slotsHit.every(Boolean)) stickers.push(SPECIAL_STICKERS.allSlots.id);
  return { points: base * mult, mult, streak: round.streak, stickers };
}

// ---------- 貼紙收集簿 ----------

export const STICKER_BOOK_KEY = "tinytap-night-market-stickers";

/** 貼紙 id → 拿過幾次 */
export type StickerBook = Record<string, number>;

export function parseStickerBook(raw: string | null): StickerBook {
  if (!raw) return {};
  let data: unknown;
  try {
    data = JSON.parse(raw);
  } catch {
    return {};
  }
  if (!data || typeof data !== "object" || Array.isArray(data)) return {};
  const book: StickerBook = {};
  for (const [id, n] of Object.entries(data as Record<string, unknown>)) {
    if (!STICKER_BY_ID.has(id) || typeof n !== "number" || !Number.isFinite(n)) continue;
    const count = Math.floor(n);
    if (count > 0) book[id] = count;
  }
  return book;
}

/** 把拿到的貼紙貼進收集簿（不改原本的物件）；fresh 是這次第一次拿到的 */
export function addStickers(
  book: StickerBook,
  ids: readonly string[]
): { book: StickerBook; fresh: string[] } {
  const next: StickerBook = { ...book };
  const fresh: string[] = [];
  for (const id of ids) {
    if (!STICKER_BY_ID.has(id)) continue;
    if (!next[id]) fresh.push(id);
    next[id] = (next[id] ?? 0) + 1;
  }
  return { book: next, fresh };
}

/** 收集簿裡有幾種貼紙 */
export function stickerKinds(book: StickerBook): number {
  return ALL_STICKERS.filter((s) => (book[s.id] ?? 0) > 0).length;
}
