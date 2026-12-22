import { test } from "node:test";
import assert from "node:assert/strict";
import { CAR_IDS, DUCKS_AT, LAST, LEG, PLACES, TRAIN, TUNNEL_AT, TUNNEL_W, board, boost, depart, hook, hooked, newRide, newTrip, seatNear, shoo, step, type Trip } from "./train.ts";

const seq = (seed: number) => () => (seed = (seed * 16807) % 2147483647) / 2147483647;

test("一趟剛好坐滿：駕駛和三位乘客都不一樣，駕駛不會連兩趟同一位", () => {
  let prev: Trip | null = null;
  const rand = seq(11);
  for (let i = 0; i < 200; i++) {
    const t = newTrip(PLACES[i % 3].id, prev, rand);
    const all = [t.driver, ...t.waiting.flat()];
    assert.equal(new Set(all).size, TRAIN + 1);
    assert.equal(t.waiting.flat().length, TRAIN);
    assert.notEqual(t.driver, prev?.driver);
    prev = t;
  }
  assert.ok(newTrip("sea", null, () => 0.9999999).driver);
});

test("接車廂：接三節，一樣的不會接兩次，滿了就不接", () => {
  let t = newTrip("sea", null, seq(3));
  t = hook(t, CAR_IDS[0]);
  assert.equal(hook(t, CAR_IDS[0]), t);
  t = hook(hook(t, CAR_IDS[1]), CAR_IDS[2]);
  assert.ok(hooked(t));
  assert.equal(hook(t, CAR_IDS[3]), t);
});

test("上車：坐最近的空位；不在月台上的不動", () => {
  let t = newTrip("sea", null, seq(5));
  const [a, b] = t.waiting[0];
  const [c] = t.waiting[1];
  t = board(t, 0, a, 2);
  assert.equal(t.riders[2], a);
  assert.equal(board(t, 0, a, 0), t);
  assert.equal(board(t, 0, c, 0), t);
  assert.equal(seatNear(t, 2, [1]), 0);
  t = board(board(t, 0, b, 2), 1, c, 2);
  assert.deepEqual(t.riders, [c, b, a]);
  assert.equal(seatNear(t, 0), -1);
});

/** 開到最後一站；held 是有沒有按著 */
function drive(held: boolean, honk: boolean, dt = 1 / 60) {
  const r = newRide();
  const log: string[] = [];
  const secs: number[] = [];
  let t = 0;
  for (let s = 0; s < LAST; s++) {
    depart(r);
    const from = t;
    for (;;) {
      const e = step(r, dt, held);
      t += dt;
      if (e) log.push(e);
      if (e === "ducks" && honk) assert.ok(shoo(r));
      assert.ok(r.v >= 0 && r.v < 0.7);
      if (e === "stop") break;
      assert.ok(t - from < 60, "一直到不了");
    }
    assert.equal(r.dist, (s + 1) * LEG);
    secs.push(t - from);
  }
  return { log, secs };
}

test("按著開：每一站都停在正確的地方，鴨子、山洞照順序", () => {
  const { log, secs } = drive(true, true);
  assert.deepEqual(log, ["stop", "ducks", "stop", "tunnel", "stop"]);
  for (const s of secs) assert.ok(s > 6 && s < 14, String(s));
});

test("完全沒有人按也會自己開到，鴨子會自己走", () => {
  const { log, secs } = drive(false, false);
  assert.deepEqual(log, ["stop", "ducks", "shoo", "stop", "tunnel", "stop"]);
  for (const s of secs) assert.ok(s < 45, String(s));
});

test("畫面卡頓（一格 50 毫秒）也不會衝過頭", () => {
  assert.deepEqual(drive(true, true, 0.05).log, ["stop", "ducks", "stop", "tunnel", "stop"]);
});

test("停著時按按鈕不會跑；汽笛太早按沒用，看得到鴨子時先按就不用停", () => {
  const r = newRide();
  boost(r);
  assert.equal(step(r, 0.1, true), null);
  assert.equal(r.dist, 0);
  assert.equal(shoo(r), false);
  r.dist = DUCKS_AT - 0.4;
  assert.equal(shoo(r), true);
  assert.equal(shoo(r), false);
});

test("按了汽笛，等鴨子走開才開", () => {
  const r = newRide();
  Object.assign(r, { moving: true, next: 2, dist: DUCKS_AT - 0.01 });
  while (step(r, 1 / 60, true) !== "ducks");
  assert.ok(shoo(r));
  for (let i = 0; i < 50; i++) step(r, 1 / 60, true);
  assert.equal(r.dist, DUCKS_AT);
  for (let i = 0; i < 60; i++) step(r, 1 / 60, true);
  assert.ok(r.dist > DUCKS_AT);
});

test("山洞在到站之前就出來了", () => {
  assert.ok(TUNNEL_AT + 1 + TUNNEL_W < LEG * 3 - 0.5);
});
