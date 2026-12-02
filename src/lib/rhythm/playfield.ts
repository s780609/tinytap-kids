/**
 * 遊玩畫面的換算：時鐘、音符座標、軌道、倒數、預排程游標（純函式，不碰 DOM）。
 */

import type { Chart, ChartNote } from "./chart.ts";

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
  btnY: number;
  btnR: number;
  /** 三隻動物的中心 */
  animalX: number[];
  animalY: number;
  animalSize: number;
  /** 歌名與進度條可用的左右範圍（避開返回鍵） */
  hudLeft: number;
  hudRight: number;
}

/** 高度不到 520 而且寬 ≥ 高的 1.4 倍（手機橫拿）時改成左右並排，不然軌道只剩一小條 */
export function isSideLayout(w: number, h: number): boolean {
  return h < 520 && w >= h * 1.4;
}

export function computeLayout(w: number, h: number, laneCount: number): Layout {
  if (isSideLayout(w, h)) {
    const lanesW = Math.max(300, Math.min(480, Math.round(w * 0.5)));
    const laneW = lanesW / laneCount;
    const stageW = w - lanesW;
    const slot = stageW / laneCount;
    const animalSize = Math.min(64, slot * 0.6, h * 0.22);
    const floorY = h - 30;
    return {
      side: true,
      stage: { x: 0, y: 0, w: stageW, h },
      floorY,
      lanesLeft: stageW,
      lanesW,
      laneW,
      fieldTop: 0,
      lineY: h - 100,
      btnY: h - 46,
      btnR: Math.min(38, laneW * 0.36),
      animalX: Array.from({ length: laneCount }, (_, i) => slot * (i + 0.5)),
      animalY: floorY - animalSize * 0.375,
      animalSize,
      hudLeft: Math.min(80, stageW * 0.3),
      hudRight: stageW - 14,
    };
  }
  const stageH = Math.max(200, h * 0.34);
  const lanesW = Math.min(w, 600);
  const laneW = lanesW / laneCount;
  const lanesLeft = (w - lanesW) / 2;
  return {
    side: false,
    stage: { x: 0, y: 0, w, h: stageH },
    floorY: stageH - 22,
    lanesLeft,
    lanesW,
    laneW,
    fieldTop: stageH,
    lineY: h - 110,
    btnY: h - 52,
    btnR: Math.min(40, laneW * 0.36),
    animalX: Array.from({ length: laneCount }, (_, i) => lanesLeft + laneW * (i + 0.5)),
    animalY: stageH - 46,
    animalSize: Math.min(64, laneW * 0.5, stageH * 0.3),
    hudLeft: 80,
    hudRight: Math.max(120, w - 80),
  };
}
