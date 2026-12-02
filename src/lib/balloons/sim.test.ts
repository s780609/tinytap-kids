import { test } from "node:test";
import assert from "node:assert/strict";
import {
  CELEBRATE_EVERY,
  HOLD_TICKS,
  MAX_CRITTERS,
  MAX_PARTICLES,
  PALETTE,
  PARTY_TICKS,
  balloonAt,
  createWorld,
  groundY,
  hopOffset,
  maxInflate,
  pointerDown,
  pointerMove,
  pointerUp,
  resizeWorld,
  stepWorld,
  type Balloon,
  type BalloonEvent,
  type BalloonKind,
  type World,
} from "./sim.ts";

const W = 390;
const H = 800;

const run = (world: World, ticks: number) => {
  const events: BalloonEvent[] = [];
  for (let i = 0; i < ticks; i++) {
    stepWorld(world);
    events.push(...world.events);
    world.events.length = 0;
  }
  return events;
};

const drain = (world: World) => world.events.splice(0, world.events.length);

/** 把氣球移到最上層，戳它的時候不會被別顆擋住 */
const toTop = (world: World, b: Balloon): Balloon => {
  world.balloons.splice(world.balloons.indexOf(b), 1);
  world.balloons.push(b);
  return b;
};

/** 找一顆指定種類、已經在畫面裡的氣球（移到最上層）；沒有就把畫面裡的一顆改成那一種 */
const pick = (world: World, kind: BalloonKind): Balloon => {
  const inView = (b: Balloon) => b.y < H - 100 && b.y > 100;
  const found = world.balloons.find((b) => b.kind === kind && inView(b));
  if (found) return toTop(world, found);
  const b = world.balloons.find(inView)!;
  b.kind = kind;
  return toTop(world, b);
};

/** 找一個沒有氣球也沒有小動物的空白點 */
const emptySpot = (world: World): [number, number] => {
  for (let y = 60; y < H - 120; y += 20) {
    for (let x = 20; x < W; x += 20) {
      if (!balloonAt(world, x, y)) return [x, y];
    }
  }
  throw new Error("找不到空白處");
};

test("同一個種子做出一模一樣的世界", () => {
  const a = createWorld(W, H, 7, 6);
  const b = createWorld(W, H, 7, 6);
  run(a, 600);
  run(b, 600);
  assert.deepEqual(a.balloons, b.balloons);
  assert.notDeepEqual(
    createWorld(W, H, 8, 6).balloons.map((it) => it.x),
    createWorld(W, H, 7, 6).balloons.map((it) => it.x)
  );
});

test("一開始畫面上就有氣球，而且有禮物和星星可以發現", () => {
  const world = createWorld(W, H, 1, 6);
  assert.equal(world.balloons.length, world.target);
  assert.ok(world.balloons.every((b) => b.y > 0 && b.y < H));
  assert.ok(world.balloons.some((b) => b.kind === "gift"));
  assert.ok(world.balloons.some((b) => b.kind === "star"));
});

test("氣球會往上飄；飄出畫面只是離開，會有新的從下面補上來", () => {
  const world = createWorld(W, H, 3, 6);
  const first = world.balloons[0];
  const y0 = first.y;
  run(world, 60);
  assert.ok(first.y < y0);
  const events = run(world, 60 * 40);
  // 完全不去戳：沒有任何爆破或慶祝，場上還是維持差不多的數量
  assert.equal(events.filter((e) => e.type === "pop").length, 0);
  assert.equal(world.pops, 0);
  const floating = world.balloons.filter((b) => !b.party).length;
  assert.ok(floating >= world.target - 1 && floating <= world.target);
  assert.ok(!world.balloons.includes(first));
});

test("戳到氣球就爆（判定範圍比氣球大一圈）", () => {
  const world = createWorld(W, H, 5, 6);
  const b = pick(world, "normal");
  pointerDown(world, 1, b.x + b.r + 8, b.y);
  const events = drain(world);
  assert.ok(!world.balloons.includes(b));
  assert.deepEqual(
    events.filter((e) => e.type === "pop").map((e) => e.type === "pop" && e.color),
    [b.color]
  );
  assert.equal(world.pops, 1);
  assert.ok(world.particles.length > 0);
});

test("戳空白處只有火花，不會爆也不會扣什麼", () => {
  const world = createWorld(W, H, 5, 6);
  const [x, y] = emptySpot(world);
  const before = world.balloons.length;
  pointerDown(world, 1, x, y);
  pointerUp(world, 1);
  assert.deepEqual(
    drain(world).map((e) => e.type),
    ["spark"]
  );
  assert.equal(world.balloons.length, before);
  assert.equal(world.pops, 0);
  assert.ok(world.particles.length > 0);
});

test("兩根手指同時各戳一顆，兩顆都爆", () => {
  const world = createWorld(W, H, 11, 6);
  const [a, b] = world.balloons.filter((it) => it.kind === "normal");
  Object.assign(a, { x: 100, y: 300 });
  Object.assign(b, { x: 300, y: 550 });
  toTop(world, a);
  toTop(world, b);
  pointerDown(world, 1, a.x, a.y);
  pointerDown(world, 2, b.x, b.y);
  assert.ok(world.pops >= 2);
  assert.ok(!world.balloons.includes(a) && !world.balloons.includes(b));
});

test("手指滑過氣球也會爆", () => {
  const world = createWorld(W, H, 13, 6);
  const [x, y] = emptySpot(world);
  pointerDown(world, 1, x, y);
  const b = pick(world, "normal");
  pointerMove(world, 1, b.x, b.y);
  assert.ok(!world.balloons.includes(b));
  assert.equal(world.pops, 1);
});

test(`每戳破 ${CELEBRATE_EVERY} 顆來一場慶祝，小氣球衝上來`, () => {
  const world = createWorld(W, H, 17, 6);
  let celebrated = 0;
  let guard = 0;
  while (world.pops < CELEBRATE_EVERY && guard++ < 5000) {
    const b = world.balloons.find((it) => it.kind === "normal" && it.y > 0 && it.y < H);
    if (b) pointerDown(world, 1, toTop(world, b).x, b.y);
    celebrated += drain(world).filter((e) => e.type === "celebrate").length;
    stepWorld(world);
  }
  assert.equal(celebrated, 1);
  assert.equal(world.celebrations, 1);
  assert.equal(world.streak.length, world.pops - CELEBRATE_EVERY);
  assert.equal(world.party, PARTY_TICKS - 1);
  run(world, PARTY_TICKS);
  assert.equal(world.party, 0);
  assert.ok(world.balloons.filter((b) => b.party).length >= 10);
});

test("星星氣球爆了下星星雨", () => {
  const world = createWorld(W, H, 19, 6);
  const b = pick(world, "star");
  pointerDown(world, 1, b.x, b.y);
  assert.ok(drain(world).some((e) => e.type === "starRain"));
  run(world, 40);
  assert.ok(world.particles.filter((p) => p.kind === "star").length >= 8);
  run(world, 600);
  assert.equal(world.starRain, 0);
});

test("彩虹氣球爆了，畫面上的氣球連環爆", () => {
  const world = createWorld(W, H, 23, 6);
  const b = pick(world, "rainbow");
  const visible = world.balloons.filter((it) => it !== b && it.y < H).length;
  pointerDown(world, 1, b.x, b.y);
  assert.ok(drain(world).some((e) => e.type === "rainbow"));
  assert.ok(world.sweep);
  const events = run(world, 200);
  const chained = events.filter((e) => e.type === "pop" && e.chain).length;
  assert.ok(chained >= visible, `連環爆 ${chained} 顆，原本畫面上有 ${visible} 顆`);
  assert.equal(world.sweep, null);
});

test("禮物氣球掉出撐降落傘的小動物，落地後坐著，拍牠會跳，過一陣子自己走掉", () => {
  const world = createWorld(W, H, 29, 6);
  const b = pick(world, "gift");
  pointerDown(world, 1, b.x, b.y);
  const out = drain(world).find((e) => e.type === "critterOut");
  assert.ok(out);
  assert.equal(world.critters.length, 1);
  const c = world.critters[0];
  assert.equal(c.state, "fall");
  assert.ok(c.animal >= 0 && c.animal < 6);

  const landed = run(world, 300);
  assert.ok(landed.some((e) => e.type === "critterLand"));
  assert.equal(c.state, "sit");
  assert.ok(Math.abs(c.y + c.size / 2 - groundY(world)) < 1e-6);

  run(world, 60);
  assert.equal(hopOffset(c), 0);
  // 氣球飄過小動物前面時會先戳到氣球，這裡先清場只看小動物
  world.balloons.length = 0;
  pointerDown(world, 2, c.x, c.y);
  assert.ok(drain(world).some((e) => e.type === "critterTap"));
  run(world, 5);
  assert.ok(hopOffset(c) > 0);
  assert.equal(world.pops, 1);

  const later = run(world, 60 * 30);
  assert.ok(later.some((e) => e.type === "critterGone"));
  assert.equal(world.critters.length, 0);
});

test(`草地上最多留 ${MAX_CRITTERS} 隻小動物，再來就請最早的先回家`, () => {
  const world = createWorld(W, H, 31, 6);
  for (let i = 0; i < 6; i++) {
    const b = pick(world, "gift");
    pointerDown(world, 1, b.x, b.y);
    run(world, 30);
  }
  assert.ok(world.critters.filter((c) => c.state !== "leave").length <= MAX_CRITTERS);
});

test("大氣球分成五顆小氣球", () => {
  const world = createWorld(W, H, 37, 6);
  const b = pick(world, "mama");
  const before = world.balloons.length;
  pointerDown(world, 1, b.x, b.y);
  assert.ok(drain(world).some((e) => e.type === "split"));
  assert.equal(world.balloons.length, before - 1 + 5);
  const kids = world.balloons.slice(-5);
  assert.ok(kids.every((k) => k.kind === "normal" && k.r < b.r / 2));
  // 小氣球散開後一樣往上飄
  run(world, 240);
  assert.ok(kids.every((k) => k.vy < 0));
});

test("按住空白處會吹出一顆氣球，放手就飄走", () => {
  const world = createWorld(W, H, 41, 6);
  const [x, y] = emptySpot(world);
  const before = world.balloons.length;
  pointerDown(world, 1, x, y);
  run(world, HOLD_TICKS - 1);
  assert.equal(world.balloons.length, before);
  const events = run(world, 40);
  assert.ok(events.some((e) => e.type === "puff"));
  const held = world.balloons.find((b) => b.holder === 1);
  assert.ok(held);
  const r0 = held.r;
  run(world, 20);
  assert.ok(held.r > r0);
  // 吹的時候氣球跟著手指，而且戳不到它
  pointerMove(world, 1, x + 30, y);
  run(world, 1);
  assert.equal(held.x, x + 30);

  pointerUp(world, 1);
  assert.equal(held.holder, null);
  const y0 = held.y;
  run(world, 120);
  assert.ok(held.y < y0);
  assert.equal(world.pops, 0);
});

test("一直按著吹到最大會砰一聲爆掉，也算戳破一顆", () => {
  const world = createWorld(W, H, 43, 6);
  // 清空場上氣球，只看吹的那一顆
  world.balloons.length = 0;
  world.target = 0;
  pointerDown(world, 1, 200, 400);
  const events = run(world, 60 * 4);
  assert.equal(events.filter((e) => e.type === "burst").length, 1);
  assert.equal(world.pops, 1);
  assert.equal(world.balloons.length, 0);
  // 還按著也不會一直重吹，放開再按才有下一顆
  run(world, 120);
  assert.equal(world.balloons.length, 0);
  pointerUp(world, 1);
  pointerDown(world, 1, 200, 400);
  run(world, HOLD_TICKS + 2);
  assert.equal(world.balloons.length, 1);
  assert.ok(world.balloons[0].r < maxInflate(world));
});

test("場上氣球太多時按著不放，一有空位就吹出氣球", () => {
  const world = createWorld(W, H, 45, 6);
  world.target = 0;
  // 慶祝時衝上來的小氣球塞滿畫面
  while (world.balloons.length < 12) world.balloons.push({ ...world.balloons[0], id: world.nextId++, y: -1e6 });
  world.balloons.forEach((b) => (b.rise = b.vy = 0));
  pointerDown(world, 1, 200, 400);
  run(world, HOLD_TICKS + 5);
  assert.ok(!world.balloons.some((b) => b.holder === 1));
  // 飄走了一些：馬上就吹出來
  world.balloons.splice(0, 6);
  run(world, 2);
  assert.ok(world.balloons.some((b) => b.holder === 1));
});

test("怎麼亂拍粒子都不會超過上限", () => {
  const world = createWorld(W, H, 47, 6);
  for (let i = 0; i < 1500; i++) {
    pointerDown(world, i % 5, (i * 97) % W, (i * 61) % H);
    if (i % 3 === 0) pointerUp(world, i % 5);
    stepWorld(world);
    world.events.length = 0;
    assert.ok(world.particles.length <= MAX_PARTICLES);
    assert.ok(world.balloons.length <= world.target + 60);
  }
  assert.ok(world.pops > 0);
  assert.ok(world.balloons.every((b) => b.color >= 0 && b.color < PALETTE.length));
});

test("轉向後氣球與小動物都還在新畫面裡", () => {
  const world = createWorld(W, H, 53, 6);
  const b = pick(world, "gift");
  pointerDown(world, 1, b.x, b.y);
  run(world, 300);
  resizeWorld(world, 760, 360);
  assert.equal(world.w, 760);
  assert.ok(world.balloons.every((it) => it.x > -it.r * 2 && it.x < 760 + it.r * 2));
  const c = world.critters[0];
  assert.ok(Math.abs(c.y + c.size / 2 - groundY(world)) < 1e-6);
  run(world, 600);
  assert.ok(world.balloons.filter((it) => !it.party).length <= world.target);
});
