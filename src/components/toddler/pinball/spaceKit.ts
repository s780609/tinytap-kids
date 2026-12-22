/**
 * 太空彈珠台繪圖共用的型別、常數與小工具（小圖、星星這幾支夜市彈珠台也用）。
 */

import type { TableView } from "@/lib/pinball/camera";
import type { GoalKind } from "@/lib/pinball/missions";
import { TABLE_H, type Ball } from "@/lib/pinball/pinballPhysics";

/** 檯面怎麼放進畫面，加上現在的鏡頭 */
export interface View extends TableView {
  w: number;
  h: number;
  dpr: number;
  /** 鏡頭上緣的檯面 y（整台看得到時是 0） */
  cam: number;
  /** 小地圖的位置（畫面 px），放不下就沒有 */
  map: { x: number; y: number; w: number; h: number } | null;
}

export interface Popup {
  x: number;
  y: number;
  text: string;
  t: number;
}

/** 撞擊噴出的小火花（檯面座標） */
export interface Spark {
  x: number;
  y: number;
  vx: number;
  vy: number;
  t: number;
  color: string;
}

/** 撞擊往外擴的光圈 */
export interface Ripple {
  x: number;
  y: number;
  r: number;
  t: number;
  color: string;
}

const MAX_SPARKS = 70;
export const SPARK_LIFE = 0.45;
export const RIPPLE_LIFE = 0.35;
export const SHAKE_LIFE = 0.16;
export const FLASH_LIFE = 0.5;

export const TRAIL_LEN = 10;

/** 一顆彈珠的拖尾：固定長度的環狀緩衝區，每一格不配置新物件 */
interface Trail {
  xs: Float32Array;
  ys: Float32Array;
  n: number;
  head: number;
}

/** 每一格會變的畫面效果狀態（不影響物理） */
export interface SpaceFx {
  time: number;
  /** 元件 id → 被撞到的時間，用來閃一下 */
  flash: Map<string, number>;
  popups: Popup[];
  trails: WeakMap<Ball, Trail>;
  sparks: Spark[];
  ripples: Ripple[];
  /** 震動剩下的時間與力道（檯面座標的位移） */
  shake: number;
  shakePower: number;
  /** 重重撞到時畫面停一下下（秒） */
  freeze: number;
  /** 整張檯面亮一下（流星雨、任務完成） */
  flashAll: { t: number; color: string } | null;
  /** 拉桿畫面上的位置（平滑跟上物理的下拉距離） */
  visPull: number;
  /** 彈珠停在拉桿上等發射 */
  ready: boolean;
  /** 現在的任務目標：對應的元件會發黃光，箭頭指著它 */
  goal: GoalKind;
}

export function createFx(): SpaceFx {
  return {
    time: 0,
    flash: new Map(),
    popups: [],
    trails: new WeakMap(),
    sparks: [],
    ripples: [],
    shake: 0,
    shakePower: 0,
    freeze: 0,
    flashAll: null,
    visPull: 0,
    ready: false,
    goal: "targets",
  };
}

/** 在 (x, y) 撞了一下：火花、光圈、震動一起來。power 0～1 */
export function addImpact(fx: SpaceFx, x: number, y: number, r: number, color: string, power: number) {
  fx.ripples.push({ x, y, r, t: fx.time, color });
  const n = Math.round(4 + power * 8);
  for (let i = 0; i < n && fx.sparks.length < MAX_SPARKS; i++) {
    const a = (i / n) * Math.PI * 2 + Math.random();
    const v = 90 + Math.random() * 170 * (0.5 + power);
    fx.sparks.push({ x: x + Math.cos(a) * r, y: y + Math.sin(a) * r, vx: Math.cos(a) * v, vy: Math.sin(a) * v, t: fx.time, color });
  }
  fx.shake = SHAKE_LIFE;
  fx.shakePower = 1 + power * 3.5;
}

/** 檯面座標的一塊小圖：畫在 (x, y)，大小 w × h */
export interface Layer {
  canvas: HTMLCanvasElement;
  x: number;
  y: number;
  w: number;
  h: number;
}

export interface SpaceSprites {
  /** 後面的星空，鏡頭動的時候不動 */
  sky: HTMLCanvasElement;
  table: Layer;
  /** 小地圖用的整台縮圖 */
  mini: HTMLCanvasElement | null;
  rampNormal: Layer;
  rampTarget: Layer;
  planets: Map<string, Layer>;
  glows: Map<string, HTMLCanvasElement>;
  ball: Layer;
  moon: Layer;
  flipper: Layer;
  flipperShadow: Layer;
  disk: Layer;
  whiteHole: Layer;
}

export const PLANET_COLORS: Record<string, [string, string]> = {
  "planet-a": ["#FF80AB", "#C51162"],
  "planet-b": ["#80D8FF", "#0277BD"],
  "planet-c": ["#FFD180", "#E65100"],
};

export const HINT_YELLOW = "#FFEA00";

// ---------- 小工具 ----------

/** 四角星芒 */
export function sparkle(ctx: CanvasRenderingContext2D, x: number, y: number, r: number) {
  ctx.beginPath();
  ctx.moveTo(x, y - r);
  ctx.quadraticCurveTo(x, y, x + r, y);
  ctx.quadraticCurveTo(x, y, x, y + r);
  ctx.quadraticCurveTo(x, y, x - r, y);
  ctx.quadraticCurveTo(x, y, x, y - r);
  ctx.closePath();
}

export function starPath(ctx: CanvasRenderingContext2D, x: number, y: number, r: number) {
  ctx.beginPath();
  for (let i = 0; i < 10; i++) {
    const a = -Math.PI / 2 + (i * Math.PI) / 5;
    const rr = i % 2 === 0 ? r : r * 0.45;
    const px = x + Math.cos(a) * rr;
    const py = y + Math.sin(a) * rr;
    if (i === 0) ctx.moveTo(px, py);
    else ctx.lineTo(px, py);
  }
  ctx.closePath();
}

/** 檯面外框：左右直線加上方半圓（檯面座標） */
export function tableOutline(ctx: CanvasRenderingContext2D) {
  ctx.beginPath();
  ctx.moveTo(10, TABLE_H);
  ctx.lineTo(10, 200);
  ctx.arc(200, 200, 190, Math.PI, Math.PI * 2);
  ctx.lineTo(390, TABLE_H);
  ctx.closePath();
}

/** 黃色提示箭頭：尖端在 (x, y)，朝 angle 方向（0 = 往右） */
export function hintArrow(ctx: CanvasRenderingContext2D, x: number, y: number, angle: number) {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(angle);
  ctx.beginPath();
  ctx.moveTo(0, 0);
  ctx.lineTo(-17, -12);
  ctx.lineTo(-17, 12);
  ctx.closePath();
  ctx.strokeStyle = "rgba(60,30,0,0.85)";
  ctx.lineWidth = 3;
  ctx.lineJoin = "round";
  ctx.stroke();
  ctx.fillStyle = HINT_YELLOW;
  ctx.fill();
  ctx.restore();
}

/**
 * 先畫成小圖：(x, y, w, h) 是檯面座標的範圍，draw 用檯面座標作畫。
 * extra 讓之後放大畫（例如坡道上的彈珠）也不會糊。
 */
export function makeLayer(
  view: { dpr: number; scale: number },
  x: number,
  y: number,
  w: number,
  h: number,
  draw: (ctx: CanvasRenderingContext2D) => void,
  extra = 1
): Layer {
  const k = view.dpr * view.scale * extra;
  const canvas = document.createElement("canvas");
  canvas.width = Math.max(1, Math.ceil(w * k));
  canvas.height = Math.max(1, Math.ceil(h * k));
  const ctx = canvas.getContext("2d");
  if (ctx) {
    ctx.setTransform(k, 0, 0, k, -x * k, -y * k);
    draw(ctx);
  }
  return { canvas, x, y, w, h };
}

export function putLayer(ctx: CanvasRenderingContext2D, l: Layer, dx = 0, dy = 0, s = 1) {
  ctx.drawImage(l.canvas, dx + l.x * s, dy + l.y * s, l.w * s, l.h * s);
}

/** 圓形光暈（顏色 → 透明），可以任意縮放 */
export function makeGlow(color: string): HTMLCanvasElement {
  const c = document.createElement("canvas");
  c.width = 64;
  c.height = 64;
  const ctx = c.getContext("2d");
  if (ctx) {
    const g = ctx.createRadialGradient(32, 32, 0, 32, 32, 32);
    g.addColorStop(0, color);
    g.addColorStop(1, "rgba(0,0,0,0)");
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, 64, 64);
  }
  return c;
}

export function putGlow(
  ctx: CanvasRenderingContext2D,
  glow: HTMLCanvasElement | undefined,
  x: number,
  y: number,
  r: number,
  alpha: number
) {
  if (!glow || alpha <= 0) return;
  ctx.globalAlpha = Math.min(1, alpha);
  ctx.drawImage(glow, x - r, y - r, r * 2, r * 2);
  ctx.globalAlpha = 1;
}
