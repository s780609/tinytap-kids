import { test } from "node:test";
import assert from "node:assert/strict";
import { getCatchType } from "./fishingLogic.ts";
import { getBait } from "./bait.ts";
import { createPond, spawnLucky, stepPond, type PondEnv, type PondEvent } from "./pondSim.ts";
import { LUCKY_KINDS, STREAK_GOAL, nextStreak, pickLucky, streakCounts, streakPips } from "./streak.ts";

const worm = getBait("worm");
const magnet = getBait("magnet");

test("魚、稀有獵物、寶箱都算連續；垃圾不算，但用磁鐵餌時垃圾也算", () => {
  assert.ok(streakCounts("koi", worm));
  assert.ok(streakCounts("whale", worm));
  assert.ok(streakCounts("treasure", worm));
  assert.ok(!streakCounts("tire", worm));
  assert.ok(!streakCounts("can", getBait("bread")));
  assert.ok(streakCounts("boot", magnet));
  // 磁鐵餌釣到魚也還是算（不會因為換了餌反而比較難）
  assert.ok(streakCounts("crab", magnet));
});

test("每連續 STREAK_GOAL 次給一次獎勵，釣到垃圾從頭數", () => {
  let s = 0;
  const rewards: number[] = [];
  for (let i = 1; i <= STREAK_GOAL * 2; i++) {
    const u = nextStreak(s, "koi", worm);
    s = u.streak;
    assert.equal(s, i);
    if (u.reward) rewards.push(i);
  }
  assert.deepEqual(rewards, [STREAK_GOAL, STREAK_GOAL * 2]);
  const junk = nextStreak(s, "tire", worm);
  assert.deepEqual(junk, { streak: 0, reward: false });
  assert.deepEqual(nextStreak(junk.streak, "crab", worm), { streak: 1, reward: false });
});

test("連續格子：0 是還沒開始，湊滿時全亮，下一次從一格開始", () => {
  assert.equal(streakPips(0), 0);
  assert.equal(streakPips(1), 1);
  assert.equal(streakPips(STREAK_GOAL), STREAK_GOAL);
  assert.equal(streakPips(STREAK_GOAL + 1), 1);
  assert.equal(streakPips(STREAK_GOAL * 2), STREAK_GOAL);
});

test("獎勵的稀有朋友：都是稀有的，池裡還沒有的優先", () => {
  assert.ok(LUCKY_KINDS.length >= 3);
  for (const k of LUCKY_KINDS) assert.ok(getCatchType(k).isRare, k);
  const present = LUCKY_KINDS.slice(0, -1);
  for (let i = 0; i < 10; i++) assert.equal(pickLucky(present, () => i / 10), LUCKY_KINDS[LUCKY_KINDS.length - 1]);
  // 全部都在池裡了：還是挑得到一隻
  for (let i = 0; i < 10; i++) assert.ok(LUCKY_KINDS.includes(pickLucky(LUCKY_KINDS, () => i / 10)));
  assert.ok(LUCKY_KINDS.includes(pickLucky([], () => 0.9999)));
});

test("spawnLucky：稀有朋友一出現就在池子裡、朝池中間游，而且量過大小", () => {
  const sim = createPond(6, ["koi"], () => 0.3);
  const before = sim.swimmers.length;
  for (const r of [0.1, 0.9]) {
    const s = spawnLucky(sim, "goldfish", () => r);
    assert.equal(s.kind, "goldfish");
    assert.ok(s.x > 0 && s.x < 1);
    assert.equal(s.dir, s.x < 0.5 ? 1 : -1);
    assert.ok(s.cm !== undefined);
    assert.ok(!s.leaving);
  }
  assert.equal(sim.swimmers.length, before + 2);
  // 接著模擬一陣子，牠會一閃一閃（sparkle 事件）
  const env: PondEnv = { tipX: 0.7, tipY: 1, allowed: ["koi"], bait: worm, bigBoost: false, rand: () => 0.5 };
  const out: PondEvent[] = [];
  for (let i = 0; i < 60; i++) stepPond(sim, 1 / 60, env, out);
  assert.ok(out.some((e) => e.type === "sparkle" && e.swimmer.kind === "goldfish"));
});
