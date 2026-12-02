import { test } from "node:test";
import assert from "node:assert/strict";
import { SLOT_COUNT, SLOT_SCORES } from "./nightMarketPhysics.ts";
import {
  ALL_STICKERS,
  MAX_STREAK,
  SLOT_STICKERS,
  SPECIAL_STICKERS,
  addStickers,
  createRound,
  parseStickerBook,
  scoreLanding,
  stickerKinds,
} from "./nightMarketRewards.ts";

test("每一格都有自己的獎品貼紙，貼紙 id 不重複", () => {
  assert.equal(SLOT_STICKERS.length, SLOT_COUNT);
  assert.equal(new Set(ALL_STICKERS.map((s) => s.id)).size, ALL_STICKERS.length);
});

test("普通落格：拿那一格的分數和貼紙", () => {
  const round = createRound();
  const r = scoreLanding(round, 3, SLOT_SCORES[3], false);
  assert.equal(r.points, SLOT_SCORES[3]);
  assert.equal(r.mult, 1);
  assert.deepEqual(r.stickers, [SLOT_STICKERS[3].id]);
});

test("連續進同一格：第二顆 ×2、第三顆起 ×3，還有連發貼紙；換格子就重新算", () => {
  const round = createRound();
  scoreLanding(round, 1, 30, false);
  const second = scoreLanding(round, 1, 30, false);
  assert.equal(second.mult, 2);
  assert.equal(second.points, 60);
  assert.ok(second.stickers.includes(SPECIAL_STICKERS.combo.id));
  scoreLanding(round, 1, 30, false);
  const fourth = scoreLanding(round, 1, 30, false);
  assert.equal(fourth.mult, MAX_STREAK);
  const other = scoreLanding(round, 2, 50, false);
  assert.equal(other.mult, 1);
  assert.ok(!other.stickers.includes(SPECIAL_STICKERS.combo.id));
});

test("彩虹彈珠分數 ×2（可以跟連發相乘），並拿到彩虹貼紙", () => {
  const round = createRound();
  const r = scoreLanding(round, 0, 10, true);
  assert.equal(r.mult, 2);
  assert.ok(r.stickers.includes(SPECIAL_STICKERS.lucky.id));
  const again = scoreLanding(round, 0, 10, true);
  assert.equal(again.mult, 4);
});

test("一局把七格都進過拿到大燈籠貼紙，只拿一次", () => {
  const round = createRound();
  const got: string[] = [];
  for (let i = 0; i < SLOT_COUNT; i++) got.push(...scoreLanding(round, i, 10, false).stickers);
  assert.equal(got.filter((id) => id === SPECIAL_STICKERS.allSlots.id).length, 1);
  assert.ok(got.slice(-2).includes(SPECIAL_STICKERS.allSlots.id), "最後一格補齊時拿到");
  const more = scoreLanding(round, 4, 50, false);
  assert.ok(!more.stickers.includes(SPECIAL_STICKERS.allSlots.id));
});

test("收集簿：壞掉的資料、不認得的貼紙、非正整數都略過", () => {
  assert.deepEqual(parseStickerBook(null), {});
  assert.deepEqual(parseStickerBook("not json"), {});
  assert.deepEqual(parseStickerBook("[1,2]"), {});
  assert.deepEqual(
    parseStickerBook(JSON.stringify({ bear: 3, unknown: 5, corn: -1, balloon: "2", rainbow: 1.7 })),
    { bear: 3, rainbow: 1 }
  );
});

test("貼進收集簿：次數加一、回報第一次拿到的、不改原本的物件", () => {
  const book = { bear: 1 };
  const { book: next, fresh } = addStickers(book, ["bear", "corn", "nope"]);
  assert.deepEqual(next, { bear: 2, corn: 1 });
  assert.deepEqual(fresh, ["corn"]);
  assert.deepEqual(book, { bear: 1 });
  assert.equal(stickerKinds(next), 2);
});
