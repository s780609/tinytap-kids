import { test } from "node:test";
import assert from "node:assert/strict";
import {
  CLOTHS,
  CUT_REACH,
  DECOS,
  HOLE_AT,
  MAX_CLOSET,
  MAX_DECOS,
  OUTLINE,
  SEW_REACH,
  STEP,
  STYLES,
  cutTo,
  decorate,
  hang,
  inside,
  isCut,
  isSewn,
  newJob,
  parseCloset,
  putOn,
  scissorsAt,
  sewAt,
  snip,
  type Garment,
} from "./tailor.ts";

const far = (a: { x: number; y: number }, b: { x: number; y: number }) => Math.hypot(a.x - b.x, a.y - b.y);

test("紙樣左右對稱、點的間隔平均、都在角色圖附近", () => {
  for (const { id } of STYLES) {
    const o = OUTLINE[id];
    for (let i = 0; i < o.length; i++) {
      const d = far(o[i], o[(i + 1) % o.length]);
      assert.ok(d > STEP * 0.5 && d < STEP * 1.5, `${id} ${i} ${d}`);
      assert.ok(o.some((q) => far(q, { x: 200 - o[i].x, y: o[i].y }) < STEP), `${id} 不對稱 ${i}`);
      assert.ok(o[i].x > 10 && o[i].x < 190 && o[i].y > -46 && o[i].y < 236);
    }
  }
  // 帽子不能蓋到眼睛（y 約 67）
  assert.ok(Math.max(...OUTLINE.hat.map((q) => q.y)) <= 52);
});

for (const dir of [1, -1]) {
  test(`沿線剪完一圈（${dir > 0 ? "順" : "逆"}時針），手指歪一點也可以`, () => {
    for (const { id } of STYLES) {
      const o = OUTLINE[id];
      let j = newJob(id, 0);
      for (let i = 0; i <= o.length && !isCut(j); i += 2) {
        const q = o[(((i * dir) % o.length) + o.length) % o.length];
        const next = cutTo(j, { x: q.x + (i % 4 ? 9 : -9), y: q.y + 6 });
        assert.ok(next.cut >= j.cut, "剪刀不會倒退");
        j = next;
      }
      // 最後一小段歪掉的話，再點一下剪刀就好
      assert.ok(j.cut >= o.length - 6, `${id} 剪到 ${j.cut}/${o.length}`);
      assert.equal(j.dir, dir);
      assert.ok(isCut(isCut(j) ? j : snip(snip(j, null), null)));
    }
  });
}

test("離線太遠、跳到對面都不會剪", () => {
  for (const { id } of STYLES) {
    const o = OUTLINE[id];
    const j = newJob(id, 0);
    assert.equal(cutTo(j, { x: 400, y: 400 }), j);
    assert.equal(cutTo(j, o[Math.floor(o.length / 2)]), j);
    assert.equal(snip(j, { x: o[0].x + CUT_REACH + 5, y: o[0].y }), j);
  }
});

test("手指停在原地不動，剪刀不會自己一直走", () => {
  for (const { id } of STYLES) {
    const q = OUTLINE[id][8];
    let j = cutTo(newJob(id, 0), q);
    const stop = j.cut;
    for (let i = 0; i < 50; i++) j = cutTo(j, q);
    assert.ok(j.cut - stop <= 1);
  }
});

test("一直點剪刀也剪得完", () => {
  for (const { id } of STYLES) {
    let j = newJob(id, 0);
    let n = 0;
    while (!isCut(j)) {
      j = snip(j, scissorsAt(j));
      assert.ok(++n < 60);
    }
    assert.equal(snip(j, null), j);
    assert.equal(cutTo(j, OUTLINE[id][5]), j);
  }
});

test("針孔都在衣服上、不會擠在一起", () => {
  for (const { id } of STYLES) {
    const h = HOLE_AT[id];
    assert.ok(h.length >= 8 && h.length <= 12);
    h.forEach((q, i) => {
      assert.ok(inside(id, q), `${id} ${i} 在外面`);
      h.forEach((r, k) => k > i && assert.ok(far(q, r) >= SEW_REACH, `${id} ${i}-${k} ${far(q, r)}`));
    });
  }
});

test("照順序一針一針縫；點別的地方不算", () => {
  let j = newJob("dress", 1);
  assert.equal(sewAt(j, HOLE_AT.dress[6]), j);
  for (let i = 0; i < HOLE_AT.dress.length; i++) {
    assert.ok(!isSewn(j));
    const h = HOLE_AT.dress[i];
    j = sewAt(j, { x: h.x + SEW_REACH - 2, y: h.y });
    assert.equal(j.sewn, i + 1);
  }
  assert.ok(isSewn(j));
  assert.equal(sewAt(j, null), j);
});

test("裝飾貼到外面會靠回衣服上，只點一下也有位置，貼滿就停", () => {
  for (const { id } of STYLES) {
    let j = newJob(id, 0);
    for (const at of [null, { x: 0, y: 240 }, { x: 200, y: -40 }, null, null, null, null, null]) j = decorate(j, 1, at);
    assert.equal(j.decos.length, 8);
    for (const d of j.decos) assert.ok(inside(id, d), `${id} ${d.x},${d.y}`);
    for (let i = 0; i < 20; i++) j = decorate(j, 0, null);
    assert.equal(j.decos.length, MAX_DECOS);
  }
});

const make = (style: Garment["style"], cloth = 0): Garment => ({ style, cloth, decos: [{ kind: 0, x: 100, y: 170 }] });

test("衣櫃：新的在最前面，最多留十二件，存回來一樣", () => {
  let c: Garment[] = [];
  for (let i = 0; i < 15; i++) c = hang(c, newJob("hat", i % CLOTHS.length));
  assert.equal(c.length, MAX_CLOSET);
  assert.equal(c[0].cloth, 14 % CLOTHS.length);
  assert.deepEqual(parseCloset(JSON.parse(JSON.stringify(c))), c);
});

test("存檔壞掉不會當機", () => {
  const ok = make("shirt", 2);
  assert.deepEqual(parseCloset(null), []);
  assert.deepEqual(parseCloset("x"), []);
  assert.deepEqual(
    parseCloset([null, ok, { ...ok, style: "sock" }, { ...ok, cloth: 99 }, { ...ok, decos: null }, { ...ok, decos: [null] }, { ...ok, decos: [{ kind: DECOS.length, x: 1, y: 1 }] }, { ...ok, decos: [{ kind: 0, x: "a", y: 1 }] }]),
    [ok]
  );
});

test("穿搭：洋裝換上衣會換掉，帽子和斗篷可以一起穿，再點一次脫掉", () => {
  const c = [make("dress"), make("shirt"), make("cape"), make("hat")];
  let on = putOn(c, [], 0);
  on = putOn(c, on, 2);
  on = putOn(c, on, 3);
  assert.deepEqual(on, [0, 2, 3]);
  on = putOn(c, on, 1);
  assert.deepEqual(on, [2, 3, 1]);
  assert.deepEqual(putOn(c, on, 3), [2, 1]);
});
