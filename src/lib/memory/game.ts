/**
 * 記憶翻牌的一局：發牌、翻牌、配對、輪流、連續配對與星星（純函式，方便測試）。
 */
import { buildDeck } from "./deck.ts";

/** 玩法：找一樣的圖，或是找出圖和它的影子 */
export type MemoryMode = "same" | "shadow";

export const MEMORY_MODES: { id: MemoryMode; label: string }[] = [
  { id: "same", label: "找一樣" },
  { id: "shadow", label: "找影子" },
];

export interface MemoryCard {
  id: number;
  itemId: string;
  /** 影子玩法：一對裡面有一張是影子 */
  shadow: boolean;
}

/** 發牌：挑 pairs 種圖、每種兩張、洗牌；影子玩法時每一對的第二張是影子 */
export function dealCards(
  ids: readonly string[],
  pairs: number,
  mode: MemoryMode = "same",
  rand: () => number = Math.random
): MemoryCard[] {
  const seen = new Set<string>();
  return buildDeck(ids, pairs, rand).map((itemId, id) => {
    const second = seen.has(itemId);
    seen.add(itemId);
    return { id, itemId, shadow: mode === "shadow" && second };
  });
}

export interface MemoryGame {
  cards: MemoryCard[];
  /** 已經翻開、還沒判定的牌（最多兩張） */
  faceUp: number[];
  /** 每張牌是誰配到的：-1 還沒配到，0 / 1 是玩家 */
  owner: number[];
  players: 1 | 2;
  /** 現在輪到誰（一個人玩時永遠是 0） */
  turn: number;
  scores: number[];
  /** 翻了幾次（翻開兩張算一次） */
  tries: number;
  /** 翻錯幾次 */
  misses: number;
  /** 目前連續配對成功幾次、這一局最多連續幾次 */
  streak: number;
  bestStreak: number;
  /** 從上次配對成功（或上次提示）到現在，連續翻錯幾次 */
  missRun: number;
  /** 每張牌自己翻開過沒有（開頭的「先看一眼」不算） */
  seen: boolean[];
}

export function newGame(cards: MemoryCard[], players: 1 | 2 = 1): MemoryGame {
  return {
    cards,
    faceUp: [],
    owner: cards.map(() => -1),
    players,
    turn: 0,
    scores: players === 2 ? [0, 0] : [0],
    tries: 0,
    misses: 0,
    streak: 0,
    bestStreak: 0,
    missRun: 0,
    seen: cards.map(() => false),
  };
}

export const totalPairs = (g: MemoryGame) => g.cards.length / 2;
export const matchedPairs = (g: MemoryGame) => g.scores.reduce((s, v) => s + v, 0);
export const isComplete = (g: MemoryGame) => g.cards.length > 0 && matchedPairs(g) >= totalPairs(g);

/** 翻開了兩張、等著判定 */
export const isPending = (g: MemoryGame) => g.faceUp.length === 2;

/** 等著判定的兩張是不是一對 */
export function pendingIsMatch(g: MemoryGame): boolean {
  if (!isPending(g)) return false;
  const [a, b] = g.faceUp;
  return g.cards[a].itemId === g.cards[b].itemId;
}

/** 這張牌現在能不能翻（已經配到、已經翻開、或正在等判定都不行） */
export function canFlip(g: MemoryGame, id: number): boolean {
  return id >= 0 && id < g.cards.length && !isPending(g) && g.owner[id] < 0 && !g.faceUp.includes(id);
}

/** 翻開一張牌；不能翻就原樣傳回 */
export function flipCard(g: MemoryGame, id: number): MemoryGame {
  if (!canFlip(g, id)) return g;
  return { ...g, faceUp: [...g.faceUp, id], seen: g.seen.map((s, i) => s || i === id) };
}

/**
 * 判定翻開的兩張：一對就記給現在的玩家、可以再翻一次；
 * 不是一對就蓋回去，兩個人玩時換人。還沒翻滿兩張就原樣傳回。
 */
export function resolvePair(g: MemoryGame): MemoryGame {
  if (!isPending(g)) return g;
  const [a, b] = g.faceUp;
  const tries = g.tries + 1;
  if (g.cards[a].itemId === g.cards[b].itemId) {
    const streak = g.streak + 1;
    return {
      ...g,
      faceUp: [],
      owner: g.owner.map((o, i) => (i === a || i === b ? g.turn : o)),
      scores: g.scores.map((s, i) => (i === g.turn ? s + 1 : s)),
      tries,
      streak,
      bestStreak: Math.max(g.bestStreak, streak),
      missRun: 0,
    };
  }
  return {
    ...g,
    faceUp: [],
    turn: g.players === 2 ? 1 - g.turn : 0,
    tries,
    misses: g.misses + 1,
    streak: 0,
    missRun: g.missRun + 1,
  };
}

/**
 * 連續翻錯幾次之後，停下來想的時候才悄悄提示一對。
 * 要先翻錯這麼多次才會有，所以等提示換不到比較少的翻牌次數，紀錄還是公平的。
 */
export const HINT_AFTER_MISSES = 4;

/** 該提示了嗎：兩個人比賽時不提示，不然不公平 */
export function needsHint(g: MemoryGame): boolean {
  return g.players === 1 && !isPending(g) && !isComplete(g) && g.missRun >= HINT_AFTER_MISSES;
}

/**
 * 提示哪幾張牌：已經翻開一張就提示它的另一張；
 * 不然挑一對，優先挑兩張都翻過的（幫他想起來），其次是翻過一張的。
 */
export function hintCards(g: MemoryGame): number[] {
  const mate = (id: number) => g.cards.findIndex((c) => c.id !== id && c.itemId === g.cards[id].itemId);
  if (g.faceUp.length === 1) return [mate(g.faceUp[0])];
  let best: number[] = [];
  let bestSeen = -1;
  for (const c of g.cards) {
    const m = mate(c.id);
    if (g.owner[c.id] >= 0 || m < c.id) continue;
    const seen = Number(g.seen[c.id]) + Number(g.seen[m]);
    if (seen > bestSeen) {
      bestSeen = seen;
      best = [c.id, m];
    }
  }
  return best;
}

/** 提示過了：要再連續翻錯好幾次才有下一次提示 */
export function clearMissRun(g: MemoryGame): MemoryGame {
  return { ...g, missRun: 0 };
}

/**
 * 過關拿幾顆星（1～3）：只看翻錯幾次，沒有失敗。
 * 翻錯不超過對數拿三顆、不超過兩倍拿兩顆，其餘一顆。
 */
export function starsFor(pairs: number, misses: number): number {
  if (misses <= pairs) return 3;
  if (misses <= pairs * 2) return 2;
  return 1;
}

/** 兩個人玩的贏家：0 / 1，平手是 -1 */
export function winnerOf(scores: readonly number[]): number {
  if (scores.length < 2 || scores[0] === scores[1]) return -1;
  return scores[0] > scores[1] ? 0 : 1;
}

// ---------- 紀錄（存在 localStorage） ----------

export interface MemoryRecord {
  /** 最多拿過幾顆星 */
  stars: number;
  /** 最少翻幾次過關 */
  tries: number;
}

export type MemoryProgress = Record<string, MemoryRecord>;

/** 紀錄的索引：關卡、難度、玩法各自分開（找一樣的不加後綴） */
export function progressKey(levelId: string, difficulty: string, mode: MemoryMode = "same"): string {
  return mode === "same" ? `${levelId}:${difficulty}` : `${levelId}:${difficulty}:${mode}`;
}

/** 讀紀錄：壞掉或格式不對的項目直接丟掉 */
export function parseProgress(raw: string | null | undefined): MemoryProgress {
  if (!raw) return {};
  let data: unknown;
  try {
    data = JSON.parse(raw);
  } catch {
    return {};
  }
  if (!data || typeof data !== "object" || Array.isArray(data)) return {};
  const out: MemoryProgress = {};
  for (const [key, v] of Object.entries(data as Record<string, unknown>)) {
    if (!v || typeof v !== "object") continue;
    const { stars, tries } = v as Record<string, unknown>;
    if (typeof stars !== "number" || typeof tries !== "number") continue;
    if (!Number.isFinite(stars) || !Number.isFinite(tries) || tries < 1) continue;
    out[key] = { stars: Math.min(3, Math.max(1, Math.round(stars))), tries: Math.round(tries) };
  }
  return out;
}

/** 記下一次過關：星星留最多的、翻牌次數留最少的 */
export function recordResult(progress: MemoryProgress, key: string, stars: number, tries: number): MemoryProgress {
  const old = progress[key];
  if (old && old.stars >= stars && old.tries <= tries) return progress;
  return {
    ...progress,
    [key]: { stars: Math.max(stars, old?.stars ?? 0), tries: Math.min(tries, old?.tries ?? Infinity) },
  };
}
