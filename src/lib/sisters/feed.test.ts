import { test } from "node:test";
import assert from "node:assert/strict";
import { FAVORITE, FULL, eat, isFull, newGuest } from "./feed.ts";
import type { PalId } from "./pals.ts";

/** 可以重現的亂數 */
function seeded(n: number) {
  let s = n >>> 0;
  return () => (s = (s * 1664525 + 1013904223) >>> 0) / 2 ** 32;
}

test("桌上三樣都不一樣，剛坐下時一定有最愛的", () => {
  for (let i = 0; i < 200; i++) {
    const s = newGuest(null, seeded(i));
    assert.equal(new Set(s.slots.map((x) => x.food)).size, 3);
    assert.ok(s.slots.some((x) => x.food === FAVORITE[s.pal]));
  }
});

test("最愛的不會每次都在同一格", () => {
  const at = new Set<number>();
  for (let i = 0; i < 60; i++) {
    const s = newGuest(null, seeded(i * 977));
    at.add(s.slots.findIndex((x) => x.food === FAVORITE[s.pal]));
  }
  assert.equal(at.size, 3);
});

test("吃了馬上補一樣新的，三樣還是不一樣，也不會馬上補同一樣", () => {
  const rand = seeded(7);
  let s = newGuest(null, rand);
  for (let i = 0; i < FULL; i++) {
    const { key, food } = s.slots[i % 3];
    const r = eat(s, key, rand);
    assert.equal(r.food, food);
    assert.equal(r.favorite, food === FAVORITE[s.pal]);
    s = r.state;
    assert.equal(new Set(s.slots.map((x) => x.food)).size, 3);
    assert.notEqual(s.slots[i % 3].food, food);
    assert.ok(!s.slots.some((x) => x.key === key));
  }
  assert.ok(isFull(s));
});

test("兩根手指同時餵：同一樣只算一次；飽了再吃不變", () => {
  const rand = seeded(3);
  const s = newGuest(null, rand);
  const once = eat(s, s.slots[0].key, rand).state;
  const twice = eat(once, s.slots[0].key, rand);
  assert.equal(twice.food, null);
  assert.equal(twice.state, once);
  const full = { ...s, eaten: FULL };
  assert.equal(eat(full, full.slots[1].key, rand).state, full);
});

test("下一隻不會是同一隻", () => {
  let prev: PalId | null = null;
  const rand = seeded(11);
  for (let i = 0; i < 100; i++) {
    const s = newGuest(prev, rand);
    assert.notEqual(s.pal, prev);
    prev = s.pal;
  }
});
