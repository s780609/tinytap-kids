import { test } from "node:test";
import assert from "node:assert/strict";
import { hintPiece, nearestPiece, onBoard } from "./assist.ts";

test("nearestPiece：按在碎片旁邊一點點也拿得到，挑最近的，拼好的不算", () => {
  const tray = [{ x: 0, y: 0 }, { x: 60, y: 0 }, undefined, { x: 0, y: 80 }];
  const placed = [false, false, false, false];
  assert.equal(nearestPiece(20, 30, tray, placed, 40, 60, 10), 0);
  // 兩片中間偏右：拿右邊那片
  assert.equal(nearestPiece(52, 30, tray, placed, 40, 60, 12), 1);
  assert.equal(nearestPiece(49, 30, tray, placed, 40, 60, 12), 0);
  // 太遠就是沒按到
  assert.equal(nearestPiece(130, 30, tray, placed, 40, 60, 12), null);
  assert.equal(nearestPiece(20, 30, tray, [true, false, false, false], 40, 60, 10), null);
});

test("hintPiece：放錯最多次的先提示，沒放錯過就照托盤順序；拼完沒有提示", () => {
  assert.equal(hintPiece([2, 0, 1], [false, false, false], [0, 0, 0]), 2);
  assert.equal(hintPiece([2, 0, 1], [false, false, true], [0, 0, 0]), 0);
  assert.equal(hintPiece([2, 0, 1], [false, false, false], [0, 3, 1]), 1);
  assert.equal(hintPiece([2, 0, 1], [false, true, false], [1, 3, 1]), 2);
  assert.equal(hintPiece([1, 0], [true, true], [0, 0]), null);
});

test("onBoard：碎片中心在拼板裡才算放在拼板上", () => {
  const b = { x: 10, y: 20, size: 100 };
  assert.ok(onBoard(10, 20, b) && onBoard(110, 120, b));
  assert.ok(!onBoard(9, 50, b) && !onBoard(50, 121, b));
});
