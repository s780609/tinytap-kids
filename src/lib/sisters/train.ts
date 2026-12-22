/**
 * 開火車的規則：選地方 → 接三節車廂 → 開車（兩站接動物、鴨子過鐵軌、山洞）→ 到站。
 * 距離的單位是「一個畫面寬」，所以手機直拿橫拿、大螢幕開起來一樣久。
 */
import { PALS, pick, type PalId } from "./pals.ts";

export const PLACES = [
  { id: "sea", name: "海邊", cheer: "到海邊了！去玩水吧！" },
  { id: "farm", name: "農場", cheer: "到農場了！去看乳牛吧！" },
  { id: "snow", name: "雪山", cheer: "到雪山了！去堆雪人吧！" },
] as const;
export type PlaceId = (typeof PLACES)[number]["id"];
export const placeOf = (id: PlaceId) => PLACES.find((p) => p.id === id) ?? PLACES[0];

export const CARS = {
  coach: "紅色車廂",
  candy: "糖果車廂",
  fruit: "水果車廂",
  bath: "浴缸車廂",
  bed: "小床車廂",
  gift: "禮物車廂",
} as const;
export type CarId = keyof typeof CARS;
export const CAR_IDS = Object.keys(CARS) as CarId[];
export const TRAIN = 3;

export interface Trip {
  place: PlaceId;
  driver: PalId;
  cars: CarId[];
  /** 每節車廂坐誰 */
  riders: (PalId | null)[];
  /** 兩個小站各有誰在等 */
  waiting: PalId[][];
}

type Rand = () => number;

export function newTrip(place: PlaceId, prev: Trip | null, rand: Rand): Trip {
  const left = PALS.map((p) => p.id);
  // 上次的駕駛換人當
  const take = (not?: PalId) => {
    const id = pick(
      left.filter((x) => x !== not),
      rand()
    );
    left.splice(left.indexOf(id), 1);
    return id;
  };
  const driver = take(prev?.driver);
  return { place, driver, cars: [], riders: Array<PalId | null>(TRAIN).fill(null), waiting: [[take(), take()], [take()]] };
}

export const hook = (t: Trip, car: CarId): Trip => (t.cars.length >= TRAIN || t.cars.includes(car) ? t : { ...t, cars: [...t.cars, car] });
export const hooked = (t: Trip) => t.cars.length === TRAIN;

/** 坐到離想坐的那節最近的空車廂；坐滿了或不在月台上就不變 */
export function board(t: Trip, stop: number, pal: PalId, want = 0): Trip {
  const seat = seatNear(t, want);
  if (seat < 0 || !t.waiting[stop]?.includes(pal)) return t;
  return {
    ...t,
    riders: t.riders.map((r, i) => (i === seat ? pal : r)),
    waiting: t.waiting.map((w, i) => (i === stop ? w.filter((x) => x !== pal) : w)),
  };
}
export function seatNear(t: Trip, want: number, taken: readonly number[] = []): number {
  let best = -1;
  t.riders.forEach((r, i) => {
    if (r || taken.includes(i)) return;
    if (best < 0 || Math.abs(i - want) < Math.abs(best - want)) best = i;
  });
  return best;
}

/** 站跟站之間 */
export const LEG = 4.5;
/** 最後一站是第三站 */
export const LAST = 3;
/** 鴨子在第二段，山洞在第三段 */
export const DUCKS_AT = LEG * 1.55;
export const TUNNEL_AT = LEG * 2 + 0.25;
export const TUNNEL_W = 1.5;
const FAST = 0.6;
/** 沒有人按也會慢慢開，永遠到得了 */
const SLOW = 0.17;
const ACC = 0.7;
const BRAKE = 0.5;
/** 點一下按鈕衝多久 */
const BOOST_S = 1.1;
/** 沒按汽笛，鴨子多久自己走 */
const DUCK_WAIT_S = 8;
const DUCK_WALK_S = 1;

export interface Ride {
  dist: number;
  v: number;
  /** 下一站是第幾站 */
  next: number;
  moving: boolean;
  boost: number;
  ducks: "far" | "here" | "gone";
  waited: number;
  /** 等鴨子走開再開（秒） */
  pause: number;
}
export type RideEvent = "stop" | "ducks" | "shoo" | "tunnel" | null;

export const newRide = (): Ride => ({ dist: 0, v: 0, next: 1, moving: false, boost: 0, ducks: "far", waited: 0, pause: 0 });
export function depart(r: Ride) {
  r.moving = true;
}
export function boost(r: Ride) {
  r.boost = BOOST_S;
}
/** 汽笛：看得到鴨子才有用；有用回傳 true */
export function shoo(r: Ride): boolean {
  if (r.ducks === "gone" || DUCKS_AT - r.dist > 0.5) return false;
  if (r.ducks === "here") r.pause = DUCK_WALK_S;
  r.ducks = "gone";
  return true;
}

export function step(r: Ride, dt: number, held: boolean): RideEvent {
  if (!r.moving) return null;
  if (r.pause > 0) {
    r.pause -= dt;
    return null;
  }
  r.boost = Math.max(0, r.boost - dt);
  const duckStop = r.ducks !== "gone" && r.dist <= DUCKS_AT;
  const goal = Math.min(r.next * LEG, duckStop ? DUCKS_AT : Infinity);
  const top = Math.min(held || r.boost > 0 ? FAST : SLOW, Math.sqrt(2 * BRAKE * Math.max(0, goal - r.dist)) + 0.02);
  r.v = r.v > top ? Math.max(top, r.v - 1.2 * dt) : Math.min(top, r.v + ACC * dt);
  const before = r.dist;
  r.dist = Math.min(goal, r.dist + r.v * dt);
  if (before < TUNNEL_AT && r.dist >= TUNNEL_AT) return "tunnel";
  if (r.dist < goal) return null;
  r.v = 0;
  if (goal === r.next * LEG) {
    r.moving = false;
    r.next += 1;
    r.boost = 0;
    return "stop";
  }
  if (r.ducks === "far") {
    r.ducks = "here";
    return "ducks";
  }
  r.waited += dt;
  if (r.waited < DUCK_WAIT_S) return null;
  r.ducks = "gone";
  r.pause = DUCK_WALK_S;
  return "shoo";
}
