import { test } from "node:test";
import assert from "node:assert/strict";
import { bubbles, confetti, hearts, isUnderwater, splash, stepEffects, updateEffects } from "./effects.ts";

const seeded = (seed: number) => () => {
  seed = (seed * 1664525 + 1013904223) % 4294967296;
  return seed / 4294967296;
};

test("stepEffects 跟 updateEffects 結果一樣，但直接改原本的陣列", () => {
  const make = () => [...splash(100, 100, 1, seeded(1)), ...bubbles(50, 60, 5, seeded(2)), ...confetti(300, 10, seeded(3))];
  let a = make();
  const b = make();
  const same = b;
  for (let i = 0; i < 90; i++) {
    a = updateEffects(a, 1 / 60);
    stepEffects(b, 1 / 60);
  }
  assert.equal(b, same);
  assert.ok(b.length > 0 && b.length < make().length, "有些結束了、有些還在");
  assert.deepEqual(b, a);
  for (let i = 0; i < 600; i++) stepEffects(b, 1 / 60);
  assert.equal(b.length, 0);
});

test("愛心：往上飄，過一下就消失", () => {
  const list = hearts(100, 200, 3, seeded(4));
  assert.equal(list.length, 3);
  assert.ok(list.every((e) => e.kind === "heart" && e.y === 200 && e.vy < 0));
  stepEffects(list, 0.5);
  assert.ok(list.every((e) => e.y < 200));
  stepEffects(list, 2);
  assert.equal(list.length, 0);
});

test("漣漪、泡泡、墨汁畫在水裡，其他的在水面上", () => {
  const kinds = [...splash(0, 0, 1, seeded(5)), ...bubbles(0, 0, 1, seeded(6)), ...hearts(0, 0, 1, seeded(7))];
  for (const e of kinds) assert.equal(isUnderwater(e), e.kind === "ripple" || e.kind === "bubble");
});
