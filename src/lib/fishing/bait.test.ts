import { test } from "node:test";
import assert from "node:assert/strict";
import { CATCH_TYPES, createSwimmer, nearestSwimmer, type CatchKind, type Swimmer } from "./fishingLogic.ts";
import {
  BAITS,
  baitFans,
  baitFavor,
  baitLikes,
  eitherFavor,
  emptyProgress,
  getBait,
  isUnlocked,
  newlyUnlocked,
  nextLocked,
  normalizeProgress,
  pickBiter,
} from "./bait.ts";
import { BAIT_ART, baitUrl } from "./baitArt.ts";

const at = (kind: CatchKind, x: number, y: number): Swimmer => {
  const s = createSwimmer(kind, () => 0.5);
  s.x = x;
  s.y = y;
  return s;
};

test("第一種餌是蚯蚓：不用星星、什麼都愛吃；其他的餌越後面要越多星星", () => {
  assert.equal(BAITS[0].id, "worm");
  assert.equal(BAITS[0].stars, 0);
  assert.equal(BAITS[0].likes, null);
  for (let i = 1; i < BAITS.length; i++) {
    assert.ok(BAITS[i].stars > BAITS[i - 1].stars);
    assert.ok(BAITS[i].likes && BAITS[i].likes!.length > 0);
    for (const k of BAITS[i].likes!) assert.ok(CATCH_TYPES.some((c) => c.kind === k), k);
  }
  for (const c of CATCH_TYPES) assert.ok(baitLikes(getBait("worm"), c.kind));
});

test("每一種獵物至少有一種特別的餌喜歡牠（美人魚、垃圾也有）", () => {
  for (const c of CATCH_TYPES) {
    assert.ok(BAITS.some((b) => b.likes?.includes(c.kind)), `${c.kind} 沒有餌`);
  }
});

test("每種餌都有自己畫的圖", () => {
  for (const b of BAITS) {
    assert.ok(BAIT_ART[b.id].length > 50);
    assert.ok(baitUrl(b.id).startsWith("data:image/svg+xml"));
  }
});

test("pickBiter：蚯蚓跟「最近的那隻」一樣", () => {
  const pond = [at("shark", 0.2, 0.3), at("koi", 0.6, 0.5), at("tire", 0.9, 0.9)];
  for (const [x, y] of [[0.1, 0.1], [0.55, 0.6], [0.95, 0.95]]) {
    assert.equal(pickBiter(pond, x, y, getBait("worm")), nearestSwimmer(pond, x, y));
  }
  assert.equal(pickBiter([], 0.5, 0.5, getBait("worm")), null);
});

test("pickBiter：喜歡這種餌的魚優先，就算別的魚比較近", () => {
  const shark = at("shark", 0.5, 0.5);
  const koi = at("koi", 0.8, 0.6);
  const tire = at("tire", 0.3, 0.9);
  const pond = [shark, koi, tire];
  assert.equal(pickBiter(pond, 0.5, 0.52, getBait("bread")), koi);
  assert.equal(pickBiter(pond, 0.5, 0.52, getBait("fishball")), shark);
  assert.equal(pickBiter(pond, 0.5, 0.52, getBait("magnet")), tire);
});

test("pickBiter：沒有喜歡的魚（或離太遠）就是最近的那隻，一定釣得到東西", () => {
  const shark = at("shark", 0.5, 0.5);
  const farKoi = at("koi", 0.02, 0.95);
  assert.equal(pickBiter([shark], 0.5, 0.52, getBait("bread")), shark);
  assert.equal(pickBiter([shark, farKoi], 0.95, 0.1, getBait("bread")), shark);
});

test("解鎖：星星夠了才能用，newlyUnlocked 只回傳剛跨過門檻的", () => {
  assert.ok(isUnlocked(getBait("worm"), 0));
  assert.ok(!isUnlocked(getBait("bread"), 0));
  assert.deepEqual(newlyUnlocked(0, 1).map((b) => b.id), ["bread"]);
  assert.deepEqual(newlyUnlocked(1, 2), []);
  assert.deepEqual(newlyUnlocked(2, 3).map((b) => b.id), ["fishball"]);
  assert.equal(nextLocked(0)?.id, "bread");
  assert.equal(nextLocked(4)?.id, "magnet");
  assert.equal(nextLocked(99), null);
});

test("baitFavor / eitherFavor / baitFans", () => {
  assert.equal(baitFavor(getBait("worm")), undefined);
  const bread = baitFavor(getBait("bread"))!;
  const type = (k: CatchKind) => CATCH_TYPES.find((c) => c.kind === k)!;
  assert.ok(bread(type("koi")));
  assert.ok(!bread(type("shark")));
  const junk = (c: { isJunk: boolean }) => c.isJunk;
  assert.equal(eitherFavor(undefined, undefined), undefined);
  assert.equal(eitherFavor(junk, undefined), junk);
  const both = eitherFavor(junk, bread)!;
  assert.ok(both(type("tire")) && both(type("koi")) && !both(type("shark")));
  assert.deepEqual(baitFans(getBait("worm")), []);
  assert.deepEqual(baitFans(getBait("magnet")), ["treasure"]);
});

test("normalizeProgress：壞掉的資料變回預設，還沒解鎖的餌改回蚯蚓", () => {
  assert.deepEqual(normalizeProgress(null), emptyProgress());
  assert.deepEqual(normalizeProgress("abc"), emptyProgress());
  assert.deepEqual(normalizeProgress({ stars: -3, bait: "nope" }), { stars: 0, bait: "worm" });
  assert.deepEqual(normalizeProgress({ stars: 2.7, bait: "bread" }), { stars: 2, bait: "bread" });
  assert.deepEqual(normalizeProgress({ stars: 2, bait: "magnet" }), { stars: 2, bait: "worm" });
  assert.deepEqual(normalizeProgress({ stars: 9, bait: "star" }), { stars: 9, bait: "star" });
});
