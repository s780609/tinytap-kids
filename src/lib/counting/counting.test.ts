import { test } from "node:test";
import assert from "node:assert/strict";
import {
  KINDS,
  LEVELS,
  MAX_ITEMS,
  ROUNDS_PER_LEVEL,
  addStar,
  arrange,
  askText,
  cheerText,
  fitSize,
  itemTotal,
  completeLevel,
  countPhrase,
  dotRows,
  emptyProgress,
  getKind,
  getLevel,
  layoutRows,
  makeOptions,
  makeRound,
  nextLevelId,
  numberWord,
  parseProgress,
  roundKey,
  stickerCount,
} from "./counting.ts";
import type { Round } from "./counting.ts";

/** 每一關用很多個種子各出一輪題目 */
function sample(levelId: (typeof LEVELS)[number]["id"], n = 300): Round[] {
  const level = getLevel(levelId);
  const out: Round[] = [];
  for (let seed = 1; seed <= n; seed++) {
    const state = { seed: seed * 7919 };
    let prev: Round | null = null;
    for (let i = 0; i < ROUNDS_PER_LEVEL; i++) {
      prev = makeRound(level, state, prev);
      out.push(prev);
    }
  }
  return out;
}

test("東西與關卡：id 不重複，貼紙都是有圖的東西", () => {
  assert.equal(new Set(KINDS.map((k) => k.id)).size, KINDS.length);
  assert.equal(new Set(LEVELS.map((l) => l.id)).size, LEVELS.length);
  assert.equal(new Set(LEVELS.map((l) => l.sticker)).size, LEVELS.length, "每一關的貼紙不一樣");
  for (const l of LEVELS) {
    assert.ok(getKind(l.sticker));
    assert.ok(l.min >= 1 && l.max <= MAX_ITEMS && l.min < l.max, l.id);
  }
});

test("第一關跟原本一樣：1～5 個、三個選項都在 1～5", () => {
  assert.equal(LEVELS[0].id, "count5");
  const seen = new Set<number>();
  for (const r of sample("count5")) {
    assert.equal(r.mode, "count");
    if (r.mode !== "count") continue;
    seen.add(r.count);
    assert.ok(r.count >= 1 && r.count <= 5);
    assert.equal(r.options.length, 3);
    assert.ok(r.options.every((o) => o >= 1 && o <= 5));
  }
  assert.deepEqual([...seen].sort(), [1, 2, 3, 4, 5]);
});

test("數字唸法與量詞", () => {
  assert.equal(numberWord(1), "一");
  assert.equal(numberWord(10), "十");
  assert.equal(numberWord(11), "11");
  assert.equal(countPhrase(2, getKind("apple")), "兩顆蘋果");
  assert.equal(countPhrase(5, getKind("duck")), "五隻小鴨");
  assert.equal(countPhrase(10, getKind("car")), "十輛車車");
});

test("layoutRows：加起來等於總數，每排最多 5 個，最多兩排", () => {
  assert.deepEqual(layoutRows(0), []);
  assert.deepEqual(layoutRows(3), [3]);
  assert.deepEqual(layoutRows(4), [2, 2]);
  assert.deepEqual(layoutRows(5), [3, 2]);
  assert.deepEqual(layoutRows(10), [5, 5]);
  for (let n = 1; n <= MAX_ITEMS; n++) {
    const rows = layoutRows(n);
    assert.equal(rows.reduce((a, b) => a + b, 0), n);
    assert.ok(rows.length <= 2 && rows.every((r) => r >= 1 && r <= 5), `n=${n}`);
  }
  assert.deepEqual(layoutRows(12), [5, 5, 2]);
});

test("makeOptions：含正確答案、不重複、都在範圍內；near 會挑最接近的", () => {
  for (let seed = 1; seed <= 200; seed++) {
    const state = { seed };
    const answer = 1 + (seed % 10);
    const opts = makeOptions(state, answer, 1, 10, 3, seed % 2 === 0);
    assert.equal(opts.length, 3);
    assert.equal(new Set(opts).size, 3);
    assert.ok(opts.includes(answer));
    assert.ok(opts.every((o) => o >= 1 && o <= 10));
  }
  const near = makeOptions({ seed: 5 }, 7, 1, 10, 3, true).sort((a, b) => a - b);
  assert.deepEqual(near, [6, 7, 8]);
  // 範圍裡的數字不夠時，有幾個給幾個
  assert.deepEqual(makeOptions({ seed: 1 }, 1, 1, 2).sort(), [1, 2]);
});

test("每一關的題目都在範圍內，答案正確", () => {
  for (const level of LEVELS) {
    for (const r of sample(level.id, 120)) {
      assert.equal(r.mode, level.mode);
      assert.ok(getKind(r.mode === "compare" ? r.left.kind : r.kind));
      switch (r.mode) {
        case "count":
          assert.ok(r.count >= level.min && r.count <= level.max, level.id);
          assert.equal(r.answer, r.count);
          assert.ok(r.options.includes(r.answer));
          assert.equal(new Set(r.options).size, 3);
          break;
        case "compare": {
          const { left, right } = r;
          for (const side of [left, right]) assert.ok(side.count >= level.min && side.count <= level.max);
          assert.notEqual(left.kind, right.kind);
          assert.notEqual(left.count, right.count);
          if (level.max <= 5) assert.ok(Math.abs(left.count - right.count) >= 2, "5 以內至少差 2 個");
          assert.equal(r.answer, left.count > right.count ? "left" : "right");
          break;
        }
        case "give":
          assert.ok(r.target >= level.min && r.target <= level.max, level.id);
          assert.ok(r.pile > r.target, "桌上一定有多的");
          assert.ok(r.pile <= MAX_ITEMS);
          break;
        case "plus":
          assert.equal(r.a + r.b, r.answer);
          assert.ok(r.a >= 1 && r.b >= 1 && r.a <= 5 && r.b <= 5, `${r.a}+${r.b}`);
          assert.ok(r.answer >= level.min && r.answer <= level.max);
          if (level.id === "plus1") assert.equal(r.b, 1);
          assert.ok(r.options.includes(r.answer));
          assert.ok(r.options.every((o) => o >= 1 && o <= 10));
          assert.equal(new Set(r.options).size, 3);
          break;
      }
    }
  }
});

test("同樣的種子出一樣的題目；連續兩題不重複", () => {
  for (const level of LEVELS) {
    const a = makeRound(level, { seed: 42 });
    const b = makeRound(level, { seed: 42 });
    assert.deepEqual(a, b);
  }
  for (const level of LEVELS) {
    const state = { seed: 99 };
    let prev: Round | null = null;
    for (let i = 0; i < 200; i++) {
      const r = makeRound(level, state, prev);
      if (prev) assert.notEqual(roundKey(r), roundKey(prev), level.id);
      prev = r;
    }
  }
});

test("nextLevelId：照順序，最後一關沒有下一關", () => {
  assert.equal(nextLevelId("count5"), "more5");
  assert.equal(nextLevelId(LEVELS[LEVELS.length - 1].id), null);
});

test("進度：星星、貼紙、壞掉的資料", () => {
  let p = emptyProgress();
  assert.equal(p.last, "count5");
  assert.equal(stickerCount(p), 0);
  p = addStar(addStar(p));
  p = completeLevel(p, "count5");
  p = completeLevel(p, "count5");
  p = completeLevel(p, "more5");
  assert.equal(p.stars, 2);
  assert.equal(p.done.count5, 2);
  assert.equal(stickerCount(p), 2);
  // 存檔再讀回來一樣
  assert.deepEqual(parseProgress(JSON.parse(JSON.stringify({ ...p, last: "give5" }))), { ...p, last: "give5" });

  assert.deepEqual(parseProgress(null), emptyProgress());
  assert.deepEqual(parseProgress("x"), emptyProgress());
  assert.deepEqual(parseProgress({ stars: -3, done: { count5: "a", nope: 4, more5: 2.7 }, last: "zzz" }), {
    stars: 0,
    done: { more5: 2 },
    last: "count5",
  });
});

test("fitSize：放得下、有上下限", () => {
  assert.equal(fitSize(500, 100, 5, 1), 80);
  assert.equal(fitSize(1000, 1000, 1, 1), 120);
  assert.equal(fitSize(50, 50, 5, 2), 28);
  assert.equal(fitSize(0, 300, 3, 1), 28);
  for (const [w, h, c, r] of [
    [350, 300, 5, 2],
    [480, 240, 5, 2],
    [200, 150, 3, 2],
  ]) {
    const s = fitSize(w, h, c, r);
    assert.ok(s * c <= w && s * r <= h, `${w}x${h}`);
  }
});

test("arrange：放得下、每排最多 5 個；直的框會多排幾排，東西比兩排的大", () => {
  for (let n = 1; n <= MAX_ITEMS; n++) {
    for (const [w, h] of [[336, 300], [366, 470], [600, 260], [150, 180], [800, 560]]) {
      const { rows, size } = arrange(n, w, h);
      assert.equal(rows.reduce((a, b) => a + b, 0), n);
      assert.ok(rows.every((r) => r >= 1 && r <= 5), `n=${n} ${rows}`);
      assert.ok(size * Math.max(...rows) <= w && size * rows.length <= h, `n=${n} ${w}×${h}`);
      assert.ok(size >= fitSize(w, h, Math.max(...layoutRows(n)), layoutRows(n).length) * 0.95, `n=${n} ${w}×${h} 比排兩排的小`);
    }
  }
  assert.deepEqual(arrange(3, 366, 470).rows, [2, 1]);
  assert.deepEqual(arrange(3, 600, 260).rows, [3]);
  assert.ok(arrange(10, 366, 470).rows.length >= 3);
  // 還沒量到大小時不會壞掉
  assert.equal(arrange(4, 0, 0).size, 28);
});

test("dotRows：點點的數量就是那個數字，一排最多 5 個", () => {
  for (let n = 0; n <= 10; n++) {
    const rows = dotRows(n);
    assert.equal(rows.reduce((a, b) => a + b, 0), n);
    assert.ok(rows.length <= 2 && rows.every((r) => r >= 1 && r <= 5));
  }
  assert.deepEqual(dotRows(7), [5, 2]);
});

test("askText／cheerText：題目與答對時唸的話", () => {
  const count: Round = { mode: "count", kind: "duck", count: 3, answer: 3, options: [2, 3, 4] };
  assert.equal(askText(count), "有幾隻小鴨？");
  assert.equal(cheerText(count), "三隻小鴨！");
  const give: Round = { mode: "give", kind: "cookie", target: 2, pile: 4 };
  assert.equal(askText(give), "拿兩塊餅乾放到盤子上");
  assert.equal(askText(give, true), "拿 2 塊餅乾放到盤子上");
  assert.equal(cheerText(give), "拿好了，兩塊餅乾！");
  const plus: Round = { mode: "plus", kind: "star", a: 3, b: 1, answer: 4, options: [3, 4, 5] };
  assert.equal(askText(plus), "一共有幾顆星星？");
  assert.equal(cheerText(plus), "三加一等於四！");
  const cmp: Round = { mode: "compare", left: { kind: "fish", count: 5 }, right: { kind: "car", count: 2 }, answer: "left" };
  assert.equal(askText(cmp), "哪一邊比較多？");
  assert.equal(cheerText(cmp), "對！五條小魚比較多！");
  assert.equal(itemTotal(cmp), 7);
  assert.equal(itemTotal(give), 4);
  assert.equal(itemTotal(plus), 4);
  // 每一關出的題目都有字可以唸
  for (const l of LEVELS) for (const r of sample(l.id, 20)) assert.ok(askText(r).length > 0 && cheerText(r).length > 0);
});
