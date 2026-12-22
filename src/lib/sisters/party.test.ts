import { test } from "node:test";
import assert from "node:assert/strict";
import { PALS } from "./pals.ts";
import {
  AGES,
  CAKE_STEPS,
  FLAGS,
  FRUITS,
  LANES,
  PUFFS,
  SONG,
  addToCake,
  allOut,
  allReady,
  blow,
  cakeStep,
  candleX,
  guestsOf,
  light,
  nearestLit,
  newBalloon,
  newParty,
  popBalloon,
  type PartyState,
} from "./party.ts";

const fresh = (r = 0) => newParty(null, () => r);
function bake(s: PartyState): PartyState {
  for (let step = cakeStep(s); step; step = cakeStep(s)) s = addToCake(s, step, 1);
  return s;
}

test("蛋糕照順序：蛋糕、奶油、五個水果、照歲數插蠟燭", () => {
  for (const r of [0, 0.5, 0.99]) {
    let s = fresh(r);
    assert.ok((AGES as readonly number[]).includes(s.age));
    const order: string[] = [];
    for (let step = cakeStep(s); step; step = cakeStep(s)) {
      order.push(step);
      s = addToCake(s, step, 2);
    }
    assert.deepEqual([...new Set(order)], [...CAKE_STEPS]);
    assert.equal(s.fruits.length, FRUITS);
    assert.equal(s.candles.length, s.age);
  }
});

test("還沒輪到、已經做過的不變（多指同時放）", () => {
  const s = fresh();
  assert.equal(addToCake(s, "candle", 0), s);
  const one = addToCake(s, "sponge", 0);
  assert.equal(addToCake(one, "sponge", 1), one);
  const done = bake(s);
  assert.equal(addToCake(done, "candle", 0), done, "蠟燭不會多插");
});

test("彩旗掛滿就停，繼續戳也沒關係", () => {
  let s = fresh();
  for (let i = 0; i < FLAGS + 5; i++) s = popBalloon(s);
  assert.equal(s.flags, FLAGS);
});

test("兩邊都好了才開始，誰先做完都可以", () => {
  const cake = bake(fresh());
  assert.ok(!allReady(cake));
  let flags = fresh();
  for (let i = 0; i < FLAGS; i++) flags = popBalloon(flags);
  assert.ok(!allReady(flags));
  assert.ok(allReady(bake(flags)));
});

test("吹蠟燭：點哪裡就吹最近還亮著的，全部熄了才算", () => {
  let s = light(bake(fresh(0.99)));
  assert.equal(s.flames.length, 4);
  assert.ok(!allOut(s));
  assert.equal(nearestLit(s, candleX(3, 4) + 200), 3);
  for (let k = 0; k < 4 * PUFFS; k++) {
    assert.ok(!allOut(s));
    s = blow(s, nearestLit(s, -200));
  }
  assert.ok(allOut(s));
  assert.equal(nearestLit(s, 0), -1);
  assert.equal(blow(s, 0), s, "熄了再吹不變");
  assert.equal(blow(s, -1), s);
});

test("還沒點火不算熄掉", () => assert.ok(!allOut(bake(fresh()))));

test("客人跟壽星不一樣；下一次換別的壽星", () => {
  for (const p of PALS) {
    assert.equal(new Set([p.id, ...guestsOf(p.id)]).size, 3);
    for (let i = 0; i < 10; i++) assert.notEqual(newParty(p.id, () => i / 10).pal, p.id);
  }
});

test("氣球都在畫面裡，道跟道不會疊在一起", () => {
  for (const r of [0, 0.5, 0.999]) {
    const xs = Array.from({ length: LANES }, (_, i) => newBalloon(i, i, () => r).x);
    for (const x of xs) assert.ok(x >= 5 && x <= 95);
    for (let i = 1; i < LANES; i++) assert.ok(xs[i] - xs[i - 1] > 10);
  }
});

test("生日歌：25 個音、24 拍，中間沒有空檔", () => {
  assert.equal(SONG.length, 25);
  const [at, dur] = SONG[24];
  assert.equal(at + dur, 24);
  for (let i = 1; i < SONG.length; i++) assert.equal(SONG[i][0], SONG[i - 1][0] + SONG[i - 1][1]);
});
