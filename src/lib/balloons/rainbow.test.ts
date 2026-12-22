import { test } from "node:test";
import assert from "node:assert/strict";
import { RAINBOW_BANDS, growRainbow, rainbowArc, rainbowPoint, rainbowSlope } from "./rainbow.ts";
import { CELEBRATE_EVERY, RAINBOW_COLORS, createWorld, groundY, pointerDown, stepWorld } from "./sim.ts";

const SIZES: [number, number][] = [
  [360, 640],
  [390, 844],
  [740, 360],
  [844, 390],
  [1024, 768],
];

test("每種畫面大小，彩虹整道都在畫面裡，兩隻腳站在地平線上", () => {
  assert.equal(RAINBOW_BANDS, RAINBOW_COLORS.length);
  for (const [w, h] of SIZES) {
    const horizon = h * 0.86;
    const arc = rainbowArc(w, h, horizon);
    for (let t = 0; t <= 1; t += 0.05) {
      const p = rainbowPoint(arc, t);
      assert.ok(p.x >= 0 && p.x <= w && p.y >= 0 && p.y <= horizon + 1e-6, `${w}x${h} t=${t}`);
    }
    // 最裡面那一道也還是一個弧，不會縮成負的
    assert.ok(arc.rx - arc.band * RAINBOW_BANDS > 0 && arc.ry - arc.band * RAINBOW_BANDS > 0);
  }
});

test("彩虹左邊上坡、頂點平的、右邊下坡", () => {
  const arc = rainbowArc(390, 844, 740);
  assert.ok(rainbowSlope(arc, 0.1) < -20);
  assert.ok(Math.abs(rainbowSlope(arc, 0.5)) < 1e-6);
  assert.ok(rainbowSlope(arc, 0.9) > 20);
});

test("彩虹會慢慢長到目標，最後剛好等於目標", () => {
  let v = 0;
  let last = 0;
  for (let i = 0; i < 120; i++) {
    v = growRainbow(v, 0.3);
    assert.ok(v >= last && v <= 0.3);
    last = v;
  }
  assert.equal(v, 0.3);
});

test("戳破幾顆彩虹就長幾段；滿了長成整道，小動物溜下來，慶祝完重新開始長", () => {
  const world = createWorld(390, 800, 5, 6);
  const steps = (n: number) => {
    for (let i = 0; i < n; i++) stepWorld(world);
  };
  const pop = () => {
    const b = world.balloons.find((it) => it.y > 0 && it.y < groundY(world) - 120)!;
    b.kind = "normal";
    world.balloons.splice(world.balloons.indexOf(b), 1);
    world.balloons.push(b);
    pointerDown(world, 1, b.x, b.y);
  };
  for (let i = 0; i < 4; i++) pop();
  steps(120);
  assert.equal(world.rainbow, 4 / CELEBRATE_EVERY);
  while (world.celebrations === 0) {
    pop();
    steps(30);
  }
  assert.ok(world.critters.some((c) => c.state === "slide"));
  steps(60);
  assert.equal(world.rainbow, 1);
  steps(200);
  assert.equal(world.party, 0);
  assert.equal(world.rainbow, world.streak.length / CELEBRATE_EVERY);
  const slider = world.critters.find((c) => c.state === "sit");
  assert.ok(slider, "溜下來之後坐在草地上");
  assert.ok(Math.abs(slider.y + slider.size / 2 - groundY(world)) < 1e-6);
});
