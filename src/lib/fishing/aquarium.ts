/**
 * 水族箱：水桶裡的魚在缸裡游來游去，點水面會撒飼料，魚會游過去吃、吃飽會長大一點。
 * 座標是缸內的正規化座標（x、y 都是 0～1，y = 1 是缸底）。只有資料和更新。
 */

import { getCatchType, JUMP_DURATION, type CatchKind } from "./fishingLogic.ts";
import { sizeScale } from "./fishSize.ts";

export interface TankFish {
  id: number;
  kind: CatchKind;
  cm?: number;
  x: number;
  y: number;
  /** 正在游向的地方，到了再隨機換一個 */
  targetX: number;
  targetY: number;
  dir: 1 | -1;
  speed: number;
  phase: number;
  /** 待在沙地上的（螃蟹、龍蝦） */
  floor: boolean;
  /** 吃了幾顆飼料 */
  eaten: number;
  /** 被點到跳一下的進度（0～1） */
  jumpT?: number;
}

export interface Pellet {
  id: number;
  x: number;
  y: number;
  /** 沉到沙地上之後過了幾秒 */
  rest: number;
}

export interface Tank {
  fish: TankFish[];
  food: Pellet[];
  nextId: number;
}

export interface TankEvent {
  type: "eat";
  fish: TankFish;
  x: number;
  y: number;
}

/** 水族箱最多放幾隻，太多會擠成一團 */
export const MAX_TANK_FISH = 24;
/** 缸裡最多同時有幾顆飼料 */
export const MAX_PELLETS = 15;
/** 一次撒幾顆 */
export const PELLETS_PER_TAP = 3;
/** 沙地的高度（正規化 y） */
export const FLOOR_Y = 0.88;
/** 吃一顆長大多少、最多長大多少 */
export const GROW_PER_PELLET = 0.04;
export const MAX_GROW = 0.24;
/** 飼料下沉的速度、沉到底多久會消失 */
const SINK_SPEED = 0.14;
const PELLET_REST = 10;
const EAT_DISTANCE = 0.045;

const FLOOR_KINDS: readonly CatchKind[] = ["crab", "lobster", "treasure"];

const wander = (f: TankFish, rand: () => number) => {
  f.targetX = 0.06 + rand() * 0.88;
  f.targetY = f.floor ? FLOOR_Y - 0.02 - rand() * 0.05 : 0.12 + rand() * 0.6;
};

/** 把水桶裡的魚放進缸裡（只放最後 MAX_TANK_FISH 隻） */
export function createTank(
  list: readonly { kind: CatchKind; cm?: number }[],
  rand: () => number = Math.random
): Tank {
  const fish = list.slice(-MAX_TANK_FISH).map((item, i): TankFish => {
    const type = getCatchType(item.kind);
    const floor = FLOOR_KINDS.includes(item.kind);
    const f: TankFish = {
      id: i + 1,
      kind: item.kind,
      cm: item.cm,
      x: 0.08 + rand() * 0.84,
      y: 0,
      targetX: 0,
      targetY: 0,
      dir: rand() < 0.5 ? 1 : -1,
      // 池塘裡的速度是「每秒幾個池寬」，缸比較小，游慢一點才看得清楚
      speed: item.kind === "treasure" ? 0 : 0.05 + type.speed * 0.35,
      phase: rand() * Math.PI * 2,
      floor,
      eaten: 0,
    };
    wander(f, rand);
    f.y = f.targetY;
    wander(f, rand);
    return f;
  });
  return { fish, food: [], nextId: fish.length + 1 };
}

/** 在 x 的位置從水面撒一把飼料；缸裡太多就不再撒，回傳撒了幾顆 */
export function dropFood(tank: Tank, x: number, rand: () => number = Math.random): number {
  let n = 0;
  for (let i = 0; i < PELLETS_PER_TAP && tank.food.length < MAX_PELLETS; i++) {
    tank.food.push({
      id: tank.nextId++,
      x: Math.max(0.04, Math.min(0.96, x + (rand() - 0.5) * 0.1)),
      y: 0.03 + rand() * 0.05,
      rest: 0,
    });
    n++;
  }
  return n;
}

/** 這隻魚畫出來的倍率：本來的大小再加上吃飼料長大的部分 */
export function tankScale(f: TankFish): number {
  return sizeScale(f.kind, f.cm) * (1 + Math.min(MAX_GROW, f.eaten * GROW_PER_PELLET));
}

/** 跳一下時往上的位移（正規化座標） */
export function tankJump(f: TankFish): number {
  return f.jumpT === undefined ? 0 : Math.sin(Math.min(1, f.jumpT) * Math.PI) * 0.1;
}

/** 這隻魚想吃哪一顆：最近的；待在沙地的只吃快沉到底的。寶箱不吃東西 */
function nearestFood(tank: Tank, f: TankFish): Pellet | null {
  if (f.speed === 0) return null;
  let best: Pellet | null = null;
  let bestD = Infinity;
  for (const p of tank.food) {
    if (f.floor && p.y < FLOOR_Y - 0.2) continue;
    const d = (p.x - f.x) ** 2 + (p.y - f.y) ** 2;
    if (d < bestD) {
      bestD = d;
      best = p;
    }
  }
  return best;
}

/** 往前模擬 dt 秒；有魚吃到飼料就 push 一個事件 */
export function stepTank(tank: Tank, dt: number, rand: () => number, out: TankEvent[]): void {
  // 飼料慢慢沉到沙地，放太久就消失
  let keep = 0;
  for (let i = 0; i < tank.food.length; i++) {
    const p = tank.food[i];
    if (p.y < FLOOR_Y) p.y = Math.min(FLOOR_Y, p.y + SINK_SPEED * dt);
    else p.rest += dt;
    if (p.rest < PELLET_REST) tank.food[keep++] = p;
  }
  tank.food.length = keep;

  for (const f of tank.fish) {
    f.phase += dt * 2;
    if (f.jumpT !== undefined) {
      f.jumpT += dt / JUMP_DURATION;
      if (f.jumpT >= 1) f.jumpT = undefined;
    }

    const food = nearestFood(tank, f);
    const tx = food ? food.x : f.targetX;
    const ty = food ? (f.floor ? Math.max(food.y, FLOOR_Y - 0.08) : food.y) : f.targetY;
    const dx = tx - f.x;
    const dy = ty - f.y;
    const d = Math.hypot(dx, dy);
    // 看到飼料會游快一點
    const step = f.speed * (food ? 2.4 : 1) * dt;

    if (food && Math.hypot(food.x - f.x, food.y - f.y) < EAT_DISTANCE) {
      tank.food.splice(tank.food.indexOf(food), 1);
      f.eaten++;
      out.push({ type: "eat", fish: f, x: food.x, y: food.y });
      continue;
    }
    if (d <= step || d < 0.004) {
      if (!food) wander(f, rand);
      continue;
    }
    if (Math.abs(dx) > 0.01) f.dir = dx > 0 ? 1 : -1;
    f.x += (dx / d) * step;
    f.y += (dy / d) * step;
  }
}

/**
 * 找出被點到的那隻：radius 內最近的；用 aspect（缸寬 / 缸高）把 x、y 換成一樣的比例。
 */
export function tankFishAt(tank: Tank, x: number, y: number, radius: number, aspect = 1): TankFish | null {
  let best: TankFish | null = null;
  let bestD = radius * radius;
  for (const f of tank.fish) {
    const d = ((f.x - x) * aspect) ** 2 + (f.y - tankJump(f) - y) ** 2;
    if (d <= bestD) {
      bestD = d;
      best = f;
    }
  }
  return best;
}

/** 戳一下：開始跳（正在跳的不重來），回傳有沒有跳 */
export function pokeTankFish(f: TankFish): boolean {
  if (f.jumpT !== undefined) return false;
  f.jumpT = 0;
  return true;
}
