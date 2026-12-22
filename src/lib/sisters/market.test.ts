import { test } from "node:test";
import assert from "node:assert/strict";
import { GOODS, MAX_COINS, SHELF, coinAt, countOf, goodsName, money, newCustomer, numberWord, pay, price, scan, scannedCount, stepOf, take, wish, type MarketState } from "./market.ts";

const RANDS = [0, 0.13, 0.4, 0.62, 0.87, 0.999];

test("清單的東西一定在架上，架上六樣不重複，總數最多六個", () => {
  for (const r of RANDS) {
    let s: MarketState | null = null;
    for (let i = 0; i < 6; i++) {
      const prev: MarketState | null = s;
      s = newCustomer(prev, () => r);
      assert.equal(s.shelf.length, SHELF);
      assert.equal(new Set(s.shelf).size, SHELF);
      assert.equal(new Set(s.list.map((x) => x.id)).size, s.list.length);
      for (const x of s.list) assert.ok(s.shelf.includes(x.id));
      assert.ok(price(s) >= 3 && price(s) <= MAX_COINS);
      assert.equal(s.served, i);
      if (prev) assert.notEqual(s.pal, prev.pal);
    }
  }
});

test("第一位客人只買兩種，之後三種", () => {
  for (const r of RANDS) {
    const a = newCustomer(null, () => r);
    assert.equal(a.list.length, 2);
    assert.equal(newCustomer(a, () => r).list.length, 3);
  }
});

test("拿錯或拿太多不會進推車", () => {
  const s = newCustomer(null, () => 0.4);
  const wrong = s.shelf.find((id) => !s.list.some((x) => x.id === id))!;
  assert.deepEqual(take(s, wrong), { state: s, result: "no" });
  let t = s;
  const { id, need } = s.list[0];
  for (let i = 0; i < need; i++) {
    const r = take(t, id);
    assert.equal(r.result, "ok");
    t = r.state;
  }
  assert.deepEqual(take(t, id), { state: t, result: "extra" });
});

test("一趟：找齊 → 刷完 → 付完；還沒輪到的步驟不會動", () => {
  for (const r of RANDS) {
    let s = newCustomer(newCustomer(newCustomer(null, () => r), () => r), () => r);
    assert.equal(pay(s), s);
    assert.equal(scan(s, 0), s);
    for (const x of s.list) for (let i = 0; i < x.need; i++) {
      assert.equal(stepOf(s), "shop");
      s = take(s, x.id).state;
    }
    assert.equal(s.cart.length, price(s));
    for (const c of [...s.cart].reverse()) {
      assert.equal(stepOf(s), "scan");
      assert.equal(pay(s), s);
      s = scan(s, c.key);
      assert.equal(scan(s, c.key), s, "同一個不會刷兩次");
    }
    assert.equal(scannedCount(s), price(s));
    for (let i = 0; i < price(s); i++) {
      assert.equal(stepOf(s), "pay");
      s = pay(s);
    }
    assert.equal(stepOf(s), "done");
    assert.equal(pay(s), s, "不會多付");
  }
});

test("唸法：兩顆、二、量詞和名字都有", () => {
  assert.equal(countOf("apple", 2), "兩顆蘋果");
  assert.equal(countOf("milk", 1), "一瓶牛奶");
  assert.equal(numberWord(2), "二");
  assert.equal(money(2), "兩塊錢");
  for (const id of GOODS) assert.ok(goodsName(id));
  const s = newCustomer(null, () => 0);
  assert.equal(wish(s).split("，").length, 2);
});

test("金幣的位置不會疊在一起", () => {
  for (let n = 3; n <= MAX_COINS; n++) {
    const at = Array.from({ length: n }, (_, i) => coinAt(i, n));
    at.forEach((a, i) => at.forEach((b, k) => k > i && assert.ok(Math.hypot(a.x - b.x, a.y - b.y) >= 34)));
    for (const p of at) assert.ok(p.x < 280 && p.y < 316);
  }
});
