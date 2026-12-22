import { test } from "node:test";
import assert from "node:assert/strict";
import {
  HINT_AFTER_MISSES,
  canFlip,
  clearMissRun,
  dealCards,
  flipCard,
  hintCards,
  isComplete,
  isPending,
  matchedPairs,
  needsHint,
  newGame,
  parseProgress,
  pendingIsMatch,
  progressKey,
  recordResult,
  resolvePair,
  starsFor,
  totalPairs,
  winnerOf,
  type MemoryGame,
} from "./game.ts";

const seeded = (seed: number) => () => {
  seed = (seed * 1664525 + 1013904223) % 4294967296;
  return seed / 4294967296;
};

const IDS = ["a", "b", "c", "d", "e", "f", "g", "h", "i", "j"];

/** 找出某種圖的兩張牌 */
const pairOf = (g: MemoryGame, itemId: string) => g.cards.filter((c) => c.itemId === itemId).map((c) => c.id);

/** 翻兩張並判定 */
const play = (g: MemoryGame, a: number, b: number) => resolvePair(flipCard(flipCard(g, a), b));

test("dealCards：找一樣的玩法沒有影子牌，編號就是位置", () => {
  const cards = dealCards(IDS, 6, "same", seeded(1));
  assert.equal(cards.length, 12);
  assert.ok(cards.every((c, i) => c.id === i && !c.shadow));
});

test("dealCards：找影子的玩法每一對剛好一張圖、一張影子", () => {
  const cards = dealCards(IDS, 8, "shadow", seeded(2));
  assert.equal(cards.length, 16);
  for (const id of new Set(cards.map((c) => c.itemId))) {
    const pair = cards.filter((c) => c.itemId === id);
    assert.equal(pair.length, 2);
    assert.equal(pair.filter((c) => c.shadow).length, 1);
  }
});

test("翻牌：同一張不能翻兩次，翻滿兩張要先判定才能再翻", () => {
  let g = newGame(dealCards(IDS, 4, "same", seeded(3)));
  assert.ok(canFlip(g, 0));
  g = flipCard(g, 0);
  assert.ok(!canFlip(g, 0));
  assert.equal(flipCard(g, 0), g);
  g = flipCard(g, 1);
  assert.ok(isPending(g));
  assert.ok(!canFlip(g, 2));
  assert.equal(flipCard(g, 2), g);
  assert.equal(flipCard(g, 99), g);
  g = resolvePair(g);
  assert.ok(!isPending(g));
  assert.equal(g.tries, 1);
});

test("resolvePair：還沒翻滿兩張時不做事", () => {
  const g = flipCard(newGame(dealCards(IDS, 4, "same", seeded(4))), 0);
  assert.equal(resolvePair(g), g);
});

test("配對成功：記分、牌留著不能再翻；翻錯：蓋回去、可以再翻", () => {
  const g0 = newGame(dealCards(IDS, 4, "same", seeded(5)));
  const ids = [...new Set(g0.cards.map((c) => c.itemId))];
  const [a1, a2] = pairOf(g0, ids[0]);
  const [b1] = pairOf(g0, ids[1]);

  const pending = flipCard(flipCard(g0, a1), a2);
  assert.ok(pendingIsMatch(pending));
  const hit = resolvePair(pending);
  assert.equal(matchedPairs(hit), 1);
  assert.deepEqual([hit.owner[a1], hit.owner[a2]], [0, 0]);
  assert.ok(!canFlip(hit, a1));
  assert.equal(hit.misses, 0);

  const wrong = flipCard(flipCard(g0, a1), b1);
  assert.ok(!pendingIsMatch(wrong));
  const miss = resolvePair(wrong);
  assert.equal(matchedPairs(miss), 0);
  assert.equal(miss.misses, 1);
  assert.ok(canFlip(miss, a1) && canFlip(miss, b1));
});

test("連續配對：成功就加一、翻錯歸零，最多連續幾次會留著", () => {
  let g = newGame(dealCards(IDS, 5, "same", seeded(6)));
  const ids = [...new Set(g.cards.map((c) => c.itemId))];
  g = play(g, ...(pairOf(g, ids[0]) as [number, number]));
  g = play(g, ...(pairOf(g, ids[1]) as [number, number]));
  assert.equal(g.streak, 2);
  g = play(g, pairOf(g, ids[2])[0], pairOf(g, ids[3])[0]);
  assert.equal(g.streak, 0);
  assert.equal(g.bestStreak, 2);
  g = play(g, ...(pairOf(g, ids[2]) as [number, number]));
  assert.equal(g.streak, 1);
  assert.equal(g.bestStreak, 2);
});

test("全部配完才算過關", () => {
  let g = newGame(dealCards(IDS, 3, "shadow", seeded(7)));
  assert.equal(totalPairs(g), 3);
  for (const id of new Set(g.cards.map((c) => c.itemId))) {
    assert.ok(!isComplete(g));
    g = play(g, ...(pairOf(g, id) as [number, number]));
  }
  assert.ok(isComplete(g));
  assert.equal(g.tries, 3);
  assert.ok(!isComplete(newGame([])));
});

test("兩個人玩：配對成功再翻一次，翻錯換人，分數各自算", () => {
  let g = newGame(dealCards(IDS, 4, "same", seeded(8)), 2);
  const ids = [...new Set(g.cards.map((c) => c.itemId))];
  assert.deepEqual(g.scores, [0, 0]);
  g = play(g, ...(pairOf(g, ids[0]) as [number, number]));
  assert.equal(g.turn, 0);
  assert.deepEqual(g.scores, [1, 0]);
  g = play(g, pairOf(g, ids[1])[0], pairOf(g, ids[2])[0]);
  assert.equal(g.turn, 1);
  g = play(g, ...(pairOf(g, ids[1]) as [number, number]));
  g = play(g, ...(pairOf(g, ids[2]) as [number, number]));
  assert.equal(g.turn, 1);
  assert.deepEqual(g.scores, [1, 2]);
  assert.equal(g.owner[pairOf(g, ids[1])[0]], 1);
  g = play(g, ...(pairOf(g, ids[3]) as [number, number]));
  assert.ok(isComplete(g));
  assert.equal(winnerOf(g.scores), 1);
});

test("一個人玩：翻錯不會換人", () => {
  let g = newGame(dealCards(IDS, 4, "same", seeded(9)));
  const ids = [...new Set(g.cards.map((c) => c.itemId))];
  g = play(g, pairOf(g, ids[0])[0], pairOf(g, ids[1])[0]);
  assert.equal(g.turn, 0);
  assert.deepEqual(g.scores, [0]);
});

test("winnerOf：分數高的贏，一樣就平手", () => {
  assert.equal(winnerOf([5, 3]), 0);
  assert.equal(winnerOf([2, 6]), 1);
  assert.equal(winnerOf([4, 4]), -1);
  assert.equal(winnerOf([8]), -1);
});

test("starsFor：翻錯越少星星越多，最少也有一顆", () => {
  assert.equal(starsFor(8, 0), 3);
  assert.equal(starsFor(8, 8), 3);
  assert.equal(starsFor(8, 9), 2);
  assert.equal(starsFor(8, 16), 2);
  assert.equal(starsFor(8, 17), 1);
  assert.equal(starsFor(8, 999), 1);
  for (let m = 0; m < 60; m++) assert.ok(starsFor(12, m) >= starsFor(12, m + 1));
});

test("progressKey：找一樣的沿用「關卡:難度」，其他玩法加後綴", () => {
  assert.equal(progressKey("farm", "easy"), "farm:easy");
  assert.equal(progressKey("farm", "easy", "same"), "farm:easy");
  assert.equal(progressKey("zoo", "hard", "shadow"), "zoo:hard:shadow");
});

test("parseProgress：壞掉的資料不會讓遊戲壞掉", () => {
  assert.deepEqual(parseProgress(null), {});
  assert.deepEqual(parseProgress(""), {});
  assert.deepEqual(parseProgress("{亂七八糟"), {});
  assert.deepEqual(parseProgress("[1,2]"), {});
  assert.deepEqual(parseProgress('"abc"'), {});
  assert.deepEqual(
    parseProgress(
      JSON.stringify({
        "farm:easy": { stars: 3, tries: 12 },
        "zoo:easy": { stars: 9, tries: 20.4 },
        "dino:easy": { stars: "3", tries: 10 },
        "sea:easy": null,
        "fish:easy": { stars: 2, tries: 0 },
      })
    ),
    { "farm:easy": { stars: 3, tries: 12 }, "zoo:easy": { stars: 3, tries: 20 } }
  );
});

test("recordResult：星星留最多的、翻牌次數留最少的，沒進步就不變", () => {
  const p0 = recordResult({}, "farm:easy", 2, 20);
  assert.deepEqual(p0, { "farm:easy": { stars: 2, tries: 20 } });
  assert.equal(recordResult(p0, "farm:easy", 1, 30), p0);
  assert.equal(recordResult(p0, "farm:easy", 2, 20), p0);
  const p1 = recordResult(p0, "farm:easy", 3, 25);
  assert.deepEqual(p1["farm:easy"], { stars: 3, tries: 20 });
  const p2 = recordResult(p1, "farm:easy", 1, 14);
  assert.deepEqual(p2["farm:easy"], { stars: 3, tries: 14 });
  const p3 = recordResult(p2, "zoo:easy", 1, 40);
  assert.deepEqual(Object.keys(p3).sort(), ["farm:easy", "zoo:easy"]);
});

/** 一直翻錯 n 次（每次都翻不同種的兩張） */
const missTimes = (g: MemoryGame, n: number) => {
  for (let i = 0; i < n; i++) {
    const open = g.cards.filter((c) => g.owner[c.id] < 0);
    const a = open[i % open.length];
    g = play(g, a.id, open.find((c) => c.itemId !== a.itemId)!.id);
  }
  return g;
};

test("提示：連續翻錯好幾次才有，配對成功或提示過就重新算", () => {
  let g = newGame(dealCards(IDS, 6, "same", seeded(11)));
  g = missTimes(g, HINT_AFTER_MISSES - 1);
  assert.ok(!needsHint(g));
  g = missTimes(g, 1);
  assert.ok(needsHint(g));
  assert.ok(!needsHint(clearMissRun(g)));
  const open = g.cards.find((c) => g.owner[c.id] < 0)!;
  assert.ok(!needsHint(play(g, ...(pairOf(g, open.itemId) as [number, number]))));
});

test("提示：兩個人比賽不提示", () => {
  const g = missTimes(newGame(dealCards(IDS, 6, "same", seeded(12)), 2), HINT_AFTER_MISSES + 2);
  assert.ok(!needsHint(g));
});

test("提示：翻開一張時提示另一張；沒翻開時挑一對，優先挑兩張都看過的", () => {
  const g0 = newGame(dealCards(IDS, 5, "same", seeded(13)));
  const ids = [...new Set(g0.cards.map((c) => c.itemId))];
  const [a1, a2] = pairOf(g0, ids[2]);
  const [b1, b2] = pairOf(g0, ids[3]);
  assert.deepEqual(hintCards(flipCard(g0, a2)), [a1]);
  const g = play(play(g0, a1, b1), a2, pairOf(g0, ids[0])[0]);
  assert.deepEqual(hintCards(g), [a1, a2]);
  // 配掉之後不會再提示同一對
  const next = hintCards(play(play(g, a1, a2), b1, b2));
  assert.equal(next.length, 2);
  assert.ok(!next.includes(a1) && !next.includes(b1));
});
