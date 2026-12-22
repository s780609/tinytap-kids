import { test } from "node:test";
import assert from "node:assert/strict";
import { DONE_RATIO, brushRadius, clearedRatio, createGrid, regionRatio, wipeAt, wipeLine } from "./wipeGrid.ts";
import { COVER_FLECKS, COVER_KINDS, PEEK_RATIO, WIPE_SCENES, faceBox, nextScene } from "./wipeScenes.ts";

test("createGrid 依畫面大小與格子大小算出欄列，一開始都沒擦", () => {
  const g = createGrid(100, 50, 10);
  assert.equal(g.cols, 10);
  assert.equal(g.rows, 5);
  assert.equal(clearedRatio(g), 0);
});

test("createGrid 畫面不是格子大小的整數倍時無條件進位", () => {
  const g = createGrid(105, 41, 10);
  assert.equal(g.cols, 11);
  assert.equal(g.rows, 5);
});

test("wipeAt 只擦到圓內的格子中心，回傳新擦掉的格數", () => {
  const g = createGrid(100, 100, 10);
  // 圓心 (50,50) 半徑 6：格子中心 (45,45)(55,45)(45,55)(55,55) 距離約 7.07，不在圓內
  assert.equal(wipeAt(g, 50, 50, 6), 0);
  // 半徑 8：剛好包含這四格
  assert.equal(wipeAt(g, 50, 50, 8), 4);
  // 同一個地方再擦一次，不會重複計算
  assert.equal(wipeAt(g, 50, 50, 8), 0);
  assert.ok(Math.abs(clearedRatio(g) - 4 / 100) < 1e-9);
});

test("wipeAt 在畫面邊緣外也不會出錯", () => {
  const g = createGrid(100, 100, 10);
  assert.equal(wipeAt(g, -30, -30, 10), 0);
  assert.ok(wipeAt(g, 0, 0, 20) > 0);
});

test("wipeLine 快速滑動時中間不會漏格", () => {
  const g = createGrid(200, 20, 10);
  wipeLine(g, 5, 5, 195, 5, 6);
  // 第一列 20 格全部被擦到
  for (let c = 0; c < g.cols; c++) {
    assert.equal(g.cleared[c], 1, `第 ${c} 格沒擦到`);
  }
});

test("整個畫面擦過後比例為 1", () => {
  const g = createGrid(60, 60, 10);
  for (let y = 0; y <= 60; y += 10) wipeLine(g, 0, y, 60, y, 10);
  assert.equal(clearedRatio(g), 1);
});

test("擦的粗細跟著窗戶大小：手機上至少 92px 寬，來回幾下就擦得完", () => {
  assert.ok(brushRadius(320, 480) >= 46);
  assert.ok(brushRadius(620, 330) >= 46);
  assert.ok(brushRadius(900, 700) > brushRadius(362, 740));
  assert.ok(brushRadius(3000, 3000) <= 88);
  // 直拿手機左右來回擦六趟，就到自動刮乾淨的門檻
  const [w, h] = [362, 740];
  const g = createGrid(w, h, 24);
  const r = brushRadius(w, h);
  for (let i = 0; i < 6; i++) wipeLine(g, 40, 60 + i * 115, w - 40, 60 + i * 115, r);
  assert.ok(clearedRatio(g) >= DONE_RATIO, `${clearedRatio(g)}`);
});

test("regionRatio 只算矩形範圍裡擦掉的比例，範圍超出畫面也不會出錯", () => {
  const g = createGrid(100, 100, 10);
  assert.equal(regionRatio(g, 0, 0, 100, 100), 0);
  // 擦左半邊
  for (let y = 5; y < 100; y += 10) wipeLine(g, 5, y, 45, y, 6);
  assert.equal(regionRatio(g, 0, 0, 49, 99), 1);
  assert.equal(regionRatio(g, 50, 0, 99, 99), 0);
  assert.equal(regionRatio(g, 30, 0, 69, 99), 0.5);
  assert.equal(regionRatio(g, -50, -50, 200, 200), 0.5);
});

test("場景照順序輪替，五種遮蓋物都會出現，每種都有碎屑顏色", () => {
  let s = 0;
  const seen = new Set<string>();
  for (let i = 0; i < WIPE_SCENES.length; i++) {
    seen.add(WIPE_SCENES[s].cover);
    s = nextScene(s);
  }
  assert.equal(s, 0);
  assert.deepEqual([...seen].sort(), [...COVER_KINDS].sort());
  assert.equal(new Set(WIPE_SCENES.map((x) => x.id)).size, WIPE_SCENES.length);
  for (const k of COVER_KINDS) assert.ok(COVER_FLECKS[k].length > 0);
  // 相鄰兩個場景的遮蓋物不一樣
  for (let i = 0; i < WIPE_SCENES.length; i++) {
    assert.notEqual(WIPE_SCENES[i].cover, WIPE_SCENES[nextScene(i)].cover);
  }
});

test("faceBox 置中、用短邊算大小；擦開臉的門檻比整片擦完低", () => {
  assert.deepEqual(faceBox(200, 400, 0.5), [50, 150, 150, 250]);
  assert.ok(PEEK_RATIO > 0 && PEEK_RATIO < DONE_RATIO);
});
