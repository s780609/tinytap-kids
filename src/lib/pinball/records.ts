/**
 * 彈珠台存在 localStorage 的紀錄（純函式，方便測試）。
 * 讀進來的字串可能是舊版、壞掉或被手動改過的，一律容錯，壞掉就當作沒有紀錄。
 */

/** 太空彈珠台的最高分：存成純數字字串 */
export const SPACE_BEST_KEY = "tinytap-pinball-best";

export function parseBestScore(raw: string | null): number {
  if (raw === null) return 0;
  const n = Math.floor(Number(raw));
  return Number.isFinite(n) && n > 0 ? n : 0;
}

/** 這局的分數比紀錄高才算新紀錄（0 分不算） */
export function isNewBest(score: number, best: number): boolean {
  return score > 0 && score > best;
}
