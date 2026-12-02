/**
 * 畫畫板的筆刷：在 Canvas 上畫圓點、平滑的線段、亮粉和印章。
 * 座標都是 CSS px，呼叫前 ctx 已經套好 dpr 的縮放。
 */

import { hexToRgb, mixRgb, rainbowRgb, rgbCss, type Rgb } from "@/lib/drawing/color";
import type { TraceTemplate } from "@/lib/templates/traceTemplates";

type Ctx = CanvasRenderingContext2D;

export interface Pt {
  x: number;
  y: number;
}

/** 彩虹：不是固定的顏色，邊畫邊換色相 */
export const RAINBOW = "rainbow";
/** 顏色：色碼，或是彩虹 */
export type Ink = string;

const WHITE: Rgb = [255, 255, 255];
const BLACK: Rgb = [0, 0, 0];

export const inkRgb = (ink: Ink, hue: number): Rgb =>
  ink === RAINBOW ? rainbowRgb(hue) : hexToRgb(ink);

const setErase = (ctx: Ctx, erase: boolean) => {
  ctx.globalCompositeOperation = erase ? "destination-out" : "source-over";
};

/** 落筆的圓點 */
export function drawDot(ctx: Ctx, p: Pt, width: number, css: string, erase: boolean) {
  setErase(ctx, erase);
  ctx.fillStyle = css;
  ctx.beginPath();
  ctx.arc(p.x, p.y, width / 2, 0, Math.PI * 2);
  ctx.fill();
  setErase(ctx, false);
}

/** 一小段筆跡：從 from 到 to 的二次曲線，ctrl 是控制點（讓轉彎是圓的不是折的） */
export function drawCurve(
  ctx: Ctx,
  from: Pt,
  ctrl: Pt,
  to: Pt,
  width: number,
  css: string,
  erase: boolean
) {
  setErase(ctx, erase);
  ctx.strokeStyle = css;
  ctx.lineWidth = width;
  ctx.lineCap = "round";
  ctx.lineJoin = "round";
  ctx.beginPath();
  ctx.moveTo(from.x, from.y);
  ctx.quadraticCurveTo(ctrl.x, ctrl.y, to.x, to.y);
  ctx.stroke();
  setErase(ctx, false);
}

function sparkle(ctx: Ctx, x: number, y: number, size: number) {
  ctx.beginPath();
  for (let k = 0; k < 8; k++) {
    const a = (k * Math.PI) / 4;
    const rad = k % 2 === 0 ? size : size * 0.3;
    if (k === 0) ctx.moveTo(x + rad, y);
    else ctx.lineTo(x + Math.cos(a) * rad, y + Math.sin(a) * rad);
  }
  ctx.closePath();
  ctx.fill();
}

/** 亮粉：在 p 附近撒 count 顆深淺不一的小點，偶爾一顆閃亮的星星（越靠中間越密） */
export function sprayGlitter(
  ctx: Ctx,
  p: Pt,
  radius: number,
  ink: Ink,
  hue: number,
  count: number
) {
  for (let k = 0; k < count; k++) {
    const base = inkRgb(ink, ink === RAINBOW ? hue + Math.random() * 360 : hue);
    const pick = Math.random();
    const rgb =
      pick < 0.35 ? mixRgb(base, WHITE, 0.45) : pick < 0.8 ? base : mixRgb(base, BLACK, 0.2);
    const a = Math.random() * Math.PI * 2;
    const r = radius * Math.random();
    const x = p.x + Math.cos(a) * r;
    const y = p.y + Math.sin(a) * r;
    ctx.fillStyle = rgbCss(rgb, 0.55 + Math.random() * 0.45);
    if (Math.random() < 0.1) {
      sparkle(ctx, x, y, 2.5 + Math.random() * 3.5);
    } else {
      ctx.beginPath();
      ctx.arc(x, y, 0.7 + Math.random() * 1.7, 0, Math.PI * 2);
      ctx.fill();
    }
  }
}

/** 印章：把圖案蓋在 p，稍微歪一點比較像手蓋的 */
export function drawStamp(ctx: Ctx, emoji: string, p: Pt, size: number, angle: number) {
  ctx.save();
  ctx.translate(p.x, p.y);
  ctx.rotate(angle);
  ctx.fillStyle = "#000";
  ctx.font = `${size}px serif`;
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillText(emoji, 0, 0);
  ctx.restore();
}

export type TemplateStyle = "light" | "dark" | "mask";

/**
 * 把模板畫在 width × height（畫布像素）的正中間。
 * style："light" / "dark" 是給人看的線（配淺色 / 深色背景），"mask" 是給填色桶用的實心線。
 */
export function drawTemplate(
  ctx: Ctx,
  template: TraceTemplate,
  width: number,
  height: number,
  dpr: number,
  style: TemplateStyle
) {
  const fit = Math.min(width, height) * 0.92;
  const scale = fit / 400;
  const coloring = template.kind === "color";
  ctx.save();
  ctx.lineCap = "round";
  ctx.lineJoin = "round";
  if (style === "mask") {
    ctx.strokeStyle = "#000";
    ctx.lineWidth = (3 * dpr) / scale;
  } else if (coloring) {
    ctx.strokeStyle = style === "dark" ? "#ECEFF1" : "#4A4A4A";
    ctx.lineWidth = (3 * dpr) / scale;
  } else {
    ctx.strokeStyle = style === "dark" ? "#78909C" : "#C8C8C8";
    ctx.lineWidth = (2.5 * dpr) / scale;
    ctx.setLineDash([(8 * dpr) / scale, (6 * dpr) / scale]);
  }
  template.draw(ctx, (width - fit) / 2, (height - fit) / 2, scale);
  ctx.restore();
}
