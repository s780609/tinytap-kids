import { test } from "node:test";
import assert from "node:assert/strict";
import { CARS, getCar, isCarUnlocked, newlyUnlockedCars, nextLockedCar } from "./cars.ts";
import { TRACKS, getTrack, trackIndex } from "./tracks.ts";
import {
  applyResult,
  emptySave,
  isTrackUnlocked,
  parseSave,
  selectCar,
  selectTrack,
  totalStars,
} from "./progress.ts";

test("一開始只有第一條賽道和第一台車", () => {
  const save = emptySave();
  assert.equal(isTrackUnlocked(save, 0), true);
  for (let i = 1; i < TRACKS.length + 2; i++) assert.equal(isTrackUnlocked(save, i), false);
  assert.equal(CARS[0].unlockAt, 0);
  assert.deepEqual(CARS.filter((c) => isCarUnlocked(c, save.bank)).map((c) => c.id), ["red"]);
  assert.equal(nextLockedCar(0)?.id, CARS[1].id);
});

test("車子的解鎖門檻一台比一台高", () => {
  for (let i = 1; i < CARS.length; i++) assert.ok(CARS[i].unlockAt > CARS[i - 1].unlockAt);
  assert.equal(new Set(CARS.map((c) => c.id)).size, CARS.length);
  assert.equal(nextLockedCar(CARS[CARS.length - 1].unlockAt), null);
  assert.deepEqual(newlyUnlockedCars(0, CARS[2].unlockAt).map((c) => c.id), [CARS[1].id, CARS[2].id]);
  assert.deepEqual(newlyUnlockedCars(5, 6), []);
  assert.equal(getCar("rocket").style, "rocket");
});

test("到終點：金幣進存錢筒、記下星星、解鎖下一條賽道", () => {
  const meadow = TRACKS[0];
  const r = applyResult(emptySave(), meadow, meadow.starCoins[0], "finish");
  assert.equal(r.stars, 2);
  assert.equal(r.newStars, true);
  assert.equal(r.newBest, false, "第一次玩不算破紀錄");
  assert.equal(r.unlockedTrack?.id, TRACKS[1].id);
  assert.equal(r.save.bank, meadow.starCoins[0]);
  assert.equal(r.save.stars.meadow, 2);
  assert.equal(isTrackUnlocked(r.save, 1), true);
  assert.equal(isTrackUnlocked(r.save, 2), false);

  // 再跑一次比較差：星星不會變少，也不會重複解鎖
  const again = applyResult(r.save, meadow, 3, "finish");
  assert.equal(again.stars, 1);
  assert.equal(again.newStars, false);
  assert.equal(again.unlockedTrack, null);
  assert.equal(again.save.stars.meadow, 2);
  assert.equal(again.save.best.meadow, meadow.starCoins[0]);
  assert.equal(again.save.bank, meadow.starCoins[0] + 3);

  // 破紀錄
  const better = applyResult(again.save, meadow, meadow.starCoins[1] + 5, "finish");
  assert.equal(better.stars, 3);
  assert.equal(better.newBest, true);
  assert.equal(totalStars(better.save), 3);
});

test("中途休息：沒有星星、不解鎖賽道，但金幣照樣存起來、車子照樣解鎖", () => {
  const r = applyResult(emptySave(), TRACKS[0], CARS[1].unlockAt, "rest");
  assert.equal(r.stars, 0);
  assert.equal(r.unlockedTrack, null);
  assert.equal(isTrackUnlocked(r.save, 1), false);
  assert.equal(r.save.bank, CARS[1].unlockAt);
  assert.deepEqual(r.unlockedCars.map((c) => c.id), [CARS[1].id]);
  assert.deepEqual(r.save.stars, {});
});

test("最後一條賽道到終點沒有下一條可以解鎖", () => {
  const last = TRACKS[TRACKS.length - 1];
  const r = applyResult(emptySave(), last, 0, "finish");
  assert.equal(r.unlockedTrack, null);
  assert.equal(trackIndex(last.id), TRACKS.length - 1);
  assert.equal(getTrack("snow").name, "雪地");
});

test("選車、選賽道：還沒解鎖的選不了", () => {
  const save = emptySave();
  assert.equal(selectCar(save, "rocket"), save);
  assert.equal(selectTrack(save, "night"), save);
  const rich = { ...save, bank: 1000, stars: { meadow: 1 } };
  assert.equal(selectCar(rich, "rocket").car, "rocket");
  assert.equal(selectTrack(rich, "beach").track, "beach");
  assert.equal(selectTrack(rich, "forest"), rich);
  assert.equal(selectCar(rich, "red"), rich, "選同一台不產生新物件");
});

test("讀檔：壞掉的資料用預設值，奇怪的數字會被整理", () => {
  assert.deepEqual(parseSave(null), emptySave());
  assert.deepEqual(parseSave("不是 JSON"), emptySave());
  assert.deepEqual(parseSave("[1,2]"), emptySave());
  assert.deepEqual(parseSave('"x"'), emptySave());

  const good = parseSave(
    JSON.stringify({ bank: 130, stars: { meadow: 3, beach: 1 }, best: { meadow: 40 }, car: "jeep", track: "forest" })
  );
  assert.deepEqual(good, {
    bank: 130,
    stars: { meadow: 3, beach: 1 },
    best: { meadow: 40 },
    car: "jeep",
    track: "forest",
  });
  // 存進去再讀出來一樣
  assert.deepEqual(parseSave(JSON.stringify(good)), good);

  const odd = parseSave(
    JSON.stringify({ bank: -5, stars: { meadow: 9, moon: 3, beach: "x" }, car: "rocket", track: "night", extra: 1 })
  );
  assert.equal(odd.bank, 0);
  assert.deepEqual(odd.stars, { meadow: 3 });
  assert.equal(odd.car, "red", "金幣不夠的車不能選");
  assert.equal(odd.track, "meadow", "還沒解鎖的賽道不能選");
});
