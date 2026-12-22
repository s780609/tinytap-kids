import { test } from "node:test";
import assert from "node:assert/strict";
import {
  JUNK_SLOTS,
  SHORE_HEIGHT,
  TOP_BAR,
  computeLayout,
  junkSlot,
  reelLift,
  toPond,
  type Insets,
  type PondLayout,
  type Point,
} from "./layout.ts";

const NONE: Insets = { top: 0, right: 0, bottom: 0, left: 0 };
const NOTCH_P: Insets = { top: 47, right: 0, bottom: 34, left: 0 };
const NOTCH_L: Insets = { top: 0, right: 47, bottom: 21, left: 47 };
const SCREENS: [number, number, Insets][] = [
  [320, 568, NONE],
  [360, 640, NONE],
  [390, 844, NOTCH_P],
  [412, 915, NONE],
  [768, 1024, NONE],
  [1024, 768, NONE],
  [1180, 820, NONE],
  [568, 320, NONE],
  [740, 360, NONE],
  [844, 390, NOTCH_L],
  [932, 430, NOTCH_L],
];
const each = (fn: (l: PondLayout, name: string, insets: Insets) => void) => {
  for (const [w, h, insets] of SCREENS) fn(computeLayout(w, h, insets), `${w}×${h}`, insets);
};

test("直向：水鋪滿上面整塊，岸邊在下面，魚不會游到上面那排按鈕底下", () => {
  const l = computeLayout(390, 800);
  assert.equal(l.landscape, false);
  assert.deepEqual(l.water, { x: 0, y: 0, w: 390, h: 800 - SHORE_HEIGHT });
  assert.equal(l.pond.y, TOP_BAR);
  assert.ok(l.pond.y + l.pond.h <= l.water.h);
  assert.equal(l.grass.y, l.water.h);
});

test("平板橫放（夠高）還是用上下版面", () => {
  const l = computeLayout(1180, 820);
  assert.equal(l.landscape, false);
  assert.ok(l.pond.h > 550);
});

test("手機橫放：池塘幾乎跟螢幕一樣高，岸邊在右邊", () => {
  each((l, name) => {
    if (l.h >= 500 || l.w < l.h) return;
    assert.equal(l.landscape, true, name);
    assert.ok(l.pond.h >= l.h * 0.8, `${name} 池塘高 ${l.pond.h}`);
    assert.ok(l.pond.w >= l.w * 0.55, `${name} 池塘寬 ${l.pond.w}`);
    assert.ok(l.pond.x + l.pond.w <= l.grass.x, `${name} 池塘不會蓋到岸邊`);
    assert.equal(l.grass.x + l.grass.w, l.w);
  });
});

test("岸上的按鈕都在安全區裡、夠大、彼此隔開，也不會跟任務卡疊到", () => {
  each((l, name, insets) => {
    const r = l.button / 2;
    assert.ok(l.button >= 56, name);
    const buttons: Point[] = [l.bucket, l.bait, l.dex, l.bin];
    for (const p of buttons) {
      assert.ok(p.x - r >= insets.left + 4 && p.x + r <= l.w - insets.right - 4, `${name} 左右 ${p.x}`);
      assert.ok(p.y - r >= l.grass.y && p.y + r <= l.h - insets.bottom - 4, `${name} 上下 ${p.y}`);
      assert.ok(p.x - r >= l.grass.x, `${name} 在岸上`);
    }
    for (let i = 0; i < buttons.length; i++) {
      for (let j = i + 1; j < buttons.length; j++) {
        const dx = Math.abs(buttons[i].x - buttons[j].x) - l.button;
        const dy = Math.abs(buttons[i].y - buttons[j].y) - l.button;
        assert.ok(Math.max(dx, dy) >= 6, `${name} 第 ${i}、${j} 顆只隔 ${Math.max(dx, dy)}`);
      }
    }
    if (l.landscape) assert.ok(l.top.y + l.top.h <= l.bucket.y - r, `${name} 任務卡`);
    assert.ok(l.top.x >= insets.left + 80, `${name} 讓開返回鍵`);
  });
});

test("捲線輪整個在畫面裡、夠大好轉；竿尖在水面上", () => {
  each((l, name, insets) => {
    const r = l.reel.size / 2;
    assert.ok(l.reel.size >= 170, `${name} ${l.reel.size}`);
    assert.ok(l.reel.x - r >= insets.left && l.reel.x + r <= l.w - insets.right, `${name} 左右`);
    assert.ok(l.reel.y - r >= 0 && l.reel.y + r <= l.h - insets.bottom, `${name} 上下`);
    assert.ok(l.rodTip.y < l.rodBase.y, name);
    assert.ok(toPond(l, l.rodTip.x, l.rodTip.y), `${name} 竿尖`);
  });
});

test("垃圾六個不重複、都在岸上，第七個疊回第一格", () => {
  each((l, name) => {
    const seen = new Set<string>();
    for (let i = 0; i < JUNK_SLOTS; i++) {
      const p = junkSlot(l, i);
      seen.add(JSON.stringify(p));
      assert.ok(p.x - 16 >= l.grass.x && p.x + 16 <= l.w && p.y >= l.grass.y && p.y <= l.h - 16, `${name} 垃圾 ${i}`);
    }
    assert.equal(seen.size, JUNK_SLOTS);
    assert.deepEqual(junkSlot(l, JUNK_SLOTS), junkSlot(l, 0));
  });
});

test("toPond：水裡換成池塘座標，靠邊的算最邊邊，岸上是 null", () => {
  const l = computeLayout(390, 800);
  assert.deepEqual(toPond(l, l.pond.x, l.pond.y), { x: 0, y: 0 });
  const mid = toPond(l, l.pond.x + l.pond.w / 2, l.pond.y + l.pond.h / 2)!;
  assert.ok(Math.abs(mid.x - 0.5) < 1e-9 && Math.abs(mid.y - 0.5) < 1e-9);
  assert.equal(toPond(l, 200, 20)!.y, 0);
  assert.equal(toPond(l, 200, l.water.h + 5), null);
});

test("連續格子在岸上（點水丟竿不受影響），不會疊到按鈕", () => {
  each((l, name) => {
    assert.equal(toPond(l, l.streak.x, l.streak.y), null, name);
    assert.ok(l.streak.x - 40 >= 0 && l.streak.x + 40 <= l.w, `${name} 左右`);
    assert.ok(Math.abs(l.streak.y - l.bucket.y) >= l.button / 2 + 14, `${name} 按鈕`);
  });
});

test("reelLift：鉤子在下面時畫面往上移，魚不會被捲線輪蓋住；在上面或橫拿時不動", () => {
  each((l, name) => {
    const low = l.pond.y + l.pond.h * 0.96;
    if (l.landscape) {
      assert.equal(reelLift(l, low), 0, name);
      return;
    }
    const fish = 30 * l.fishScale;
    assert.ok(low - reelLift(l, low) + fish <= l.reel.y - l.reel.size / 2, name);
    assert.equal(reelLift(l, l.pond.y), 0, name);
  });
});

test("螢幕越大魚越大，手機上也比原本大", () => {
  const phone = computeLayout(390, 844).fishScale;
  const tablet = computeLayout(1024, 768).fishScale;
  assert.ok(phone >= 1.25 && phone <= 1.4, `${phone}`);
  assert.ok(tablet > phone);
  assert.ok(computeLayout(740, 360).fishScale >= 1.25);
});
