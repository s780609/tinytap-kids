/**
 * 沙盤裡的小東西：可以擺的裝飾（貝殼、海星、石頭、旗子、埋在沙裡的寶石）和會走路的小螃蟹。
 * 它們不佔格子，只是「站」在沙上：腳下的沙被挖走就往下掉，被沙蓋住就看不到（要挖出來）。
 * 所有函式皆為純運算，方便測試。
 */

import { isSolid, kindOf, LOOSE, PACKED, type SandGrid } from "./sandGrid.ts";

type Rand = () => number;

export type ToyKind = "shell" | "starfish" | "stone" | "flag" | "gem";

export interface Toy {
  id: number;
  kind: ToyKind;
  /** 中心所在的欄 */
  col: number;
  /** 底部所在的列（裝飾佔 row - height + 1 到 row） */
  row: number;
  /** 被沙蓋住了（之後再露出來就算「找到了」） */
  hidden: boolean;
}

/** 各種裝飾的大小（格）：半寬與高度 */
export const TOY_SIZES: Record<ToyKind, { halfW: number; height: number }> = {
  shell: { halfW: 4, height: 7 },
  starfish: { halfW: 5, height: 8 },
  stone: { halfW: 5, height: 5 },
  flag: { halfW: 4, height: 15 },
  gem: { halfW: 4, height: 7 },
};

/** 可以用手擺的裝飾（寶石只會埋在沙裡等人挖） */
export const PLACEABLE_TOYS: { kind: ToyKind; label: string }[] = [
  { kind: "shell", label: "貝殼" },
  { kind: "starfish", label: "海星" },
  { kind: "stone", label: "石頭" },
  { kind: "flag", label: "旗子" },
];

/** 埋在沙裡的寶物種類 */
const TREASURE_KINDS: ToyKind[] = ["gem", "shell", "starfish"];

/** 蓋住超過這個比例算被埋起來 */
const BURIED_AT = 0.85;
/** 露出超過這個比例（蓋住低於它）算被找到 */
const FOUND_AT = 0.45;

const inGrid = (g: SandGrid, c: number, r: number) =>
  c >= 0 && c < g.cols && r >= 0 && r < g.rows;

const solidAt = (g: SandGrid, c: number, r: number) =>
  inGrid(g, c, r) && isSolid(g.cells[r * g.cols + c]);

const sandAt = (g: SandGrid, c: number, r: number) => {
  if (!inGrid(g, c, r)) return false;
  const kind = kindOf(g.cells[r * g.cols + c]);
  return kind === LOOSE || kind === PACKED;
};

/** 裝飾腳下（中心左右各一格）有沒有東西撐著；最底下一列永遠撐得住。 */
export function toySupported(g: SandGrid, toy: Toy): boolean {
  if (toy.row >= g.rows - 1) return true;
  for (let c = toy.col - 1; c <= toy.col + 1; c++) {
    if (solidAt(g, c, toy.row + 1)) return true;
  }
  return false;
}

/** 腳下沒東西就往下掉一格；回傳有沒有動。 */
export function stepToy(g: SandGrid, toy: Toy): boolean {
  if (toySupported(g, toy)) return false;
  toy.row++;
  return true;
}

/** 裝飾佔的範圍裡被沙蓋住的比例（0～1）。 */
export function toyCoverage(g: SandGrid, toy: Toy): number {
  const { halfW, height } = TOY_SIZES[toy.kind];
  let total = 0;
  let covered = 0;
  for (let r = toy.row - height + 1; r <= toy.row; r++) {
    for (let c = toy.col - halfW; c <= toy.col + halfW; c++) {
      if (!inGrid(g, c, r)) continue;
      total++;
      if (sandAt(g, c, r)) covered++;
    }
  }
  return total === 0 ? 0 : covered / total;
}

/**
 * 更新「被埋住」的狀態：蓋住夠多就變成埋住，埋住的露出夠多就回傳 "found"（只回傳一次）。
 */
export function updateToyHidden(g: SandGrid, toy: Toy): "found" | "buried" | null {
  const cover = toyCoverage(g, toy);
  if (!toy.hidden && cover >= BURIED_AT) {
    toy.hidden = true;
    return "buried";
  }
  if (toy.hidden && cover <= FOUND_AT) {
    toy.hidden = false;
    return "found";
  }
  return null;
}

/** 在 (col, row) 放一個裝飾；點在沙裡面的話往上移到沙面。 */
export function placeToy(
  g: SandGrid,
  kind: ToyKind,
  col: number,
  row: number,
  id: number
): Toy {
  const c = Math.max(0, Math.min(g.cols - 1, col));
  let r = Math.max(0, Math.min(g.rows - 1, row));
  while (r > 0 && solidAt(g, c, r)) r--;
  return { id, kind, col: c, row: r, hidden: false };
}

/** 一欄裡沙面的高度（從底部連續往上有幾格沙）。 */
function sandDepth(g: SandGrid, col: number): number {
  let n = 0;
  for (let r = g.rows - 1; r >= 0 && sandAt(g, col, r); r--) n++;
  return n;
}

/**
 * 在沙裡埋 count 個寶物（沙太淺埋不住的地方跳過），欄位彼此錯開。
 * id 從 firstId 開始編。
 */
export function buryTreasures(
  g: SandGrid,
  count: number,
  rand: Rand,
  firstId: number
): Toy[] {
  const toys: Toy[] = [];
  const slot = g.cols / count;
  for (let k = 0; k < count; k++) {
    const kind = TREASURE_KINDS[Math.floor(rand() * TREASURE_KINDS.length)];
    const { halfW, height } = TOY_SIZES[kind];
    const lo = Math.ceil(k * slot) + halfW;
    const hi = Math.floor((k + 1) * slot) - 1 - halfW;
    if (hi < lo) continue;
    const col = lo + Math.floor(rand() * (hi - lo + 1));
    // 寶物上面至少要蓋 2 格沙
    let depth = Infinity;
    for (let c = col - halfW; c <= col + halfW; c++) {
      depth = Math.min(depth, sandDepth(g, c));
    }
    const room = depth - height - 2;
    if (room < 0) continue;
    const row = g.rows - 1 - Math.floor(rand() * (room + 1));
    toys.push({ id: firstId + toys.length, kind, col, row, hidden: true });
  }
  return toys;
}

// ---------- 小螃蟹 ----------

export interface Crab {
  id: number;
  /** 所在的欄（小數，走路時慢慢變） */
  col: number;
  /** 腳踩的那一格所在的列（下面一格是沙） */
  row: number;
  dir: 1 | -1;
  /** 還要停幾個 tick */
  pause: number;
  /** 還要快跑幾個 tick（被戳到之後） */
  hurry: number;
  /** 跳起來的動畫還剩幾個 tick */
  hop: number;
  /** 走路的腳步相位（畫腳用） */
  phase: number;
}

/** 螃蟹被戳到後跳起來的 tick 數 */
export const CRAB_HOP_TICKS = 24;
const CRAB_WALK = 0.1;
const CRAB_RUN = 0.32;
const CRAB_HURRY_TICKS = 100;
/** 一步最多爬上幾格高的沙 */
const CRAB_CLIMB = 4;
/** 前面的落差超過幾格就不走過去，轉頭 */
const CRAB_MAX_DROP = 10;
/** 每個 tick 停下來發呆的機率 */
const CRAB_PAUSE_CHANCE = 1 / 260;

export function createCrab(g: SandGrid, col: number, row: number, id: number, rand: Rand): Crab {
  return {
    id,
    col: Math.max(0, Math.min(g.cols - 1, col)),
    row: Math.max(0, Math.min(g.rows - 1, row)),
    dir: rand() < 0.5 ? 1 : -1,
    pause: 0,
    hurry: 0,
    hop: 0,
    phase: 0,
  };
}

/** 戳螃蟹：跳一下，往 away 的方向（沒給就掉頭）快跑一陣子。 */
export function pokeCrab(crab: Crab, away?: 1 | -1): void {
  crab.hop = CRAB_HOP_TICKS;
  crab.hurry = CRAB_HURRY_TICKS;
  crab.pause = 0;
  crab.dir = away ?? (crab.dir === 1 ? -1 : 1);
}

/**
 * 螃蟹走一個 tick：
 * 被沙埋住就往上鑽出來；腳下沒沙就往下掉；否則沿著沙面橫著走，
 * 小坡爬得上去，太高的牆、太深的洞、沙盤邊緣就掉頭，偶爾停下來發呆。
 */
export function stepCrab(g: SandGrid, crab: Crab, rand: Rand): void {
  if (crab.hop > 0) crab.hop--;
  const c = Math.max(0, Math.min(g.cols - 1, Math.round(crab.col)));

  if (sandAt(g, c, crab.row)) {
    if (crab.row > 0) crab.row--;
    return;
  }
  if (crab.row < g.rows - 1 && !solidAt(g, c, crab.row + 1)) {
    crab.row++;
    if (crab.row < g.rows - 1 && !solidAt(g, c, crab.row + 1)) crab.row++;
    return;
  }

  if (crab.pause > 0) {
    crab.pause--;
    return;
  }
  if (crab.hurry > 0) {
    crab.hurry--;
  } else if (rand() < CRAB_PAUSE_CHANCE) {
    crab.pause = 30 + Math.floor(rand() * 90);
    if (rand() < 0.4) crab.dir = crab.dir === 1 ? -1 : 1;
    return;
  }

  const speed = crab.hurry > 0 ? CRAB_RUN : CRAB_WALK;
  const next = crab.col + crab.dir * speed;
  const nc = Math.round(next);
  crab.phase += speed;
  if (nc === c) {
    crab.col = next;
    return;
  }
  const turn = () => {
    crab.dir = crab.dir === 1 ? -1 : 1;
  };
  if (nc < 0 || nc >= g.cols) {
    turn();
    return;
  }
  if (solidAt(g, nc, crab.row)) {
    let up = 1;
    while (up <= CRAB_CLIMB && solidAt(g, nc, crab.row - up)) up++;
    if (up > CRAB_CLIMB || crab.row - up < 0) {
      turn();
      return;
    }
    crab.row -= up;
    crab.col = next;
    return;
  }
  let drop = 0;
  while (
    drop <= CRAB_MAX_DROP &&
    crab.row + drop < g.rows - 1 &&
    !solidAt(g, nc, crab.row + drop + 1)
  ) {
    drop++;
  }
  if (drop > CRAB_MAX_DROP) {
    turn();
    return;
  }
  crab.col = next;
}
