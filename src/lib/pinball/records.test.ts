import { test } from "node:test";
import assert from "node:assert/strict";
import { isNewBest, parseBestScore } from "./records.ts";

test("最高分：沒有紀錄、壞掉的字串、負數都當作 0", () => {
  assert.equal(parseBestScore(null), 0);
  assert.equal(parseBestScore(""), 0);
  assert.equal(parseBestScore("abc"), 0);
  assert.equal(parseBestScore("-50"), 0);
  assert.equal(parseBestScore("12345"), 12345);
  assert.equal(parseBestScore("12.9"), 12);
});

test("比紀錄高才是新紀錄，0 分不算", () => {
  assert.equal(isNewBest(100, 0), true);
  assert.equal(isNewBest(0, 0), false);
  assert.equal(isNewBest(500, 500), false);
  assert.equal(isNewBest(501, 500), true);
});
