import { test } from "node:test";
import assert from "node:assert/strict";
import { ROAD_W, SPAWN_AHEAD } from "./constants.ts";
import { LOOK_AHEAD, computeView, depthAt, roadXAt, scaleAt, xAt, yAt, type Insets } from "./view.ts";

const NONE: Insets = { top: 0, right: 0, bottom: 0, left: 0 };
const NOTCH: Insets = { top: 0, right: 47, bottom: 21, left: 47 };
const SCREENS: [number, number, Insets][] = [
  [360, 640, NONE],
  [390, 844, { ...NONE, top: 47, bottom: 34 }],
  [768, 1024, NONE],
  [740, 360, NONE],
  [844, 390, NOTCH],
  [1024, 768, NONE],
];

test("路夠寬：直拿佔滿九成，橫拿超過一半；車子整台在畫面裡", () => {
  for (const [w, h, ins] of SCREENS) {
    const v = computeView(w, h, 2, ins);
    const road = ROAD_W * v.k;
    const usable = w - ins.left - ins.right;
    if (w > h) assert.ok(road >= usable * 0.5 && road >= 370, `${w}×${h} 路寬 ${road}`);
    else assert.ok(road >= usable * 0.89, `${w}×${h} 路寬 ${road}`);
    assert.ok(v.carY + 30 * v.k <= h - ins.bottom, `${w}×${h} 車子`);
  }
});

test("看得夠遠，而且東西是在畫面外面冒出來的", () => {
  for (const [w, h, ins] of SCREENS) {
    const v = computeView(w, h, 2, ins);
    const ahead = w > h ? LOOK_AHEAD.landscape : LOOK_AHEAD.portrait;
    assert.ok(depthAt(v, 0) >= ahead - 1e-6 || v.tilt === 20000, `${w}×${h} 看到 ${depthAt(v, 0)}`);
    assert.ok(yAt(v, SPAWN_AHEAD) < -20 * scaleAt(v, SPAWN_AHEAD), `${w}×${h} 冒出來的地方`);
  }
});

test("越遠越小；車子旁邊橫的和直的比例一樣，碰撞看起來才準", () => {
  const v = computeView(844, 390, 2);
  assert.equal(scaleAt(v, 0), v.k);
  assert.ok(scaleAt(v, 400) < scaleAt(v, 200) && scaleAt(v, 200) < v.k);
  assert.ok(Math.abs((yAt(v, 0) - yAt(v, 1)) / v.k - 1) < 0.01);
});

test("depthAt 和 roadXAt 換得回來：手指指著哪條車道就是哪條", () => {
  for (const [w, h, ins] of SCREENS) {
    const v = computeView(w, h, 2, ins);
    for (const d of [0, 80, 300]) {
      assert.ok(Math.abs(depthAt(v, yAt(v, d)) - d) < 1e-6);
      for (const x of [0.1, 0.5, 0.9]) assert.ok(Math.abs(roadXAt(v, xAt(v, x, d), yAt(v, d)) - x) < 1e-6);
    }
    assert.equal(roadXAt(v, v.cx, h), 0.5);
    assert.equal(roadXAt(v, v.cx + 60, h), roadXAt(v, v.cx + 60, v.carY));
  }
});
