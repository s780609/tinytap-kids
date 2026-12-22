import { test } from "node:test";
import assert from "node:assert/strict";
import {
  HUD_H,
  beatPhase,
  computeLayout,
  countdownLabel,
  isSideLayout,
  isNoteVisible,
  laneCue,
  laneAt,
  noteY,
  songTimeAt,
  takeDue,
} from "./playfield.ts";
import type { Chart, ChartNote } from "./chart.ts";
import type { NoteState } from "./judge.ts";

const near = (a: number, b: number, eps = 1e-9) => Math.abs(a - b) < eps;

/** 手刻譜面：secPerBeat 0.5、firstNoteTime 3（第 6 拍） */
const chart: Chart = {
  songId: "test",
  difficulty: "normal",
  secPerBeat: 0.5,
  firstNoteTime: 3,
  endTime: 20,
  notes: [],
  tones: [],
  clicks: [],
};

const note = (time: number, endTime: number): ChartNote => ({
  id: 0,
  lane: 0,
  time,
  endTime,
  type: endTime > time ? "hold" : "tap",
  midi: 60,
});

test("songTimeAt：performance 多 1000ms 就多 1 秒，並扣掉 startCtxTime", () => {
  const anchor = { contextTime: 10, performanceTime: 5000 };
  assert.ok(near(songTimeAt(5000, anchor, 8), 2));
  assert.ok(near(songTimeAt(6000, anchor, 8), 3));
  assert.ok(near(songTimeAt(6500, anchor, 8), 3.5));
  assert.ok(near(songTimeAt(4000, anchor, 8), 1));
  assert.ok(near(songTimeAt(6000, anchor, 10), 1));
});

test("noteY：t = time 在判定線、t = time − approach 在頂端，中間線性", () => {
  const top = 100;
  const line = 500;
  assert.ok(near(noteY(5, 5, 2, top, line), line));
  assert.ok(near(noteY(5, 3, 2, top, line), top));
  assert.ok(near(noteY(5, 4, 2, top, line), 300));
  assert.ok(near(noteY(5, 3.5, 2, top, line), 200));
  // 可外插：過線後繼續往下、還沒出現時在頂端之上
  assert.ok(near(noteY(5, 6, 2, top, line), 700));
  assert.ok(near(noteY(5, 2, 2, top, line), -100));
});

test("isNoteVisible：太遠看不到；hold 頭過線但尾巴還在時看得到；過線超過 pastSec 看不到", () => {
  const approach = 2;
  const past = 0.3;
  const t = note(5, 5);
  assert.equal(isNoteVisible(t, 2.9, approach, past), false);
  assert.equal(isNoteVisible(t, 3.0, approach, past), true);
  assert.equal(isNoteVisible(t, 5.0, approach, past), true);
  assert.equal(isNoteVisible(t, 5.2, approach, past), true);
  assert.equal(isNoteVisible(t, 5.4, approach, past), false);

  const h = note(5, 7);
  assert.equal(isNoteVisible(h, 2.9, approach, past), false);
  assert.equal(isNoteVisible(h, 6.0, approach, past), true, "頭已過線、尾巴還在");
  assert.equal(isNoteVisible(h, 7.2, approach, past), true);
  assert.equal(isNoteVisible(h, 7.4, approach, past), false);
});

test("laneAt 三等分邊界，超出範圍回傳 null", () => {
  const left = 100;
  const width = 300;
  assert.equal(laneAt(100, left, width, 3), 0);
  assert.equal(laneAt(150, left, width, 3), 0);
  assert.equal(laneAt(199.9, left, width, 3), 0);
  assert.equal(laneAt(200, left, width, 3), 1);
  assert.equal(laneAt(299.9, left, width, 3), 1);
  assert.equal(laneAt(300, left, width, 3), 2);
  assert.equal(laneAt(399.9, left, width, 3), 2);
  assert.equal(laneAt(99, left, width, 3), null);
  assert.equal(laneAt(401, left, width, 3), null);
  assert.equal(laneAt(-50, left, width, 3), null);
  // 4 軌
  assert.equal(laneAt(174.9, left, width, 4), 0);
  assert.equal(laneAt(175, left, width, 4), 1);
  assert.equal(laneAt(325, left, width, 4), 3);
});

test("countdownLabel 依序顯示 3 / 2 / 1 / 開始！，前後為 null", () => {
  // firstNoteTime 3、spb 0.5 → 倒數從 1.0 開始
  assert.equal(countdownLabel(0, chart), null);
  assert.equal(countdownLabel(0.99, chart), null);
  assert.equal(countdownLabel(1.0, chart), "3");
  assert.equal(countdownLabel(1.49, chart), "3");
  assert.equal(countdownLabel(1.5, chart), "2");
  assert.equal(countdownLabel(1.99, chart), "2");
  assert.equal(countdownLabel(2.0, chart), "1");
  assert.equal(countdownLabel(2.49, chart), "1");
  assert.equal(countdownLabel(2.5, chart), "開始！");
  assert.equal(countdownLabel(2.99, chart), "開始！");
  assert.equal(countdownLabel(3.0, chart), null);
  assert.equal(countdownLabel(10, chart), null);
});

test("takeDue 只推進 time < horizon 的事件，重複呼叫不會重複", () => {
  const events = [0, 0.5, 1, 1.5, 2].map((time) => ({ time }));
  let i = takeDue(events, 0, 0.9);
  assert.equal(i, 2);
  assert.equal(takeDue(events, i, 0.9), 2, "同一個 horizon 不再推進");
  assert.equal(takeDue(events, i, 1.0), 2, "time 等於 horizon 不算");
  i = takeDue(events, i, 1.01);
  assert.equal(i, 3);
  i = takeDue(events, i, 100);
  assert.equal(i, 5);
  assert.equal(takeDue(events, i, 200), 5);
  assert.equal(takeDue([], 0, 10), 0);
  assert.equal(takeDue(events, 0, -1), 0);
});

test("beatPhase 永遠在 [0, 1) 之內", () => {
  for (let t = -0.3; t <= 12; t += 0.037) {
    const p = beatPhase(t, chart);
    assert.ok(p >= 0 && p < 1, `t=${t.toFixed(3)} phase=${p}`);
  }
  // firstNoteTime 落在整拍上，拍點 phase 為 0、半拍為 0.5
  assert.ok(near(beatPhase(3, chart), 0, 1e-6));
  assert.ok(near(beatPhase(3.25, chart), 0.5, 1e-6));
  assert.ok(near(beatPhase(4.125, chart), 0.25, 1e-6));
});

test("computeLayout 直向：舞台在上、軌道置中最多 640 寬，按鈕夠大", () => {
  const L = computeLayout(390, 844, 3);
  assert.equal(L.side, false);
  assert.deepEqual([L.stage.x, L.stage.y, L.stage.w], [0, 0, 390]);
  assert.equal(L.fieldTop, L.stage.h);
  assert.ok(near(L.stage.h, 844 * 0.29));
  assert.deepEqual([L.lanesLeft, L.lanesW, L.laneW], [0, 390, 130]);
  assert.deepEqual(L.animalX, [65, 195, 325]);
  assert.deepEqual([L.hudLeft, L.hudRight, L.hudTop], [82, 308, 12]);

  // 平板橫向夠高：還是上下排，軌道置中
  const tablet = computeLayout(1024, 768, 3);
  assert.equal(tablet.side, false);
  assert.equal(tablet.lanesW, 640);
  assert.equal(tablet.lanesLeft, 192);

  for (const [w, h] of [
    [360, 640],
    [390, 844],
    [360, 500],
    [1024, 768],
  ]) {
    const P = computeLayout(w, h, 3);
    const at = `${w}x${h}`;
    assert.ok(P.stage.h >= 206, `${at} 舞台太矮`);
    assert.ok(P.btnR * 2 >= 80, `${at} 按鈕只有 ${P.btnR * 2}`);
    assert.ok(P.btnR * 2 < P.laneW, `${at} 按鈕互相碰到`);
    assert.ok(P.btnY + P.btnR <= h, `${at} 按鈕超出畫面`);
    assert.ok(P.lineY - P.fieldTop >= 150, `${at} 落下距離只有 ${P.lineY - P.fieldTop}`);
    // 樂手站在地板上，後面那排朋友也不會頂到歌名
    assert.ok(P.animalY - P.animalSize * 1.09 >= P.hudTop + HUD_H - 1, `${at} 朋友頂到歌名`);
    assert.ok(P.animalY < P.floorY && P.floorY < P.stage.h);
  }
});

test("computeLayout 判定字在線和按鈕中間，不會蓋住還沒按的星星", () => {
  for (const [w, h] of [
    [360, 640],
    [390, 844],
    [740, 360],
    [844, 390],
    [1024, 768],
  ]) {
    const L = computeLayout(w, h, 3);
    assert.ok(L.lineY < L.judgeY && L.judgeY < L.btnY - L.btnR, `${w}x${h}`);
  }
});

test("computeLayout 讓開瀏海與手勢列", () => {
  const p = computeLayout(390, 844, 3, { top: 47, right: 0, bottom: 34, left: 0 });
  const p0 = computeLayout(390, 844, 3);
  assert.equal(p.hudTop, 59);
  assert.ok(near(p.stage.h, p0.stage.h + 47));
  assert.ok(p.btnY + p.btnR <= 844 - 34);

  const l = computeLayout(844, 390, 3, { top: 0, right: 47, bottom: 21, left: 47 });
  assert.equal(l.side, true);
  assert.ok(l.lanesLeft + l.lanesW <= 844 - 47, "軌道不進右邊的瀏海");
  assert.ok(l.animalX[0] - l.animalSize / 2 >= 47, "樂手不進左邊的瀏海");
  assert.ok(l.btnY + l.btnR <= 390 - 21);
  assert.equal(l.hudLeft, 127);
});

test("laneCue：最近的星星快到線上時才亮，只教前幾顆", () => {
  const ns = (id: number, lane: number, time: number, type: "tap" | "hold" = "tap"): NoteState => ({
    note: { id, lane, time, endTime: time, type } as ChartNote,
    head: null,
    tail: null,
    holding: false,
  });
  const notes = [ns(0, 0, 3), ns(1, 1, 3.5, "hold"), ns(2, 0, 4)];
  assert.equal(laneCue(notes, 0, 0, 2, 0.5, 9), null, "還早");
  assert.equal(laneCue(notes, 0, 0, 2.75, 0.5, 9)?.near, 0.5);
  assert.equal(laneCue(notes, 0, 0, 3.1, 0.5, 9)?.near, 1, "過線後一直亮著");
  assert.equal(laneCue(notes, 0, 1, 2.75, 0.5, 9), null, "別的軌道不亮");
  assert.deepEqual(laneCue(notes, 0, 1, 3.5, 0.5, 9), { near: 1, hold: true });
  notes[0].head = "perfect";
  assert.equal(laneCue(notes, 0, 0, 3.1, 0.5, 9), null, "按過了就不亮");
  assert.equal(laneCue(notes, 0, 0, 4, 0.5, 9)?.near, 1);
  assert.equal(laneCue(notes, 0, 0, 4, 0.5, 2), null, "超過要教的數量");
});

test("computeLayout 手機橫拿：舞台在左、軌道在右，音符有足夠的落下距離", () => {
  assert.equal(isSideLayout(760, 360), true);
  assert.equal(isSideLayout(568, 320), true);
  assert.equal(isSideLayout(390, 800), false);
  assert.equal(isSideLayout(1024, 768), false, "夠高就不用並排");
  assert.equal(isSideLayout(500, 400), false, "不夠寬就不並排");

  for (const [w, h] of [
    [760, 360],
    [568, 320],
    [932, 430],
    [640, 360],
  ]) {
    const L = computeLayout(w, h, 3);
    assert.equal(L.side, true, `${w}x${h}`);
    // 舞台與軌道左右相接、加起來剛好滿版
    assert.equal(L.stage.x, 0);
    assert.equal(L.stage.h, h);
    assert.ok(near(L.stage.w + L.lanesW, w), `${w}x${h} 寬度沒填滿`);
    assert.equal(L.lanesLeft, L.stage.w);
    assert.ok(L.lanesW >= 300 && L.lanesW <= 480);
    // 落下距離：原本同尺寸只有 h − 110 − 200（760×360 是 50px）
    assert.ok(L.lineY - L.fieldTop >= 200, `${w}x${h} 落下距離只有 ${L.lineY - L.fieldTop}`);
    assert.ok(L.btnY + L.btnR <= h, "按鈕不超出畫面");
    assert.ok(L.btnR * 2 >= 60, "按鈕夠大");
    // 動物都在舞台裡、站在地板上
    for (const ax of L.animalX) assert.ok(ax > 0 && ax < L.stage.w);
    assert.ok(L.animalY < L.floorY && L.floorY < h);
    assert.ok(L.hudRight <= L.stage.w && L.hudLeft < L.hudRight);
  }
});
