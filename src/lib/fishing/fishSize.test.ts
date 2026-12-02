import { test } from "node:test";
import assert from "node:assert/strict";
import { CATCH_TYPES, createSwimmer } from "./fishingLogic.ts";
import {
  SIZE_RANGE,
  assignSize,
  drawSize,
  hasSize,
  isBig,
  rollSize,
  sizeClass,
  sizeScale,
  sizeT,
  sizeText,
  sizeWord,
} from "./fishSize.ts";

const seeded = (seed: number) => () => {
  seed = (seed * 1664525 + 1013904223) % 4294967296;
  return seed / 4294967296;
};

test("魚和稀有獵物都有體長範圍，垃圾和寶箱沒有", () => {
  for (const c of CATCH_TYPES) {
    const expected = !c.isJunk && c.kind !== "treasure";
    assert.equal(hasSize(c.kind), expected, c.kind);
    const range = SIZE_RANGE[c.kind];
    if (range) assert.ok(range[0] > 0 && range[1] > range[0], c.kind);
  }
});

test("rollSize：落在範圍內的整數，沒有體長的回傳 undefined 而且不用掉亂數", () => {
  const rand = seeded(7);
  for (let i = 0; i < 300; i++) {
    const cm = rollSize("koi", rand)!;
    assert.ok(Number.isInteger(cm) && cm >= 20 && cm <= 60, `${cm}`);
  }
  let calls = 0;
  assert.equal(rollSize("tire", () => (calls++, 0.5)), undefined);
  assert.equal(rollSize("treasure", () => (calls++, 0.5)), undefined);
  assert.equal(calls, 0);
});

test("大魚比較少見；boost 之後比較容易抽到大的", () => {
  const count = (boost: boolean) => {
    const rand = seeded(11);
    let big = 0;
    for (let i = 0; i < 2000; i++) if (isBig("shark", rollSize("shark", rand, boost))) big++;
    return big / 2000;
  };
  const normal = count(false);
  const boosted = count(true);
  assert.ok(normal > 0.1 && normal < 0.3, `一般 ${normal}`);
  assert.ok(boosted > 0.4, `加成 ${boosted}`);
});

test("sizeClass 依範圍分成小、普通、大、超級大", () => {
  assert.equal(sizeClass("koi", 20), "small");
  assert.equal(sizeClass("koi", 40), "medium");
  assert.equal(sizeClass("koi", 52), "big");
  assert.equal(sizeClass("koi", 60), "giant");
  assert.equal(sizeClass("koi", undefined), "medium");
  assert.equal(sizeClass("tire", 30), "medium");
  assert.equal(isBig("koi", 52), true);
  assert.equal(isBig("koi", 40), false);
  assert.equal(isBig("koi", undefined), false);
  assert.equal(sizeT("koi", 999), 1);
  assert.equal(sizeT("koi", 1), 0);
});

test("sizeScale：越大畫得越大，沒有體長的維持 1 倍", () => {
  assert.ok(sizeScale("koi", 20) < 0.8);
  assert.ok(sizeScale("koi", 60) > 1.3);
  assert.ok(sizeScale("koi", 52) > sizeScale("koi", 40));
  assert.equal(sizeScale("boot", 10), 1);
  assert.equal(sizeScale("koi", undefined), 1);
});

test("sizeText 與 sizeWord", () => {
  assert.equal(sizeText(32), "32 公分");
  assert.equal(sizeText(100), "1 公尺");
  assert.equal(sizeText(125), "1.3 公尺");
  assert.equal(sizeText(900), "9 公尺");
  assert.equal(sizeWord("small"), "小小的");
  assert.equal(sizeWord("medium"), "");
  assert.equal(sizeWord("giant"), "超級大的");
});

test("assignSize 只在還沒量過時決定體長", () => {
  const s = createSwimmer("crab", seeded(3));
  assert.equal(s.cm, undefined);
  assignSize(s, seeded(5));
  const cm = s.cm;
  assert.ok(cm !== undefined && cm >= 5 && cm <= 20);
  assignSize(s, seeded(99));
  assert.equal(s.cm, cm);
  assert.equal(drawSize(s), 42 * sizeScale("crab", cm));
  const junk = assignSize(createSwimmer("can", seeded(3)), seeded(5));
  assert.equal(junk.cm, undefined);
  assert.equal(drawSize(junk), 38);
});
