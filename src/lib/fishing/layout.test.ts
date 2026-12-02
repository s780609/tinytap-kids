import { test } from "node:test";
import assert from "node:assert/strict";
import { HUD_HEIGHT, JUNK_SLOTS, TOP_BAR, computeLayout, junkSlot, toPond, type PondLayout } from "./layout.ts";

const inside = (l: PondLayout, p: { x: number; y: number }, margin = 0) =>
  p.x >= margin && p.x <= l.w - margin && p.y >= margin && p.y <= l.h - margin;

test("直向：池塘在中間，下面留草地，跟原本的版面一樣", () => {
  const l = computeLayout(390, 800);
  assert.equal(l.landscape, false);
  assert.deepEqual(l.pond, { x: 14, y: TOP_BAR, w: 362, h: 800 - TOP_BAR - HUD_HEIGHT });
  assert.deepEqual(l.rodBase, { x: 185, y: 792 });
  assert.deepEqual(l.rodTip, { x: 275, y: 636 });
  assert.deepEqual(l.bucket, { x: 62, y: 704 });
});

test("平板橫放（夠高）還是用上下版面", () => {
  const l = computeLayout(1180, 820);
  assert.equal(l.landscape, false);
  assert.ok(l.pond.h > 500);
});

test("手機橫放：池塘在左邊而且夠高，草地在右邊", () => {
  for (const [w, h] of [[760, 360], [568, 320], [844, 390], [932, 430], [667, 375]]) {
    const l = computeLayout(w, h);
    assert.equal(l.landscape, true, `${w}×${h}`);
    assert.ok(l.pond.h >= h * 0.6, `${w}×${h} 池塘高 ${l.pond.h}`);
    assert.ok(l.pond.w >= w * 0.55, `${w}×${h} 池塘寬 ${l.pond.w}`);
    assert.ok(l.pond.x + l.pond.w <= l.grass.x, "池塘不會蓋到草地");
    assert.equal(l.grass.x + l.grass.w, w);
  }
});

test("各種螢幕：水桶、回收桶、餌盒、連續格子、捲線輪、垃圾都在畫面裡，竿尖在池塘上", () => {
  for (const [w, h] of [[320, 568], [360, 640], [390, 800], [412, 915], [768, 1024], [1180, 820], [760, 360], [568, 320], [932, 430]]) {
    const l = computeLayout(w, h);
    const name = `${w}×${h}`;
    for (const p of [l.bucket, l.bin, l.bait, l.streak]) assert.ok(inside(l, p, 24), `${name} ${JSON.stringify(p)}`);
    const r = l.reel.size / 2;
    assert.ok(l.reel.x - r >= 0 && l.reel.x + r <= w && l.reel.y - r >= 0 && l.reel.y + r + 30 <= h, `${name} 捲線輪`);
    for (let i = 0; i < JUNK_SLOTS; i++) assert.ok(inside(l, junkSlot(l, i), 20), `${name} 垃圾 ${i}`);
    assert.ok(l.rodTip.y < l.rodBase.y, name);
    assert.ok(l.rodTip.x >= l.pond.x && l.rodTip.x <= l.pond.x + l.pond.w, `${name} 竿尖`);
    assert.ok(l.pond.w > 200 && l.pond.h > 180, `${name} 池塘 ${l.pond.w}×${l.pond.h}`);
  }
});

test("垃圾的位置：六個不重複，第七個疊回第一格", () => {
  const l = computeLayout(390, 800);
  const seen = new Set<string>();
  for (let i = 0; i < JUNK_SLOTS; i++) seen.add(JSON.stringify(junkSlot(l, i)));
  assert.equal(seen.size, JUNK_SLOTS);
  assert.deepEqual(junkSlot(l, JUNK_SLOTS), junkSlot(l, 0));
});

test("toPond：畫面上的點換成池塘座標，池塘外面是 null", () => {
  const l = computeLayout(390, 800);
  assert.deepEqual(toPond(l, l.pond.x, l.pond.y), { x: 0, y: 0 });
  const mid = toPond(l, l.pond.x + l.pond.w / 2, l.pond.y + l.pond.h / 2)!;
  assert.ok(Math.abs(mid.x - 0.5) < 1e-9 && Math.abs(mid.y - 0.5) < 1e-9);
  assert.equal(toPond(l, 5, 300), null);
  assert.equal(toPond(l, 200, 780), null);
});

test("連續格子在草地上，不會蓋到池塘（點池塘丟竿不受影響）", () => {
  for (const [w, h] of [[320, 568], [390, 800], [768, 1024], [760, 360], [568, 320], [932, 430]]) {
    const l = computeLayout(w, h);
    assert.equal(toPond(l, l.streak.x, l.streak.y - 14), null, `${w}×${h}`);
    assert.ok(l.streak.x - 40 >= 0 && l.streak.x + 40 <= w, `${w}×${h} 左右`);
  }
});

test("手機橫放：水桶（含右上角的數字）和餌盒不會疊在一起", () => {
  for (const [w, h] of [[568, 320], [667, 375], [760, 360], [844, 390], [932, 430]]) {
    const l = computeLayout(w, h);
    // 水桶按鈕的圖在 bucket.x + 10 置中、約 80px 寬，數字再往右凸 8px；餌盒是 64px 的方塊
    const bucketRight = l.bucket.x + 10 + 40 + 8;
    assert.ok(l.bait.x - 32 >= bucketRight + 2, `${w}×${h}`);
    assert.ok(l.bait.x + 32 <= w - 4, `${w}×${h} 餌盒在畫面裡`);
  }
});
