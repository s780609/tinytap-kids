import { test } from "node:test";
import assert from "node:assert/strict";
import { DAY_TICKS, skyAt } from "./sky.ts";

test("天空一開始是白天、半天後是夜晚", () => {
  const day = skyAt(0);
  assert.equal(day.night, 0);
  assert.equal(day.body, "sun");
  const night = skyAt(DAY_TICKS * 0.55);
  assert.equal(night.night, 1);
  assert.equal(night.body, "moon");
  assert.notEqual(day.top, night.top);
});

test("天空顏色慢慢變，不會突然跳一格", () => {
  const channels = (s: string) => s.match(/\d+/g)!.map(Number);
  for (let tick = 0; tick < DAY_TICKS; tick += 30) {
    const a = skyAt(tick);
    const b = skyAt(tick + 30);
    assert.match(a.top, /^rgb\(\d+,\d+,\d+\)$/);
    assert.match(a.bottom, /^rgb\(\d+,\d+,\d+\)$/);
    assert.ok(a.night >= 0 && a.night <= 1);
    assert.ok(a.arc >= 0 && a.arc < 1);
    const ca = channels(a.top);
    const cb = channels(b.top);
    for (let i = 0; i < 3; i++) assert.ok(Math.abs(ca[i] - cb[i]) <= 14);
  }
});

test("過了一整天回到原點", () => {
  assert.deepEqual(skyAt(DAY_TICKS * 3 + 120), skyAt(120));
  assert.deepEqual(skyAt(-DAY_TICKS + 120), skyAt(120));
});
