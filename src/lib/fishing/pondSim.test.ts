import { test } from "node:test";
import assert from "node:assert/strict";
import { MAX_SWIMMERS, createSwimmer, getCatchType, type CatchKind, type Swimmer } from "./fishingLogic.ts";
import { getBait } from "./bait.ts";
import { isBig } from "./fishSize.ts";
import { getScene } from "./scenes.ts";
import {
  REEL_PULL,
  castHook,
  changeFish,
  createPond,
  hasBigFish,
  keepCatch,
  openTreasure,
  pondKinds,
  reelProgress,
  reelTo,
  releaseInto,
  stepPond,
  throwBack,
  type PondEnv,
  type PondEvent,
  type PondSim,
} from "./pondSim.ts";

const seeded = (seed: number) => () => {
  seed = (seed * 1664525 + 1013904223) % 4294967296;
  return seed / 4294967296;
};

const DT = 1 / 60;

const makeEnv = (seed = 1, bait = getBait("worm")): PondEnv => ({
  tipX: 0.7,
  tipY: 1.02,
  allowed: getScene("day").fish,
  bait,
  bigBoost: false,
  rand: seeded(seed),
});

/** 一直模擬到出現某種事件（最多 limit 秒），回傳那個事件 */
function runUntil(sim: PondSim, env: PondEnv, type: PondEvent["type"], limit = 20): PondEvent {
  const out: PondEvent[] = [];
  for (let i = 0; i < limit * 60; i++) {
    out.length = 0;
    stepPond(sim, DT, env, out);
    const hit = out.find((e) => e.type === type);
    if (hit) return hit;
  }
  throw new Error(`等不到 ${type}`);
}

const place = (sim: PondSim, kind: CatchKind, x: number, y: number): Swimmer => {
  const s = createSwimmer(kind, () => 0.5);
  s.x = x;
  s.y = s.baseY = s.targetY = y;
  sim.swimmers.push(s);
  return s;
};

/** 已經丟竿了：等上鉤、把圈數捲完，回傳上鉤的那隻 */
function reelIn(sim: PondSim, env: PondEnv): Swimmer {
  const bite = runUntil(sim, env, "bite");
  assert.equal(sim.phase, "hooked");
  const out: PondEvent[] = [];
  for (let a = 0; sim.phase === "hooked"; a += 90) reelTo(sim, a, out);
  assert.equal(out.filter((e) => e.type === "turn").length, sim.reelNeeded);
  assert.equal(out[out.length - 1].type, "reeled");
  return (bite as { swimmer: Swimmer }).swimmer;
}

/** 丟竿、等上鉤、把圈數捲完，回傳上鉤的那隻 */
function hookOne(sim: PondSim, env: PondEnv, x = 0.5, y = 0.5): Swimmer {
  assert.equal(castHook(sim, x, y, env), true);
  return reelIn(sim, env);
}

test("createPond：開場的魚都是這種天氣的，而且每隻魚都量過大小", () => {
  const allowed = getScene("winter").fish;
  const sim = createPond(8, allowed, seeded(5));
  assert.equal(sim.phase, "idle");
  assert.equal(sim.swimmers.length, 8);
  assert.deepEqual(pondKinds(sim), sim.swimmers.map((s) => s.kind));
  for (const s of sim.swimmers) {
    const type = getCatchType(s.kind);
    assert.ok(type.isJunk || type.isRare || allowed.includes(s.kind), s.kind);
    assert.equal(s.cm !== undefined, !type.isJunk && s.kind !== "treasure", s.kind);
  }
});

test("閒著的時候只有魚在游，不會自己上鉤；只能在閒著時丟竿", () => {
  const env = makeEnv(2);
  const sim = createPond(7, env.allowed, env.rand);
  const out: PondEvent[] = [];
  for (let i = 0; i < 600; i++) stepPond(sim, DT, env, out);
  assert.equal(sim.phase, "idle");
  assert.ok(out.every((e) => e.type === "sparkle"));
  assert.equal(castHook(sim, 0.5, 0.5, env), true);
  assert.equal(sim.phase, "casting");
  assert.equal(castHook(sim, 0.2, 0.2, env), false, "丟出去之後不能再丟");
  assert.equal(sim.hook.x, 0.5);
});

test("丟竿的落點會限制在池塘裡", () => {
  const env = makeEnv(3);
  const sim = createPond(6, env.allowed, env.rand);
  castHook(sim, -1, 5, env);
  assert.equal(sim.hook.x, 0.04);
  assert.equal(sim.hook.y, 0.96);
  assert.equal(sim.hook.fromX, env.tipX);
});

test("完整流程：丟竿 → 落水 → 咬餌 → 捲線 → 竿尖 → 收下，魚從池裡消失並補一隻新的", () => {
  const env = makeEnv(4);
  const sim = createPond(7, env.allowed, env.rand);
  castHook(sim, 0.4, 0.5, env);
  runUntil(sim, env, "landed", 2);
  assert.equal(sim.phase, "waiting");
  const caught = reelIn(sim, env);
  assert.equal(sim.phase, "landing");
  assert.equal(keepCatch(sim), false, "還沒拉到竿尖不能收");
  const tip = runUntil(sim, env, "tip", 3) as { swimmer: Swimmer };
  assert.equal(tip.swimmer, caught);
  assert.equal(sim.landing.stage, "show");
  assert.ok(Math.abs(sim.hook.x - env.tipX) < 1e-9 && Math.abs(sim.hook.y - env.tipY) < 1e-9);
  sim.spawnIn = 999;
  const before = sim.swimmers.length;
  assert.equal(keepCatch(sim), true);
  assert.equal(keepCatch(sim), false, "已經在飛了");
  const kept = runUntil(sim, env, "kept", 3) as { swimmer: Swimmer };
  assert.equal(kept.swimmer, caught);
  assert.equal(sim.phase, "idle");
  assert.equal(sim.hooked, null);
  assert.ok(!sim.swimmers.includes(caught));
  assert.equal(sim.swimmers.length, before, "少一隻、補一隻");
  const added = sim.swimmers[sim.swimmers.length - 1];
  assert.ok(added.x < 0 || added.x > 1, "新的從池邊游進來");
});

test("丟回去：同一隻魚回到池塘裡繼續游，不補新的", () => {
  const env = makeEnv(6);
  const sim = createPond(7, env.allowed, env.rand);
  const caught = hookOne(sim, env);
  runUntil(sim, env, "tip", 3);
  sim.spawnIn = 999;
  const before = sim.swimmers.length;
  assert.equal(throwBack(sim, env.rand), true);
  const back = runUntil(sim, env, "returned", 3) as { swimmer: Swimmer };
  assert.equal(back.swimmer, caught);
  assert.equal(sim.phase, "idle");
  assert.equal(sim.swimmers.length, before);
  assert.ok(sim.swimmers.includes(caught));
  assert.ok(caught.x >= 0.2 && caught.x <= 0.8 && caught.y >= 0.2 && caught.y <= 0.85);
  assert.equal(caught.leaving, false);
});

test("捲線：圈數不夠不會拉上來，往哪個方向轉都算", () => {
  const env = makeEnv(8);
  const sim = createPond(7, env.allowed, env.rand);
  castHook(sim, 0.5, 0.5, env);
  runUntil(sim, env, "bite");
  const out: PondEvent[] = [];
  reelTo(sim, -359, out);
  assert.equal(out.length, 0);
  reelTo(sim, -361, out);
  assert.deepEqual(out.map((e) => e.type), ["turn"]);
  assert.equal(sim.reelTurns, 1);
  reelTo(sim, -sim.reelNeeded * 360, out);
  assert.equal(sim.phase, "landing");
  assert.equal(out[out.length - 1].type, "reeled");
  const n = out.length;
  reelTo(sim, -9999, out);
  assert.equal(out.length, n, "拉上來之後再轉沒有作用");
});

test("用麵包：鯉魚會搶在比較近的鯊魚前面咬餌，落水時喜歡的魚會注意到", () => {
  const env = makeEnv(9, getBait("bread"));
  const sim = createPond(0, env.allowed, env.rand);
  sim.swimmers.length = 0;
  place(sim, "shark", 0.5, 0.5);
  const koi = place(sim, "koi", 0.75, 0.6);
  castHook(sim, 0.5, 0.52, env);
  const out: PondEvent[] = [];
  let bite: PondEvent | undefined;
  for (let i = 0; i < 1200 && !bite; i++) {
    stepPond(sim, DT, env, out);
    bite = out.find((e) => e.type === "bite");
  }
  assert.deepEqual(out.filter((e) => e.type === "interest").map((e) => (e as { swimmer: Swimmer }).swimmer), [koi]);
  assert.equal((bite as { swimmer: Swimmer }).swimmer, koi);
});

test("用蚯蚓：最近的那隻來咬，沒有「注意到」的事件", () => {
  const env = makeEnv(10);
  const sim = createPond(0, env.allowed, env.rand);
  sim.swimmers.length = 0;
  const tire = place(sim, "tire", 0.5, 0.9);
  place(sim, "koi", 0.1, 0.2);
  castHook(sim, 0.5, 0.85, env);
  const out: PondEvent[] = [];
  for (let i = 0; i < 1200 && sim.phase !== "hooked"; i++) stepPond(sim, DT, env, out);
  assert.equal(sim.hooked, tire);
  assert.ok(!out.some((e) => e.type === "interest"));
});

test("池裡沒有東西時會一直等，有魚進來就會咬", () => {
  const env = makeEnv(12);
  const sim = createPond(0, env.allowed, env.rand);
  sim.swimmers.length = 0;
  sim.spawnIn = 999;
  castHook(sim, 0.5, 0.5, env);
  const out: PondEvent[] = [];
  for (let i = 0; i < 600; i++) stepPond(sim, DT, env, out);
  assert.equal(sim.phase, "waiting");
  place(sim, "crab", 0.55, 0.55);
  runUntil(sim, env, "bite", 5);
});

test("大力氣的魚上鉤時畫面會晃、浮標被拉下去", () => {
  const env = makeEnv(13);
  const sim = createPond(0, env.allowed, env.rand);
  sim.swimmers.length = 0;
  sim.spawnIn = 999;
  place(sim, "shark", 0.5, 0.5);
  castHook(sim, 0.5, 0.5, env);
  runUntil(sim, env, "bite");
  assert.equal(sim.reelNeeded, 5);
  assert.ok(sim.shake > 8);
  assert.ok(sim.dip > 0.9);
  for (let i = 0; i < 120; i++) stepPond(sim, DT, env, []);
  assert.equal(sim.shake, 0);
  assert.ok(sim.bend > 0.6, "釣竿被拉彎");
});

test("打開寶箱：變成裡面的東西（不會又是寶箱），魚會量大小", () => {
  for (let seed = 1; seed < 30; seed++) {
    const env = makeEnv(seed);
    const sim = createPond(0, env.allowed, env.rand);
    sim.swimmers.length = 0;
    sim.spawnIn = 999;
    place(sim, "treasure", 0.5, 0.9);
    assert.equal(openTreasure(sim, env.rand), null, "還在池裡不能開");
    hookOne(sim, env, 0.5, 0.9);
    runUntil(sim, env, "tip", 3);
    const type = openTreasure(sim, env.rand)!;
    assert.notEqual(type.kind, "treasure");
    assert.equal(sim.hooked!.kind, type.kind);
    assert.equal(sim.hooked!.cm !== undefined, !type.isJunk);
    assert.equal(openTreasure(sim, env.rand), null, "只能開一次");
  }
});

test("池裡的魚會輪替，但不會超過上限，游出去的會被移除", () => {
  const env = makeEnv(14);
  const sim = createPond(9, env.allowed, env.rand);
  let max = 0;
  for (let i = 0; i < 60 * 240; i++) {
    stepPond(sim, DT, env, []);
    max = Math.max(max, sim.swimmers.length);
    for (const s of sim.swimmers) assert.ok(s.x > -0.2 && s.x < 1.2);
  }
  assert.ok(max <= MAX_SWIMMERS, `最多 ${max}`);
  assert.ok(sim.swimmers.length >= 6);
});

test("任務要大魚時（bigBoost），新游進來的魚比較多是大的", () => {
  const count = (bigBoost: boolean) => {
    const env = { ...makeEnv(15), bigBoost };
    const sim = createPond(6, env.allowed, env.rand);
    let big = 0;
    for (let i = 0; i < 200; i++) {
      hookOne(sim, env);
      runUntil(sim, env, "tip", 3);
      keepCatch(sim);
      runUntil(sim, env, "kept", 3);
      if (hasBigFish({ ...sim, swimmers: [sim.swimmers[sim.swimmers.length - 1]] })) big++;
    }
    return big;
  };
  assert.ok(count(true) > count(false) * 1.5);
});

test("換天氣：不屬於新天氣的魚游走，補新天氣的魚進來", () => {
  const env = makeEnv(16);
  const sim = createPond(0, env.allowed, env.rand);
  sim.swimmers.length = 0;
  const shark = place(sim, "shark", 0.3, 0.5);
  const crab = place(sim, "crab", 0.6, 0.9);
  const tire = place(sim, "tire", 0.8, 0.9);
  env.allowed = getScene("winter").fish;
  changeFish(sim, env);
  assert.equal(shark.leaving, true);
  assert.ok(!crab.leaving && !tire.leaving);
  assert.equal(sim.swimmers.length, 4);
  const added = sim.swimmers[3];
  const type = getCatchType(added.kind);
  assert.ok(type.isJunk || type.isRare || env.allowed.includes(added.kind));
});

test("放生：從池塘左邊游進來，大小跟原本一樣", () => {
  const env = makeEnv(17);
  const sim = createPond(5, env.allowed, env.rand);
  const s = releaseInto(sim, "koi", 55, env.rand);
  assert.equal(s.cm, 55);
  assert.equal(s.dir, 1);
  assert.ok(s.x < 0.1);
  assert.equal(sim.swimmers[sim.swimmers.length - 1], s);
  assert.equal(hasBigFish(sim), sim.swimmers.some((f) => !f.leaving && (f === s || isBig(f.kind, f.cm))));
  assert.ok(releaseInto(sim, "crab", undefined, env.rand).cm !== undefined, "沒量過的會補量");
});

test("收線：捲多少線，鉤子和魚就往竿尖靠近多少，倒著轉也算", () => {
  for (const dir of [1, -1]) {
    const env = makeEnv(11);
    const sim = createPond(0, env.allowed, env.rand);
    place(sim, "koi", 0.3, 0.3);
    castHook(sim, 0.3, 0.3, env);
    runUntil(sim, env, "bite");
    const start = { x: sim.hook.x, y: sim.hook.y };
    const out: PondEvent[] = [];
    const settle = () => {
      for (let i = 0; i < 90; i++) stepPond(sim, DT, env, out);
    };
    settle();
    assert.equal(reelProgress(sim), 0);
    assert.ok(Math.abs(sim.hook.x - start.x) < 0.02 && Math.abs(sim.hook.y - start.y) < 0.02, "沒轉就不會動");
    let far = env.tipY - sim.hook.y;
    const half = (sim.reelNeeded * 360) / 2;
    reelTo(sim, dir * half, out);
    settle();
    assert.ok(Math.abs(reelProgress(sim) - 0.5) < 1e-9);
    assert.ok(env.tipY - sim.hook.y < far - 0.1, "有拉近");
    far = env.tipY - sim.hook.y;
    assert.ok(Math.abs(far - (env.tipY - start.y) * (1 - 0.5 * REEL_PULL)) < 0.03);
    assert.ok(Math.abs(sim.hooked!.x - sim.hook.x) < 0.1, "魚跟著鉤子");
  }
});
