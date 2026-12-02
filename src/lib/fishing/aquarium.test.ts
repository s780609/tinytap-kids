import { test } from "node:test";
import assert from "node:assert/strict";
import {
  FLOOR_Y,
  GROW_PER_PELLET,
  MAX_GROW,
  MAX_PELLETS,
  MAX_TANK_FISH,
  PELLETS_PER_TAP,
  createTank,
  dropFood,
  pokeTankFish,
  stepTank,
  tankFishAt,
  tankJump,
  tankScale,
  type TankEvent,
} from "./aquarium.ts";
import { sizeScale } from "./fishSize.ts";

const seeded = (seed: number) => () => {
  seed = (seed * 1664525 + 1013904223) % 4294967296;
  return seed / 4294967296;
};

const DT = 1 / 60;

test("createTank：魚都在缸裡，螃蟹和龍蝦在沙地上，最多放 MAX_TANK_FISH 隻", () => {
  const tank = createTank(
    [{ kind: "koi", cm: 30 }, { kind: "crab", cm: 10 }, { kind: "lobster" }, { kind: "shark", cm: 150 }],
    seeded(1)
  );
  assert.equal(tank.fish.length, 4);
  for (const f of tank.fish) {
    assert.ok(f.x > 0 && f.x < 1 && f.y > 0 && f.y < 1);
    assert.equal(f.floor, f.kind === "crab" || f.kind === "lobster");
    if (f.floor) assert.ok(f.y > 0.75);
    else assert.ok(f.y < 0.75);
  }
  const many = createTank(Array.from({ length: 40 }, () => ({ kind: "koi" as const })), seeded(2));
  assert.equal(many.fish.length, MAX_TANK_FISH);
  assert.equal(createTank([], seeded(3)).fish.length, 0);
});

test("沒有飼料時魚自己游來游去，不會游出缸外", () => {
  const rand = seeded(4);
  const tank = createTank([{ kind: "koi" }, { kind: "crab" }, { kind: "penguin" }], rand);
  const start = tank.fish.map((f) => f.x);
  const out: TankEvent[] = [];
  for (let i = 0; i < 60 * 60; i++) {
    stepTank(tank, DT, rand, out);
    for (const f of tank.fish) assert.ok(f.x >= 0 && f.x <= 1 && f.y >= 0 && f.y <= 1);
  }
  assert.equal(out.length, 0);
  assert.ok(tank.fish.some((f, i) => Math.abs(f.x - start[i]) > 0.01), "有在動");
});

test("撒飼料：一次三顆，缸裡最多 MAX_PELLETS 顆，會慢慢沉到沙地", () => {
  const rand = seeded(5);
  const tank = createTank([], rand);
  assert.equal(dropFood(tank, 0.5, rand), PELLETS_PER_TAP);
  for (const p of tank.food) assert.ok(p.x > 0.4 && p.x < 0.6 && p.y < 0.1);
  for (let i = 0; i < 20; i++) dropFood(tank, 0.99, rand);
  assert.equal(tank.food.length, MAX_PELLETS);
  for (const p of tank.food) assert.ok(p.x <= 0.96);
  assert.equal(dropFood(tank, 0.5, rand), 0);
  for (let i = 0; i < 60 * 8; i++) stepTank(tank, DT, rand, []);
  for (const p of tank.food) assert.equal(p.y, FLOOR_Y);
  for (let i = 0; i < 60 * 11; i++) stepTank(tank, DT, rand, []);
  assert.equal(tank.food.length, 0, "放太久會消失");
});

test("魚會游過去把飼料吃掉，吃了會長大一點（有上限）", () => {
  const rand = seeded(6);
  const tank = createTank([{ kind: "koi", cm: 40 }], rand);
  const koi = tank.fish[0];
  const base = tankScale(koi);
  assert.equal(base, sizeScale("koi", 40));
  dropFood(tank, 0.5, rand);
  const out: TankEvent[] = [];
  for (let i = 0; i < 60 * 20 && tank.food.length > 0; i++) stepTank(tank, DT, rand, out);
  assert.equal(tank.food.length, 0);
  assert.equal(out.length, PELLETS_PER_TAP);
  assert.ok(out.every((e) => e.type === "eat" && e.fish === koi));
  assert.equal(koi.eaten, PELLETS_PER_TAP);
  assert.ok(Math.abs(tankScale(koi) - base * (1 + PELLETS_PER_TAP * GROW_PER_PELLET)) < 1e-9);
  koi.eaten = 100;
  assert.ok(Math.abs(tankScale(koi) - base * (1 + MAX_GROW)) < 1e-9);
});

test("沙地上的螃蟹等飼料沉下來才吃；寶箱不會動也不吃", () => {
  const rand = seeded(7);
  const tank = createTank([{ kind: "crab" }, { kind: "treasure" }], rand);
  const [crab, chest] = tank.fish;
  const chestX = chest.x;
  dropFood(tank, 0.5, rand);
  const out: TankEvent[] = [];
  for (let i = 0; i < 60; i++) stepTank(tank, DT, rand, out);
  assert.equal(out.length, 0, "飼料還在上面");
  assert.ok(crab.y > 0.75);
  for (let i = 0; i < 60 * 30 && tank.food.length > 0; i++) stepTank(tank, DT, rand, out);
  assert.equal(out.length, PELLETS_PER_TAP);
  assert.ok(out.every((e) => e.fish === crab));
  assert.ok(crab.y > 0.75, "螃蟹不會浮上來");
  assert.equal(chest.x, chestX);
  assert.equal(chest.eaten, 0);
});

test("點魚：找得到被點的那隻，跳一下，跳完才能再跳", () => {
  const rand = seeded(8);
  const tank = createTank([{ kind: "koi" }, { kind: "shark" }], rand);
  const [a, b] = tank.fish;
  a.x = 0.2;
  a.y = 0.3;
  b.x = 0.8;
  b.y = 0.5;
  assert.equal(tankFishAt(tank, 0.21, 0.31, 0.1), a);
  assert.equal(tankFishAt(tank, 0.78, 0.5, 0.1), b);
  assert.equal(tankFishAt(tank, 0.5, 0.9, 0.1), null);
  assert.equal(pokeTankFish(a), true);
  assert.equal(pokeTankFish(a), false);
  assert.equal(tankJump(b), 0);
  let top = 0;
  for (let i = 0; i < 60; i++) {
    stepTank(tank, DT, rand, []);
    top = Math.max(top, tankJump(a));
  }
  assert.ok(top > 0.08);
  assert.equal(a.jumpT, undefined);
  assert.equal(pokeTankFish(a), true);
});
