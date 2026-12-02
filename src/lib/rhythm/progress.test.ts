import { test } from "node:test";
import assert from "node:assert/strict";
import {
  DEFAULT_SCENE,
  UNLOCKS,
  isUnlocked,
  newUnlocks,
  nextUnlock,
  resolveScene,
  totalStars,
  unlockProgress,
  unlockedList,
} from "./progress.ts";
import { ALL_SONGS } from "./songs.ts";
import { DIFFICULTIES } from "./chart.ts";

const KEYS = ALL_SONGS.flatMap((s) => Object.keys(DIFFICULTIES).map((d) => `${s.id}:${d}`));

test("UNLOCKS：依星數遞增、id 不重複，一開始就有預設佈景，佈景與朋友都有", () => {
  for (let i = 1; i < UNLOCKS.length; i++) {
    assert.ok(UNLOCKS[i].stars > UNLOCKS[i - 1].stars, `${UNLOCKS[i].id} 的門檻沒有比前一個高`);
  }
  assert.equal(new Set(UNLOCKS.map((u) => u.id)).size, UNLOCKS.length);
  assert.equal(new Set(UNLOCKS.map((u) => u.emoji)).size, UNLOCKS.length);
  const first = UNLOCKS[0];
  assert.deepEqual([first.id, first.kind, first.stars], [DEFAULT_SCENE, "scene", 0]);
  assert.ok(UNLOCKS.filter((u) => u.kind === "scene").length >= 4);
  assert.ok(UNLOCKS.filter((u) => u.kind === "guest").length >= 3);
});

test("只玩「慢慢」也收集得完：最高門檻 ≤ 歌曲數 × 3，而且每首只拿一顆星也有東西解鎖", () => {
  const max = UNLOCKS[UNLOCKS.length - 1].stars;
  assert.ok(max <= ALL_SONGS.length * 3, `最高門檻 ${max} > ${ALL_SONGS.length * 3}`);
  assert.ok(unlockedList(ALL_SONGS.length).length >= 4);
  assert.ok(UNLOCKS[1].stars <= 3, "玩一兩首就有第一個驚喜");
});

test("totalStars：只算目前存在的歌曲與難度，壞資料當 0，每筆夾在 0～3", () => {
  assert.equal(totalStars({}, KEYS), 0);
  const best: Record<string, unknown> = {
    "twinkle:easy": { stars: 3, score: 1000 },
    "twinkle:normal": { stars: 2 },
    "twinkle:hard": { stars: 1 },
    "bee:easy": { stars: 9 }, // 超過 3 → 3
    "farm:easy": { stars: -2 }, // 負的 → 0
    "tigers:easy": { stars: "3" }, // 不是數字 → 0
    "london:easy": null,
    "mary:easy": { score: 500 }, // 沒有 stars
    "jingle:easy": { stars: 2.9 }, // 無條件捨去 → 2
    "removed-song:easy": { stars: 3 }, // 不存在的歌不算
    "twinkle:expert": { stars: 3 }, // 不存在的難度不算
  };
  assert.equal(totalStars(best, KEYS), 3 + 2 + 1 + 3 + 0 + 0 + 0 + 0 + 2);
  // 舊版紀錄（只有慢慢、快快）照樣算得出來
  assert.equal(totalStars({ "twinkle:easy": { stars: 3 }, "bee:normal": { stars: 2 } }, KEYS), 5);
});

test("unlockedList / isUnlocked / nextUnlock 依星數", () => {
  assert.deepEqual(
    unlockedList(0).map((u) => u.id),
    ["night"]
  );
  assert.deepEqual(
    unlockedList(10).map((u) => u.id),
    ["night", "rabbit", "beach", "frog"]
  );
  assert.deepEqual(
    unlockedList(10, "guest").map((u) => u.id),
    ["rabbit", "frog"]
  );
  assert.deepEqual(
    unlockedList(10, "scene").map((u) => u.id),
    ["night", "beach"]
  );
  assert.equal(isUnlocked("night", 0), true);
  assert.equal(isUnlocked("rabbit", 2), false);
  assert.equal(isUnlocked("rabbit", 3), true);
  assert.equal(isUnlocked("no-such", 999), false);
  assert.equal(nextUnlock(0)?.id, "rabbit");
  assert.equal(nextUnlock(3)?.id, "beach");
  assert.equal(nextUnlock(35)?.id, "space");
  assert.equal(nextUnlock(36), null);
  assert.equal(unlockedList(999).length, UNLOCKS.length);
});

test("newUnlocks：只回傳這次跨過門檻的，沒變多或倒退就是空的", () => {
  assert.deepEqual(newUnlocks(0, 2), []);
  assert.deepEqual(
    newUnlocks(2, 3).map((u) => u.id),
    ["rabbit"]
  );
  assert.deepEqual(
    newUnlocks(2, 6).map((u) => u.id),
    ["rabbit", "beach"]
  );
  assert.deepEqual(newUnlocks(6, 6), []);
  assert.deepEqual(newUnlocks(6, 4), []);
  // 一開始就有的預設佈景不會被當成新解鎖
  assert.ok(!newUnlocks(0, 100).some((u) => u.id === DEFAULT_SCENE));
});

test("unlockProgress：以上一個門檻為起點，介於 0～1；全部解鎖是 1", () => {
  assert.equal(unlockProgress(0), 0);
  assert.ok(Math.abs(unlockProgress(1) - 1 / 3) < 1e-9);
  assert.equal(unlockProgress(3), 0); // 剛解鎖兔子，往海邊（6）重新算
  assert.ok(Math.abs(unlockProgress(8) - 0.5) < 1e-9); // 6 → 10 的中間
  assert.equal(unlockProgress(36), 1);
  assert.equal(unlockProgress(500), 1);
  for (let s = 0; s <= 40; s++) {
    const p = unlockProgress(s);
    assert.ok(p >= 0 && p <= 1);
  }
});

test("resolveScene：存的佈景還沒解鎖、不認得、或其實是朋友時退回預設", () => {
  assert.equal(resolveScene(null, 0), DEFAULT_SCENE);
  assert.equal(resolveScene("", 50), DEFAULT_SCENE);
  assert.equal(resolveScene("beach", 5), DEFAULT_SCENE);
  assert.equal(resolveScene("beach", 6), "beach");
  assert.equal(resolveScene("space", 36), "space");
  assert.equal(resolveScene("rabbit", 50), DEFAULT_SCENE);
  assert.equal(resolveScene("<script>", 50), DEFAULT_SCENE);
});
