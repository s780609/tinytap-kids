import { test } from "node:test";
import assert from "node:assert/strict";
import { CITY_FEEL, RAIDEN_FEEL, STICK_DEAD, mergeAxis, moveStick, stickVector, type StickFeel } from "./stick.ts";

const close = (a: number, b: number) => Math.abs(a - b) < 1e-9;

test("stickVector：在中間的死區裡不動", () => {
  assert.deepEqual(stickVector(0, 0, 50), { dx: 0, dy: 0 });
  const r = 50 * STICK_DEAD * 0.9;
  assert.deepEqual(stickVector(r, 0, 50), { dx: 0, dy: 0 });
});

test("stickVector：推到底是單位長度，方向跟手指一樣（上是負的）", () => {
  const up = stickVector(0, -50, 50);
  assert.ok(close(up.dx, 0) && close(up.dy, -1));
  const right = stickVector(80, 0, 50);
  assert.ok(close(right.dx, 1) && close(right.dy, 0));
  const diag = stickVector(-100, 100, 50);
  assert.ok(close(Math.hypot(diag.dx, diag.dy), 1));
  assert.ok(diag.dx < 0 && diag.dy > 0 && close(-diag.dx, diag.dy));
});

test("stickVector：推一半大概是一半的速度，從死區外緣由 0 開始平滑變大", () => {
  const half = stickVector(25, 0, 50);
  assert.ok(half.dx > 0.3 && half.dx < 0.5, `推一半：${half.dx}`);
  const edge = stickVector(50 * STICK_DEAD + 0.01, 0, 50);
  assert.ok(edge.dx >= 0 && edge.dx < 0.01);
});

test("mergeAxis：鍵盤和搖桿加起來，限制在 -1～1", () => {
  assert.equal(mergeAxis(1, 0.5), 1);
  assert.equal(mergeAxis(-1, -1), -1);
  assert.equal(mergeAxis(0, 0.4), 0.4);
  assert.equal(mergeAxis(1, -0.25), 0.75);
});

/** 直拿手機上底座的半徑大約 66px */
const BASE = 66;
const drag = (feel: StickFeel, ...xs: number[]) => {
  let at = { x: 0, y: 0 };
  let out = moveStick(at, xs[0], 0, BASE, feel);
  for (const x of xs) {
    out = moveStick(at, x, 0, BASE, feel);
    at = { x: out.x, y: out.y };
  }
  return out.dx;
};

test("雷電的搖桿：推 26px 就全速，輕輕推也馬上有反應", () => {
  assert.equal(drag(RAIDEN_FEEL, 26), 1);
  assert.ok(drag(RAIDEN_FEEL, 10) > 0.4, `推 10px：${drag(RAIDEN_FEEL, 10)}`);
  assert.equal(drag(RAIDEN_FEEL, 2), 0, "手指微微晃動不會飄");
});

test("雷電的搖桿：推得再遠，往回 40px 就已經反方向飛", () => {
  assert.ok(drag(RAIDEN_FEEL, 60, 120, 80) < -0.2, `${drag(RAIDEN_FEEL, 60, 120, 80)}`);
  assert.equal(drag(RAIDEN_FEEL, 60, 120, 60), -1);
});

test("城市的搖桿手感不變：約 36px 推到底，滑超過 76px 底座才跟著走", () => {
  assert.ok(drag(CITY_FEEL, 34) < 1);
  assert.equal(drag(CITY_FEEL, 37), 1);
  assert.equal(moveStick({ x: 0, y: 0 }, 75, 0, BASE, CITY_FEEL).x, 0);
  assert.ok(moveStick({ x: 0, y: 0 }, 90, 0, BASE, CITY_FEEL).x > 0);
});

test("moveStick：搖桿頭不會跑出行程，斜推方向不變", () => {
  const s = moveStick({ x: 0, y: 0 }, 30, -30, BASE, RAIDEN_FEEL);
  assert.ok(Math.hypot(s.kx, s.ky) <= BASE * RAIDEN_FEEL.travel + 1e-9);
  assert.ok(close(s.dx, -s.dy) && close(Math.hypot(s.dx, s.dy), 1));
});

test("mergeAxis：搖桿可以比鍵盤快，但不會超過搖桿自己的上限", () => {
  assert.ok(close(mergeAxis(0, 1, 1.4), 1.4));
  assert.ok(close(mergeAxis(1, 1, 1.4), 1.4));
  assert.equal(mergeAxis(1, 0, 1.4), 1);
});
