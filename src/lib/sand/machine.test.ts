import { test } from "node:test";
import assert from "node:assert/strict";
import {
  addPart,
  BOARD_COLS,
  BOARD_ROWS,
  bucketRect,
  canPlace,
  createMachine,
  emptyBucket,
  fitPlank,
  PART_LIMIT,
  PLANK_MAX,
  plankAt,
  removePartAt,
  turnPartAt,
  starsFor,
  stepMachine,
  WHEEL_GOAL,
  type Machine,
  type MachineParts,
} from "./machine.ts";
import { countSand, dyeOf, EMPTY, kindOf, LOOSE } from "./sandGrid.ts";
import { MACHINE_LEVELS } from "./machineLevels.ts";
import { freshBuild, parseBuild, parseStars, totalStars, withStars } from "./machineSave.ts";

const seeded = (seed = 1) => {
  let s = seed;
  return () => {
    s = (s * 1664525 + 1013904223) % 4294967296;
    return s / 4294967296;
  };
};
const run = (m: Machine, seconds: number, rand = seeded(3)) => {
  for (let i = 0; i < seconds * 60 && !m.won; i++) stepMachine(m, rand);
  return m;
};

for (const level of MACHINE_LEVELS) {
  test(`機關「${level.title}」：照解法過得了，什麼都不畫過不了`, () => {
    assert.ok(level.solution.length <= level.par, "解法要拿得到三顆星");
    const planks = level.solution.map((p) => fitPlank(level, p.x1, p.y1, p.x2, p.y2));
    planks.forEach((p, i) => assert.ok(p, `第 ${i + 1} 條木板放得下`));
    for (const seed of [3, 11]) {
      const m = run(createMachine(level, planks.filter((p) => p !== null)), 40, seeded(seed));
      assert.ok(m.won, `40 秒內要過關（亂數 ${seed}）`);
    }
    assert.ok(!run(createMachine(level), 25).won);
  });
}

test("關卡編號不重複，零件都在盤面裡", () => {
  assert.equal(new Set(MACHINE_LEVELS.map((l) => l.id)).size, MACHINE_LEVELS.length);
  for (const l of MACHINE_LEVELS) {
    for (const b of l.buckets) {
      const { c0, c1, r1 } = bucketRect(b);
      assert.ok(c0 >= 0 && c1 < BOARD_COLS && r1 < BOARD_ROWS, l.id);
    }
    for (const g of l.gates ?? []) assert.ok(l.wheels?.[g.wheel], `${l.id} 的門要有水車`);
  }
});

test("再緩的木板沙也會往低的那邊溜，不會積著不動", () => {
  const parts: MachineParts = { hoppers: [{ x: 40 }], buckets: [{ x: 90, y: 140, w: 40, h: 24 }] };
  const m = run(createMachine(parts, [{ x1: 24, y1: 60, x2: 84, y2: 66 }]), 30);
  assert.ok(m.won);
});

test("染色的桶子只收同色的沙", () => {
  const m = run(createMachine({ hoppers: [{ x: 60, dye: 2 }], buckets: [{ x: 60, y: 140, w: 30, h: 22, dye: 1 }] }), 10);
  assert.equal(m.won, false);
  assert.equal(m.buckets[0].fill, 0);
});

test("沙穿過染色圈會變色", () => {
  const m = run(createMachine({ hoppers: [{ x: 60 }], buckets: [{ x: 60, y: 140, w: 30, h: 22, dye: 3 }], dyers: [{ x: 60, y: 70, w: 24, dye: 3 }] }), 20);
  assert.ok(m.won);
});

test("沙落在哪一邊，水車就往哪一邊轉", () => {
  const spin = (x: number) => {
    const m = createMachine({ hoppers: [{ x }], buckets: [], wheels: [{ x: 60, y: 80, r: 16 }] });
    run(m, 4);
    return m.wheels[0];
  };
  assert.ok(spin(70).speed > 0);
  assert.ok(spin(50).speed < 0);
  assert.equal(WHEEL_GOAL > 0, true);
});

test("彈簧床把沙彈過高牆，方向照著 dir", () => {
  const land = (dir: number) => {
    const m = createMachine({ hoppers: [{ x: 60 }], buckets: [], pads: [{ x: 60, y: 130, w: 24, dir }] });
    run(m, 3);
    const up = m.grains.filter((p) => p.vy < 0);
    assert.ok(up.length > 20);
    return up.reduce((a, p) => a + p.x, 0) / up.length;
  };
  assert.ok(land(1) > 68);
  assert.ok(land(-1) < 52);
  assert.ok(Math.abs(land(0) - 60) < 3);
});

test("風扇把沙吹向旁邊，木板擋得住風", () => {
  const parts: MachineParts = { hoppers: [{ x: 50 }], buckets: [{ x: 84, y: 146, w: 40, h: 24 }], fans: [{ x: 10, y: 90, dir: 1, len: 60 }] };
  assert.ok(run(createMachine(parts), 20).won);
  assert.ok(!run(createMachine(parts, [{ x1: 30, y1: 80, x2: 30, y2: 100 }]), 20).won);
});

test("沙掉進傳送門會從另一邊出來，一粒都不會漏掉", () => {
  const m = createMachine({ hoppers: [{ x: 30 }], buckets: [{ x: 90, y: 146, w: 34, h: 24 }], portals: [{ x: 30, y: 100, x2: 90, y2: 50, w: 26 }] });
  const rand = seeded(5);
  for (let i = 0; i < 600 && !m.won; i++) {
    stepMachine(m, rand);
    for (let r = 112; r < BOARD_ROWS; r++) for (let c = 0; c < 60; c++) assert.equal(m.grid.cells[r * BOARD_COLS + c], EMPTY);
  }
  assert.ok(m.won);
});

test("自己蓋：新零件放得下、點一下換方向、傳送門再點是搬出口", () => {
  const { parts } = freshBuild();
  const m = createMachine(parts);
  assert.ok(addPart(m, "fan", 12, 100));
  assert.equal(parts.fans![0].dir, 1);
  assert.ok(turnPartAt(m, 12, 100));
  assert.equal(parts.fans![0].dir, -1);
  assert.ok(addPart(m, "pad", 50, 136));
  for (const dir of [-1, 0, 1]) {
    assert.ok(turnPartAt(m, 50, 136));
    assert.equal(parts.pads![0].dir, dir);
  }
  assert.ok(addPart(m, "portal", 60, 60));
  assert.ok(addPart(m, "portal", 100, 40));
  assert.equal(parts.portals!.length, 1);
  assert.deepEqual([parts.portals![0].x, parts.portals![0].x2, parts.portals![0].y2], [60, 100, 40]);
  assert.equal(turnPartAt(m, 60, 60), false);
  assert.ok(removePartAt(m, 100, 40));
  assert.equal(parts.portals!.length, 0);
  assert.deepEqual(parseBuild(JSON.stringify({ parts, planks: [] })).parts, parts);
});

test("以前存的機關沒有新零件，照樣打得開", () => {
  const old = { parts: { hoppers: [{ x: 33 }], buckets: [], wheels: [], dyers: [] }, planks: [] };
  assert.equal(parseBuild(JSON.stringify(old)).parts.hoppers[0].x, 33);
});

test("沙會從盤面底下流走，倒再久也不會塞滿", () => {
  const m = createMachine({ hoppers: [{ x: 60 }], buckets: [{ x: 20, y: 140, w: 28, h: 22 }] });
  run(m, 60);
  assert.ok(countSand(m.grid) + m.grains.length < 1500);
});

test("fitPlank：碰到水車或桶子就停在前面，太短或起點不行就不放，太長會縮短", () => {
  const parts: MachineParts = { hoppers: [{ x: 60 }], buckets: [{ x: 90, y: 140, w: 30, h: 22 }], wheels: [{ x: 60, y: 80, r: 16 }] };
  const p = fitPlank(parts, 5, 80, 115, 80);
  assert.ok(p && p.x2 < 60 - 16);
  assert.equal(fitPlank(parts, 60, 80, 110, 40), null);
  assert.equal(fitPlank(parts, 10, 50, 14, 50), null);
  const long = fitPlank({ hoppers: [], buckets: [] }, 2, 25, 118, 145);
  assert.ok(long && Math.hypot(long.x2 - long.x1, long.y2 - long.y1) <= PLANK_MAX);
  assert.equal(canPlace(parts, 60, 5), false, "桶口前面不能放");
});

test("plankAt 找得到離手指最近的木板", () => {
  const planks = [{ x1: 10, y1: 40, x2: 50, y2: 40 }, { x1: 10, y1: 60, x2: 50, y2: 60 }];
  assert.equal(plankAt(planks, 30, 57, 6), 1);
  assert.equal(plankAt(planks, 30, 50, 6), -1);
});

test("星星：木板用得越少越多顆，過關至少一顆", () => {
  assert.deepEqual([1, 2, 3, 4, 9].map((n) => starsFor(n, 2)), [3, 3, 2, 1, 1]);
});

test("自己蓋：放零件、不能疊在一起、超過上限換掉最早的、拿得掉", () => {
  const { parts, planks } = freshBuild();
  const m = createMachine(parts, planks);
  assert.ok(addPart(m, "wheel", 30, 110));
  assert.equal(addPart(m, "wheel", 34, 112), false);
  assert.ok(addPart(m, "wheel", 50, 70), "擋到木板還是放得下");
  assert.equal(m.planks.length, 0, "被擋到的木板拿掉");
  assert.ok(addPart(m, "wheel", 100, 60));
  assert.ok(addPart(m, "wheel", 30, 110), "滿了就換掉最早放的那一個");
  assert.equal(m.parts.wheels?.length, PART_LIMIT.wheel);
  assert.equal(m.wheels.length, PART_LIMIT.wheel);
  assert.ok(removePartAt(m, 30, 110));
  assert.equal(removePartAt(m, 30, 110), false);
  run(m, 2);
});

test("emptyBucket 把桶子清空，可以再裝", () => {
  const m = run(createMachine({ hoppers: [{ x: 60 }], buckets: [{ x: 60, y: 140, w: 28, h: 22 }] }), 20);
  assert.ok(m.buckets[0].done);
  emptyBucket(m, 0);
  assert.deepEqual(m.buckets[0], { fill: 0, done: false });
  const { c0, c1, r0 } = bucketRect(m.parts.buckets[0]);
  for (let c = c0 + 2; c <= c1 - 2; c++) assert.equal(m.grid.cells[(r0 + 8) * BOARD_COLS + c], EMPTY);
});

test("沙的顏色跟著桶子走", () => {
  const m = run(createMachine({ hoppers: [{ x: 60, dye: 2 }], buckets: [] }), 2);
  assert.ok(m.grains.every((p) => kindOf(p.cell) === LOOSE && dyeOf(p.cell) === 2));
});

test("存檔：壞掉的資料當成沒存過，只留比較好的成績", () => {
  assert.deepEqual(parseStars("不是 JSON"), {});
  assert.deepEqual(parseStars('{"first":3,"gate":9,"nope":2}'), { first: 3 });
  const s = withStars(withStars({}, "first", 3), "first", 1);
  assert.equal(s.first, 3);
  assert.equal(totalStars(withStars(s, "two", 2)), 5);
  const mine = freshBuild();
  assert.deepEqual(parseBuild(JSON.stringify(mine)), mine);
  assert.deepEqual(parseBuild('{"parts":{"hoppers":[{"x":9999}]},"planks":[]}'), freshBuild());
  assert.deepEqual(parseBuild(null), freshBuild());
});
