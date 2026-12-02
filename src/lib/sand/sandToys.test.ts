import { test } from "node:test";
import assert from "node:assert/strict";
import {
  EMPTY,
  LOOSE,
  PACKED,
  WALL,
  WATER,
  createSandGrid,
  type SandGrid,
} from "./sandGrid.ts";
import {
  CRAB_HOP_TICKS,
  PLACEABLE_TOYS,
  TOY_SIZES,
  buryTreasures,
  createCrab,
  placeToy,
  pokeCrab,
  stepCrab,
  stepToy,
  toyCoverage,
  toySupported,
  updateToyHidden,
  type Toy,
} from "./sandToys.ts";

const seeded = (seed = 1) => {
  let s = seed;
  return () => {
    s = (s * 1664525 + 1013904223) % 4294967296;
    return s / 4294967296;
  };
};

/** 空格子，最底下 floor 列鋪滿沙 */
const flatGrid = (cols: number, rows: number, floor: number): SandGrid => {
  const g = createSandGrid(cols, rows, seeded());
  g.cells.fill(EMPTY);
  for (let r = rows - floor; r < rows; r++) {
    for (let c = 0; c < cols; c++) g.cells[r * cols + c] = LOOSE;
  }
  return g;
};
const put = (g: SandGrid, c: number, r: number, kind: number) => {
  g.cells[r * g.cols + c] = kind;
};
const toy = (kind: Toy["kind"], col: number, row: number): Toy => ({
  id: 1,
  kind,
  col,
  row,
  hidden: false,
});

test("裝飾懸空時每步往下掉一格，落在沙面上就停住", () => {
  const g = flatGrid(30, 20, 5);
  const t = toy("shell", 15, 3);
  assert.ok(!toySupported(g, t));
  let steps = 0;
  while (stepToy(g, t)) steps++;
  assert.equal(t.row, 14, "停在沙面上一格");
  assert.equal(steps, 11);
  assert.ok(toySupported(g, t));
});

test("腳下的沙被挖走，裝飾會繼續往下掉；最底下一列一定撐得住", () => {
  const g = flatGrid(30, 20, 5);
  const t = toy("stone", 15, 14);
  assert.ok(!stepToy(g, t));
  for (let r = 15; r < 20; r++) for (let c = 13; c <= 17; c++) put(g, c, r, EMPTY);
  while (stepToy(g, t));
  assert.equal(t.row, 19);
});

test("水撐不住裝飾，工具本體（牆）撐得住", () => {
  const g = flatGrid(30, 20, 2);
  for (let c = 0; c < 30; c++) put(g, c, 17, WATER);
  const t = toy("shell", 10, 5);
  while (stepToy(g, t));
  assert.equal(t.row, 17, "沉到水底的沙面上");
  const t2 = toy("shell", 20, 5);
  put(g, 20, 10, WALL);
  while (stepToy(g, t2));
  assert.equal(t2.row, 9);
});

test("toyCoverage 算出被沙蓋住的比例", () => {
  const g = flatGrid(40, 30, 10);
  const { height } = TOY_SIZES.shell;
  assert.equal(toyCoverage(g, toy("shell", 20, 19)), 0, "站在沙面上");
  assert.equal(toyCoverage(g, toy("shell", 20, 29)), 1, "整個在沙裡");
  const half = toyCoverage(g, toy("shell", 20, 19 + 3));
  assert.ok(Math.abs(half - 3 / height) < 1e-9);
});

test("updateToyHidden：被蓋住變成埋住，挖出來時回傳一次 found", () => {
  const g = flatGrid(40, 30, 10);
  const t = toy("gem", 20, 19);
  assert.equal(updateToyHidden(g, t), null);
  // 倒沙把它蓋住
  for (let r = 10; r < 20; r++) for (let c = 0; c < 40; c++) put(g, c, r, LOOSE);
  assert.equal(updateToyHidden(g, t), "buried");
  assert.ok(t.hidden);
  assert.equal(updateToyHidden(g, t), null);
  // 挖開一半以上
  for (let r = 10; r < 17; r++) for (let c = 10; c < 30; c++) put(g, c, r, EMPTY);
  assert.equal(updateToyHidden(g, t), "found");
  assert.ok(!t.hidden);
  assert.equal(updateToyHidden(g, t), null, "只通知一次");
});

test("placeToy 點在沙裡時把裝飾移到沙面，並限制在格子範圍內", () => {
  const g = flatGrid(40, 30, 10);
  const a = placeToy(g, "flag", 12, 25, 7);
  assert.deepEqual(a, { id: 7, kind: "flag", col: 12, row: 19, hidden: false });
  const b = placeToy(g, "shell", 99, -5, 8);
  assert.equal(b.col, 39);
  assert.equal(b.row, 0);
});

test("buryTreasures 把寶物完整埋在沙裡、欄位錯開，沙太淺就不埋", () => {
  const g = createSandGrid(120, 200, seeded(4));
  const toys = buryTreasures(g, 3, seeded(9), 10);
  assert.equal(toys.length, 3);
  assert.deepEqual(toys.map((t) => t.id), [10, 11, 12]);
  for (const t of toys) {
    assert.ok(t.hidden);
    assert.equal(toyCoverage(g, t), 1, "寶物應該整個被沙蓋住");
    assert.ok(toySupported(g, t));
  }
  assert.ok(toys[0].col < toys[1].col && toys[1].col < toys[2].col);
  const shallow = flatGrid(120, 60, 3);
  assert.equal(buryTreasures(shallow, 3, seeded(9), 1).length, 0);
});

test("PLACEABLE_TOYS 的種類都有大小設定", () => {
  for (const t of PLACEABLE_TOYS) {
    assert.ok(TOY_SIZES[t.kind].halfW > 0 && TOY_SIZES[t.kind].height > 0);
    assert.ok(t.label.length > 0);
  }
});

test("螃蟹從空中掉到沙面上，然後沿著沙面走，碰到邊緣會掉頭", () => {
  const g = flatGrid(30, 20, 5);
  const rand = seeded(3);
  const crab = createCrab(g, 15, 2, 1, rand);
  for (let i = 0; i < 20; i++) stepCrab(g, crab, rand);
  assert.equal(crab.row, 14, "站在沙面上");
  let minCol = 15;
  let maxCol = 15;
  let turns = 0;
  let lastDir = crab.dir;
  for (let i = 0; i < 6000; i++) {
    stepCrab(g, crab, rand);
    assert.equal(crab.row, 14, "平地上不會上下移動");
    assert.ok(crab.col > -0.51 && crab.col < 29.51, "不會走出沙盤");
    minCol = Math.min(minCol, crab.col);
    maxCol = Math.max(maxCol, crab.col);
    if (crab.dir !== lastDir) turns++;
    lastDir = crab.dir;
  }
  assert.ok(maxCol - minCol > 15, "應該走過大半個沙盤");
  assert.ok(turns >= 2, "應該掉頭過");
});

test("螃蟹爬得上小坡，碰到太高的牆就掉頭", () => {
  const g = flatGrid(30, 20, 5);
  // 欄 18 以右高 2 格的台階
  for (let r = 13; r < 15; r++) for (let c = 18; c < 30; c++) put(g, c, r, PACKED);
  // 欄 5 以左高 8 格的牆
  for (let r = 7; r < 15; r++) for (let c = 0; c <= 5; c++) put(g, c, r, PACKED);
  const never = () => 0.99; // 不發呆
  const crab = createCrab(g, 12, 14, 1, never);
  crab.dir = 1;
  for (let i = 0; i < 100; i++) stepCrab(g, crab, never);
  assert.equal(crab.row, 12, "爬上台階");
  assert.ok(crab.col > 18);
  crab.dir = -1;
  for (let i = 0; i < 300; i++) stepCrab(g, crab, never);
  assert.equal(crab.dir, 1, "碰到高牆後掉頭");
  assert.ok(crab.col > 5.4, "沒有穿過高牆");
});

test("螃蟹不會走進太深的洞", () => {
  const g = flatGrid(40, 30, 15);
  for (let r = 15; r < 29; r++) for (let c = 20; c < 26; c++) put(g, c, r, EMPTY);
  const never = () => 0.99;
  const crab = createCrab(g, 10, 14, 1, never);
  crab.dir = 1;
  for (let i = 0; i < 150; i++) {
    stepCrab(g, crab, never);
    assert.equal(crab.row, 14);
    assert.ok(crab.col < 19.51);
  }
  assert.equal(crab.dir, -1, "在洞口掉頭");
});

test("螃蟹被沙埋住會自己往上鑽出來", () => {
  const g = flatGrid(30, 30, 5);
  const never = () => 0.99;
  const crab = createCrab(g, 15, 24, 1, never);
  for (let r = 15; r < 25; r++) for (let c = 0; c < 30; c++) put(g, c, r, LOOSE);
  for (let i = 0; i < 12; i++) stepCrab(g, crab, never);
  assert.equal(crab.row, 14, "鑽到新的沙面上");
});

test("pokeCrab 讓螃蟹跳一下、掉頭快跑", () => {
  const g = flatGrid(60, 20, 5);
  const never = () => 0.99;
  const crab = createCrab(g, 30, 14, 1, never);
  crab.dir = 1;
  crab.pause = 50;
  pokeCrab(crab);
  assert.equal(crab.dir, -1);
  assert.equal(crab.hop, CRAB_HOP_TICKS);
  assert.equal(crab.pause, 0);
  for (let i = 0; i < 30; i++) stepCrab(g, crab, never);
  assert.equal(crab.hop, 0);
  assert.ok(crab.col < 30 - 30 * 0.25, "快跑的速度比走路快很多");
  pokeCrab(crab, 1);
  assert.equal(crab.dir, 1, "可以指定逃跑方向");
});
