/**
 * 小精靈迷宮（全部原創，左右對稱、沒有死路）。
 * # 牆　_ 迷宮外的空白　- 鬼屋門　H 鬼屋內部
 * . 豆子　o 大力丸（獎勵關是大星星）　空白 沒豆子的通道　T 隧道（鬼會變慢，左右相通）　P 小精靈出生點
 *
 * 一般迷宮一律 19×21、鬼屋固定在正中間（門在 (9,8)），只有通道、隧道和配色不一樣；
 * 獎勵關沒有鬼屋。
 */

export const COLS = 19;
export const ROWS = 21;

export type Dir = 0 | 1 | 2 | 3; // 上 右 下 左
export const DX = [0, 1, 0, -1] as const;
export const DY = [-1, 0, 1, 0] as const;
export const opposite = (d: Dir): Dir => ((d + 2) % 4) as Dir;

export interface Tile {
  col: number;
  row: number;
}

/** 鬼屋門正上方的格子：鬼出門後、眼睛回家前都經過這裡 */
export const HOUSE_EXIT: Tile = { col: 9, row: 7 };
/** 鬼屋正中間（眼睛回到這裡復活） */
export const HOUSE_CENTER: Tile = { col: 9, row: 9 };
/** 水果出現的位置（鬼屋正下方） */
export const FRUIT_TILE: Tile = { col: 9, row: 11 };

export interface MazeTheme {
  wall: string;
  door: string;
  dot: string;
}

export interface MazeDef {
  id: string;
  /** 「準備！」時顯示的迷宮名字 */
  name: string;
  rows: readonly string[];
  theme: MazeTheme;
}

export interface Maze {
  def: MazeDef;
  rows: readonly string[];
  /** 1 = 小精靈與外面的鬼可以走；索引 = row * COLS + col */
  open: Uint8Array;
  tunnel: Uint8Array;
  pacStart: Tile;
  /** 道具可以出現的格子（不在隧道、鬼屋旁、水果位置、出生點） */
  itemTiles: Tile[];
  bonus: boolean;
}

/** 第 1 張：原本那一張 */
const NIGHT: MazeDef = {
  id: "night",
  name: "夜空迷宮",
  theme: { wall: "#3B4BFF", door: "#FFB8FF", dot: "#FFB8AE" },
  rows: [
    "###################",
    "#........#........#",
    "#o##.###.#.###.##o#",
    "#.................#",
    "#.##.#.#####.#.##.#",
    "#....#...#...#....#",
    "####.### # ###.####",
    "___#.#       #.#___",
    "####.# ##-## #.####",
    "TTTT.  #HHH#  .TTTT",
    "####.# ##### #.####",
    "___#.#       #.#___",
    "####.# ##### #.####",
    "#........#........#",
    "#.##.###.#.###.##.#",
    "#o.#.....P.....#.o#",
    "##.#.#.#####.#.#.##",
    "#....#...#...#....#",
    "#.######.#.######.#",
    "#.................#",
    "###################",
  ],
};

const FOREST: MazeDef = {
  id: "forest",
  name: "森林小徑",
  theme: { wall: "#2FBF5B", door: "#FFE082", dot: "#FFF3B0" },
  rows: [
    "###################",
    "#....#.......#....#",
    "#o##.#.##.##.#.##o#",
    "T.................T",
    "##.#.###.#.###.#.##",
    "#..#...#...#...#..#",
    "#.##.#.# # #.#.##.#",
    "#.##.#       #.##.#",
    "#.##.# ##-## #.##.#",
    "#....  #HHH#  ....#",
    "#.##.# ##### #.##.#",
    "#.##.#       #.##.#",
    "#.##.#.# # #.#.##.#",
    "#.................#",
    "#.##.###.#.###.##.#",
    "#o.#.....P.....#.o#",
    "##.#.#.#####.#.#.##",
    "T....#.......#....T",
    "#.####.##.##.####.#",
    "#.................#",
    "###################",
  ],
};

const CANDY: MazeDef = {
  id: "candy",
  name: "糖果城堡",
  theme: { wall: "#FF5FA8", door: "#7FE7FF", dot: "#FFFFFF" },
  rows: [
    "###################",
    "#o...#.......#...o#",
    "#.##.#.##.##.#.##.#",
    "#.#.............#.#",
    "#.#.##.#####.##.#.#",
    "#...#.........#...#",
    "####..## # ##..####",
    "___#.#       #.#___",
    "####.# ##-## #.####",
    "TTTT.  #HHH#  .TTTT",
    "####.# ##### #.####",
    "___#.#       #.#___",
    "####.#.#####.#.####",
    "#o...#.......#...o#",
    "#.##...##.##...##.#",
    "#.##.#...P...#.##.#",
    "#.#..#.#####.#..#.#",
    "#.#.##...#...##.#.#",
    "#.#.##.#.#.#.##.#.#",
    "#.................#",
    "###################",
  ],
};

const SUNSET: MazeDef = {
  id: "sunset",
  name: "夕陽沙丘",
  theme: { wall: "#FF9A1F", door: "#FFFFFF", dot: "#FFD9A0" },
  rows: [
    "###################",
    "#.................#",
    "#.###.###.###.###.#",
    "#o###.###.###.###o#",
    "#.................#",
    "#.#.##.#####.##.#.#",
    "#.#.##.#####.##.#.#",
    "T...##       ##...T",
    "###.## ##-## ##.###",
    "###..  #HHH#  ..###",
    "###.## ##### ##.###",
    "T...##       ##...T",
    "#.#.##.#####.##.#.#",
    "#.#......P......#.#",
    "#.###.#.###.#.###.#",
    "#o....#.....#....o#",
    "#.###.###.###.###.#",
    "#.................#",
    "#.#.#.###.###.#.#.#",
    "#...#.........#...#",
    "###################",
  ],
};

/** 獎勵關：沒有鬼，限時收星星（小星星沿外圈和中間那列，四顆大星星藏在裡面） */
const BONUS: MazeDef = {
  id: "bonus",
  name: "星星花園",
  theme: { wall: "#B07CFF", door: "#B07CFF", dot: "#FFE45C" },
  rows: [
    "###################",
    "#.................#",
    "#.### ### ### ###.#",
    "#.### ### ### ###.#",
    "#.   o       o   .#",
    "#.### ### ### ###.#",
    "#.### ### ### ###.#",
    "#.               .#",
    "#.### ### ### ###.#",
    "#.### ### ### ###.#",
    "T........P........T",
    "#.### ### ### ###.#",
    "#.### ### ### ###.#",
    "#.               .#",
    "#.### ### ### ###.#",
    "#.### ### ### ###.#",
    "#.   o       o   .#",
    "#.### ### ### ###.#",
    "#.### ### ### ###.#",
    "#.................#",
    "###################",
  ],
};

function buildMaze(def: MazeDef): Maze {
  const open = new Uint8Array(COLS * ROWS);
  const tunnel = new Uint8Array(COLS * ROWS);
  let pacStart: Tile = { col: 9, row: 15 };
  let bonus = true;
  for (let row = 0; row < ROWS; row++) {
    for (let col = 0; col < COLS; col++) {
      const ch = def.rows[row][col];
      const i = row * COLS + col;
      open[i] = ch === "#" || ch === "_" || ch === "-" || ch === "H" ? 0 : 1;
      tunnel[i] = ch === "T" ? 1 : 0;
      if (ch === "P") pacStart = { col, row };
      if (ch === "H") bonus = false;
    }
  }
  const itemTiles: Tile[] = [];
  for (let row = 0; row < ROWS; row++) {
    for (let col = 0; col < COLS; col++) {
      const i = row * COLS + col;
      if (!open[i] || tunnel[i]) continue;
      if (row >= 6 && row <= 12 && col >= 5 && col <= 13) continue;
      if (col === pacStart.col && row === pacStart.row) continue;
      itemTiles.push({ col, row });
    }
  }
  return { def, rows: def.rows, open, tunnel, pacStart, itemTiles, bonus };
}

/** 一般關卡輪流用的迷宮（第 1 關是夜空迷宮） */
export const MAZES: readonly Maze[] = [NIGHT, FOREST, CANDY, SUNSET].map(buildMaze);
export const BONUS_MAZE: Maze = buildMaze(BONUS);

/** 第 level 關用哪一張迷宮 */
export function mazeForLevel(level: number): Maze {
  return MAZES[(Math.max(1, level) - 1) % MAZES.length];
}

/** 原本那一張的字串（相容舊程式與測試） */
export const MAZE_ROWS = NIGHT.rows;

export function charAt(m: Maze, col: number, row: number): string {
  if (row < 0 || row >= ROWS) return "_";
  return m.rows[row][wrapCol(col)];
}

/** 小精靈與在外面跑的鬼可以走的格子（左右超出邊界的隧道會繞回另一邊） */
export function isOpen(m: Maze, col: number, row: number): boolean {
  if (row < 0 || row >= ROWS) return false;
  return m.open[row * COLS + wrapCol(col)] === 1;
}

export function isTunnel(m: Maze, col: number, row: number): boolean {
  if (row < 0 || row >= ROWS) return false;
  return m.tunnel[row * COLS + wrapCol(col)] === 1;
}

/** 左右繞回後的欄 */
export function wrapCol(col: number): number {
  return ((col % COLS) + COLS) % COLS;
}

export const PAC_START = MAZES[0].pacStart;

/** 豆子：0 無、1 小豆子、2 大力丸；索引 = row * COLS + col */
export function createDots(m: Maze = MAZES[0]): Uint8Array {
  const dots = new Uint8Array(COLS * ROWS);
  for (let row = 0; row < ROWS; row++) {
    for (let col = 0; col < COLS; col++) {
      const ch = m.rows[row][col];
      if (ch === ".") dots[row * COLS + col] = 1;
      else if (ch === "o") dots[row * COLS + col] = 2;
    }
  }
  return dots;
}
