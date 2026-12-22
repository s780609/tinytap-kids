import { test } from "node:test";
import assert from "node:assert/strict";
import {
  BALL_MARGIN,
  NO_INSETS,
  RIM,
  cameraTarget,
  computeTableView,
  createCamera,
  pickFocus,
  pullRatio,
  stepCamera,
  type Camera,
  type FollowBall,
  type TableView,
} from "./camera.ts";
import {
  TABLE_H,
  TABLE_W,
  createTable,
  launchBall,
  resetBall,
  startMultiball,
  stepTable,
} from "./pinballPhysics.ts";

const DT = 1 / 60;
const viewOf = (w: number, h: number) => computeTableView(w, h, NO_INSETS, 76, 88, 34);
const PHONES: [number, number][] = [
  [844, 390],
  [740, 360],
  [932, 430],
  [667, 375],
  [800, 312],
];
const ball = (y: number, extra: Partial<FollowBall> = {}): FollowBall => ({ x: 185, y, vy: 0, inLane: false, ...extra });
const sees = (cam: Camera, view: TableView, y: number, margin = BALL_MARGIN - 1) =>
  y >= cam.y + margin && y <= cam.y + view.visible - margin;
const settle = (cam: Camera, view: TableView, balls: FollowBall[], frames = 90) => {
  for (let i = 0; i < frames; i++) stepCamera(cam, view, balls, DT);
};

test("手機橫拿：檯面放大到畫面寬度的四成以上，兩側留得下按鈕", () => {
  for (const [w, h] of PHONES) {
    const v = viewOf(w, h);
    assert.ok(v.wide && v.follow, `${w}x${h}`);
    assert.ok(TABLE_W * v.scale >= w * 0.4, `${w}x${h} 檯面只有 ${TABLE_W * v.scale}`);
    assert.ok(v.ox >= 145, `${w}x${h} 側邊只有 ${v.ox}`);
    assert.ok(v.visible >= 349, `${w}x${h} 只看得到 ${v.visible}`);
  }
});

test("直拿與平板：整台看得到，不用動鏡頭；直拿避開分數、按鈕與安全區", () => {
  const tablet = viewOf(1024, 768);
  assert.equal(tablet.follow, false);
  assert.ok(tablet.oy - RIM * tablet.scale >= 0 && tablet.oy + (TABLE_H + RIM) * tablet.scale <= 768);
  const insets = { top: 47, right: 0, bottom: 34, left: 0 };
  for (const [w, h] of [[360, 640], [390, 844]]) {
    const v = computeTableView(w, h, insets, 76, 88, 34);
    assert.equal(v.follow, false);
    assert.ok(v.oy - RIM * v.scale >= 47 + 76 - 0.01, "不蓋到分數");
    assert.ok(v.oy + (TABLE_H + RIM - 34) * v.scale <= h - 34 - 88 + 0.01, "不蓋到按鈕");
    assert.ok(v.ox >= 0 && v.ox + TABLE_W * v.scale <= w);
  }
});

test("球在擋板附近時看得到擋板，而且畫面完全不動", () => {
  for (const [w, h] of PHONES) {
    const v = viewOf(w, h);
    for (const y of [430, 520, 600, 660]) assert.equal(cameraTarget(y, v), v.camMax);
    assert.ok(v.camMax + v.visible >= 700, "看得到檯面最底下");
    assert.equal(cameraTarget(40, v), v.camMin);
  }
});

test("小幅彈跳時鏡頭不跟著晃", () => {
  const v = viewOf(844, 390);
  const cam = createCamera(v);
  settle(cam, v, [ball(280)]);
  // 同一顆球在附近上下跳
  const b = ball(280);
  cam.focus = b;
  let min = Infinity;
  let max = -Infinity;
  for (let i = 0; i < 180; i++) {
    b.y = 280 + Math.sin(i * 0.5) * 10;
    stepCamera(cam, v, [b], DT);
    min = Math.min(min, cam.y);
    max = Math.max(max, cam.y);
  }
  assert.ok(max - min < 12, `晃了 ${max - min}`);
});

test("真的打一局：跟著的球從頭到尾都在畫面裡，鏡頭不會瞬間跳", () => {
  for (const [w, h] of PHONES) {
    const v = viewOf(w, h);
    for (const speed of [900, 1100, 1350]) {
      const table = createTable();
      resetBall(table);
      const cam = createCamera(v);
      launchBall(table, speed);
      for (let i = 0; i < 60 * 25 && table.ball; i++) {
        // 擋板規律地亂按
        const press = i % 40 < 12;
        stepTable(table, DT, { left: press, right: press });
        const b = table.ball;
        if (!b) break;
        const before = cam.y;
        stepCamera(cam, v, [b], DT);
        assert.ok(Math.abs(cam.y - before) < 40, `${w}x${h} 一格跳了 ${cam.y - before}`);
        if (b.y < 670 && b.warpUntil === undefined && cam.locked) {
          assert.ok(sees(cam, v, b.y, 8), `${w}x${h} 球 y=${b.y} 不在 ${cam.y}～${cam.y + v.visible}`);
        }
      }
    }
  }
});

test("蟲洞把球送到上面：鏡頭滑過去，半秒內看得到球", () => {
  const v = viewOf(844, 390);
  const cam = createCamera(v);
  const b: FollowBall = ball(455);
  settle(cam, v, [b]);
  b.y = 195;
  b.warpUntil = 1;
  const before = cam.y;
  stepCamera(cam, v, [b], DT);
  assert.ok(before - cam.y < 20, "不是瞬間跳過去");
  settle(cam, v, [b], 30);
  assert.ok(sees(cam, v, 195));
});

test("多球：看最靠近擋板的那顆，差不多高時不換來換去", () => {
  const a = ball(300);
  const b = ball(340);
  assert.equal(pickFocus([a, b], null), b);
  assert.equal(pickFocus([a, b], a), a, "只低一點點，繼續看原本的");
  b.y = 420;
  assert.equal(pickFocus([a, b], a), b);
  b.y = 690;
  assert.equal(pickFocus([a, b], b), a, "掉下去的不看了");
  assert.equal(pickFocus([b], b), b, "只剩它就還是看它");
  a.warpUntil = 3;
  assert.equal(pickFocus([a, ball(200)], a)?.y, 200, "蟲洞裡的先不看");
  assert.equal(pickFocus([], a), null);
});

test("流星雨：換球時平滑移過去，不會瞬間跳", () => {
  const v = viewOf(844, 390);
  const table = createTable();
  resetBall(table);
  launchBall(table, 1200);
  const cam = createCamera(v);
  let started = false;
  let unseen = 0;
  for (let i = 0; i < 60 * 30 && table.ball; i++) {
    stepTable(table, DT, { left: i % 30 < 8, right: i % 34 < 8 });
    if (!started && i === 90) started = startMultiball(table) > 0;
    if (!table.ball) break;
    const before = cam.y;
    stepCamera(cam, v, [table.ball, ...table.extras], DT);
    assert.ok(Math.abs(cam.y - before) < 40, `一格跳了 ${cam.y - before}`);
    const f = cam.focus;
    unseen = f && f.warpUntil === undefined && f.y < 668 && !sees(cam, v, f.y, 0) ? unseen + 1 : 0;
    assert.ok(unseen < 36, "換球後半秒多還看不到球");
  }
  assert.ok(started);
});

test("沒有球、等發射、從投珠口掉下來時都看著底部的拉桿", () => {
  const v = viewOf(844, 390);
  const cam = createCamera(v);
  settle(cam, v, []);
  assert.ok(Math.abs(cam.y - v.camMax) < 0.5);
  settle(cam, v, [ball(185, { inLane: true, vy: 200 })], 40);
  assert.ok(Math.abs(cam.y - v.camMax) < 0.5);
});

test("整台看得到時鏡頭固定在 0", () => {
  const v = viewOf(390, 844);
  const cam = createCamera(v);
  settle(cam, v, [ball(100)], 10);
  assert.equal(cam.y, 0);
});

test("pullRatio：從哪裡開始拖都拉得到底，往上拖是 0", () => {
  assert.equal(pullRatio(300, 360, 844), 0.5);
  assert.equal(pullRatio(300, 420, 844), 1);
  assert.equal(pullRatio(300, 200, 844), 0);
  assert.equal(pullRatio(300, 344, 360), 44 / 48, "靠近下緣：距離縮短");
  assert.equal(pullRatio(260, 344, 360), 1);
  assert.equal(pullRatio(340, 390, 360), 1);
});
