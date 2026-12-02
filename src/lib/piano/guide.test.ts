import { test } from "node:test";
import assert from "node:assert/strict";
import { ASSIST_AFTER, createGuide, guidePress, guideProgress, guideTarget } from "./guide.ts";

test("彈對亮著的鍵就往下一個音，全部彈完就結束", () => {
  let g = createGuide([60, 62, 64]);
  assert.equal(guideTarget(g), 60);
  assert.equal(guideProgress(g), 0);

  let r = guidePress(g, 60);
  assert.deepEqual([r.hit, r.assist, r.finished], [true, null, false]);
  g = r.state;
  assert.equal(guideTarget(g), 62);

  g = guidePress(g, 62).state;
  r = guidePress(g, 64);
  assert.deepEqual([r.hit, r.finished], [true, true]);
  assert.equal(guideTarget(r.state), null);
  assert.equal(guideProgress(r.state), 1);
});

test("彈錯不扣分、進度不會倒退", () => {
  const g = createGuide([60, 62]);
  const r = guidePress(g, 71);
  assert.deepEqual([r.hit, r.assist, r.finished], [false, null, false]);
  assert.equal(r.state.index, 0);
  assert.equal(guideTarget(r.state), 60);
});

test(`連續彈錯 ${ASSIST_AFTER} 次，鋼琴幫忙彈那個音並往下走`, () => {
  let g = createGuide([60, 62]);
  for (let i = 0; i < ASSIST_AFTER - 1; i++) {
    const r = guidePress(g, 70);
    assert.equal(r.assist, null);
    g = r.state;
  }
  const r = guidePress(g, 70);
  assert.equal(r.assist, 60);
  assert.equal(r.hit, false);
  assert.equal(r.state.index, 1);
  assert.equal(r.state.misses, 0);
});

test("彈對之後彈錯次數重新算", () => {
  let g = createGuide([60, 62, 64]);
  g = guidePress(g, 70).state;
  g = guidePress(g, 70).state;
  g = guidePress(g, 60).state;
  assert.equal(g.misses, 0);
  assert.equal(guidePress(g, 70).assist, null);
});

test("整隻手亂拍也一定彈得完整首歌", () => {
  const notes = [60, 60, 67, 67, 69, 69, 67];
  let g = createGuide(notes);
  let presses = 0;
  let finished = false;
  while (!finished && presses < 1000) {
    const r = guidePress(g, 61 + (presses % 3));
    g = r.state;
    finished = r.finished;
    presses++;
  }
  assert.ok(finished);
  assert.equal(presses, notes.length * ASSIST_AFTER);
});

test("彈完之後再按不會出錯", () => {
  const done = guidePress(createGuide([60]), 60).state;
  const r = guidePress(done, 60);
  assert.equal(r.finished, true);
  assert.equal(r.state, done);
  assert.equal(guideProgress(createGuide([])), 1);
});
