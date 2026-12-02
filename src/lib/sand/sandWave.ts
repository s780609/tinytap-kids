/**
 * 海浪：從沙盤的一邊打上來，再退回去。
 * 打上來時在浪頭附近的沙面上堆水、把浪頭碰到的鬆沙往前推（紮實沙偶爾被沖鬆）；
 * 退回去時起點那一邊的水被吸走，留在沙上的水和泡濕的鬆沙被慢慢拉回去，
 * 面向海的紮實沙偶爾被沖鬆。
 * 跟格子沙共用同一張格子，只改格子內容，水怎麼流還是交給 stepRegion。
 * 所有函式皆為純運算，方便測試。
 */

import { EMPTY, kindOf, LOOSE, markRegion, PACKED, WATER, WET, type Region, type SandGrid } from "./sandGrid.ts";

type Rand = () => number;

export interface Wave {
  /** 1 = 從左邊打過來往右；-1 = 從右邊打過來往左 */
  dir: 1 | -1;
  /** 已經過了幾個 tick */
  tick: number;
}

/** 浪打上來要幾個 tick */
export const WAVE_IN_TICKS = 80;
/** 退回去要幾個 tick */
export const WAVE_OUT_TICKS = 170;
/** 浪最遠打到沙盤寬度的幾成 */
export const WAVE_REACH = 0.55;
/** 浪頭有幾欄寬（這幾欄會堆水） */
const CREST_COLS = 6;
/** 浪頭的格子每個 tick 變成水的機率（不是一整塊實心的水，看起來比較像浪花） */
const FOAM_CHANCE = 0.45;
/** 浪頭碰到的鬆沙每個 tick 被往前推一格的機率 */
const PUSH_CHANCE = 0.6;
/** 浪撞到的紮實沙每個 tick 被沖鬆的機率（城堡會慢慢被浪沖掉一點，不會一下子就垮） */
const ERODE_CHANCE = 0.08;
/** 退浪時起點那一邊幾欄的水直接被海吸走 */
const DRAIN_COLS = 3;
/** 退浪時每格水每個 tick 往海那邊移一格的機率 */
const PULL_CHANCE = 0.5;
/** 退浪時面向海、貼著水的紮實沙每個 tick 被沖鬆的機率 */
const BACKWASH_ERODE_CHANCE = 0.015;
/** 退浪時泡在水裡的濕鬆沙被拉回去一格的機率 */
const DRAG_CHANCE = 0.04;

export const createWave = (dir: 1 | -1): Wave => ({ dir, tick: 0 });

export const waveDone = (w: Wave) => w.tick >= WAVE_IN_TICKS + WAVE_OUT_TICKS;

/** 還在往上打（true）或已經在退了（false） */
export const waveRising = (w: Wave) => w.tick < WAVE_IN_TICKS;

/** 浪最遠打到離起點幾欄 */
export const waveReach = (g: SandGrid) => Math.max(1, Math.round(g.cols * WAVE_REACH));

/** 浪頭現在離起點幾欄（一開始很快，快到最遠時慢下來） */
export function waveFront(g: SandGrid, w: Wave): number {
  const reach = waveReach(g);
  if (!waveRising(w)) return reach;
  const t = w.tick / WAVE_IN_TICKS;
  return Math.round(reach * (1 - (1 - t) * (1 - t)));
}

/** 浪頭最高比沙面高幾格 */
export const waveHeight = (g: SandGrid) => Math.max(4, Math.round(g.rows * 0.08));

/** 離起點 d 欄的那一欄是第幾欄 */
export const waveCol = (g: SandGrid, w: Wave, d: number) =>
  w.dir > 0 ? d : g.cols - 1 - d;

/** 一欄裡最上面一格站得住東西的格子（沙或牆）在第幾列；整欄都沒有就是 rows */
function groundRow(g: SandGrid, c: number): number {
  const { cols, rows, cells } = g;
  for (let r = 0; r < rows; r++) {
    const k = kindOf(cells[r * cols + c]);
    if (k !== EMPTY && k !== WATER) return r;
  }
  return rows;
}

/**
 * 海浪走一個 tick。有變化的格子範圍併進 dirty（讓格子沙醒過來接手）。
 * 回傳浪還在不在（打完退完就是 false）。
 */
export function stepWave(g: SandGrid, w: Wave, rand: Rand, dirty?: Region): boolean {
  if (waveDone(w)) return false;
  const { cols, rows, cells } = g;
  let minC = cols;
  let maxC = -1;
  let minR = rows;
  let maxR = -1;
  const mark = (c: number, r: number) => {
    if (c < minC) minC = c;
    if (c > maxC) maxC = c;
    if (r < minR) minR = r;
    if (r > maxR) maxR = r;
  };

  if (waveRising(w)) {
    const front = waveFront(g, w);
    const height = waveHeight(g);
    for (let d = Math.max(0, front - CREST_COLS); d <= front && d < cols; d++) {
      const c = waveCol(g, w, d);
      const ground = groundRow(g, c);
      // 越靠近浪頭越高
      const h = Math.round(height * (0.5 + (0.5 * (CREST_COLS - (front - d))) / CREST_COLS));
      for (let r = ground - 1; r >= Math.max(0, ground - h); r--) {
        const i = r * cols + c;
        if (cells[i] === EMPTY && rand() < FOAM_CHANCE) {
          cells[i] = WATER | (Math.floor(rand() * 4) << 3);
          mark(c, r);
        }
      }
      if (d < front - 1 || ground >= rows) continue;
      const nc = c + w.dir;
      if (nc < 0 || nc >= cols) continue;
      // 浪撞到比較高的沙（例如城堡的牆）：撞到的那一面偶爾被沖鬆，鬆掉的沙會垮進水裡
      for (let r = Math.max(0, ground - h); r < ground; r++) {
        const j = r * cols + nc;
        const v = cells[j];
        if (kindOf(v) === PACKED && rand() < ERODE_CHANCE) {
          cells[j] = LOOSE | (v - PACKED) | WET;
          mark(nc, r);
        }
      }
      // 浪頭把最上面那粒鬆沙往前推（前面被擋住就往前上方推，沙會被推上岸）
      const i = ground * cols + c;
      const v = cells[i];
      if (kindOf(v) !== LOOSE || rand() >= PUSH_CHANCE) continue;
      let to = ground * cols + nc;
      if (cells[to] !== EMPTY && kindOf(cells[to]) !== WATER) {
        to -= cols;
        if (ground === 0 || (cells[to] !== EMPTY && kindOf(cells[to]) !== WATER)) continue;
      }
      const t = cells[to];
      cells[to] = v | WET;
      cells[i] = t;
      mark(c, ground);
      mark(nc, Math.floor(to / cols));
    }
  } else {
    // 退浪：靠海那幾欄的水被吸走，其他的水往海那邊拉
    const span = Math.min(cols, waveReach(g) + CREST_COLS + 2);
    const back = -w.dir;
    for (let d = 0; d < span; d++) {
      const c = waveCol(g, w, d);
      for (let r = 0; r < rows; r++) {
        const i = r * cols + c;
        const v = cells[i];
        if (v === EMPTY) continue;
        const kind = kindOf(v);
        if (kind === WATER) {
          if (d < DRAIN_COLS) {
            cells[i] = EMPTY;
            mark(c, r);
          } else if (rand() < PULL_CHANCE && cells[i + back] === EMPTY) {
            // 由近到遠掃，往回拉的水已經被掃過，不會一次被拉兩格
            cells[i + back] = v;
            cells[i] = EMPTY;
            mark(c + back, r);
            mark(c, r);
          }
        } else if (
          kind === PACKED &&
          d > 0 &&
          kindOf(cells[i + back]) === WATER &&
          rand() < BACKWASH_ERODE_CHANCE
        ) {
          cells[i] = LOOSE | (v - PACKED) | WET;
          mark(c, r);
        } else if (
          kind === LOOSE &&
          d > 0 &&
          (v & WET) !== 0 &&
          r > 0 &&
          kindOf(cells[i - cols]) === WATER &&
          rand() < DRAG_CHANCE
        ) {
          const t = cells[i + back];
          if (t === EMPTY || kindOf(t) === WATER) {
            cells[i + back] = v;
            cells[i] = t;
            mark(c + back, r);
            mark(c, r);
          }
        }
      }
    }
  }

  if (dirty && maxC >= 0) markRegion(dirty, minC, minR, maxC, maxR);
  w.tick++;
  return !waveDone(w);
}
