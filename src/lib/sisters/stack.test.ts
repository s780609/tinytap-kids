import { test } from "node:test";
import assert from "node:assert/strict";
import { FULL, GROUND, MID, PIECES, STACKS, STACK_W, fallTo, isFull, newStack, passes, put, setOf, yOf, type StackState } from "./stack.ts";

const seq = (seed: number) => () => (seed = (seed * 16807) % 2147483647) / 2147483647;

test("四種輪流；隨便先拿哪個都能疊完，最後一個一定是頂端", () => {
  for (let seed = 1; seed < 40; seed++) {
    const rand = seq(seed * 131);
    let prev: StackState | null = null;
    for (let i = 0; i < 9; i++) {
      let s = newStack(prev, rand);
      assert.equal(s.set, STACKS[i % 4].id);
      assert.notEqual(s.pal, prev?.pal);
      while (!isFull(s)) {
        const have = s.slots.flatMap((x, k) => (x ? [k] : []));
        assert.ok(have.length > 0, "桌上一定還有東西");
        s = put(s, have[Math.floor(rand() * have.length)], 999);
      }
      const ids = s.tower.map((t) => t.id);
      assert.equal(new Set(ids).size, FULL);
      assert.equal(ids[FULL - 1], setOf(s.set).top);
      assert.ok(s.tower.every((t) => Math.abs(t.dx) <= 46 && PIECES[t.id]));
      assert.ok(s.slots.every((x) => x === null));
      prev = s;
    }
  }
});

test("拿空的位子不會變", () => {
  const s = { ...newStack(null, seq(3)), slots: [null, "cube", null] } as StackState;
  assert.equal(put(s, 0, 0), s);
});

test("疊羅漢時旁邊看的動物不會也在塔上", () => {
  for (let seed = 1; seed < 50; seed++) {
    const rand = seq(seed * 77);
    const s = newStack({ ...newStack(null, rand), set: "cake" }, rand);
    assert.equal(s.set, "animals");
    assert.ok(!(setOf("animals").ids as readonly string[]).includes(s.pal));
  }
});

test("塔不會超出畫面；每一種都剛好有一次「比牠高了」", () => {
  for (const { id } of STACKS) {
    assert.ok(yOf(id, FULL - 1) - 70 >= 0, id);
    let s: StackState = { ...newStack(null, seq(9)), set: id };
    let n = 0;
    while (!isFull(s)) {
      s = put(
        s,
        s.slots.findIndex((x) => x),
        0
      );
      if (passes(s)) n += 1;
    }
    assert.equal(n, 1, id);
  }
});

test("推倒：往推的方向倒，都在畫面裡、落在地上，頂端轉回正的", () => {
  for (const { id } of STACKS)
    for (const dir of [1, -1] as const)
      for (let i = 0; i < FULL; i++) {
        const f = fallTo(id, i, dir);
        assert.equal(Math.sign(f.dx), dir);
        // 立起來的窄、平放的寬
        const half = f.turn % 180 ? 40 : 76;
        assert.ok(MID + f.dx - half >= 0 && MID + f.dx + half <= STACK_W, `${id} ${i}`);
        assert.ok(f.dy >= -50 && yOf(id, i) + f.dy <= GROUND);
        if (i === FULL - 1) assert.equal(Math.abs(f.turn), 360);
      }
});
