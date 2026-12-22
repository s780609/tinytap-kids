import { test } from "node:test";
import assert from "node:assert/strict";
import { BIG, BLOOM, PLOTS, SEEDS, VASE, blooming, cut, dayOf, flowerName, give, guest, isSecret, newGarden, parseGarden, pour, seedName, sow, vaseFull, wakeUp, type Garden } from "./garden.ts";

const zero = () => 0;
const grown = (g: Garden, i: number) => {
  let s = g;
  for (let n = 0; n < 40; n++) s = pour(s, i, 0.25);
  return s;
};

test("種下去、澆水三次長大到開花，之後再澆也不會變", () => {
  let g = sow(newGarden(), 2, "tulip", zero);
  assert.equal(g.plots[2]?.flower, "tulip");
  assert.equal(sow(g, 2, "rose", zero), g, "種過的洞不能再種");
  for (let s = 1; s <= BLOOM; s++) {
    for (let i = 0; i < 4; i++) g = pour(g, 2, 0.25);
    assert.equal(g.plots[2]?.stage, s);
  }
  assert.equal(pour(g, 2, 1), g);
  assert.equal(pour(g, 0, 1), g, "空的洞澆水沒事");
});

test("神秘種子一定是特別的花", () => {
  for (const r of [0, 0.3, 0.6, 0.999]) assert.ok(isSecret(sow(newGarden(), 0, "mystery", () => r).plots[0]!.flower));
  for (const s of SEEDS) assert.ok(seedName(s));
});

test("剪花：開了才能剪，五朵一瓶，滿了先送人", () => {
  let g = sow(newGarden(), 0, "daisy", zero);
  assert.equal(cut(g, 0), g);
  assert.equal(cut(g, 1), g);
  for (let i = 0; i < PLOTS; i++) g = grown(sow(g, i, "daisy", zero), i);
  for (let i = 0; i < VASE; i++) {
    assert.equal(give(g), g);
    g = cut(g, i);
    assert.equal(g.plots[i], null);
  }
  assert.ok(vaseFull(g));
  assert.equal(cut(g, 5), g, "花瓶滿了");
  const first = guest(g);
  g = give(g);
  assert.deepEqual([g.vase.length, g.gifts], [0, 1]);
  assert.notEqual(guest(g), first);
  assert.ok(blooming(cut(g, 0).plots[5]));
});

test("隔天每一棵都長大，同一天再打開不會", () => {
  let g = wakeUp(sow(newGarden(), 0, "rose", zero), "2026-12-22");
  assert.equal(g.plots[0]?.stage, 0, "第一天不會自己長");
  assert.equal(wakeUp(g, "2026-12-22"), g);
  for (let d = 23; d < 30; d++) g = wakeUp(g, `2026-12-${d}`);
  assert.equal(g.plots[0]?.stage, BIG, "長到最大就停，不會枯");
  assert.equal(dayOf(new Date(2026, 0, 5, 23, 59)), "2026-01-05");
});

test("存檔：讀回來一樣；壞掉的只丟壞的那一格", () => {
  const g = grown(sow(wakeUp(newGarden(), "2026-12-22"), 3, "sunflower", zero), 3);
  assert.deepEqual(parseGarden(JSON.parse(JSON.stringify(g))), g);
  for (const bad of [null, 3, "x", [], { plots: 5, vase: {}, gifts: -2, day: 7 }]) assert.deepEqual(parseGarden(bad), newGarden());
  const mixed = parseGarden({ plots: [{ flower: "cactus", stage: 1 }, { flower: "rose", stage: 99, water: "x" }], vase: ["rose", "nope"], gifts: 2, day: "2026-12-22" });
  assert.equal(mixed.plots[0], null);
  assert.deepEqual(mixed.plots[1], { flower: "rose", stage: BIG, water: 0 });
  assert.deepEqual(mixed.vase, ["rose"]);
  assert.equal(mixed.plots.length, PLOTS);
  assert.equal(flowerName("rose"), "玫瑰花");
});
