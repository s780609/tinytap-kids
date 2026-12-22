import { test } from "node:test";
import assert from "node:assert/strict";
import { MEMORY_DIFFICULTIES, bestGrid, buildDeck, pairsFor, splitRows } from "./deck.ts";

const seeded = (seed: number) => () => {
  seed = (seed * 1664525 + 1013904223) % 4294967296;
  return seed / 4294967296;
};

test("buildDeck：挑 pairs 種、每種剛好兩張", () => {
  const ids = ["a", "b", "c", "d", "e", "f", "g", "h", "i", "j"];
  const deck = buildDeck(ids, 6, seeded(1));
  assert.equal(deck.length, 12);
  const counts = new Map<string, number>();
  for (const k of deck) counts.set(k, (counts.get(k) ?? 0) + 1);
  assert.equal(counts.size, 6);
  for (const [k, n] of counts) {
    assert.equal(n, 2);
    assert.ok(ids.includes(k));
  }
});

test("buildDeck：每次挑的種類與順序不一樣；圖不夠時就全部用上", () => {
  const ids = Array.from({ length: 12 }, (_, i) => `x${i}`);
  const a = buildDeck(ids, 6, seeded(1)).join();
  const b = buildDeck(ids, 6, seeded(2)).join();
  assert.notEqual(a, b);
  assert.equal(buildDeck(["a", "b", "c"], 6, seeded(3)).length, 6);
});

test("難度：每一關都是簡單 8 對、普通 10 對、困難 12 對；圖不夠就全用上", () => {
  const [easy, normal, hard] = MEMORY_DIFFICULTIES;
  assert.equal(easy.peekMs, 1000);
  assert.ok(easy.peekMs > normal.peekMs && normal.peekMs > hard.peekMs);
  // 越難，開頭先看一眼的時間越短
  assert.ok(easy.lookMs > normal.lookMs && normal.lookMs > hard.lookMs && hard.lookMs >= 2000);
  assert.deepEqual([easy, normal, hard].map((d) => pairsFor(40, d)), [8, 10, 12]);
  assert.equal(pairsFor(9, hard), 9);
});

test("bestGrid：直向排 4 欄、橫向排成寬的；放得下而且不會超出", () => {
  const portrait = bestGrid(24, 380, 660, 8);
  assert.equal(portrait.cols, 4);
  const landscape = bestGrid(24, 800, 300, 8);
  assert.ok(landscape.cols >= 8, `橫向排了 ${landscape.cols} 欄`);
  for (const [n, w, h] of [
    [12, 380, 660],
    [16, 800, 300],
    [24, 800, 300],
    [24, 1000, 700],
  ]) {
    const g = bestGrid(n, w, h, 8);
    assert.ok(g.cols * g.rows >= n);
    assert.ok(g.cols * g.w + (g.cols - 1) * 8 <= w, `${n} 張寬度超出`);
    assert.ok(g.rows * g.h + (g.rows - 1) * 8 <= h, `${n} 張高度超出`);
  }
  // 12 張在正方形空間：4×3 或 3×4，不要 5 欄留 3 個空格
  const sq = bestGrid(12, 400, 400, 8);
  assert.equal(sq.cols * sq.rows, 12);
});

test("bestGrid：手機直向 20 / 24 張每列都滿；16 張排成 3-3-2-2-3-3，牌比 4×4 大很多", () => {
  // iPhone 直向的牌桌大約 366×740
  for (const [n, cols] of [
    [20, 4],
    [24, 4],
  ]) {
    const g = bestGrid(n, 366, 740, 8);
    assert.equal(g.cols * g.rows, n, `${n} 張排成 ${g.cols}×${g.rows}，最後一列不滿`);
    assert.equal(g.cols, cols);
  }
  const g = bestGrid(16, 366, 740, 8);
  assert.deepEqual(g.rowSizes, [3, 3, 2, 2, 3, 3]);
  assert.ok(Math.min(g.w, g.h) >= 110, `牌只有 ${g.w}×${g.h}`);
  // 矮一點的手機放不下六列大牌，就維持 4×4，用直的牌把高度用掉
  const small = bestGrid(16, 336, 530, 8);
  assert.deepEqual(small.rowSizes, [4, 4, 4, 4]);
  assert.ok(small.h > small.w);
});

test("bestGrid：橫拿手機牌的短邊至少 75px", () => {
  for (const [w, h] of [
    [640, 336],
    [740, 366],
  ]) {
    for (const n of [16, 20, 24]) {
      const g = bestGrid(n, w, h, 8);
      assert.equal(g.rowSizes.reduce((a, b) => a + b, 0), n);
      assert.ok(Math.min(g.w, g.h) >= 75, `${w}×${h} ${n} 張：${g.w}×${g.h}`);
    }
  }
});

test("bestGrid：牌不會太扁也不會太長；空間是 0 時不會壞掉", () => {
  for (const n of [16, 20, 24]) {
    for (const [w, h] of [[366, 740], [740, 366], [1000, 660], [660, 1000]]) {
      const g = bestGrid(n, w, h, 8);
      assert.ok(g.h / g.w > 0.85 && g.h / g.w <= 1.41, `${n} 張在 ${w}×${h}：${g.w}×${g.h}`);
    }
  }
  assert.equal(bestGrid(16, 0, 0, 8).w, 0);
});

test("bestGrid：排滿會讓牌小太多時，寧可每列差一張", () => {
  // 14 張只能排成 2×7 或 7×2，在正方形空間裡牌會小很多
  const g = bestGrid(14, 400, 400, 8);
  assert.ok(Math.min(g.w, g.h) > 80, `牌太小：${g.w}×${g.h}`);
});

test("splitRows：加起來等於總數、相差最多一張，做得到就上下對稱", () => {
  assert.deepEqual(splitRows(16, 6), [3, 3, 2, 2, 3, 3]);
  assert.deepEqual(splitRows(16, 3), [5, 6, 5]);
  assert.deepEqual(splitRows(20, 3), [7, 6, 7]);
  for (let n = 1; n <= 30; n++) {
    for (let r = 1; r <= n; r++) {
      const rows = splitRows(n, r);
      assert.equal(rows.length, r);
      assert.equal(rows.reduce((a, b) => a + b, 0), n, `${n} 張 ${r} 列：${rows}`);
      assert.ok(Math.max(...rows) - Math.min(...rows) <= 1, `${n} 張 ${r} 列：${rows}`);
    }
  }
});
