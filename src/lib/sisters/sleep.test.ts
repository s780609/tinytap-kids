import { test } from "node:test";
import assert from "node:assert/strict";
import { BOOKS, DARK, LOUD, LULLABY, NEW_SLEEP, PATS, SLEEP_STEPS, TEETH, brush, hugToy, lightOff, openBook, pat, stepOf, tuckIn, turnPage, wearPajama, type SleepState, type SleepStep } from "./sleep.ts";

const picked: SleepState = { ...NEW_SLEEP, pal: "bear" };
const brushAll = (s: SleepState) => {
  let t = s;
  for (let n = 0; n < 40 && stepOf(t) === "brush"; n++) for (const p of TEETH) t = brush(t, p, p);
  return t;
};

test("一趟：照順序走到晚安，之後什麼都不會再動", () => {
  let s = NEW_SLEEP;
  const seen: SleepStep[] = [stepOf(s)];
  const mark = () => stepOf(s) !== seen.at(-1) && seen.push(stepOf(s));
  s = picked;
  mark();
  s = brushAll(s);
  mark();
  s = wearPajama(s, "star");
  assert.equal(stepOf(s), "dress", "還要挑娃娃");
  s = hugToy(s, "duck");
  mark();
  s = openBook(s, "fish");
  for (let i = 0; i < 4; i++) {
    assert.equal(stepOf(s), "book");
    s = turnPage(s);
  }
  mark();
  s = tuckIn(s);
  mark();
  s = lightOff(s);
  mark();
  for (let i = 0; i < PATS; i++) s = pat(s);
  mark();
  assert.deepEqual(seen, ["pick", ...SLEEP_STEPS, "night"]);
  for (const f of [pat, tuckIn, lightOff, turnPage]) assert.equal(f(s), s);
});

test("還沒輪到的步驟不會動", () => {
  for (const f of [pat, tuckIn, lightOff, turnPage]) assert.equal(f(picked), picked);
  assert.equal(wearPajama(picked, "dot"), picked);
  assert.equal(openBook(picked, "moon"), picked);
});

test("刷牙：刷過去才會乾淨，刷旁邊沒用，剩一顆自動好", () => {
  assert.equal(brush(picked, { x: 20, y: 20 }, { x: 180, y: 20 }), picked);
  const top = brush(picked, { x: 64, y: 98 }, { x: 136, y: 98 });
  assert.deepEqual(top.teeth.slice(0, 4), [1, 1, 1, 1]);
  assert.ok(top.teeth.slice(4).every((t) => t < 1));
  assert.equal(stepOf(brush(top, { x: 64, y: 116 }, { x: 112, y: 116 })), "dress");
  const once = brush(picked, TEETH[0], TEETH[0]);
  assert.ok(once.teeth[0] > 0 && once.teeth[0] < 1);
});

test("娃娃和睡衣先挑哪個都可以，書只能挑一次", () => {
  const s = brushAll(picked);
  assert.equal(stepOf(wearPajama(hugToy(s, "teddy"), "heart")), "book");
  const b = openBook(wearPajama(hugToy(s, "teddy"), "heart"), "moon");
  assert.equal(openBook(b, "train"), b);
  for (const x of BOOKS) assert.equal(x.pages.length, 4);
});

test("只會越來越暗、越來越小聲", () => {
  const order: SleepStep[] = ["pick", ...SLEEP_STEPS, "night"];
  for (let i = 1; i < order.length; i++) {
    assert.ok(DARK[order[i]] >= DARK[order[i - 1]]);
    assert.ok(LOUD[order[i]] <= LOUD[order[i - 1]]);
  }
  assert.ok(LULLABY.length > PATS);
});
