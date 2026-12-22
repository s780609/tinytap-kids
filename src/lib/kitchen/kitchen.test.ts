import { test } from "node:test";
import assert from "node:assert/strict";
import {
  DISHES,
  HAPPY_BIRTHDAY,
  MAX_CANDLES,
  MAX_ITEMS,
  TOPPINGS,
  acceptsDrop,
  addItem,
  candleCount,
  clampToRegion,
  drawOrder,
  GALLERY_MAX,
  addCreation,
  creationItems,
  emptyStats,
  getDish,
  makeOrder,
  orderStatus,
  orderText,
  parseGallery,
  parseStats,
  recordServe,
  removeCreation,
  thanksText,
  toCreation,
  wantCount,
  candleAt,
  spotIn,
  trayOf,
  undoItem,
} from "./kitchen.ts";
import type { Creation, DishId, Order, Placed, Region, ToppingId } from "./kitchen.ts";
import { parseMelody } from "../rhythm/music.ts";

const R: Region = { cx: 100, cy: 100, rx: 60, ry: 20 };

function item(topping: ToppingId, key: number, y = 100): Placed {
  return { key, topping, x: 100, y, rot: 0, scale: 1 };
}

const inside = (r: Region, p: { x: number; y: number }) =>
  Math.hypot((p.x - r.cx) / r.rx, (p.y - r.cy) / r.ry) <= 1 + 1e-9;

test("每道料理：配料都存在、不重複，左右各 4 個、下面 4～5 個", () => {
  for (const d of DISHES) {
    const all = [...d.left, ...d.right, ...d.bottom];
    assert.equal(new Set(all).size, all.length, `${d.title} 有重複配料`);
    for (const id of all) assert.ok(TOPPINGS[id], `${d.title} 的 ${id} 不存在`);
    assert.equal(d.left.length, 4);
    assert.equal(d.right.length, 4);
    assert.ok(d.bottom.length >= 4 && d.bottom.length <= 5);
  }
});

test("trayOf：架子上就是全部的配料", () => {
  for (const d of DISHES) assert.equal(trayOf(d).length, d.left.length + d.right.length + d.bottom.length);
});

test("spotIn：隨便放都在料理上面", () => {
  for (const d of DISHES)
    for (let u = 0; u <= 1; u += 0.25)
      for (let v = 0; v <= 1; v += 0.125) {
        const p = spotIn(d.region, u, v);
        assert.deepEqual(clampToRegion(d.region, p.x, p.y), p);
      }
});

test("undoItem：拿掉最後放的，沒有東西也不會壞", () => {
  const a = { key: 1, topping: "cherry" as const, x: 90, y: 90, rot: 0, scale: 1 };
  const b = { ...a, key: 2 };
  assert.deepEqual(undoItem([a, b]), [a]);
  assert.deepEqual(undoItem([]), []);
});

test("candleAt：點到最近、還亮著的蠟燭；離太遠沒有", () => {
  const c = (key: number, x: number) => ({ key, topping: "candlePink" as const, x, y: 86, rot: 0, scale: 1 });
  const items = [c(1, 80), c(2, 110)];
  assert.equal(candleAt(items, [1, 2], 84, 48), 1);
  assert.equal(candleAt(items, [1, 2], 104, 70), 2);
  assert.equal(candleAt(items, [2], 84, 48), 2);
  assert.equal(candleAt(items, [], 84, 48), null);
  assert.equal(candleAt(items, [1, 2], 180, 160), null);
});

test("只有蛋糕有蠟燭", () => {
  for (const d of DISHES) {
    const hasCandle = [...d.left, ...d.right, ...d.bottom].some((id) => TOPPINGS[id].candle);
    assert.equal(hasCandle, d.id === "cake", d.title);
  }
});

test("拖曳：料理上和邊緣附近收、離太遠不收", () => {
  assert.ok(acceptsDrop(R, 100, 100));
  assert.ok(acceptsDrop(R, 165, 100));
  assert.ok(!acceptsDrop(R, 190, 100));
  assert.ok(!acceptsDrop(R, 100, 140));
});

test("拉回橢圓：裡面的點不動、外面的點拉到邊上", () => {
  assert.deepEqual(clampToRegion(R, 110, 105), { x: 110, y: 105 });
  const p = clampToRegion(R, 200, 100);
  assert.ok(Math.abs(p.x - 160) < 1e-9 && p.y === 100);
  assert.ok(inside(R, clampToRegion(R, 150, 130)));
});

test("蠟燭最多 10 根", () => {
  let items: Placed[] = [];
  for (let i = 0; i < MAX_CANDLES; i++) items = addItem(items, item("candlePink", i))!;
  assert.equal(candleCount(items), MAX_CANDLES);
  assert.equal(addItem(items, item("candleBlue", 99)), null);
  assert.ok(addItem(items, item("strawberry", 100)));
});

test("配料太多：拿掉最早放的，但不拿蠟燭", () => {
  let items: Placed[] = [item("candlePink", 0)];
  for (let i = 1; i < MAX_ITEMS; i++) items = addItem(items, item("strawberry", i))!;
  assert.equal(items.length, MAX_ITEMS);
  items = addItem(items, item("cherry", 1000))!;
  assert.equal(items.length, MAX_ITEMS);
  assert.equal(items[0].topping, "candlePink");
  assert.equal(items[1].key, 2);
  assert.equal(items.at(-1)!.key, 1000);
});

test("畫的順序：醬料墊底，其他由後往前", () => {
  const order = drawOrder([item("cherry", 1, 110), item("syrup", 2, 120), item("kiwi", 3, 90)]).map((p) => p.key);
  assert.deepEqual(order, [2, 3, 1]);
});

test("生日快樂歌：3/4 拍弱起，一共 25 個音", () => {
  const notes = parseMelody(HAPPY_BIRTHDAY.melody);
  assert.equal(notes.length, 25);
  const beats = notes.reduce((s, n) => s + n.beats, 0);
  // 弱起 1 拍 + 7 小節 × 3 拍 + 最後一小節 3 拍
  assert.equal(beats, 1 + 7 * 3 + 3);
});

test("新料理：聖代與漢堡都在，getDish 找得到", () => {
  assert.equal(getDish("sundae").title, "冰淇淋聖代");
  assert.equal(getDish("burger").title, "漢堡");
  assert.equal(new Set(DISHES.map((d) => d.id)).size, DISHES.length);
  assert.throws(() => getDish("nope" as DishId));
});

test("點菜單：換客人換料理、想要的配料不重複也不是蠟燭，配料都在那道料理的盤子上", () => {
  const state = { seed: 7 };
  let prev: Order | null = null;
  for (let served = 0; served < 300; served++) {
    const o = makeOrder(state, served, prev);
    const d = getDish(o.dish);
    const tray = [...d.left, ...d.right, ...d.bottom];
    assert.equal(o.want.length, wantCount(served));
    assert.equal(new Set(o.want).size, o.want.length);
    for (const id of o.want) {
      assert.ok(tray.includes(id), `${d.title} 沒有 ${id}`);
      assert.ok(!TOPPINGS[id].candle);
    }
    if (prev) {
      assert.notEqual(o.customer, prev.customer);
      assert.notEqual(o.dish, prev.dish);
    }
    prev = o;
  }
  assert.equal(wantCount(0), 2);
  assert.equal(wantCount(4), 3);
  // 同一個種子出一樣的單
  assert.deepEqual(makeOrder({ seed: 3 }, 0), makeOrder({ seed: 3 }, 0));
});

test("orderStatus／orderText／thanksText", () => {
  const o: Order = { customer: "bear", dish: "pancake", want: ["strawberry", "blueberry"] };
  assert.equal(orderText(o), "我想要鬆餅，上面要有草莓和藍莓！");
  assert.deepEqual(orderStatus(o, []), { have: [], missing: ["strawberry", "blueberry"], complete: false });
  const some = [item("strawberry", 1), item("strawberry", 2), item("butter", 3)];
  assert.deepEqual(orderStatus(o, some), { have: ["strawberry"], missing: ["blueberry"], complete: false });
  assert.equal(thanksText(o, some), "謝謝你！好好吃！下次可以加藍莓喔！");
  const all = [...some, item("blueberry", 4)];
  assert.ok(orderStatus(o, all).complete);
  assert.match(thanksText(o, all), /就是我想要的/);
  const three: Order = { customer: "cat", dish: "pizza", want: ["corn", "olive", "ham"] };
  assert.equal(orderText(three), "我想要披薩，上面要有玉米、橄欖和火腿！");
});

test("點餐紀錄：壞掉的資料用預設", () => {
  let s = emptyStats();
  s = recordServe(recordServe(s, true), false);
  assert.deepEqual(s, { served: 2, perfect: 1 });
  assert.deepEqual(parseStats(JSON.parse(JSON.stringify(s))), s);
  assert.deepEqual(parseStats(null), emptyStats());
  assert.deepEqual(parseStats({ served: "x", perfect: 3 }), { served: 0, perfect: 0 });
  assert.deepEqual(parseStats({ served: 4.6, perfect: 9 }), { served: 4, perfect: 4 });
});

test("作品收藏：存了讀回來一樣、最多 24 個、壞掉的略過", () => {
  const items = [item("cheese", 1, 90), { key: 2, topping: "pepperoni" as ToppingId, x: 101.234, y: 88.06, rot: 123.6, scale: 1.0567 }];
  const c = toCreation(5, "pizza", items);
  assert.deepEqual(c.items[1], ["pepperoni", 101.2, 88.1, 124, 1.06]);
  const back = creationItems(c);
  assert.equal(back.length, 2);
  assert.equal(back[1].topping, "pepperoni");
  assert.deepEqual(parseGallery(JSON.parse(JSON.stringify([c]))), [c]);

  let list: Creation[] = [];
  for (let i = 1; i <= 30; i++) list = addCreation(list, toCreation(i, "cake", items));
  assert.equal(list.length, GALLERY_MAX);
  assert.equal(list[0].id, 30, "新的在前面");
  assert.equal(removeCreation(list, 30)[0].id, 29);

  assert.deepEqual(parseGallery(null), []);
  assert.deepEqual(parseGallery({}), []);
  const bad = parseGallery([
    { id: 1, dish: "nope", items: [["cheese", 1, 2, 3, 1]] },
    { id: 2, dish: "pizza", items: [["nope", 1, 2, 3, 1]] },
    { id: 3, dish: "pizza", items: [["cheese", 1, 2, 3, 1], ["olive", "x", 2, 3, 1]] },
    "x",
  ]);
  assert.deepEqual(bad, [{ id: 3, dish: "pizza", items: [["cheese", 1, 2, 3, 1]] }]);
});
