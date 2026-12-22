import { test } from "node:test";
import assert from "node:assert/strict";
import { BATH_STEPS, ENOUGH, SPOTS, bathStep, newBath, rub, type BathState } from "./bath.ts";

const fresh = () => newBath(null, () => 0);
/** 一個一個摸到這一步做完 */
function finishStep(s: BathState): BathState {
  const step = bathStep(s);
  for (const p of SPOTS) {
    if (bathStep(s) !== step) break;
    s = rub(s, p, p);
  }
  return s;
}

test("抹泡泡 → 沖水 → 擦乾，順序固定，最後乾淨", () => {
  let s = fresh();
  for (const step of BATH_STEPS) {
    assert.equal(bathStep(s), step);
    s = finishStep(s);
  }
  assert.equal(bathStep(s), null);
  assert.equal(rub(s, SPOTS[0], SPOTS[0]), s, "乾淨了再摸不變");
});

test("摸在身體外面、摸過的地方：不變", () => {
  const s = fresh();
  assert.equal(rub(s, { x: -80, y: 0 }, { x: -80, y: 200 }), s);
  const once = rub(s, SPOTS[0], SPOTS[0]);
  assert.notEqual(once, s);
  assert.equal(rub(once, SPOTS[0], SPOTS[0]), once);
});

test("手指滑很快，中間經過的地方也算", () => {
  const s = rub(fresh(), { x: -20, y: 76 }, { x: 220, y: 76 });
  assert.equal(s.spots[3], 1);
  assert.equal(s.spots[4], 1);
});

test("摸過大半，剩下的自動好；一次不會跳過一步", () => {
  let s = fresh();
  let n = 0;
  for (const p of SPOTS) {
    if (bathStep(s) !== "soap") break;
    s = rub(s, p, p);
    n++;
  }
  assert.ok(n <= Math.ceil(SPOTS.length * ENOUGH));
  assert.ok(s.spots.every((v) => v === 1));
  s = rub(s, { x: 100, y: -40 }, { x: 100, y: 180 });
  assert.ok(s.spots.every((v) => v <= 2));
});

test("蓮蓬頭的水往下沖：上面不會濕，下面會", () => {
  const foam = { ...fresh(), spots: SPOTS.map(() => 1) };
  const s = rub(foam, { x: 48, y: 76 }, { x: 48, y: 76 });
  assert.equal(s.spots[8], 2, "正下方的手");
  assert.equal(s.spots[0], 1, "上面的頭");
  assert.equal(s.spots[9], 1, "另一邊的手");
});

test("下一隻不會是同一隻", () => {
  for (let i = 0; i < 20; i++) assert.notEqual(newBath("bear", () => i / 20).pal, "bear");
});
