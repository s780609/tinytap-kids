import { test } from "node:test";
import assert from "node:assert/strict";
import {
  ANIMAL_POOL,
  CRACKS_TO_HATCH,
  DINO_POOL,
  DINOS,
  EGG_STYLES,
  GOLD_STYLE,
  DINO_STYLE,
  HATCHLINGS,
  HOP_TIME,
  MAX_WALKERS,
  RECENT,
  applyTap,
  eggStyle,
  goldChance,
  hopHeight,
  nearestEgg,
  newEgg,
  nextSinceGold,
  pickEggKind,
  pokeWalker,
  retireExtra,
  spawnWalker,
  stepWalker,
  tapResult,
  walkerGone,
} from "./hatch.ts";
import type { EggKind, EggState, Walker } from "./hatch.ts";

function seeded(seed: number) {
  let s = seed;
  return () => {
    s = (s * 1664525 + 1013904223) % 4294967296;
    return s / 4294967296;
  };
}

test("動物名字都不重複，恐龍蛋只孵恐龍、一般蛋不會孵出恐龍", () => {
  const ids = HATCHLINGS.map((h) => `${h.kind}-${h.name}`);
  assert.equal(new Set(ids).size, ids.length);
  assert.ok(ANIMAL_POOL.length >= 16);
  assert.equal(DINO_POOL.length, DINOS.length);
  for (const i of DINO_POOL) assert.equal(HATCHLINGS[i].kind, "dino");
  for (const i of ANIMAL_POOL) assert.notEqual(HATCHLINGS[i].kind, "dino");
  assert.equal(ANIMAL_POOL.length + DINO_POOL.length, HATCHLINGS.length);
});

test("點 3 下裂開、第 4 下孵出來、再點是再叫一次", () => {
  let s = newEgg(0, { history: [], sinceGold: 0 }, seeded(1));
  assert.equal(s.round, 0);
  const results = [];
  for (let i = 0; i < CRACKS_TO_HATCH + 2; i++) {
    results.push(tapResult(s));
    s = applyTap(s);
  }
  assert.deepEqual(results, ["crack", "crack", "crack", "hatch", "again"]);
  assert.equal(s.cracks, CRACKS_TO_HATCH);
  assert.equal(s.hatched, true);
});

test("換蛋：花色避開旁邊的蛋、最近出現過的動物不會再出現，每一隻都輪得到", () => {
  const rand = seeded(42);
  const history: number[] = [];
  for (let i = 0; i < 300; i++) {
    const avoid = [i % EGG_STYLES.length, (i + 2) % EGG_STYLES.length];
    const next = newEgg(i, { history, sinceGold: 0, avoidStyles: avoid, kind: "plain" }, rand);
    assert.ok(!avoid.includes(next.style));
    assert.ok(!history.slice(-RECENT).includes(next.hatchling), `第 ${i} 顆重複了`);
    assert.ok(ANIMAL_POOL.includes(next.hatchling));
    assert.equal(next.round, i);
    history.push(next.hatchling);
  }
  assert.equal(new Set(history).size, ANIMAL_POOL.length);
});

test("恐龍蛋孵出恐龍、不會連續同一隻；金蛋孵出動物", () => {
  const rand = seeded(7);
  const history: number[] = [];
  for (let i = 0; i < 50; i++) {
    const d = newEgg(i, { history, sinceGold: 0, kind: "dino" }, rand);
    assert.ok(DINO_POOL.includes(d.hatchling));
    if (history.length) assert.notEqual(d.hatchling, history[history.length - 1]);
    history.push(d.hatchling);
    assert.equal(eggStyle(d), DINO_STYLE);
  }
  const g = newEgg(0, { history: [], sinceGold: 0, kind: "gold" }, rand);
  assert.ok(ANIMAL_POOL.includes(g.hatchling));
  assert.equal(eggStyle(g), GOLD_STYLE);
});

test("金蛋不會接連出現，最慢第 8 顆一定有；恐龍蛋也會出現", () => {
  assert.equal(goldChance(0), 0);
  assert.equal(goldChance(2), 0);
  assert.equal(goldChance(7), 1);
  const rand = seeded(3);
  let since = 0;
  let longest = 0;
  const kinds = new Map<EggKind, number>();
  for (let i = 0; i < 500; i++) {
    const k = pickEggKind(since, rand);
    kinds.set(k, (kinds.get(k) ?? 0) + 1);
    if (k === "gold") assert.ok(since >= 3, "金蛋太密");
    since = nextSinceGold(since, k);
    longest = Math.max(longest, since);
  }
  assert.ok(longest <= 8, `隔了 ${longest} 顆才有金蛋`);
  assert.ok((kinds.get("dino") ?? 0) > 40);
  assert.ok((kinds.get("plain") ?? 0) > (kinds.get("gold") ?? 0));
});

test("nearestEgg 挑離手指最近、還沒孵出來的蛋", () => {
  const egg = (hatched: boolean): EggState => ({
    round: 0,
    kind: "plain",
    style: 0,
    hatchling: 0,
    cracks: 0,
    hatched,
  });
  const centers = [100, 200, 300];
  assert.equal(nearestEgg([egg(false), egg(false), egg(false)], centers, 280), 2);
  assert.equal(nearestEgg([egg(false), egg(false), egg(true)], centers, 280), 1);
  assert.equal(nearestEgg([egg(false), null, egg(true)], centers, 280), 0);
  assert.equal(nearestEgg([egg(true), null, egg(true)], centers, 280), -1);
  // 直拿時排成三角形：上面一顆、下面兩顆，高度也要算
  const xs = [200, 100, 300];
  const ys = [100, 400, 400];
  const all = [egg(false), egg(false), egg(false)];
  assert.equal(nearestEgg(all, xs, 290, ys, 120), 0);
  assert.equal(nearestEgg(all, xs, 220, ys, 380), 2);
});

test("小動物在草地裡走來走去不會走出去，會停下來休息、會轉身", () => {
  const rand = seeded(11);
  const w = spawnWalker(1, 0, false, 0.5, rand);
  assert.ok(hopHeight(w) === 0 || w.hop === HOP_TIME);
  let rested = false;
  const dirs = new Set<number>();
  for (let i = 0; i < 60 * 60; i++) {
    stepWalker(w, 1 / 60, rand);
    assert.ok(w.x >= 0.06 && w.x <= 0.94, `走出去了 ${w.x}`);
    if (w.mode === "rest") rested = true;
    dirs.add(w.dir);
  }
  assert.ok(rested);
  assert.equal(dirs.size, 2);
  assert.equal(walkerGone(w), false);
});

test("摸一下會跳起來；跳的高度先升後降", () => {
  const w = spawnWalker(1, 0, false, 0.5, seeded(2));
  w.hop = 0;
  pokeWalker(w);
  assert.equal(w.mode, "rest");
  const heights: number[] = [];
  for (let i = 0; i < 40; i++) {
    stepWalker(w, HOP_TIME / 30, Math.random);
    heights.push(hopHeight(w));
  }
  const peak = heights.indexOf(Math.max(...heights));
  assert.ok(peak > 5 && peak < 25);
  assert.equal(heights[heights.length - 1], 0);
});

test("太多隻時最早來的走掉，走出畫面後算消失", () => {
  const rand = seeded(5);
  const list: Walker[] = Array.from({ length: MAX_WALKERS + 2 }, (_, i) => spawnWalker(i, 0, false, 0.3, rand));
  retireExtra(list);
  assert.deepEqual(
    list.map((w) => w.mode === "leave"),
    list.map((_, i) => i < 2)
  );
  const first = list[0];
  assert.equal(first.dir, -1);
  for (let i = 0; i < 60 * 10 && !walkerGone(first); i++) stepWalker(first, 1 / 60, rand);
  assert.ok(walkerGone(first));
});
