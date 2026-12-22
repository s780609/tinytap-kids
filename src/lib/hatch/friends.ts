/**
 * 敲敲蛋的「朋友」圖鑑：孵過哪些動物（純函式；存在 localStorage 的是名字，清單順序改了也對得上）。
 */

import { HATCHLINGS } from "./hatch.ts";

export const FRIENDS_KEY = "tinytap-hatch-friends";

const idOf = (i: number) => `${HATCHLINGS[i].kind}-${HATCHLINGS[i].name}`;

/** 讀出孵過的動物（HATCHLINGS 的編號）；壞掉的資料、不認得的名字略過 */
export function parseFriends(raw: string | null): number[] {
  if (!raw) return [];
  let names: unknown;
  try {
    names = JSON.parse(raw);
  } catch {
    return [];
  }
  if (!Array.isArray(names)) return [];
  const set = new Set(names);
  return HATCHLINGS.map((_, i) => i).filter((i) => set.has(idOf(i)));
}

export function formatFriends(friends: number[]): string {
  return JSON.stringify(friends.map(idOf));
}

/** 認識一個朋友；本來就認識的話原樣回傳 */
export function addFriend(friends: number[], hatchling: number): number[] {
  return friends.includes(hatchling) ? friends : [...friends, hatchling];
}
