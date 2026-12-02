import { test } from "node:test";
import assert from "node:assert/strict";
import {
  DEX_TYPES,
  SIZED_TYPES,
  bigMedalCount,
  dexCount,
  emptyDex,
  hasBigMedal,
  isDexComplete,
  normalizeDex,
  recordCatch,
} from "./fishDex.ts";

test("圖鑑收錄魚和稀有獵物，不收垃圾", () => {
  const kinds = DEX_TYPES.map((c) => c.kind);
  assert.ok(kinds.includes("shark"));
  assert.ok(kinds.includes("mermaid"));
  assert.ok(!kinds.includes("tire"));
  assert.ok(!kinds.includes("can"));
});

test("recordCatch：第一次釣到是新發現，第二次只加數量", () => {
  const a = recordCatch(emptyDex(), "koi");
  assert.equal(a.isNew, true);
  assert.equal(a.dex.caught.koi, 1);
  const b = recordCatch(a.dex, "koi");
  assert.equal(b.isNew, false);
  assert.equal(b.dex.caught.koi, 2);
  assert.equal(dexCount(b.dex), 1);
  assert.equal(a.dex.caught.koi, 1, "不改到原本的物件");
});

test("垃圾不會記進圖鑑", () => {
  const dex = emptyDex();
  const r = recordCatch(dex, "boot");
  assert.equal(r.isNew, false);
  assert.equal(r.dex, dex);
});

test("最後一種釣到時 justCompleted 只出現一次", () => {
  let dex = emptyDex();
  const results = DEX_TYPES.map((c) => {
    const r = recordCatch(dex, c.kind);
    dex = r.dex;
    return r.justCompleted;
  });
  assert.deepEqual(results.slice(0, -1).every((x) => !x), true);
  assert.equal(results[results.length - 1], true);
  assert.equal(isDexComplete(dex), true);
  assert.equal(recordCatch(dex, "koi").justCompleted, false, "之後再釣不會再慶祝");
});

test("recordCatch 記住最大的一隻：第一次量到不算破紀錄，比較小的不會蓋掉", () => {
  const a = recordCatch(emptyDex(), "koi", 30);
  assert.equal(a.dex.best.koi, 30);
  assert.equal(a.isRecord, false);
  const b = recordCatch(a.dex, "koi", 25);
  assert.equal(b.dex.best.koi, 30);
  assert.equal(b.isRecord, false);
  assert.equal(b.dex.caught.koi, 2);
  const c = recordCatch(b.dex, "koi", 41);
  assert.equal(c.dex.best.koi, 41);
  assert.equal(c.isRecord, true);
  assert.equal(a.dex.best.koi, 30, "不改到原本的物件");
  const d = recordCatch(c.dex, "koi");
  assert.equal(d.dex.best.koi, 41, "沒給體長就不動紀錄");
  assert.equal(d.isRecord, false);
});

test("大魚獎章：釣到夠大的才有，同一種只拿一次；寶箱沒有體長", () => {
  assert.ok(!SIZED_TYPES.some((c) => c.kind === "treasure"));
  assert.equal(SIZED_TYPES.length, DEX_TYPES.length - 1);
  const small = recordCatch(emptyDex(), "koi", 22);
  assert.equal(small.newMedal, false);
  assert.equal(hasBigMedal(small.dex, "koi"), false);
  const big = recordCatch(small.dex, "koi", 55);
  assert.equal(big.newMedal, true);
  assert.equal(hasBigMedal(big.dex, "koi"), true);
  assert.equal(bigMedalCount(big.dex), 1);
  assert.equal(recordCatch(big.dex, "koi", 59).newMedal, false);
  const chest = recordCatch(big.dex, "treasure", 80);
  assert.equal(chest.dex.best.treasure, undefined);
  assert.equal(chest.newMedal, false);
});

test("normalizeDex：舊格式（沒有 best）的紀錄照樣讀得進來，壞掉的欄位丟掉", () => {
  const old = normalizeDex({ caught: { koi: 3, shark: 1 }, celebrated: true });
  assert.deepEqual(old, { caught: { koi: 3, shark: 1 }, celebrated: true, best: {} });
  assert.equal(dexCount(old), 2);
  assert.equal(recordCatch(old, "koi", 33).dex.best.koi, 33);
  assert.deepEqual(normalizeDex(null), emptyDex());
  assert.deepEqual(normalizeDex("x"), emptyDex());
  assert.deepEqual(
    normalizeDex({ caught: { koi: "3", crab: 2, nope: 5 }, best: { crab: -1, koi: 44 }, celebrated: "yes" }),
    { caught: { crab: 2 }, celebrated: false, best: { koi: 44 } }
  );
});
