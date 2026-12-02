import { T, GRID_N, SUB, MAP_PX, BASE_RECT, BULLET_SIZE } from "./constants.ts";
import type { Bullet, Rect } from "./constants.ts";

/** 基地外圈 8 個子格 [欄, 列] */
export const BASE_RING: readonly (readonly [number, number])[] = [
  [11, 23], [12, 23], [13, 23], [14, 23],
  [11, 24], [14, 24],
  [11, 25], [14, 25],
];

function overlaps(ax: number, ay: number, aw: number, ah: number, b: Rect): boolean {
  return ax < b.x + b.w && ax + aw > b.x && ay < b.y + b.h && ay + ah > b.y;
}

/** 矩形會不會被地形/邊界/基地擋住（半開區間，相接不算）；swim = 兩棲車，水擋不住 */
export function rectBlocksTank(grid: Uint8Array, x: number, y: number, w: number, h: number, swim = false): boolean {
  if (x < 0 || y < 0 || x + w > MAP_PX || y + h > MAP_PX) return true;
  if (overlaps(x, y, w, h, BASE_RECT)) return true;
  const c0 = Math.floor(x / SUB);
  const c1 = Math.ceil((x + w) / SUB) - 1;
  const r0 = Math.floor(y / SUB);
  const r1 = Math.ceil((y + h) / SUB) - 1;
  for (let r = r0; r <= r1; r++) {
    for (let c = c0; c <= c1; c++) {
      const v = grid[r * GRID_N + c];
      if (v === T.BRICK || v === T.STEEL || v === T.BARREL || (v === T.WATER && !swim)) return true;
    }
  }
  return false;
}

/** 大魔王碾過去：把矩形蓋到的磚子格清掉，回傳清了幾格 */
export function crushBricks(grid: Uint8Array, x: number, y: number, w: number, h: number): number {
  const c0 = Math.max(0, Math.floor(x / SUB));
  const c1 = Math.min(GRID_N - 1, Math.ceil((x + w) / SUB) - 1);
  const r0 = Math.max(0, Math.floor(y / SUB));
  const r1 = Math.min(GRID_N - 1, Math.ceil((y + h) / SUB) - 1);
  let n = 0;
  for (let r = r0; r <= r1; r++) {
    for (let c = c0; c <= c1; c++) {
      if (grid[r * GRID_N + c] === T.BRICK) {
        grid[r * GRID_N + c] = T.EMPTY;
        n++;
      }
    }
  }
  return n;
}

/** 子彈碰到的炸藥桶：回傳那一桶的格座標 [欄, 列]（13×13），沒碰到回傳 null */
export function bulletBarrelTile(grid: Uint8Array, b: Bullet): [number, number] | null {
  const s = BULLET_SIZE;
  if (b.x < 0 || b.y < 0 || b.x + s > MAP_PX || b.y + s > MAP_PX) return null;
  const c0 = Math.floor(b.x / SUB);
  const c1 = Math.ceil((b.x + s) / SUB) - 1;
  const r0 = Math.floor(b.y / SUB);
  const r1 = Math.ceil((b.y + s) / SUB) - 1;
  for (let r = r0; r <= r1; r++) {
    for (let c = c0; c <= c1; c++) {
      if (grid[r * GRID_N + c] === T.BARREL) return [c >> 1, r >> 1];
    }
  }
  return null;
}

/** 把一格（2×2 子格）的炸藥桶拿掉；那一格真的有桶才回傳 true */
export function removeBarrel(grid: Uint8Array, col: number, row: number): boolean {
  let found = false;
  for (let r = row * 2; r < row * 2 + 2; r++) {
    for (let c = col * 2; c < col * 2 + 2; c++) {
      if (grid[r * GRID_N + c] === T.BARREL) {
        grid[r * GRID_N + c] = T.EMPTY;
        found = true;
      }
    }
  }
  return found;
}

/**
 * 炸藥桶在 (col,row) 爆開：周圍 3×3 格內的磚全部炸掉（鋼、水不受影響），
 * 範圍內其他炸藥桶也拿掉並回傳它們的格座標（由呼叫端排進連鎖爆炸）。
 */
export function blastTerrain(grid: Uint8Array, col: number, row: number): [number, number][] {
  const chain: [number, number][] = [];
  for (let tr = Math.max(0, row - 1); tr <= Math.min(12, row + 1); tr++) {
    for (let tc = Math.max(0, col - 1); tc <= Math.min(12, col + 1); tc++) {
      if (removeBarrel(grid, tc, tr)) chain.push([tc, tr]);
      for (let r = tr * 2; r < tr * 2 + 2; r++) {
        for (let c = tc * 2; c < tc * 2 + 2; c++) {
          if (grid[r * GRID_N + c] === T.BRICK) grid[r * GRID_N + c] = T.EMPTY;
        }
      }
    }
  }
  return chain;
}

/**
 * 子彈目前位置與地形的碰撞。null = 繼續飛；"brick"/"steel" = 子彈消失。
 * 打到時破壞「行進方向最先碰到的那排子格」中與 [中心-8, 中心+8) 有交集者。
 */
export function bulletTerrainHit(grid: Uint8Array, b: Bullet): "brick" | "steel" | null {
  const s = BULLET_SIZE;
  if (b.x < 0 || b.y < 0 || b.x + s > MAP_PX || b.y + s > MAP_PX) return "steel";
  const c0 = Math.floor(b.x / SUB);
  const c1 = Math.ceil((b.x + s) / SUB) - 1;
  const r0 = Math.floor(b.y / SUB);
  const r1 = Math.ceil((b.y + s) / SUB) - 1;
  const vertical = b.dir === 0 || b.dir === 2;
  // 找出碰到的實心子格中，最靠子彈尾端（最先碰到）的那一排/欄
  let front = -1;
  for (let r = r0; r <= r1; r++) {
    for (let c = c0; c <= c1; c++) {
      const v = grid[r * GRID_N + c];
      if (v !== T.BRICK && v !== T.STEEL) continue;
      const line = vertical ? r : c;
      if (front === -1) front = line;
      else if (b.dir === 0 || b.dir === 3) front = Math.max(front, line);
      else front = Math.min(front, line);
    }
  }
  if (front === -1) return null;

  const center = vertical ? b.x + s / 2 : b.y + s / 2;
  const lo = Math.max(0, Math.floor((center - 8) / SUB));
  const hi = Math.min(GRID_N - 1, Math.ceil((center + 8) / SUB) - 1);
  let brick = false;
  for (let k = lo; k <= hi; k++) {
    const idx = vertical ? front * GRID_N + k : k * GRID_N + front;
    const v = grid[idx];
    if (v === T.BRICK) {
      grid[idx] = T.EMPTY;
      brick = true;
    } else if (v === T.STEEL && b.breaksSteel) {
      grid[idx] = T.EMPTY;
    }
  }
  return brick ? "brick" : "steel";
}

/** 把基地外圈 8 子格鋪成 material；被 occupiedRects 壓住的子格不寫 */
export function applyBaseRing(grid: Uint8Array, material: number, occupiedRects: readonly Rect[]): void {
  for (const [c, r] of BASE_RING) {
    const x = c * SUB;
    const y = r * SUB;
    if (occupiedRects.some((o) => overlaps(x, y, SUB, SUB, o))) continue;
    grid[r * GRID_N + c] = material;
  }
}
