/**
 * 兩張彈珠台共用的版面計算：讀安全區、把 computeTableView 的結果寫成 CSS 變數，
 * 旁邊的分數與按鈕用 CSS 跟著檯面的大小走。
 */
import { computeTableView, type Insets, type TableView } from "@/lib/pinball/camera";

/** 直向時分數列、按鈕列的高度（跟返回鍵同一排） */
const HUD_H = 76;

/** 包住畫布的那一層用 padding 放安全區，這裡再讀回數字 */
export function readInsets(el: HTMLElement): Insets {
  const s = getComputedStyle(el);
  const n = (v: string) => parseFloat(v) || 0;
  return { top: n(s.paddingTop), right: n(s.paddingRight), bottom: n(s.paddingBottom), left: n(s.paddingLeft) };
}

export interface Board extends TableView {
  w: number;
  h: number;
  dpr: number;
  insets: Insets;
}

/** 量畫面、設定畫布大小；太小（還沒排版好）回傳 null */
export function layoutBoard(
  wrapper: HTMLElement,
  canvas: HTMLCanvasElement,
  controls: number,
  overlap: number
): Board | null {
  const w = wrapper.clientWidth;
  const h = wrapper.clientHeight;
  if (w < 40 || h < 40) return null;
  const dpr = Math.min(2, window.devicePixelRatio || 1);
  canvas.width = Math.round(w * dpr);
  canvas.height = Math.round(h * dpr);
  const insets = readInsets(wrapper);
  const view = computeTableView(w, h, insets, HUD_H, controls, overlap);
  const root = wrapper.parentElement;
  // 橫向時檯面左右兩側的寬度，給任務面板和按鈕用
  root?.style.setProperty("--side", `${Math.round(view.wide ? view.ox : w)}px`);
  return { ...view, w, h, dpr, insets };
}

/** 直向時按鈕列的高度：矮手機少一點，把高度留給檯面 */
export function controlsHeight(h: number): number {
  return Math.round(Math.max(78, Math.min(104, h * 0.122)));
}
