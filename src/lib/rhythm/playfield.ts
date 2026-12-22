/**
 * 遊玩畫面的換算：時鐘、音符座標、軌道、倒數、預排程游標（純函式，不碰 DOM）。
 */

import type { Chart, ChartNote } from "./chart.ts";
import type { NoteState } from "./judge.ts";

export interface ClockAnchor {
  /** AudioContext 時間（秒） */
  contextTime: number;
  /** 對應的 performance.now()（毫秒） */
  performanceTime: number;
}

/** 把 performance 時間（毫秒）換成歌曲時間（秒） */
export function songTimeAt(perfMs: number, a: ClockAnchor, startCtxTime: number): number {
  return a.contextTime + (perfMs - a.performanceTime) / 1000 - startCtxTime;
}

/** 線性：songTime = noteTime → lineY；songTime = noteTime − approachTime → topY（可外插） */
export function noteY(
  noteTime: number,
  songTime: number,
  approachTime: number,
  topY: number,
  lineY: number
): number {
  return lineY + ((songTime - noteTime) / approachTime) * (lineY - topY);
}

/** songTime ≥ time − approachTime 且 songTime ≤ endTime + pastSec */
export function isNoteVisible(
  n: ChartNote,
  songTime: number,
  approachTime: number,
  pastSec: number
): boolean {
  return songTime >= n.time - approachTime && songTime <= n.endTime + pastSec;
}

/** x 在 [left, left + width] 內時回傳軌道編號，否則 null */
export function laneAt(x: number, left: number, width: number, laneCount: number): number | null {
  if (width <= 0 || x < left || x > left + width) return null;
  return Math.min(laneCount - 1, Math.floor(((x - left) * laneCount) / width));
}

/** 第一顆音符前 4 拍依序 "3" / "2" / "1" / "開始！"，其他時間 null */
export function countdownLabel(songTime: number, chart: Chart): "3" | "2" | "1" | "開始！" | null {
  const start = chart.firstNoteTime - 4 * chart.secPerBeat;
  if (songTime < start || songTime >= chart.firstNoteTime) return null;
  const k = Math.floor((songTime - start) / chart.secPerBeat);
  return (["3", "2", "1", "開始！"] as const)[Math.min(3, Math.max(0, k))];
}

/** 回傳新游標 i：events[from..i) 的 time 都 < horizon */
export function takeDue<T extends { time: number }>(events: T[], from: number, horizon: number): number {
  let i = from;
  while (i < events.length && events[i].time < horizon) i++;
  return i;
}

/** 目前在一拍裡的位置，[0, 1) */
export function beatPhase(songTime: number, chart: Chart): number {
  const x = (songTime - chart.firstNoteTime) / chart.secPerBeat;
  const p = x - Math.floor(x);
  return p >= 1 || p < 0 ? 0 : p;
}

/** 歌曲進度 [0, 1]：(songTime − firstNoteTime) / (endTime − firstNoteTime) */
export function songProgress(songTime: number, chart: Chart): number {
  const span = chart.endTime - chart.firstNoteTime;
  if (span <= 0) return 1;
  return Math.max(0, Math.min(1, (songTime - chart.firstNoteTime) / span));
}

/** 按鈕的提示：這一軌最近一顆還沒按的星星 */
export interface LaneCue {
  /** 0 = 還早，1 = 掉到線上了 */
  near: number;
  /** 長星星，要按住 */
  hold: boolean;
}

/**
 * 這一軌的按鈕該不該亮：最近一顆還沒按的星星在 lead 秒內就開始變亮，到線上時最亮，
 * 過線後一直亮到判定為止。只看前 limit 顆（教會了就不用一直亮），from 之前的都處理完了。
 */
export function laneCue(
  notes: readonly NoteState[],
  from: number,
  lane: number,
  songTime: number,
  lead: number,
  limit: number
): LaneCue | null {
  for (let i = from; i < notes.length && i < limit; i++) {
    const { note, head } = notes[i];
    if (note.time - lead > songTime) return null;
    if (note.lane !== lane || head !== null) continue;
    return { near: Math.max(0, Math.min(1, 1 - (note.time - songTime) / lead)), hold: note.type === "hold" };
  }
  return null;
}

/** 遊玩畫面的版面（CSS 像素） */
export interface Layout {
  /** true = 矮的橫向螢幕：舞台在左、軌道在右並排 */
  side: boolean;
  /** 舞台區（佈景、動物） */
  stage: { x: number; y: number; w: number; h: number };
  /** 舞台地板的上緣 */
  floorY: number;
  lanesLeft: number;
  lanesW: number;
  laneW: number;
  /** 音符出現的高度（軌道上緣） */
  fieldTop: number;
  lineY: number;
  /** 判定字的高度：在線和按鈕中間，不會蓋住還沒按的星星 */
  judgeY: number;
  btnY: number;
  btnR: number;
  /** 三隻動物的中心 */
  animalX: number[];
  animalY: number;
  animalSize: number;
  /** 歌名與進度條可用的左右範圍（避開返回鍵與暫停鍵）與上緣 */
  hudLeft: number;
  hudRight: number;
  hudTop: number;
}

/** 瀏海、手勢列要讓出來的距離 */
export interface Insets {
  top: number;
  right: number;
  bottom: number;
  left: number;
}

/** 歌名、進度條、分數那一塊的高度 */
export const HUD_H = 62;

const NO_INSETS: Insets = { top: 0, right: 0, bottom: 0, left: 0 };

/** 高度不到 520 而且寬 ≥ 高的 1.4 倍（手機橫拿）時改成左右並排，不然軌道只剩一小條 */
export function isSideLayout(w: number, h: number): boolean {
  return h < 520 && w >= h * 1.4;
}

export function computeLayout(w: number, h: number, laneCount: number, insets: Insets = NO_INSETS): Layout {
  const lanes = Array.from({ length: laneCount }, (_, i) => i + 0.5);
  if (isSideLayout(w, h)) {
    const lanesW = Math.max(300, Math.min(480, Math.round((w - insets.left - insets.right) * 0.5)));
    const laneW = lanesW / laneCount;
    const stageW = w - insets.right - lanesW;
    const slot = (stageW - insets.left) / laneCount;
    const animalSize = Math.min(120, slot * 0.92, h * 0.34);
    const floorY = h - 30 - insets.bottom * 0.5;
    const btnR = Math.min(46, laneW * 0.4, h * 0.115);
    const btnY = h - Math.max(12, insets.bottom) - btnR;
    const lineY = btnY - btnR - 28;
    return {
      side: true,
      stage: { x: 0, y: 0, w: stageW, h },
      floorY,
      lanesLeft: stageW,
      lanesW,
      laneW,
      fieldTop: 0,
      lineY,
      judgeY: lineY + 15,
      btnY,
      btnR,
      animalX: lanes.map((i) => insets.left + slot * i),
      animalY: floorY + 6 - animalSize / 2,
      animalSize,
      hudLeft: 80 + insets.left,
      hudRight: stageW - 14,
      hudTop: 12 + insets.top,
    };
  }
  // 直向：舞台大約三成，其他高度留給軌道和大按鈕
  const stageH = Math.max(206, h * 0.29) + insets.top;
  const lanesW = Math.min(w, 640);
  const laneW = lanesW / laneCount;
  const lanesLeft = (w - lanesW) / 2;
  const btnR = Math.min(68, laneW * 0.42, h * 0.085);
  const btnY = h - insets.bottom - 14 - btnR;
  const lineY = btnY - btnR - 40;
  const floorY = stageH - 18;
  const hudTop = 12 + insets.top;
  // 後面還要站一排朋友（頭頂大約在 1.6 個身高的地方），不能頂到歌名
  const animalSize = Math.min(130, laneW * 0.74, (floorY - hudTop - HUD_H) / 1.55);
  return {
    side: false,
    stage: { x: 0, y: 0, w, h: stageH },
    floorY,
    lanesLeft,
    lanesW,
    laneW,
    fieldTop: stageH,
    lineY,
    judgeY: lineY + 21,
    btnY,
    btnR,
    animalX: lanes.map((i) => lanesLeft + laneW * i),
    animalY: floorY + 6 - animalSize / 2,
    animalSize,
    // 平板很寬，拉滿整排反而難看
    hudLeft: Math.max(82 + insets.left, w / 2 - 210),
    hudRight: Math.min(w - 82 - insets.right, w / 2 + 210),
    hudTop,
  };
}
