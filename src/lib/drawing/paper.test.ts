import assert from "node:assert/strict";
import test from "node:test";
import { placePaper, slotCount, visibleColors } from "./paper.ts";

test("紙跟畫面一樣大時剛好鋪滿", () => {
  assert.deepEqual(placePaper(390, 700, 390, 700), { x: 0, y: 0, k: 1 });
});

test("直的畫轉成橫拿：整張都在畫面裡、置中", () => {
  const p = placePaper(390, 700, 720, 390);
  assert.ok(p.x > 0 && p.y >= 0);
  assert.ok(700 * p.k <= 390 + 1e-6);
  assert.ok(Math.abs(p.x * 2 + 390 * p.k - 720) < 1e-6);
});

test("一排放得下幾枝蠟筆", () => {
  assert.equal(slotCount(344, 48, 4), 6);
  assert.equal(slotCount(20, 48, 4), 1);
});

test("從大色盤挑的顏色會換掉蠟筆盒最後一枝，其他不動", () => {
  const order = ["a", "b", "c", "d"];
  assert.deepEqual(visibleColors(order, 3, "b"), ["a", "b", "c"]);
  assert.deepEqual(visibleColors(order, 3, "d"), ["a", "b", "d"]);
  assert.deepEqual(visibleColors(order, 3, "z"), ["a", "b", "z"]);
  assert.deepEqual(order, ["a", "b", "c", "d"]);
});
