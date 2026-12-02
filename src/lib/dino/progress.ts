/**
 * 拼圖紀錄：每張圖拼完過最多幾片、有沒有用轉轉模式拼完（存在 localStorage，純函式方便測試）。
 * 恐龍、魚類拼圖共用，索引前面加主題代號，例如 "dino:trex"、"fish:shark"。
 */

export interface PuzzleRecord {
  /** 拼完過最多幾片 */
  pieces: number;
  /** 有沒有用轉轉模式拼完過 */
  spin: boolean;
}

export type PuzzleProgress = Record<string, PuzzleRecord>;

export const puzzleKey = (themeId: string, itemId: string) => `${themeId}:${itemId}`;

/** 讀紀錄：壞掉或格式不對的項目直接丟掉 */
export function parsePuzzleProgress(raw: string | null | undefined): PuzzleProgress {
  if (!raw) return {};
  let data: unknown;
  try {
    data = JSON.parse(raw);
  } catch {
    return {};
  }
  if (!data || typeof data !== "object" || Array.isArray(data)) return {};
  const out: PuzzleProgress = {};
  for (const [key, v] of Object.entries(data as Record<string, unknown>)) {
    if (!v || typeof v !== "object") continue;
    const { pieces, spin } = v as Record<string, unknown>;
    if (typeof pieces !== "number" || !Number.isFinite(pieces) || pieces < 1) continue;
    out[key] = { pieces: Math.round(pieces), spin: spin === true };
  }
  return out;
}

/** 記下一次拼完：片數留最多的，轉轉模式拼完過就一直算 */
export function recordPuzzle(progress: PuzzleProgress, key: string, pieces: number, spin: boolean): PuzzleProgress {
  const old = progress[key];
  if (old && old.pieces >= pieces && (old.spin || !spin)) return progress;
  return {
    ...progress,
    [key]: { pieces: Math.max(pieces, old?.pieces ?? 0), spin: spin || !!old?.spin },
  };
}

/** 讀存起來的難度：不是合法的索引就用預設 */
export function parseLevel(raw: string | null | undefined, count: number, fallback: number): number {
  if (raw == null || !/^\d+$/.test(raw)) return fallback;
  const v = Number(raw);
  return v < count ? v : fallback;
}
