/** 我的沙瓶架子：蓋上蓋子的沙瓶存在 localStorage，最多 24 瓶，新的在前面。 */
import { BOTTLES } from "./bottle.ts";

const KEY = "tinytap-sand-bottles";
const DRAFT_KEY = "tinytap-sand-bottle-draft";
export const SHELF_LIMIT = 24;

export interface SavedBottle {
  id: number;
  shape: string;
  sand: string;
}

export function parseShelf(raw: string | null): SavedBottle[] {
  try {
    const data: unknown = JSON.parse(raw ?? "[]");
    if (!Array.isArray(data)) return [];
    return data
      .filter(
        (o): o is SavedBottle =>
          typeof o === "object" &&
          o !== null &&
          Number.isFinite(o.id) &&
          typeof o.sand === "string" &&
          /^[0-9a-f.]+$/.test(o.sand) &&
          BOTTLES.some((b) => b.id === o.shape)
      )
      .slice(0, SHELF_LIMIT);
  } catch {
    return [];
  }
}

/** 放上架子；滿了就讓最早的那一瓶離開 */
export const addToShelf = (shelf: readonly SavedBottle[], shape: string, sand: string): SavedBottle[] =>
  [{ id: Math.max(0, ...shelf.map((b) => b.id)) + 1, shape, sand }, ...shelf].slice(0, SHELF_LIMIT);

export function loadShelf(): SavedBottle[] {
  try {
    return parseShelf(localStorage.getItem(KEY));
  } catch {
    return [];
  }
}

/** 存不進去（無痕模式、空間滿了）回傳 false */
export function saveShelf(shelf: readonly SavedBottle[]): boolean {
  try {
    localStorage.setItem(KEY, JSON.stringify(shelf));
    return true;
  } catch {
    return false;
  }
}

/** 做到一半的那一瓶（只記一瓶） */
export function loadDraft(): SavedBottle | null {
  try {
    return parseShelf(`[${localStorage.getItem(DRAFT_KEY) ?? ""}]`)[0] ?? null;
  } catch {
    return null;
  }
}

export function saveDraft(draft: SavedBottle | null): void {
  try {
    if (draft) localStorage.setItem(DRAFT_KEY, JSON.stringify(draft));
    else localStorage.removeItem(DRAFT_KEY);
  } catch {
    // 存不了就算了，這次還是可以繼續做
  }
}
