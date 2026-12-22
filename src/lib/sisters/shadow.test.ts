import { test } from "node:test";
import assert from "node:assert/strict";
import { SHADOW_IDS, allFound, find, infoOf, newRound, planOf, shadowAt, type ShadowRound } from "./shadow.ts";

const seq = (seed: number) => () => (seed = (seed * 16807) % 2147483647) / 2147483647;

test("每一關：數量對、不重複、沒有兩個輪廓很像的、順序不一樣", () => {
  for (let seed = 1; seed < 60; seed++) {
    const rand = seq(seed * 997);
    let r: ShadowRound | null = null;
    for (let i = 0; i < 20; i++) {
      const next = newRound(r, rand);
      const plan = planOf(i);
      assert.equal(next.n, i);
      assert.equal(next.mode, plan.mode);
      assert.equal(next.items.length, plan.count);
      assert.equal(new Set(next.items).size, plan.count);
      const likes = next.items.map((x) => infoOf(x).like).filter(Boolean);
      assert.equal(new Set(likes).size, likes.length);
      if (next.mode === "guess") {
        assert.equal(next.shadows.length, 1);
        assert.ok(next.items.includes(next.shadows[0]));
      } else {
        assert.deepEqual([...next.shadows].sort(), [...next.items].sort());
        assert.notDeepEqual(next.shadows, next.items);
      }
      r = next;
    }
  }
});

test("亂數剛好是 0 或接近 1 也不會壞", () => {
  for (const v of [0, 0.999999]) {
    let r: ShadowRound | null = null;
    for (let i = 0; i < 14; i++) r = newRound(r, () => v);
    assert.equal(r!.items.length, planOf(13).count);
  }
});

test("動物都有提示；玩很久關卡會一直輪，猜猜看也會再出現", () => {
  for (const id of SHADOW_IDS) if (infoOf(id).kind === "animal") assert.ok(infoOf(id).clue, id);
  const later = Array.from({ length: 10 }, (_, i) => planOf(30 + i).mode);
  assert.ok(later.includes("guess") && later.includes("match"));
});

test("找到：重複找、找錯都不變", () => {
  let r = newRound(null, seq(5));
  const wrong = SHADOW_IDS.find((x) => !r.shadows.includes(x))!;
  assert.equal(find(r, wrong), r);
  for (const id of r.shadows) {
    r = find(r, id);
    assert.equal(find(r, id), r);
  }
  assert.ok(allFound(r));
});

test("放手的位置：自己的影子優先，旁邊一點也算，太遠不算", () => {
  const c = [
    { id: "car", x: 100, y: 100, r: 50 },
    { id: "drum", x: 190, y: 100, r: 50 },
  ] as const;
  assert.equal(shadowAt(c, "car", 148, 100), "car");
  assert.equal(shadowAt(c, "drum", 144, 100), "drum");
  assert.equal(shadowAt(c, "car", 100, 160), "car");
  assert.equal(shadowAt(c, "car", 190, 100), "drum");
  assert.equal(shadowAt(c, "car", 100, 300), null);
});
