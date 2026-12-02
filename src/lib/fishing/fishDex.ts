/**
 * 魚類圖鑑：記錄每種魚（不含垃圾）總共釣過幾次、釣過最大的一隻有多長，
 * 存在 localStorage，下次進來進度還在。
 */

import { CATCH_TYPES, getCatchType, type CatchKind, type CatchType } from "./fishingLogic.ts";
import { hasSize, isBig } from "./fishSize.ts";

export interface FishDex {
  caught: Partial<Record<CatchKind, number>>;
  /** 全部收集完的慶祝放過了沒（只放一次） */
  celebrated: boolean;
  /** 每一種釣過最大的體長（公分）；舊的紀錄沒有這一欄，讀進來時補成空的 */
  best: Partial<Record<CatchKind, number>>;
}

const STORAGE_KEY = "tinytap-fishing-dex";

/** 圖鑑收錄的種類：魚和稀有獵物，垃圾不算 */
export const DEX_TYPES: CatchType[] = CATCH_TYPES.filter((c) => !c.isJunk);

/** 有體長、可以拿「大魚獎章」的種類（寶箱沒有體長） */
export const SIZED_TYPES: CatchType[] = DEX_TYPES.filter((c) => hasSize(c.kind));

export function emptyDex(): FishDex {
  return { caught: {}, celebrated: false, best: {} };
}

/** 這一種有沒有釣過大魚（拿到大魚獎章） */
export function hasBigMedal(dex: FishDex, kind: CatchKind): boolean {
  const cm = dex.best[kind];
  return cm !== undefined && isBig(kind, cm);
}

/** 拿到幾個大魚獎章 */
export function bigMedalCount(dex: FishDex): number {
  return SIZED_TYPES.filter((c) => hasBigMedal(dex, c.kind)).length;
}

export function dexCount(dex: FishDex): number {
  return DEX_TYPES.filter((c) => (dex.caught[c.kind] ?? 0) > 0).length;
}

export function isDexComplete(dex: FishDex): boolean {
  return dexCount(dex) === DEX_TYPES.length;
}

export interface DexUpdate {
  dex: FishDex;
  /** 第一次釣到這種 */
  isNew: boolean;
  /** 這一隻剛好讓圖鑑收集完成（而且還沒慶祝過） */
  justCompleted: boolean;
  /** 比這一種以前釣過最大的還大（第一次量到不算破紀錄） */
  isRecord: boolean;
  /** 這一隻讓這一種第一次拿到大魚獎章 */
  newMedal: boolean;
}

/** 記一筆釣到的（cm 是體長，有給才會更新最大紀錄）；垃圾不收錄，原樣回傳 */
export function recordCatch(dex: FishDex, kind: CatchKind, cm?: number): DexUpdate {
  if (getCatchType(kind).isJunk) {
    return { dex, isNew: false, justCompleted: false, isRecord: false, newMedal: false };
  }
  const prev = dex.caught[kind] ?? 0;
  const next: FishDex = { ...dex, caught: { ...dex.caught, [kind]: prev + 1 } };
  const prevBest = dex.best[kind];
  let isRecord = false;
  let newMedal = false;
  if (cm !== undefined && hasSize(kind) && (prevBest === undefined || cm > prevBest)) {
    next.best = { ...dex.best, [kind]: cm };
    isRecord = prevBest !== undefined;
    newMedal = !hasBigMedal(dex, kind) && isBig(kind, cm);
  }
  const justCompleted = !dex.celebrated && isDexComplete(next);
  if (justCompleted) next.celebrated = true;
  return { dex: next, isNew: prev === 0, justCompleted, isRecord, newMedal };
}

/** 把讀進來的資料整理成合法的圖鑑（舊格式沒有 best；壞掉的欄位丟掉） */
export function normalizeDex(parsed: unknown): FishDex {
  const p = (parsed && typeof parsed === "object" ? parsed : {}) as Partial<FishDex>;
  const numbers = (obj: unknown): Partial<Record<CatchKind, number>> => {
    const out: Partial<Record<CatchKind, number>> = {};
    if (!obj || typeof obj !== "object") return out;
    for (const c of CATCH_TYPES) {
      const v = (obj as Record<string, unknown>)[c.kind];
      if (typeof v === "number" && Number.isFinite(v) && v > 0) out[c.kind] = v;
    }
    return out;
  };
  return { caught: numbers(p.caught), celebrated: p.celebrated === true, best: numbers(p.best) };
}

export function loadDex(): FishDex {
  if (typeof window === "undefined") return emptyDex();
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return emptyDex();
    return normalizeDex(JSON.parse(raw));
  } catch {
    return emptyDex();
  }
}

export function saveDex(dex: FishDex): void {
  if (typeof window === "undefined") return;
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(dex));
  } catch {
    // localStorage 可能滿了或不能用
  }
}
