import { test } from "node:test";
import assert from "node:assert/strict";
import { BOXES, HOLE, PUT_H, PUT_W, THINGS, allIn, boxOf, goesTo, newPut, putIn, type PutState } from "./put.ts";

test("四種容器輪流，動物不會連續同一隻", () => {
  for (const r of [0, 0.4, 0.99]) {
    let s = newPut(null, () => r);
    const seen = [s.box];
    for (let i = 0; i < 7; i++) {
      const next = newPut(s, () => r);
      assert.notEqual(next.pal, s.pal);
      s = next;
      seen.push(s.box);
    }
    assert.deepEqual(seen, [...BOXES, ...BOXES].map((b) => b.id));
  }
});

test("每一輪的東西數量對、除了金幣都不重複", () => {
  for (const r of [0, 0.3, 0.7, 0.999]) {
    let s: PutState | null = null;
    for (const b of BOXES) {
      s = newPut(s, () => r);
      assert.equal(s.things.length, b.count);
      assert.equal(new Set(s.things.map((t) => t.key)).size, b.count);
      if (b.id !== "bank") assert.equal(new Set(s.things.map((t) => t.id)).size, b.count);
      for (const t of s.things) assert.ok(THINGS[t.id]);
    }
  }
});

test("放進去：什麼順序都可以，同一個不會放兩次，全部放完才算滿", () => {
  let s = newPut(null, () => 0);
  for (const key of [3, 0, 4, 1]) {
    s = putIn(s, key);
    assert.equal(putIn(s, key), s);
    assert.ok(!allIn(s));
  }
  assert.equal(putIn(s, 99), s);
  s = putIn(s, 2);
  assert.ok(allIn(s));
  assert.deepEqual(s.order, [3, 0, 4, 1, 2]);
});

test("形狀各有自己的洞，位置都在圖裡面", () => {
  const shapes = boxOf("shapes").pool;
  assert.equal(new Set(shapes.map((id) => JSON.stringify(HOLE[id]))).size, shapes.length);
  let s: PutState | null = null;
  for (let i = 0; i < BOXES.length; i++) {
    s = newPut(s, () => 0.5);
    for (const t of s.things) {
      const p = goesTo(s, t.id);
      assert.ok(p.x > 0 && p.x < PUT_W && p.y > 0 && p.y < PUT_H);
    }
  }
});
