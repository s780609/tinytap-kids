/**
 * 車庫：六台車，外型和顏色不同、開起來一樣（給小小孩選喜歡的就好）。
 * 用存錢筒累積的金幣解鎖，金幣不會花掉。
 */

export type CarId = "red" | "truck" | "bus" | "jeep" | "sweet" | "rocket";
export type CarStyle = "sport" | "truck" | "bus" | "jeep" | "sweet" | "rocket";

export interface CarDef {
  id: CarId;
  name: string;
  style: CarStyle;
  /** 存錢筒累積到這麼多金幣就解鎖 */
  unlockAt: number;
  body: string;
  /** 車頂、深色部分 */
  dark: string;
  /** 裝飾色（條紋、貨斗、火焰…） */
  accent: string;
}

export const CARS: readonly CarDef[] = [
  { id: "red", name: "小紅跑車", style: "sport", unlockAt: 0, body: "#EF5350", dark: "#C62828", accent: "#FFFFFF" },
  { id: "truck", name: "藍色小卡車", style: "truck", unlockAt: 30, body: "#42A5F5", dark: "#1565C0", accent: "#FFB74D" },
  { id: "bus", name: "黃色小巴士", style: "bus", unlockAt: 70, body: "#FFCA28", dark: "#F57F17", accent: "#5D4037" },
  { id: "jeep", name: "綠色越野車", style: "jeep", unlockAt: 120, body: "#66BB6A", dark: "#2E7D32", accent: "#FFF59D" },
  { id: "sweet", name: "粉紅點點車", style: "sweet", unlockAt: 180, body: "#F48FB1", dark: "#D81B60", accent: "#FFFFFF" },
  { id: "rocket", name: "銀色火箭車", style: "rocket", unlockAt: 260, body: "#CFD8DC", dark: "#607D8B", accent: "#FF7043" },
];

export function getCar(id: CarId): CarDef {
  return CARS.find((c) => c.id === id) ?? CARS[0];
}

export function isCarUnlocked(car: CarDef, bank: number): boolean {
  return bank >= car.unlockAt;
}

/** 下一台還沒解鎖的車，全部都有了就是 null */
export function nextLockedCar(bank: number): CarDef | null {
  return CARS.find((c) => c.unlockAt > bank) ?? null;
}

/** 存錢筒從 before 變成 after，這次新解鎖了哪些車 */
export function newlyUnlockedCars(before: number, after: number): CarDef[] {
  return CARS.filter((c) => c.unlockAt > before && c.unlockAt <= after);
}
