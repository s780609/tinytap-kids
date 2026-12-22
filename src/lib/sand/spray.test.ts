import { test } from "node:test";
import assert from "node:assert/strict";
import { countSand, createSandGrid, dyeOf, EMPTY, isWet, LOOSE, stepGrid, WET, type SandGrid } from "./sandGrid.ts";
import { launch, MAX_SPRAY, settle, stepSpray, type Grain } from "./spray.ts";

const seeded = (seed = 1) => {
  let s = seed;
  return () => {
    s = (s * 1664525 + 1013904223) % 4294967296;
    return s / 4294967296;
  };
};

const emptyGrid = (cols: number, rows: number): SandGrid => {
  const g = createSandGrid(cols, rows, seeded());
  g.cells.fill(EMPTY);
  return g;
};

test("丟出去的沙先往上再往下飛，落在丟的方向", () => {
  const g = emptyGrid(100, 60);
  const grains: Grain[] = [];
  launch(grains, g, { x: 10.5, y: 50, vx: 1, vy: -3, cell: LOOSE });
  let highest = 50;
  for (let i = 0; i < 200 && grains.length > 0; i++) {
    stepSpray(grains, g, () => 0.9);
    if (grains[0]) highest = Math.min(highest, grains[0].y);
  }
  assert.ok(highest < 40, `最高飛到第 ${highest} 列`);
  assert.equal(grains.length, 0, "會落地");
  const col = g.cells.findIndex((v) => v !== EMPTY) % g.cols;
  assert.ok(col > 25 && col < 45, `落在第 ${col} 欄`);
});

test("飛得再快也不會穿過一層薄沙", () => {
  const g = emptyGrid(20, 60);
  for (let c = 0; c < 20; c++) g.cells[40 * 20 + c] = LOOSE;
  const grains: Grain[] = [];
  launch(grains, g, { x: 10.5, y: 0, vx: 0, vy: 9, cell: LOOSE });
  for (let i = 0; i < 60; i++) stepSpray(grains, g, seeded(i + 1));
  assert.equal(grains.length, 0);
  for (let i = 41 * 20; i < g.cells.length; i++) assert.equal(g.cells[i], EMPTY);
});

test("沙粒數守恆，顏色和濕都還在，也不會飛出兩邊", () => {
  const g = emptyGrid(40, 60);
  const grains: Grain[] = [];
  const rand = seeded(9);
  const cell = LOOSE | WET | (2 << 6);
  for (let i = 0; i < 300; i++) launch(grains, g, { x: 20, y: 20, vx: (rand() - 0.5) * 10, vy: -rand() * 5, cell });
  for (let i = 0; i < 300; i++) {
    stepSpray(grains, g, rand);
    stepGrid(g, rand);
    assert.equal(countSand(g) + grains.length, 300);
  }
  assert.equal(grains.length, 0);
  assert.ok(g.cells.every((v) => v === EMPTY || (isWet(v) && dyeOf(v) === 2)));
});

test("飛的沙太多時直接落回格子，不會不見", () => {
  const g = emptyGrid(80, 80);
  const grains: Grain[] = [];
  for (let i = 0; i < MAX_SPRAY + 50; i++) launch(grains, g, { x: 40, y: 70, vx: 0, vy: 0, cell: LOOSE });
  assert.equal(grains.length, MAX_SPRAY);
  assert.equal(countSand(g), 50);
});

test("settle：整欄滿了就放不下", () => {
  const g = emptyGrid(3, 4);
  for (let r = 0; r < 4; r++) g.cells[r * 3 + 1] = LOOSE;
  assert.equal(settle(g, 1, 2, LOOSE, 0), false);
  assert.equal(settle(g, 0, 3, LOOSE, 0), true);
});
