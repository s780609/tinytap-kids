import { test } from "node:test";
import assert from "node:assert/strict";
import {
  BOTTLE_COLS,
  BOTTLE_ROWS,
  BOTTLES,
  codeOf,
  colorCell,
  createBottle,
  decodeSand,
  encodeSand,
  fillOf,
  FULL,
  pourBottle,
  RAINBOW,
  SAND_DYES,
  settleBottle,
  SHAKE_TICKS,
  shakeBottle,
  spoutAt,
  stepBottle,
  stirBottle,
  type Bottle,
} from "./bottle.ts";
import { addToShelf, parseShelf, SHELF_LIMIT, type SavedBottle } from "./bottleShelf.ts";
import { countSand, EMPTY, isWet, kindOf, LOOSE, WALL } from "./sandGrid.ts";

const seeded = (seed = 1) => {
  let s = seed;
  return () => {
    s = (s * 1664525 + 1013904223) % 4294967296;
    return s / 4294967296;
  };
};
const pour = (b: Bottle, x: number, color: number, ticks: number, rand = seeded(4)) => {
  for (let i = 0; i < ticks; i++) {
    pourBottle(b, x, color, rand);
    stepBottle(b, rand);
  }
  settleBottle(b, rand);
};
const layered = () => {
  const b = createBottle(BOTTLES[0]);
  for (let k = 0; k < 4; k++) pour(b, 25 + k * 16, k, 60);
  return b;
};
const colorCounts = (b: Bottle) => {
  const n = new Array<number>(SAND_DYES.length).fill(0);
  for (const v of b.grid.cells) if (kindOf(v) === LOOSE) n[codeOf(v) >> 1]++;
  return n;
};

test("顏色和深淺存進格子再拿出來一樣，而且不會變成濕沙", () => {
  for (let color = 0; color < SAND_DYES.length; color++) {
    for (const shade of [0, 1]) {
      const cell = colorCell(color, shade);
      assert.equal(kindOf(cell), LOOSE);
      assert.equal(isWet(cell), false);
      assert.equal(codeOf(cell), color * 2 + shade);
    }
  }
});

for (const shape of BOTTLES) {
  test(`瓶子「${shape.label}」裝得進盤面，左右來回倒可以裝滿，沙不會漏出去`, () => {
    const b = createBottle(shape);
    assert.ok(b.room > 3500, `裝得下 ${b.room} 粒`);
    for (let c = 0; c < BOTTLE_COLS; c++) {
      assert.equal(b.grid.cells[c], WALL);
      assert.equal(b.grid.cells[(BOTTLE_ROWS - 1) * BOTTLE_COLS + c], WALL);
    }
    const walls = b.grid.cells.filter((v) => v === WALL).length;
    const rand = seeded(7);
    let ticks = 0;
    for (; ticks < 60 * 45 && fillOf(b) < FULL; ticks++) {
      pourBottle(b, 50 + 48 * Math.sin(ticks / 40), 1, rand);
      stepBottle(b, rand);
    }
    assert.ok(fillOf(b) >= FULL, `45 秒內裝到 ${(fillOf(b) * 100).toFixed(0)}%`);
    settleBottle(b, rand);
    assert.equal(b.grid.cells.filter((v) => v === WALL).length, walls);
    assert.equal(b.grains.length, 0);
  });
}

test("吸管跟著手指走，不會跑出瓶子", () => {
  const b = createBottle(BOTTLES[2]);
  for (const x of [-50, 0, 30, 50, 99, 500]) {
    const s = spoutAt(b, x);
    assert.equal(b.grid.cells[Math.floor(s.y) * BOTTLE_COLS + Math.floor(s.x)], EMPTY);
  }
});

test("先倒的在下面、後倒的在上面", () => {
  const b = createBottle(BOTTLES[0]);
  pour(b, 50, 0, 90);
  pour(b, 50, 4, 90);
  const column = Array.from({ length: BOTTLE_ROWS }, (_, r) => b.grid.cells[r * BOTTLE_COLS + 50]).filter((v) => kindOf(v) === LOOSE);
  assert.equal(codeOf(column[0]) >> 1, 4);
  assert.equal(codeOf(column[column.length - 1]) >> 1, 0);
});

test("彩虹沙倒一陣子會換顏色", () => {
  const b = createBottle(BOTTLES[0]);
  pour(b, 50, RAINBOW, 200);
  assert.ok(colorCounts(b).filter((n) => n > 0).length >= 4);
});

test("棒子只改花紋，沙不會變多變少，沒畫到的地方不變", () => {
  const b = layered();
  const before = b.grid.cells.slice();
  stirBottle(b, 30, 95, 30, 70);
  assert.equal(countSand(b.grid), before.filter((v) => kindOf(v) === LOOSE).length);
  let changed = 0;
  before.forEach((v, i) => {
    if (v === b.grid.cells[i]) return;
    changed++;
    assert.ok(Math.abs((i % BOTTLE_COLS) - 30) <= 8);
  });
  assert.ok(changed > 30, `改了 ${changed} 格`);
});

test("搖一搖會出現花紋、沙面變平，沙粒數不變、顏色都還在", () => {
  const b = createBottle(BOTTLES[0]);
  const rand = seeded(6);
  for (let k = 0; k < 4; k++) pour(b, 50, k, 60);
  const height = () => {
    const tops = Array.from({ length: 50 }, (_, k) => {
      let r = 0;
      while (r < BOTTLE_ROWS && kindOf(b.grid.cells[r * BOTTLE_COLS + 25 + k]) !== LOOSE) r++;
      return r;
    });
    return Math.max(...tops) - Math.min(...tops);
  };
  const n = countSand(b.grid);
  const steep = height();
  const before = encodeSand(b);
  shakeBottle(b);
  shakeBottle(b); // 正在搖的時候再按沒有作用
  for (let i = 0; i < SHAKE_TICKS; i++) stepBottle(b, rand);
  settleBottle(b, rand);
  assert.equal(b.shakes, 1);
  assert.equal(countSand(b.grid), n);
  assert.ok(height() < steep, `沙面高低差 ${steep} → ${height()}`);
  assert.notEqual(encodeSand(b), before);
  assert.ok(colorCounts(b).slice(0, 4).every((c) => c > 100));
});

test("存起來再打開一模一樣；壞掉的不收", () => {
  const b = layered();
  const text = encodeSand(b);
  const again = createBottle(BOTTLES[0]);
  assert.ok(decodeSand(again, text));
  assert.deepEqual(again.grid.cells, b.grid.cells);
  assert.equal(decodeSand(again, text.slice(1)), false);
  assert.equal(decodeSand(again, "z".repeat(again.room)), false);
  assert.equal(encodeSand(again), text);
});

test("架子：新的在前面、最多 24 瓶、編號不重複、壞掉的資料不要", () => {
  let shelf: SavedBottle[] = [];
  for (let i = 0; i < SHELF_LIMIT + 3; i++) shelf = addToShelf(shelf, "star", "0.");
  assert.equal(shelf.length, SHELF_LIMIT);
  assert.equal(shelf[0].id, SHELF_LIMIT + 3);
  assert.equal(new Set(shelf.map((b) => b.id)).size, SHELF_LIMIT);
  assert.deepEqual(parseShelf(JSON.stringify(shelf)), shelf);
  assert.deepEqual(parseShelf("壞掉"), []);
  assert.deepEqual(parseShelf('[{"id":1,"shape":"nope","sand":"0"},{"id":2,"shape":"jar","sand":"!"},null]'), []);
});
