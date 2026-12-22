import { test } from "node:test";
import assert from "node:assert/strict";
import { voiceForAnimal } from "../piano/animalSets.ts";
import { BUBBLE_SETS, FORGIVE, MAX_TINY, TEAM, blow, ceilingOf, hit, lanesOf, nearestFree, newWorld, pop, resize, step } from "./bubbles.ts";

const SIZES = [
  [390, 640],
  [360, 440],
  [844, 280],
  [1024, 600],
];
const seq = () => {
  let n = 7;
  return () => (n = (n * 16807) % 2147483647) / 2147483647;
};

test("每組六隻，都有叫聲，三組不重複", () => {
  const all = BUBBLE_SETS.flatMap((s) => s.animals);
  assert.equal(new Set(all).size, all.length);
  for (const s of BUBBLE_SETS) assert.equal(s.animals.length, TEAM);
  for (const a of all) assert.ok(voiceForAnimal(a), a);
});

test("一開始就看得到泡泡；泡泡不會疊在一起、不會跑出左右", () => {
  for (const [w, h] of SIZES) {
    const rand = seq();
    const s = newWorld(w, h, BUBBLE_SETS[0], rand);
    assert.equal(s.bubbles.length, lanesOf(w));
    for (const b of s.bubbles) assert.ok(b.y < h && b.y > 0);
    for (let i = 0; i < 60 * 25; i++) {
      step(s, 1 / 60, rand);
      for (const b of s.bubbles) assert.ok(b.x - b.r >= -6 && b.x + b.r <= w + 6, `${w} ${b.x} ${b.r}`);
      assert.equal(new Set(s.bubbles.map((b) => b.lane)).size, s.bubbles.length);
    }
  }
});

test("泡泡不會飄出上面，也不會飄到返回鍵底下", () => {
  for (const [w, h] of SIZES) {
    const rand = seq();
    const s = newWorld(w, h, BUBBLE_SETS[0], rand);
    for (let i = 0; i < 60 * 40; i++) {
      step(s, 1 / 60, rand);
      for (const b of s.bubbles) {
        assert.ok(b.y >= ceilingOf(s, b) - 14, `${w} ${b.y}`);
        // 返回鍵大約佔左上角 68x68
        assert.ok(b.y - b.r > 0 && !(Math.hypot(Math.max(0, b.x - 68), Math.max(0, b.y - 62)) < b.r), `${w} ${b.x} ${b.y}`);
      }
    }
  }
});

test("沒戳到也不會不見，全部戳完剛好六隻", () => {
  for (const [w, h] of SIZES) {
    const rand = seq();
    const s = newWorld(w, h, BUBBLE_SETS[1], rand);
    for (let i = 0; i < 60 * 30; i++) step(s, 1 / 60, rand);
    assert.equal(s.bubbles.length + s.queue.length, TEAM, "放著不管一隻都不會少");
    const got: string[] = [];
    for (let i = 0; i < 60 * 60 && got.length < TEAM; i++) {
      step(s, 1 / 60, rand);
      const b = s.bubbles.find((x) => x.y < h - x.r);
      if (b && i % 20 === 0) got.push(pop(s, b.id)!.animal!);
    }
    assert.deepEqual([...got].sort(), [...BUBBLE_SETS[1].animals].sort());
    for (let i = 0; i < 120; i++) step(s, 1 / 60, rand);
    assert.equal(s.bubbles.length, 0);
  }
});

test("戳旁邊一點點也算；小泡泡蓋住時動物優先；滑過不戳小泡泡", () => {
  const s = newWorld(390, 640, BUBBLE_SETS[0], seq());
  const b = s.bubbles[0];
  assert.equal(hit(s, b.x + b.r + FORGIVE - 2, b.y)?.id, b.id);
  blow(s, b.x, b.y, seq());
  assert.equal(hit(s, b.x, b.y)?.id, b.id);
  blow(s, 5, 5, seq());
  assert.equal(hit(s, 5, 5)?.animal, null);
  assert.equal(hit(s, 5, 5, true), null);
  assert.equal(pop(s, 999), null);
});

test("小泡泡有上限，飄走就不見", () => {
  const rand = seq();
  const s = newWorld(390, 640, BUBBLE_SETS[0], rand);
  for (let i = 0; i < 40; i++) blow(s, 100, 300, rand);
  assert.equal(s.bubbles.filter((b) => !b.animal).length, MAX_TINY);
  for (let i = 0; i < 60 * 8; i++) step(s, 1 / 60, rand);
  assert.equal(s.bubbles.filter((b) => !b.animal).length, 0);
});

test("手機轉向：動物都還在、不擠在同一條", () => {
  const rand = seq();
  const s = newWorld(844, 280, BUBBLE_SETS[2], rand);
  resize(s, 390, 640);
  for (let i = 0; i < 60; i++) step(s, 1 / 60, rand);
  assert.equal(s.bubbles.length + s.queue.length, TEAM);
  for (const b of s.bubbles) assert.ok(b.x > 0 && b.x < 390);
});

test("掉到最近的空位", () => {
  const c = [0, 100, 200].map((x) => ({ x, y: 0 }));
  assert.equal(nearestFree([false, false, false], c, 190), 2);
  assert.equal(nearestFree([false, false, true], c, 190), 1);
  assert.equal(nearestFree([true, true, true], c, 190), -1);
});
