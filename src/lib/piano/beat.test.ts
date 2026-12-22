import { test } from "node:test";
import assert from "node:assert/strict";
import { BEAT_PATTERN, beatSteps } from "./beat.ts";

test("一段一段往前排，每一格剛好響一次、間隔一樣", () => {
  const all: number[] = [];
  let next = 0;
  for (let now = 10; now < 20; now += 0.1) {
    for (const s of beatSteps(10, 120, next, now, now + 0.25)) {
      assert.equal(s.time, 10 + s.step * 0.25);
      assert.equal(s.hits, BEAT_PATTERN[s.step % BEAT_PATTERN.length]);
      all.push(s.step);
      next = s.step + 1;
    }
  }
  assert.deepEqual(all, all.map((_, i) => i));
  assert.ok(all.length >= 40);
});

test("切到背景再回來，不會把落後的鼓點一口氣全部打出來", () => {
  const steps = beatSteps(0, 120, 3, 60, 60.3);
  assert.ok(steps.length <= 2);
  assert.ok(steps.every((s) => s.time >= 60 - 1e-6));
});
