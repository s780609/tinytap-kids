/**
 * 賽車的進度：存錢筒（累積金幣）、每條賽道最多拿過幾顆星與最多金幣、選的車和賽道。
 * 存在 localStorage，下次進來還在。
 */
import { CARS, getCar, isCarUnlocked, newlyUnlockedCars } from "./cars.ts";
import type { CarDef, CarId } from "./cars.ts";
import type { Outcome, TrackDef, TrackId } from "./constants.ts";
import { TRACKS, starsFor } from "./tracks.ts";

export interface RacingSave {
  /** 存錢筒：歷來收集的金幣總數（只會變多） */
  bank: number;
  /** 每條賽道最多拿過幾顆星（到過終點至少 1 顆） */
  stars: Partial<Record<TrackId, number>>;
  /** 每條賽道一趟最多收集幾個金幣 */
  best: Partial<Record<TrackId, number>>;
  car: CarId;
  track: TrackId;
}

export const STORAGE_KEY = "tinytap-racing-save";

export function emptySave(): RacingSave {
  return { bank: 0, stars: {}, best: {}, car: "red", track: "meadow" };
}

/** 第一條一開始就能玩；後面的要先到過前一條的終點 */
export function isTrackUnlocked(save: RacingSave, index: number): boolean {
  if (index <= 0) return true;
  const prev = TRACKS[index - 1];
  return prev !== undefined && index < TRACKS.length && (save.stars[prev.id] ?? 0) >= 1;
}

export function totalStars(save: RacingSave): number {
  return TRACKS.reduce((sum, t) => sum + (save.stars[t.id] ?? 0), 0);
}

const cleanCount = (v: unknown, max: number): number =>
  typeof v === "number" && Number.isFinite(v) ? Math.min(max, Math.max(0, Math.floor(v))) : 0;

/** 把讀回來的資料整理成合法的進度；壞掉或缺欄位就用預設值補 */
export function parseSave(raw: string | null): RacingSave {
  const save = emptySave();
  if (!raw) return save;
  let data: unknown;
  try {
    data = JSON.parse(raw);
  } catch {
    return save;
  }
  if (typeof data !== "object" || data === null) return save;
  const d = data as Record<string, unknown>;
  save.bank = cleanCount(d.bank, 999999);
  const stars = (typeof d.stars === "object" && d.stars !== null ? d.stars : {}) as Record<string, unknown>;
  const best = (typeof d.best === "object" && d.best !== null ? d.best : {}) as Record<string, unknown>;
  for (const t of TRACKS) {
    const st = cleanCount(stars[t.id], 3);
    if (st > 0) save.stars[t.id] = st;
    const b = cleanCount(best[t.id], 9999);
    if (b > 0) save.best[t.id] = b;
  }
  const car = CARS.find((c) => c.id === d.car);
  if (car && isCarUnlocked(car, save.bank)) save.car = car.id;
  const ti = TRACKS.findIndex((t) => t.id === d.track);
  if (ti >= 0 && isTrackUnlocked(save, ti)) save.track = TRACKS[ti].id;
  return save;
}

export interface RaceResult {
  save: RacingSave;
  stars: number;
  /** 這次的星星比以前多 */
  newStars: boolean;
  /** 這次的金幣比以前多 */
  newBest: boolean;
  /** 這一趟剛解鎖的下一條賽道 */
  unlockedTrack: TrackDef | null;
  /** 這一趟剛解鎖的車 */
  unlockedCars: CarDef[];
}

/** 一趟結束：金幣進存錢筒（中途休息也照算），更新星星與最佳紀錄 */
export function applyResult(save: RacingSave, track: TrackDef, coins: number, outcome: Outcome): RaceResult {
  const stars = starsFor(track, coins, outcome);
  const prevStars = save.stars[track.id] ?? 0;
  const prevBest = save.best[track.id] ?? 0;
  const index = TRACKS.findIndex((t) => t.id === track.id);
  const nextTrack = TRACKS[index + 1] ?? null;
  const bank = save.bank + Math.max(0, coins);
  const next: RacingSave = {
    ...save,
    bank,
    stars: stars > prevStars ? { ...save.stars, [track.id]: stars } : save.stars,
    best: coins > prevBest ? { ...save.best, [track.id]: coins } : save.best,
  };
  return {
    save: next,
    stars,
    newStars: stars > prevStars,
    newBest: coins > prevBest && prevBest > 0,
    unlockedTrack: prevStars === 0 && stars > 0 ? nextTrack : null,
    unlockedCars: newlyUnlockedCars(save.bank, bank),
  };
}

/** 選車：還沒解鎖的選不了，原樣回傳 */
export function selectCar(save: RacingSave, id: CarId): RacingSave {
  return isCarUnlocked(getCar(id), save.bank) && save.car !== id ? { ...save, car: id } : save;
}

/** 選賽道：還沒解鎖的選不了，原樣回傳 */
export function selectTrack(save: RacingSave, id: TrackId): RacingSave {
  const index = TRACKS.findIndex((t) => t.id === id);
  return index >= 0 && isTrackUnlocked(save, index) && save.track !== id ? { ...save, track: id } : save;
}

export function loadSave(): RacingSave {
  if (typeof window === "undefined") return emptySave();
  try {
    return parseSave(localStorage.getItem(STORAGE_KEY));
  } catch {
    return emptySave();
  }
}

export function storeSave(save: RacingSave): void {
  if (typeof window === "undefined") return;
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(save));
  } catch {
    // localStorage 可能滿了或不能用
  }
}
