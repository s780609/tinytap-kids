/**
 * 記憶翻牌：從這一關的圖裡挑幾種、每種兩張、洗牌。
 */
export function buildDeck(ids: readonly string[], pairs: number, rand: () => number = Math.random): string[] {
  const pool = shuffle([...new Set(ids)], rand).slice(0, Math.min(pairs, ids.length));
  return shuffle([...pool, ...pool], rand);
}

export function shuffle<T>(arr: T[], rand: () => number = Math.random): T[] {
  const out = [...arr];
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(rand() * (i + 1));
    [out[i], out[j]] = [out[j], out[i]];
  }
  return out;
}


export type MemoryDifficulty = "easy" | "normal" | "hard";

export interface DifficultyInfo {
  id: MemoryDifficulty;
  label: string;
  /** 每局幾對（每一關都一樣） */
  pairs: number;
  /** 開始時全部翻開讓小朋友先看多久（ms） */
  lookMs: number;
  /** 翻錯時兩張牌亮多久才蓋回去（ms） */
  peekMs: number;
}

export const MEMORY_DIFFICULTIES: DifficultyInfo[] = [
  { id: "easy", label: "簡單", pairs: 8, lookMs: 6000, peekMs: 1000 },
  { id: "normal", label: "普通", pairs: 10, lookMs: 4500, peekMs: 900 },
  { id: "hard", label: "困難", pairs: 12, lookMs: 3000, peekMs: 700 },
];

/** 每局幾對：照難度（8 / 10 / 12），這一關的圖不夠時就全部用上 */
export function pairsFor(itemCount: number, d: DifficultyInfo): number {
  return Math.min(d.pairs, itemCount);
}

/** 牌的高是寬的幾倍：可以是直的撲克牌，也可以稍微扁一點，空間才用得滿 */
const MIN_ASPECT = 0.9;
const MAX_ASPECT = 1.4;
/** 每列都一樣多的排法，牌小不到這個比例就優先選它（最整齊） */
const FULL_ROWS_MIN_RATIO = 0.862;
/** 都排滿的排法差不到這個比例時，選比較接近正方形的（4×4 比 2×8 好看） */
const SQUARE_PREFER_RATIO = 0.94;

export interface CardGrid {
  /** 每一列幾張（上下對稱，相差最多一張，短的那列置中） */
  rowSizes: number[];
  cols: number;
  rows: number;
  /** 牌的寬高（px） */
  w: number;
  h: number;
}

/** count 張分成 rows 列：盡量上下對稱，例如 16 張 6 列是 3、3、2、2、3、3 */
export function splitRows(count: number, rows: number): number[] {
  const out = Array.from({ length: rows }, () => Math.floor(count / rows));
  let extra = count % rows;
  if (extra % 2 === 1) {
    // 奇數張多出來的：列數是奇數就放正中間，不然只好放第一列
    out[rows % 2 === 1 ? (rows - 1) / 2 : 0]++;
    extra--;
  }
  const even = Math.floor(count / rows);
  for (let i = 0; extra > 0 && i < rows; i++) {
    const j = rows - 1 - i;
    if (i >= j || out[i] > even || out[j] > even) continue;
    out[i]++;
    out[j]++;
    extra -= 2;
  }
  // 上下成對放不完（很少見）：剩下的從前面補
  for (let i = 0; extra > 0 && i < rows; i++) {
    if (out[i] > even) continue;
    out[i]++;
    extra--;
  }
  return out;
}

/**
 * 牌要排幾列才能在 w×h 的空間裡最大，間距 gap。
 * 優先選每列一樣多的排法；差太多時改用上下對稱、每列差一張的排法
 * （例如手機直拿 16 張排成 3-3-2-2-3-3，牌比 4×4 大三成）。
 */
export function bestGrid(count: number, w: number, h: number, gap: number): CardGrid {
  type Cand = CardGrid & { score: number };
  const cands: Cand[] = [];
  for (let rows = 1; rows <= count; rows++) {
    const rowSizes = splitRows(count, rows);
    const cols = Math.max(...rowSizes);
    const maxW = (w - gap * (cols - 1)) / cols;
    const maxH = (h - gap * (rows - 1)) / rows;
    const cw = Math.max(0, Math.floor(Math.min(maxW, maxH / MIN_ASPECT)));
    const ch = Math.max(0, Math.floor(Math.min(maxH, cw * MAX_ASPECT)));
    cands.push({ rowSizes, cols, rows, w: cw, h: ch, score: Math.min(cw, ch) });
  }
  const top = (list: Cand[]) => list.reduce((a, b) => (b.score > a.score || (b.score === a.score && b.w * b.h > a.w * a.h) ? b : a));
  const best = top(cands);
  const fulls = cands.filter((c) => c.cols * c.rows === count);
  const maxFull = top(fulls).score;
  const full = fulls
    .filter((c) => c.score >= maxFull * SQUARE_PREFER_RATIO)
    .sort((a, b) => Math.abs(a.cols - a.rows) - Math.abs(b.cols - b.rows) || b.score - a.score)[0];
  const pick = full.score >= best.score * FULL_ROWS_MIN_RATIO ? full : best;
  return { rowSizes: pick.rowSizes, cols: pick.cols, rows: pick.rows, w: pick.w, h: pick.h };
}
