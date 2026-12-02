import { test } from "node:test";
import assert from "node:assert/strict";
import {
  BONUS_MAZE,
  COLS,
  DX,
  DY,
  FRUIT_TILE,
  HOUSE_CENTER,
  HOUSE_EXIT,
  MAZES,
  MAZE_ROWS,
  PAC_START,
  ROWS,
  charAt,
  createDots,
  isOpen,
  isTunnel,
  mazeForLevel,
  wrapCol,
} from "./maze.ts";
import type { Maze } from "./maze.ts";

const ALL: readonly Maze[] = [...MAZES, BONUS_MAZE];

const openTiles = (m: Maze) => {
  const tiles: [number, number][] = [];
  for (let r = 0; r < ROWS; r++) for (let c = 0; c < COLS; c++) if (isOpen(m, c, r)) tiles.push([c, r]);
  return tiles;
};

test("第 1 張就是原本的迷宮，關卡依序輪替", () => {
  assert.equal(MAZES[0].rows, MAZE_ROWS);
  assert.deepEqual(PAC_START, { col: 9, row: 15 });
  assert.equal(mazeForLevel(1), MAZES[0]);
  assert.equal(mazeForLevel(2), MAZES[1]);
  assert.equal(mazeForLevel(MAZES.length + 1), MAZES[0]);
  assert.ok(MAZES.length >= 4);
});

test("每張迷宮名字、配色都不一樣，排列也不一樣", () => {
  const ids = new Set(ALL.map((m) => m.def.id));
  const names = new Set(ALL.map((m) => m.def.name));
  const walls = new Set(ALL.map((m) => m.def.theme.wall));
  const layouts = new Set(ALL.map((m) => m.rows.join("")));
  assert.equal(ids.size, ALL.length);
  assert.equal(names.size, ALL.length);
  assert.equal(walls.size, ALL.length);
  assert.equal(layouts.size, ALL.length);
});

for (const m of ALL) {
  const name = m.def.name;

  test(`${name}：19×21、每一列一樣寬、左右對稱`, () => {
    assert.equal(m.rows.length, ROWS);
    for (const row of m.rows) {
      assert.equal(row.length, COLS);
      assert.equal([...row].reverse().join("").replace("P", "."), row.replace("P", "."));
    }
  });

  test(`${name}：沒有死路、沒有 2×2 的空地`, () => {
    for (const [c, r] of openTiles(m)) {
      const exits = [0, 1, 2, 3].filter((d) => isOpen(m, c + DX[d], r + DY[d])).length;
      assert.ok(exits >= 2, `(${c},${r}) 只有 ${exits} 個出口`);
      const square = isOpen(m, c + 1, r) && isOpen(m, c, r + 1) && isOpen(m, c + 1, r + 1);
      assert.ok(c === COLS - 1 || !square, `(${c},${r}) 是 2×2 空地`);
    }
  });

  test(`${name}：沒有四面都是通道的單格小柱子`, () => {
    for (let r = 1; r < ROWS - 1; r++) {
      for (let c = 1; c < COLS - 1; c++) {
        if (charAt(m, c, r) !== "#") continue;
        const around = [0, 1, 2, 3].filter((d) => isOpen(m, c + DX[d], r + DY[d])).length;
        assert.ok(around < 4, `(${c},${r})`);
      }
    }
  });

  test(`${name}：所有通道都連得到出生點，最外圈只有隧道是開的`, () => {
    const start = m.pacStart;
    const seen = new Set<string>([`${start.col},${start.row}`]);
    const queue: [number, number][] = [[start.col, start.row]];
    while (queue.length) {
      const [c, r] = queue.shift()!;
      for (let d = 0; d < 4; d++) {
        const nc = wrapCol(c + DX[d]);
        const nr = r + DY[d];
        const key = `${nc},${nr}`;
        if (isOpen(m, nc, nr) && !seen.has(key)) {
          seen.add(key);
          queue.push([nc, nr]);
        }
      }
    }
    assert.equal(seen.size, openTiles(m).length);
    for (let r = 0; r < ROWS; r++) {
      for (const c of [0, COLS - 1]) if (isOpen(m, c, r)) assert.ok(isTunnel(m, c, r), `(${c},${r})`);
    }
    for (let c = 0; c < COLS; c++) assert.ok(!isOpen(m, c, 0) && !isOpen(m, c, ROWS - 1));
  });

  test(`${name}：有隧道、出生點沒有豆子、道具位置都是通道`, () => {
    assert.ok(m.rows.some((row) => row[0] === "T"));
    const dots = createDots(m);
    assert.equal(dots[m.pacStart.row * COLS + m.pacStart.col], 0);
    assert.equal(dots.filter((v) => v === 2).length, 4);
    assert.ok(m.itemTiles.length > 50);
    for (const t of m.itemTiles) assert.ok(isOpen(m, t.col, t.row) && !isTunnel(m, t.col, t.row));
  });
}

for (const m of MAZES) {
  test(`${m.def.name}：鬼屋在正中間，出口在門的正上方，水果在鬼屋正下方`, () => {
    assert.equal(m.bonus, false);
    assert.ok(isOpen(m, HOUSE_EXIT.col, HOUSE_EXIT.row));
    assert.equal(charAt(m, HOUSE_EXIT.col, HOUSE_EXIT.row + 1), "-");
    assert.equal(charAt(m, HOUSE_CENTER.col, HOUSE_CENTER.row), "H");
    for (const c of [8, 9, 10]) assert.equal(charAt(m, c, HOUSE_CENTER.row), "H");
    assert.equal(HOUSE_CENTER.row, HOUSE_EXIT.row + 2);
    assert.ok(isOpen(m, FRUIT_TILE.col, FRUIT_TILE.row));
    assert.ok(createDots(m).filter((v) => v === 1).length > 100);
  });
}

test("獎勵關沒有鬼屋", () => {
  assert.equal(BONUS_MAZE.bonus, true);
  assert.ok(!BONUS_MAZE.rows.join("").includes("H"));
});

test("隧道左右相通", () => {
  const m = MAZES[0];
  assert.ok(isOpen(m, -1, 9));
  assert.ok(isOpen(m, COLS, 9));
  assert.ok(isTunnel(m, -1, 9));
  assert.equal(wrapCol(-1), COLS - 1);
  assert.equal(isOpen(m, 5, -1), false);
});
