/**
 * 城市狂飆的長期目標：存錢、換衣服、買自己的車（純函式，方便測試）。
 * 錢會留到下次玩；買過的衣服隨時可以換，買的車會停在警察局門口等你。
 */
import type { CarKind } from "./sim.ts";

export interface Outfit {
  id: string;
  name: string;
  price: number;
  shirt: string;
  cap: string;
}

export interface OwnCar {
  id: string;
  name: string;
  price: number;
  kind: CarKind;
  color: string;
}

/** 第一件是本來就有的 */
export const OUTFITS: readonly Outfit[] = [
  { id: "green", name: "綠上衣", price: 0, shirt: "#00C853", cap: "#E53935" },
  { id: "sea", name: "水手服", price: 150, shirt: "#FFFFFF", cap: "#1565C0" },
  { id: "racer", name: "賽車服", price: 300, shirt: "#E53935", cap: "#212121" },
  { id: "bee", name: "小蜜蜂", price: 500, shirt: "#FDD835", cap: "#4E342E" },
  { id: "space", name: "太空裝", price: 900, shirt: "#CFD8DC", cap: "#FF6D00" },
  { id: "gold", name: "黃金裝", price: 2000, shirt: "#FFC107", cap: "#FFE082" },
];

export const OWN_CARS: readonly OwnCar[] = [
  { id: "pickup", name: "粉紅貨卡", price: 400, kind: "pickup", color: "#EC407A" },
  { id: "bus", name: "紫色公車", price: 800, kind: "bus", color: "#7E57C2" },
  { id: "fire", name: "消防車", price: 1200, kind: "firetruck", color: "#D32F2F" },
  { id: "gold-car", name: "黃金跑車", price: 3000, kind: "sports", color: "#FFC107" },
];

export interface CitySave {
  cash: number;
  owned: string[];
  outfit: string;
  /** 停在警察局門口的是哪一台，null 是還沒買 */
  car: string | null;
}

export const NEW_SAVE: CitySave = { cash: 0, owned: [], outfit: OUTFITS[0].id, car: null };

export type ShopItem = Outfit | OwnCar;
export const SHOP: readonly ShopItem[] = [...OUTFITS, ...OWN_CARS];

export const isOwnCar = (item: ShopItem): item is OwnCar => "kind" in item;

/** 免費的、買過的都算有 */
export function owns(save: CitySave, item: ShopItem): boolean {
  return item.price === 0 || save.owned.includes(item.id);
}

/** 壞資料一律當沒有；穿的、開的要真的買過才算 */
export function parseSave(raw: string | null): CitySave {
  let o: Record<string, unknown>;
  try {
    const v: unknown = JSON.parse(raw ?? "null");
    if (typeof v !== "object" || v === null || Array.isArray(v)) return NEW_SAVE;
    o = v as Record<string, unknown>;
  } catch {
    return NEW_SAVE;
  }
  const cash = typeof o.cash === "number" && Number.isFinite(o.cash) && o.cash > 0 ? Math.floor(o.cash) : 0;
  const owned = Array.isArray(o.owned) ? SHOP.filter((i) => (o.owned as unknown[]).includes(i.id)).map((i) => i.id) : [];
  const save: CitySave = { cash, owned, outfit: OUTFITS[0].id, car: null };
  const outfit = OUTFITS.find((i) => i.id === o.outfit);
  if (outfit && owns(save, outfit)) save.outfit = outfit.id;
  const car = OWN_CARS.find((i) => i.id === o.car);
  if (car && owns(save, car)) save.car = car.id;
  return save;
}

export function outfitOf(save: CitySave): Outfit {
  return OUTFITS.find((i) => i.id === save.outfit) ?? OUTFITS[0];
}

export function ownCarOf(save: CitySave): OwnCar | null {
  return OWN_CARS.find((i) => i.id === save.car) ?? null;
}

/** 點商店的東西：買得起就買下並換上，已經有的直接換上；買不起回傳 null */
export function pickItem(save: CitySave, id: string): CitySave | null {
  const item = SHOP.find((i) => i.id === id);
  if (!item) return null;
  const has = owns(save, item);
  if (!has && save.cash < item.price) return null;
  const next: CitySave = has ? { ...save } : { ...save, cash: save.cash - item.price, owned: [...save.owned, id] };
  if (isOwnCar(item)) next.car = id;
  else next.outfit = id;
  return next;
}

/** 下一個目標：還沒買的裡面最便宜的；全部買完是 null */
export function nextGoal(save: CitySave): ShopItem | null {
  return SHOP.filter((i) => !owns(save, i)).reduce<ShopItem | null>((best, i) => (!best || i.price < best.price ? i : best), null);
}
