/**
 * 飛在空中的沙：鏟子揚起來的、桶子倒出來的沙粒，先上後下地飛，碰到東西才落回格子裡。
 * 座標單位是格，速度是格／tick（60 tick/秒）。純運算，方便測試。
 */
import { EMPTY, LOOSE, SPEED_MAX, markRegion, type Region, type SandGrid } from "./sandGrid.ts";

/** 同時最多幾粒在飛；滿了就直接放回格子裡 */
export const MAX_SPRAY = 2400;
/** 每 tick 增加的下落速度，跟格子裡掉落的沙差不多快 */
export const SPRAY_GRAVITY = 0.28;
const SPRAY_MAX_FALL = 9;
/** 撞到沙面時彈起來的機率，以及留下多少速度 */
const BOUNCE_CHANCE = 0.22;
const BOUNCE_MIN_SPEED = 3;
const BOUNCE_KEEP = 0.24;

export interface Grain {
  x: number;
  y: number;
  vx: number;
  vy: number;
  /** 沙粒的格子位元組（色差、濕、染色都帶著） */
  cell: number;
  bounced: boolean;
}

type Rand = () => number;

/** 把一粒沙放回格子：從 (col, row) 往上找第一個空格。整欄都滿了就放不下，回傳 false。 */
export function settle(g: SandGrid, col: number, row: number, cell: number, speed: number, dirty?: Region): boolean {
  const c = Math.max(0, Math.min(g.cols - 1, col));
  let r = Math.max(0, Math.min(g.rows - 1, row));
  while (r >= 0 && g.cells[r * g.cols + c] !== EMPTY) r--;
  if (r < 0) return false;
  const i = r * g.cols + c;
  g.cells[i] = cell;
  g.motion[i] = Math.min(SPEED_MAX, Math.max(0, Math.round(speed)));
  if (dirty) markRegion(dirty, c, r, c, r);
  return true;
}

/** 丟出一粒沙；飛的太多時直接落在原地 */
export function launch(grains: Grain[], g: SandGrid, grain: Omit<Grain, "bounced">, dirty?: Region): void {
  const cell = LOOSE | (grain.cell & ~7);
  if (grains.length >= MAX_SPRAY) settle(g, Math.floor(grain.x), Math.floor(grain.y), cell, 0, dirty);
  else grains.push({ ...grain, cell, bounced: false });
}

/** 飛一個 tick：一格一格往前走，不會穿過薄薄的沙；落地的放回格子裡，並從 grains 拿掉。 */
export function stepSpray(grains: Grain[], g: SandGrid, rand: Rand, dirty?: Region): void {
  const { cols, rows, cells } = g;
  let keep = 0;
  for (const p of grains) {
    p.vy = Math.min(SPRAY_MAX_FALL, p.vy + SPRAY_GRAVITY);
    const steps = Math.max(1, Math.ceil(Math.max(Math.abs(p.vx), Math.abs(p.vy))));
    let flying = true;
    for (let s = 0; s < steps; s++) {
      let nx = p.x + p.vx / steps;
      const ny = p.y + p.vy / steps;
      if (nx < 0 || nx >= cols) {
        // 撞到沙盤兩邊的木板：彈回來一點點
        p.vx *= -0.3;
        nx = Math.max(0, Math.min(cols - 0.01, nx));
      }
      const row = Math.floor(ny);
      const hit = row >= rows || (row >= 0 && cells[row * cols + Math.floor(nx)] !== EMPTY);
      if (!hit) {
        p.x = nx;
        p.y = ny;
        continue;
      }
      if (!p.bounced && p.vy > BOUNCE_MIN_SPEED && rand() < BOUNCE_CHANCE) {
        p.bounced = true;
        p.vy *= -BOUNCE_KEEP * (0.5 + rand());
        p.vx = p.vx * 0.4 + (rand() - 0.5) * 1.6;
      } else if (!settle(g, Math.floor(p.x), Math.floor(p.y), p.cell, p.vy * 10, dirty)) {
        // 這一欄滿到頂了：停在半空，等下面有空位
        p.vx = 0;
        p.vy = 0;
        break;
      } else {
        flying = false;
      }
      break;
    }
    if (flying) grains[keep++] = p;
  }
  grains.length = keep;
}
