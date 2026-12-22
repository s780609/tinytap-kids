/** 姊妹區共用的動物朋友（圖在 components/sisters/PalArt.tsx） */
export const PALS = [
  { id: "rabbit", name: "兔兔" },
  { id: "bear", name: "小熊" },
  { id: "cat", name: "貓咪" },
  { id: "dog", name: "狗狗" },
  { id: "panda", name: "熊貓" },
  { id: "monkey", name: "小猴子" },
  { id: "pig", name: "小豬" },
  { id: "fox", name: "小狐狸" },
] as const;

export type PalId = (typeof PALS)[number]["id"];

export interface Pt {
  x: number;
  y: number;
}

/** 角色圖的大小與身上的位置（PalArt 的座標） */
export const PAL_W = 200;
export const PAL_H = 240;
export const MOUTH: Pt = { x: 100, y: 98 };
export const FOREHEAD: Pt = { x: 100, y: 38 };
export const CHEST: Pt = { x: 100, y: 156 };
export const TUMMY: Pt = { x: 100, y: 182 };

export function palName(id: PalId): string {
  return PALS.find((p) => p.id === id)?.name ?? "";
}

/** 從清單裡挑一個；r 是 0～1 的亂數 */
export function pick<T>(list: readonly T[], r: number): T {
  return list[Math.min(list.length - 1, Math.floor(r * list.length))];
}
