/**
 * 太空彈珠台的繪圖。
 * 不會變的東西（星空、檯面、牆、星球底座…）畫在一張靜態底圖；星球、彈珠、擋板、坡道等
 * 在尺寸改變時先畫成小圖（sprite），每一格只用 drawImage 貼上去，不在每一格用 shadowBlur 或建一堆漸層。
 */

import type { GoalKind } from "@/lib/pinball/missions";
import {
  BALL_R,
  FIELD_CX,
  LANE_X,
  PLUNGER_REST_Y,
  TABLE_H,
  activeMoons,
  flipperTip,
  type Ball,
  type Flipper,
  type Table,
} from "@/lib/pinball/pinballPhysics";

export interface View {
  w: number;
  h: number;
  dpr: number;
  scale: number;
  ox: number;
  oy: number;
}

export interface Popup {
  x: number;
  y: number;
  text: string;
  t: number;
}

const TRAIL_LEN = 10;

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
  shake: number;
  /** 拉桿畫面上的位置（平滑跟上物理的下拉距離） */
  visPull: number;
  /** 彈珠停在拉桿上等發射 */
  ready: boolean;
  pulling: boolean;
  /** 現在的任務目標：對應的元件會發黃光，箭頭指著它 */
  goal: GoalKind;
}

export function createFx(): SpaceFx {
  return {
    time: 0,
    flash: new Map(),
    popups: [],
    trails: new WeakMap(),
    shake: 0,
    visPull: 0,
    ready: false,
    pulling: false,
    goal: "targets",
  };
}

/** 檯面座標的一塊小圖：畫在 (x, y)，大小 w × h */
interface Layer {
  canvas: HTMLCanvasElement;
  x: number;
  y: number;
  w: number;
  h: number;
}

export interface SpaceSprites {
  bg: HTMLCanvasElement;
  rampNormal: Layer;
  rampTarget: Layer;
  planets: Map<string, Layer>;
  glows: Map<string, HTMLCanvasElement>;
  ball: Layer;
  moon: Layer;
  flipper: Layer;
  flipperShadow: Layer;
  knob: Layer;
  disk: Layer;
  whiteHole: Layer;
  hand: Layer;
}

const PLANET_COLORS: Record<string, [string, string]> = {
  "planet-a": ["#FF80AB", "#C51162"],
  "planet-b": ["#80D8FF", "#0277BD"],
  "planet-c": ["#FFD180", "#E65100"],
};

/** 坡道支撐柱的位置（檯面座標），立在欄杆外側 */
const RAMP_POSTS: [number, number][] = [
  [104, 380],
  [104, 300],
  [95, 208],
  [43, 208],
  [34, 290],
  [34, 370],
  [34, 440],
];

/** 坡道圖層涵蓋的範圍（含影子） */
const RAMP_BOX = { x: 8, y: 182, w: 160, h: 322 };

const KNOB_R = 20;
const PLUNGER_X = (LANE_X + 390) / 2;
const HINT_YELLOW = "#FFEA00";

/** 檯面上會一閃一閃的小星星（固定位置，伺服器與瀏覽器一致） */
const TWINKLES = Array.from({ length: 26 }, (_, i) => {
  const a = i * 2.39996;
  const r = Math.sqrt((i + 0.5) / 26);
  return {
    x: 185 + Math.cos(a) * r * 160,
    y: 330 + Math.sin(a) * r * 260,
    size: 1.5 + (i % 3),
    phase: i * 1.7,
  };
}).filter((t) => t.x > 22 && t.x < 350 && t.y > 60 && t.y < 600);

// ---------- 小工具 ----------

/** 四角星芒 */
function sparkle(ctx: CanvasRenderingContext2D, x: number, y: number, r: number) {
  ctx.beginPath();
  ctx.moveTo(x, y - r);
  ctx.quadraticCurveTo(x, y, x + r, y);
  ctx.quadraticCurveTo(x, y, x, y + r);
  ctx.quadraticCurveTo(x, y, x - r, y);
  ctx.quadraticCurveTo(x, y, x, y - r);
  ctx.closePath();
}

function starPath(ctx: CanvasRenderingContext2D, x: number, y: number, r: number) {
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
function tableOutline(ctx: CanvasRenderingContext2D) {
  ctx.beginPath();
  ctx.moveTo(10, TABLE_H);
  ctx.lineTo(10, 200);
  ctx.arc(200, 200, 190, Math.PI, Math.PI * 2);
  ctx.lineTo(390, TABLE_H);
  ctx.closePath();
}

/** 黃色提示箭頭：尖端在 (x, y)，朝 angle 方向（0 = 往右） */
function hintArrow(ctx: CanvasRenderingContext2D, x: number, y: number, angle: number) {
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
function makeLayer(
  view: View,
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

function putLayer(ctx: CanvasRenderingContext2D, l: Layer, dx = 0, dy = 0, s = 1) {
  ctx.drawImage(l.canvas, dx + l.x * s, dy + l.y * s, l.w * s, l.h * s);
}

/** 圓形光暈（顏色 → 透明），可以任意縮放 */
function makeGlow(color: string): HTMLCanvasElement {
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

function putGlow(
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

// ---------- 靜態底圖 ----------

function buildBackground(view: View, table: Table): HTMLCanvasElement {
  const off = document.createElement("canvas");
  off.width = Math.round(view.w * view.dpr);
  off.height = Math.round(view.h * view.dpr);
  const ctx = off.getContext("2d");
  if (!ctx) return off;
  ctx.setTransform(view.dpr, 0, 0, view.dpr, 0, 0);

  // 太空背景：深藍到紫，四周有星雲
  const bg = ctx.createLinearGradient(0, 0, 0, view.h);
  bg.addColorStop(0, "#030516");
  bg.addColorStop(0.55, "#0D0A2E");
  bg.addColorStop(1, "#1E0B3F");
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, view.w, view.h);
  const glow = (x: number, y: number, r: number, color: string) => {
    const g = ctx.createRadialGradient(x, y, 0, x, y, r);
    g.addColorStop(0, color);
    g.addColorStop(1, "rgba(0,0,0,0)");
    ctx.fillStyle = g;
    ctx.fillRect(x - r, y - r, r * 2, r * 2);
  };
  const big = Math.max(view.w, view.h);
  glow(view.w * 0.05, view.h * 0.2, big * 0.45, "rgba(124,77,255,0.22)");
  glow(view.w * 0.95, view.h * 0.75, big * 0.5, "rgba(255,64,129,0.16)");
  glow(view.w * 0.8, view.h * 0.05, big * 0.3, "rgba(0,229,255,0.12)");
  let seed = 7;
  const rand = () => {
    seed = (seed * 1664525 + 1013904223) % 4294967296;
    return seed / 4294967296;
  };
  const starColors = ["255,255,255", "200,230,255", "255,228,200", "230,210,255"];
  for (let i = 0; i < 220; i++) {
    ctx.fillStyle = `rgba(${starColors[i % 4]},${0.2 + rand() * 0.7})`;
    ctx.beginPath();
    ctx.arc(rand() * view.w, rand() * view.h, rand() * 1.3 + 0.3, 0, Math.PI * 2);
    ctx.fill();
  }
  // 幾顆特別亮、有十字星芒的星星
  for (let i = 0; i < 9; i++) {
    const x = rand() * view.w;
    const y = rand() * view.h;
    const r = 4 + rand() * 5;
    ctx.fillStyle = "rgba(255,255,255,0.85)";
    ctx.shadowColor = "#B3E5FC";
    ctx.shadowBlur = 8;
    sparkle(ctx, x, y, r);
    ctx.fill();
  }
  ctx.shadowBlur = 0;

  // 以下用檯面座標
  ctx.setTransform(
    view.dpr * view.scale,
    0,
    0,
    view.dpr * view.scale,
    view.dpr * view.ox,
    view.dpr * view.oy
  );

  // 金屬外框：先畫一圈粗框，再把檯面蓋上去，只露出外側一半
  tableOutline(ctx);
  ctx.lineJoin = "round";
  ctx.shadowColor = "rgba(0,0,0,0.8)";
  ctx.shadowBlur = 18;
  const rim = ctx.createLinearGradient(0, 0, 400, TABLE_H);
  rim.addColorStop(0, "#9FA8DA");
  rim.addColorStop(0.3, "#3949AB");
  rim.addColorStop(0.55, "#C5CAE9");
  rim.addColorStop(0.8, "#283593");
  rim.addColorStop(1, "#7986CB");
  ctx.strokeStyle = rim;
  ctx.lineWidth = 22;
  ctx.stroke();
  ctx.shadowBlur = 0;
  ctx.strokeStyle = "rgba(255,255,255,0.35)";
  ctx.lineWidth = 1.5;
  ctx.save();
  ctx.translate(0, -1);
  tableOutline(ctx);
  ctx.restore();
  ctx.stroke();

  // 檯面底色
  tableOutline(ctx);
  const field = ctx.createLinearGradient(0, 0, 0, TABLE_H);
  field.addColorStop(0, "#1B1F5E");
  field.addColorStop(0.6, "#120E3F");
  field.addColorStop(1, "#0A0826");
  ctx.fillStyle = field;
  ctx.fill();

  // 星雲
  ctx.save();
  ctx.clip();
  const nebula = (x: number, y: number, r: number, color: string) => {
    const g = ctx.createRadialGradient(x, y, 0, x, y, r);
    g.addColorStop(0, color);
    g.addColorStop(1, "rgba(0,0,0,0)");
    ctx.fillStyle = g;
    ctx.fillRect(x - r, y - r, r * 2, r * 2);
  };
  nebula(90, 170, 170, "rgba(213,0,249,0.28)");
  nebula(290, 330, 190, "rgba(0,229,255,0.2)");
  nebula(150, 540, 170, "rgba(255,64,129,0.18)");
  // 檯面上的細碎星點
  for (let i = 0; i < 90; i++) {
    ctx.fillStyle = `rgba(255,255,255,${0.15 + rand() * 0.45})`;
    ctx.beginPath();
    ctx.arc(10 + rand() * 350, 20 + rand() * 640, rand() * 1.1 + 0.3, 0, Math.PI * 2);
    ctx.fill();
  }
  // 下方的霓虹地平線格線
  {
    const horizon = 560;
    const vp = 185;
    const grid = ctx.createLinearGradient(0, horizon, 0, TABLE_H);
    grid.addColorStop(0, "rgba(255,64,129,0)");
    grid.addColorStop(1, "rgba(255,64,129,0.32)");
    ctx.strokeStyle = grid;
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    for (let k = -8; k <= 8; k++) {
      ctx.moveTo(vp + k * 6, horizon);
      ctx.lineTo(vp + k * 70, TABLE_H);
    }
    for (let t = 0.08; t < 1; t *= 1.55) {
      const y = horizon + (TABLE_H - horizon) * t;
      ctx.moveTo(0, y);
      ctx.lineTo(400, y);
    }
    ctx.stroke();
  }
  // 遠方的大環狀星球（淡淡的插畫）
  {
    const cx = 250;
    const cy = 520;
    const r = 58;
    ctx.globalAlpha = 0.2;
    const body = ctx.createRadialGradient(cx - r * 0.4, cy - r * 0.4, r * 0.1, cx, cy, r);
    body.addColorStop(0, "#FFE0B2");
    body.addColorStop(0.5, "#FF8A65");
    body.addColorStop(1, "#4A148C");
    ctx.fillStyle = body;
    ctx.beginPath();
    ctx.arc(cx, cy, r, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = "#FFCCBC";
    ctx.lineWidth = 5;
    ctx.beginPath();
    ctx.ellipse(cx, cy, r * 1.7, r * 0.42, -0.3, 0, Math.PI * 2);
    ctx.stroke();
    ctx.globalAlpha = 1;
  }
  // 右上方的月亮
  {
    const cx = 326;
    const cy = 150;
    const r = 20;
    ctx.globalAlpha = 0.45;
    const moon = ctx.createRadialGradient(cx - 7, cy - 7, 2, cx, cy, r);
    moon.addColorStop(0, "#FFFFFF");
    moon.addColorStop(1, "#9FA8DA");
    ctx.fillStyle = moon;
    ctx.beginPath();
    ctx.arc(cx, cy, r, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = "rgba(63,81,181,0.45)";
    for (const [dx, dy, cr] of [
      [-6, -4, 5],
      [7, 5, 4],
      [-2, 10, 3],
      [9, -8, 2.5],
    ]) {
      ctx.beginPath();
      ctx.arc(cx + dx, cy + dy, cr, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;
  }
  // 星座連線
  {
    const pts: [number, number][] = [
      [228, 410],
      [258, 392],
      [290, 404],
      [306, 436],
      [276, 452],
    ];
    ctx.strokeStyle = "rgba(179,229,252,0.25)";
    ctx.lineWidth = 1;
    ctx.setLineDash([3, 4]);
    ctx.beginPath();
    pts.forEach(([x, y], i) => (i === 0 ? ctx.moveTo(x, y) : ctx.lineTo(x, y)));
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.fillStyle = "rgba(255,255,255,0.7)";
    for (const [x, y] of pts) {
      sparkle(ctx, x, y, 3.5);
      ctx.fill();
    }
  }
  // 軌道環裝飾
  ctx.strokeStyle = "rgba(255,255,255,0.08)";
  ctx.lineWidth = 2;
  for (const r of [70, 120, 170]) {
    ctx.beginPath();
    ctx.ellipse(185, 300, r * 1.3, r * 0.55, -0.35, 0, Math.PI * 2);
    ctx.stroke();
  }
  // 發射軌道
  ctx.fillStyle = "rgba(0,0,0,0.35)";
  ctx.fillRect(LANE_X, 170, 390 - LANE_X, TABLE_H - 170);
  ctx.fillStyle = "rgba(0,229,255,0.35)";
  for (let y = 250; y < TABLE_H - 60; y += 60) {
    ctx.beginPath();
    ctx.moveTo(375, y);
    ctx.lineTo(368, y + 12);
    ctx.lineTo(382, y + 12);
    ctx.closePath();
    ctx.fill();
  }
  ctx.restore();

  // 霓虹牆：上面青色、往下漸漸變成粉紫
  ctx.lineCap = "round";
  ctx.lineJoin = "round";
  const neon = ctx.createLinearGradient(0, 0, 0, TABLE_H);
  neon.addColorStop(0, "rgba(0,229,255,0.6)");
  neon.addColorStop(0.6, "rgba(124,77,255,0.6)");
  neon.addColorStop(1, "rgba(255,64,129,0.6)");
  const strokeWalls = (width: number, color: string | CanvasGradient, blur: number) => {
    ctx.shadowColor = "#00E5FF";
    ctx.shadowBlur = blur;
    ctx.strokeStyle = color;
    ctx.lineWidth = width;
    ctx.beginPath();
    for (const w of table.walls) {
      ctx.moveTo(w.ax, w.ay);
      ctx.lineTo(w.bx, w.by);
    }
    ctx.stroke();
  };
  strokeWalls(7, neon, 16);
  strokeWalls(2.5, "#F3F8FF", 0);
  ctx.shadowBlur = 0;

  // 出球道上方的單向導板
  ctx.strokeStyle = "rgba(0,229,255,0.7)";
  ctx.lineWidth = 3;
  ctx.beginPath();
  for (const d of table.deflectors) {
    ctx.moveTo(d.ax, d.ay);
    ctx.lineTo(d.bx, d.by);
  }
  ctx.stroke();

  // 星星通道的圓形燈座
  for (const r of table.rollovers) {
    ctx.fillStyle = "rgba(5,7,26,0.55)";
    ctx.strokeStyle = "rgba(255,234,0,0.25)";
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.arc(r.x, r.y, r.r + 7, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
  }

  // 黑洞的洞口
  {
    const wh = table.wormhole;
    const hole = ctx.createRadialGradient(wh.x, wh.y, 2, wh.x, wh.y, wh.r + 6);
    hole.addColorStop(0, "#000000");
    hole.addColorStop(0.65, "#1A0033");
    hole.addColorStop(1, "rgba(213,0,249,0)");
    ctx.fillStyle = hole;
    ctx.beginPath();
    ctx.arc(wh.x, wh.y, wh.r + 6, 0, Math.PI * 2);
    ctx.fill();
  }

  // 星球彈射器的金屬底座（裙邊）
  for (const bump of table.bumpers) {
    const skirt = ctx.createRadialGradient(bump.x, bump.y, bump.r * 0.8, bump.x, bump.y, bump.r + 8);
    skirt.addColorStop(0, "#0B0F2E");
    skirt.addColorStop(0.75, "#3A3F7A");
    skirt.addColorStop(1, "#141842");
    ctx.fillStyle = skirt;
    ctx.beginPath();
    ctx.arc(bump.x, bump.y, bump.r + 8, 0, Math.PI * 2);
    ctx.fill();
  }

  return off;
}

// ---------- 小圖 ----------

function drawPlanetBody(ctx: CanvasRenderingContext2D, id: string, x: number, y: number, r: number) {
  const [c1, c2] = PLANET_COLORS[id] ?? ["#FFFFFF", "#888888"];
  const g = ctx.createRadialGradient(x - r * 0.35, y - r * 0.4, r * 0.1, x, y, r);
  g.addColorStop(0, "#FFF8FB");
  g.addColorStop(0.3, c1);
  g.addColorStop(1, c2);
  ctx.shadowColor = c1;
  ctx.shadowBlur = 12;
  ctx.fillStyle = g;
  ctx.beginPath();
  ctx.arc(x, y, r, 0, Math.PI * 2);
  ctx.fill();
  ctx.shadowBlur = 0;
  // 星球表面：各自不同的花紋
  ctx.save();
  ctx.beginPath();
  ctx.arc(x, y, r, 0, Math.PI * 2);
  ctx.clip();
  if (id === "planet-a") {
    // 隕石坑
    ctx.fillStyle = "rgba(136,14,79,0.35)";
    for (const [dx, dy, cr] of [
      [-0.35, 0.2, 0.22],
      [0.3, -0.15, 0.16],
      [0.15, 0.45, 0.12],
      [-0.05, -0.5, 0.1],
    ]) {
      ctx.beginPath();
      ctx.arc(x + dx * r, y + dy * r, cr * r, 0, Math.PI * 2);
      ctx.fill();
    }
  } else {
    // 一條條的雲帶
    ctx.strokeStyle = id === "planet-b" ? "rgba(1,87,155,0.35)" : "rgba(191,54,12,0.35)";
    ctx.lineWidth = r * 0.16;
    for (const k of [-0.45, -0.05, 0.35]) {
      ctx.beginPath();
      ctx.ellipse(x, y + k * r, r * 1.1, r * 0.12, 0, 0, Math.PI * 2);
      ctx.stroke();
    }
    if (id === "planet-c") {
      ctx.fillStyle = "rgba(183,28,28,0.45)";
      ctx.beginPath();
      ctx.ellipse(x + r * 0.3, y + r * 0.18, r * 0.22, r * 0.13, 0, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  // 背光面的陰影
  const shade = ctx.createRadialGradient(x - r * 0.5, y - r * 0.5, r * 0.4, x, y, r * 1.2);
  shade.addColorStop(0, "rgba(0,0,0,0)");
  shade.addColorStop(1, "rgba(0,0,0,0.45)");
  ctx.fillStyle = shade;
  ctx.fillRect(x - r, y - r, r * 2, r * 2);
  ctx.restore();
  // 亮點
  ctx.fillStyle = "rgba(255,255,255,0.6)";
  ctx.beginPath();
  ctx.ellipse(x - r * 0.38, y - r * 0.42, r * 0.22, r * 0.13, -0.6, 0, Math.PI * 2);
  ctx.fill();
  // 藍色星球有一圈環
  if (id === "planet-b") {
    ctx.strokeStyle = "rgba(225,245,254,0.75)";
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.ellipse(x, y, r * 1.45, r * 0.38, -0.35, 0.15, Math.PI - 0.15);
    ctx.stroke();
  }
}

function drawBallSprite(ctx: CanvasRenderingContext2D) {
  const r = BALL_R;
  const g = ctx.createRadialGradient(-r * 0.35, -r * 0.4, r * 0.1, 0, 0, r);
  g.addColorStop(0, "#FFFFFF");
  g.addColorStop(0.3, "#E3F2FD");
  g.addColorStop(0.7, "#90A4AE");
  g.addColorStop(1, "#37474F");
  ctx.shadowColor = "#80D8FF";
  ctx.shadowBlur = 10;
  ctx.fillStyle = g;
  ctx.beginPath();
  ctx.arc(0, 0, r, 0, Math.PI * 2);
  ctx.fill();
  ctx.shadowBlur = 0;
  // 下緣反射檯面的霓虹光
  ctx.strokeStyle = "rgba(128,216,255,0.7)";
  ctx.lineWidth = r * 0.22;
  ctx.beginPath();
  ctx.arc(0, 0, r * 0.72, Math.PI * 0.15, Math.PI * 0.85);
  ctx.stroke();
  // 小亮點
  ctx.fillStyle = "#FFFFFF";
  ctx.beginPath();
  ctx.arc(-r * 0.35, -r * 0.38, r * 0.2, 0, Math.PI * 2);
  ctx.fill();
}

/** 擋板形狀：轉軸在原點、朝 +x 方向，粗頭細尾 */
function flipperShape(ctx: CanvasRenderingContext2D, f: Flipper) {
  const r1 = f.radius * 1.15;
  const r2 = f.radius * 0.7;
  ctx.beginPath();
  ctx.arc(0, 0, r1, Math.PI / 2, -Math.PI / 2);
  ctx.arc(f.length, 0, r2, -Math.PI / 2, Math.PI / 2);
  ctx.closePath();
}

function drawFlipperSprite(ctx: CanvasRenderingContext2D, f: Flipper) {
  const r1 = f.radius * 1.15;
  flipperShape(ctx, f);
  const body = ctx.createLinearGradient(0, r1, 0, -r1);
  body.addColorStop(0, "#AD1457");
  body.addColorStop(0.55, "#FF4081");
  body.addColorStop(1, "#FF80AB");
  ctx.shadowColor = "#FF4081";
  ctx.shadowBlur = 10;
  ctx.fillStyle = body;
  ctx.fill();
  ctx.shadowBlur = 0;
  // 白色橡膠邊
  ctx.strokeStyle = "#FFE4EE";
  ctx.lineWidth = 2;
  ctx.stroke();
  // 中間一道亮光
  ctx.strokeStyle = "rgba(255,255,255,0.55)";
  ctx.lineCap = "round";
  ctx.beginPath();
  ctx.moveTo(6, -3);
  ctx.lineTo(f.length - 3, -2);
  ctx.stroke();
  // 金屬轉軸
  const cap = ctx.createRadialGradient(-1.5, -1.5, 0.5, 0, 0, 5.5);
  cap.addColorStop(0, "#FFFFFF");
  cap.addColorStop(0.6, "#B0BEC5");
  cap.addColorStop(1, "#455A64");
  ctx.fillStyle = cap;
  ctx.beginPath();
  ctx.arc(0, 0, 5.5, 0, Math.PI * 2);
  ctx.fill();
}

function drawRamp(ctx: CanvasRenderingContext2D, table: Table, target: boolean) {
  const ramp = table.ramp;
  const tracePath = () => {
    ctx.beginPath();
    ramp.path.forEach((pt, i) => (i === 0 ? ctx.moveTo(pt.x, pt.y) : ctx.lineTo(pt.x, pt.y)));
  };
  const traceRails = () => {
    ctx.beginPath();
    for (const r of ramp.rails) {
      ctx.moveTo(r.ax, r.ay);
      ctx.lineTo(r.bx, r.by);
    }
  };
  // 入口和出口貼著檯面、越往上越高：用上下漸層讓兩端淡、高處實
  const lift = (color: string, low: number, high: number) => {
    const g = ctx.createLinearGradient(0, 455, 0, 385);
    g.addColorStop(0, `rgba(${color},${low})`);
    g.addColorStop(1, `rgba(${color},${high})`);
    return g;
  };
  ctx.lineCap = "butt";
  ctx.lineJoin = "round";

  // 落在檯面上的影子（往右下偏移，越高的地方越明顯）
  ctx.save();
  ctx.translate(9, 12);
  ctx.strokeStyle = lift("0,0,0", 0, 0.5);
  ctx.shadowColor = "rgba(0,0,0,0.6)";
  ctx.shadowBlur = 10;
  ctx.lineWidth = 28;
  tracePath();
  ctx.stroke();
  // 支撐柱的影子
  ctx.shadowBlur = 0;
  ctx.strokeStyle = "rgba(0,0,0,0.5)";
  ctx.lineWidth = 5;
  ctx.lineCap = "round";
  ctx.beginPath();
  for (const [px, py] of RAMP_POSTS) {
    ctx.moveTo(px - 9, py - 12);
    ctx.lineTo(px, py);
  }
  ctx.stroke();
  ctx.restore();
  ctx.lineCap = "butt";

  // 坡道面：不透明的深色板子，蓋住下面的東西才像在上層
  ctx.strokeStyle = lift("24,38,84", 0.35, 0.94);
  ctx.lineWidth = 27;
  tracePath();
  ctx.stroke();
  ctx.strokeStyle = lift("130,200,255", 0.05, 0.16);
  ctx.lineWidth = 14;
  tracePath();
  ctx.stroke();

  // 橫向的軌枕
  ctx.strokeStyle = "rgba(255,255,255,0.22)";
  ctx.lineWidth = 2;
  ctx.beginPath();
  let next = 12;
  let walked = 0;
  for (let i = 0; i < ramp.path.length - 1; i++) {
    const p = ramp.path[i];
    const q = ramp.path[i + 1];
    const len = Math.hypot(q.x - p.x, q.y - p.y);
    const ux = (q.x - p.x) / len;
    const uy = (q.y - p.y) / len;
    while (next <= walked + len) {
      const d = next - walked;
      const x = p.x + ux * d;
      const y = p.y + uy * d;
      ctx.moveTo(x - uy * 11, y + ux * 11);
      ctx.lineTo(x + uy * 11, y - ux * 11);
      next += 20;
    }
    walked += len;
  }
  ctx.stroke();

  // 入口斜坡：下緣貼著檯面（亮），往上爬到坡道面（暗），橫紋越往上越密
  {
    const { left, bottom, top, rightAt } = rampSlope(table);
    ctx.beginPath();
    ctx.moveTo(left, bottom);
    ctx.lineTo(rightAt(bottom), bottom);
    ctx.lineTo(rightAt(top), top);
    ctx.lineTo(left, top);
    ctx.closePath();
    const slope = ctx.createLinearGradient(0, bottom, 0, top);
    slope.addColorStop(0, target ? "rgba(255,234,0,0.75)" : "rgba(105,240,174,0.75)");
    slope.addColorStop(0.45, "rgba(52,110,130,0.95)");
    slope.addColorStop(1, "rgba(24,38,84,0.94)");
    ctx.fillStyle = slope;
    ctx.fill();
    ctx.strokeStyle = "rgba(255,255,255,0.3)";
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    for (let y = bottom - 9, gap = 9; y > top + 2; gap *= 0.8, y -= gap) {
      ctx.moveTo(left + 2, y);
      ctx.lineTo(rightAt(y) - 2, y);
    }
    ctx.stroke();
    // 斜坡下緣
    ctx.strokeStyle = "#FFFFFF";
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(left, bottom);
    ctx.lineTo(rightAt(bottom), bottom);
    ctx.stroke();
  }

  // 欄杆：先畫深色的側壁，再疊上發光的扶手
  ctx.lineCap = "round";
  ctx.strokeStyle = "#0B1030";
  ctx.lineWidth = 6;
  traceRails();
  ctx.stroke();
  ctx.strokeStyle = target ? HINT_YELLOW : "#69F0AE";
  ctx.shadowColor = ctx.strokeStyle;
  ctx.shadowBlur = target ? 14 : 8;
  ctx.lineWidth = target ? 3 : 2.5;
  traceRails();
  ctx.stroke();
  ctx.shadowBlur = 0;

  // 支撐柱：欄杆外側的金屬柱頭
  for (const [px, py] of RAMP_POSTS) {
    const g = ctx.createRadialGradient(px - 1.5, py - 1.5, 0.5, px, py, 4.5);
    g.addColorStop(0, "#FFFFFF");
    g.addColorStop(0.5, "#B0BEC5");
    g.addColorStop(1, "#37474F");
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(px, py, 4.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = "#0B1030";
    ctx.lineWidth = 1;
    ctx.stroke();
  }
}

/** 坡道入口斜坡的形狀 */
function rampSlope(table: Table) {
  const e = table.ramp.entry;
  const left = e.x0 - 3;
  const bottom = e.y + 8;
  const top = e.y - 36;
  const rightAt = (y: number) => left + 26 + (15 * (y - top)) / (bottom - top);
  return { left, bottom, top, rightAt };
}

/** 尺寸改變時重畫所有底圖與小圖 */
export function buildSprites(view: View, table: Table): SpaceSprites {
  const planets = new Map<string, Layer>();
  for (const b of table.bumpers) {
    const pad = 14;
    planets.set(
      b.id,
      makeLayer(
        view,
        b.x - b.r - pad,
        b.y - b.r - pad,
        (b.r + pad) * 2,
        (b.r + pad) * 2,
        (ctx) => drawPlanetBody(ctx, b.id, b.x, b.y, b.r),
        1.2
      )
    );
  }
  const glows = new Map<string, HTMLCanvasElement>();
  for (const [id, [c1]] of Object.entries(PLANET_COLORS)) glows.set(id, makeGlow(c1));
  glows.set("yellow", makeGlow("rgba(255,234,0,0.6)"));
  glows.set("green", makeGlow("rgba(105,240,174,0.7)"));
  glows.set("pink", makeGlow("rgba(255,82,82,0.7)"));
  glows.set("white", makeGlow("rgba(255,255,255,0.9)"));
  glows.set("cyan", makeGlow("rgba(128,216,255,0.6)"));

  const f = table.flippers.left;
  const fPad = 12;
  const fr = f.radius * 1.15;
  const ballPad = 12;
  const knobPad = 14;
  const wh = table.wormhole;
  const diskR = wh.r + 16;
  return {
    bg: buildBackground(view, table),
    rampNormal: makeLayer(view, RAMP_BOX.x, RAMP_BOX.y, RAMP_BOX.w, RAMP_BOX.h, (ctx) =>
      drawRamp(ctx, table, false)
    ),
    rampTarget: makeLayer(view, RAMP_BOX.x, RAMP_BOX.y, RAMP_BOX.w, RAMP_BOX.h, (ctx) =>
      drawRamp(ctx, table, true)
    ),
    planets,
    glows,
    ball: makeLayer(
      view,
      -BALL_R - ballPad,
      -BALL_R - ballPad,
      (BALL_R + ballPad) * 2,
      (BALL_R + ballPad) * 2,
      drawBallSprite,
      1.35
    ),
    moon: makeLayer(view, -24, -24, 48, 48, (ctx) => {
      const m = table.moons[0];
      const r = m ? m.r : 11;
      const g = ctx.createRadialGradient(-r * 0.35, -r * 0.4, 1, 0, 0, r);
      g.addColorStop(0, "#FFFFFF");
      g.addColorStop(0.45, "#B39DDB");
      g.addColorStop(1, "#4527A0");
      ctx.shadowColor = "#B388FF";
      ctx.shadowBlur = 10;
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(0, 0, r, 0, Math.PI * 2);
      ctx.fill();
      ctx.shadowBlur = 0;
      ctx.fillStyle = "rgba(49,27,146,0.45)";
      for (const [dx, dy, cr] of [
        [-0.3, 0.25, 0.25],
        [0.35, -0.1, 0.18],
        [0.05, 0.55, 0.13],
      ]) {
        ctx.beginPath();
        ctx.arc(dx * r, dy * r, cr * r, 0, Math.PI * 2);
        ctx.fill();
      }
      // 外圈的小光環
      ctx.strokeStyle = "rgba(179,136,255,0.8)";
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.arc(0, 0, r + 4, 0, Math.PI * 2);
      ctx.stroke();
    }),
    flipper: makeLayer(
      view,
      -fr - fPad,
      -fr - fPad,
      f.length + fr * 2 + fPad * 2,
      (fr + fPad) * 2,
      (ctx) => drawFlipperSprite(ctx, f),
      1.1
    ),
    flipperShadow: makeLayer(
      view,
      -fr - 2,
      -fr - 2,
      f.length + fr * 2 + 4,
      (fr + 2) * 2,
      (ctx) => {
        flipperShape(ctx, f);
        ctx.fillStyle = "rgba(0,0,0,0.45)";
        ctx.fill();
      }
    ),
    knob: makeLayer(
      view,
      -KNOB_R - knobPad,
      -KNOB_R - knobPad,
      (KNOB_R + knobPad) * 2,
      (KNOB_R + knobPad) * 2,
      (ctx) => {
        const kg = ctx.createRadialGradient(-5, -5, 2, 0, 0, KNOB_R);
        kg.addColorStop(0, "#FFCDD2");
        kg.addColorStop(0.5, "#FF5252");
        kg.addColorStop(1, "#B71C1C");
        ctx.shadowColor = "#FF5252";
        ctx.shadowBlur = 12;
        ctx.fillStyle = kg;
        ctx.beginPath();
        ctx.arc(0, 0, KNOB_R, 0, Math.PI * 2);
        ctx.fill();
      }
    ),
    disk: makeLayer(view, -diskR, -diskR, diskR * 2, diskR * 2, (ctx) => {
      const disk = ctx.createRadialGradient(0, 0, wh.r * 0.6, 0, 0, diskR);
      disk.addColorStop(0, "rgba(255,171,64,0)");
      disk.addColorStop(0.45, "rgba(255,171,64,0.5)");
      disk.addColorStop(0.75, "rgba(213,0,249,0.35)");
      disk.addColorStop(1, "rgba(213,0,249,0)");
      ctx.fillStyle = disk;
      ctx.beginPath();
      ctx.ellipse(0, 0, diskR, diskR * 0.55, 0, 0, Math.PI * 2);
      ctx.fill();
    }),
    whiteHole: makeLayer(view, -24, -24, 48, 48, (ctx) => {
      const out = ctx.createRadialGradient(0, 0, 1, 0, 0, 24);
      out.addColorStop(0, "rgba(255,255,255,0.9)");
      out.addColorStop(0.5, "rgba(128,216,255,0.4)");
      out.addColorStop(1, "rgba(128,216,255,0)");
      ctx.fillStyle = out;
      ctx.beginPath();
      ctx.arc(0, 0, 24, 0, Math.PI * 2);
      ctx.fill();
    }),
    hand: makeLayer(view, -22, -22, 44, 44, (ctx) => {
      ctx.font = "34px serif";
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillStyle = "#000";
      ctx.fillText("👉", 0, 0);
    }),
  };
}

// ---------- 每一格 ----------

/** 記錄每顆彈珠的拖尾；彈珠進蟲洞時清掉，出來才不會拖一條線 */
export function recordTrails(fx: SpaceFx, table: Table) {
  const push = (b: Ball | null) => {
    if (!b) return;
    let t = fx.trails.get(b);
    if (!t) {
      t = { xs: new Float32Array(TRAIL_LEN), ys: new Float32Array(TRAIL_LEN), n: 0, head: 0 };
      fx.trails.set(b, t);
    }
    if (b.warpUntil !== undefined) {
      t.n = 0;
      return;
    }
    t.xs[t.head] = b.x;
    t.ys[t.head] = b.y;
    t.head = (t.head + 1) % TRAIL_LEN;
    t.n = Math.min(TRAIL_LEN, t.n + 1);
  };
  push(table.ball);
  for (const e of table.extras) push(e);
}

/** 撞到後的閃光強度（1 → 0） */
function flashOf(fx: SpaceFx, id: string, dur: number): number {
  const at = fx.flash.get(id);
  return at === undefined ? 0 : Math.max(0, 1 - (fx.time - at) / dur);
}

function drawTrail(ctx: CanvasRenderingContext2D, fx: SpaceFx, b: Ball) {
  const t = fx.trails.get(b);
  if (!t || t.n === 0) return;
  for (let i = 0; i < t.n; i++) {
    const idx = (t.head - t.n + i + TRAIL_LEN) % TRAIL_LEN;
    const a = (i + 1) / t.n;
    ctx.fillStyle = `rgba(128,216,255,${a * 0.28})`;
    ctx.beginPath();
    ctx.arc(t.xs[idx], t.ys[idx], BALL_R * (0.4 + a * 0.5), 0, Math.PI * 2);
    ctx.fill();
  }
}

function drawBall(ctx: CanvasRenderingContext2D, s: SpaceSprites, b: Ball, scale: number) {
  if (b.warpUntil !== undefined) return;
  if (b.onRamp) {
    // 彈珠落在坡道面上的影子
    ctx.fillStyle = "rgba(0,0,0,0.45)";
    ctx.beginPath();
    ctx.ellipse(b.x + 3, b.y + 6, BALL_R * scale, BALL_R * scale * 0.7, 0, 0, Math.PI * 2);
    ctx.fill();
  }
  putLayer(ctx, s.ball, b.x, b.y, scale);
}

function drawFlipper(ctx: CanvasRenderingContext2D, s: SpaceSprites, f: Flipper) {
  const tip = flipperTip(f);
  const a = Math.atan2(tip.y - f.py, tip.x - f.px);
  // 右擋板上下翻過來，亮面才會一樣朝上
  const flip = f.side === "right" ? -1 : 1;
  ctx.save();
  ctx.translate(f.px + 2, f.py + 4);
  ctx.rotate(a);
  ctx.scale(1, flip);
  putLayer(ctx, s.flipperShadow);
  ctx.restore();
  ctx.save();
  ctx.translate(f.px, f.py);
  ctx.rotate(a);
  ctx.scale(1, flip);
  putLayer(ctx, s.flipper);
  ctx.restore();
}

export function drawFrame(
  ctx: CanvasRenderingContext2D,
  view: View,
  table: Table,
  fx: SpaceFx,
  s: SpaceSprites
) {
  const time = fx.time;
  const goal = fx.goal;
  const pulse = (Math.sin(time * 8) + 1) / 2;
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.drawImage(s.bg, 0, 0);

  const shake = fx.shake > 0 ? Math.sin(time * 90) * 2.5 * (fx.shake / 0.12) : 0;
  ctx.setTransform(
    view.dpr * view.scale,
    0,
    0,
    view.dpr * view.scale,
    view.dpr * (view.ox + shake),
    view.dpr * view.oy
  );
  ctx.lineCap = "round";
  ctx.lineJoin = "round";

  // 單向門（彈珠進檯面後關上）
  if (table.ball && !table.ball.inLane) {
    const g = table.gate;
    ctx.strokeStyle = "rgba(0,229,255,0.7)";
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(g.ax, g.ay);
    ctx.lineTo(g.bx, g.by);
    ctx.stroke();
  }

  // 一閃一閃的小星星
  for (const tw of TWINKLES) {
    const a = (Math.sin(time * 2.2 + tw.phase) + 1) / 2;
    if (a < 0.15) continue;
    ctx.fillStyle = `rgba(255,255,255,${a * 0.75})`;
    sparkle(ctx, tw.x, tw.y, tw.size * (0.6 + a * 0.6));
    ctx.fill();
  }

  // 星星通道燈
  for (const r of table.rollovers) {
    if (r.lit) {
      putGlow(ctx, s.glows.get("yellow"), r.x, r.y, r.r + 18, 1);
      starPath(ctx, r.x, r.y, r.r + 2);
      ctx.fillStyle = "#FFD740";
      ctx.fill();
      starPath(ctx, r.x, r.y - 1, r.r * 0.55);
      ctx.fillStyle = "#FFFDE7";
      ctx.fill();
    } else {
      starPath(ctx, r.x, r.y, r.r + 2);
      ctx.fillStyle = `rgba(255,234,0,${0.12 + Math.sin(time * 3 + r.x) * 0.05})`;
      ctx.fill();
      const hint = goal === "stars";
      ctx.strokeStyle = hint ? `rgba(255,234,0,${0.6 + pulse * 0.4})` : "rgba(255,234,0,0.55)";
      ctx.lineWidth = hint ? 2.5 : 1.5;
      ctx.stroke();
    }
  }

  // 黑洞（入口）與白洞（出口）
  {
    const wh = table.wormhole;
    const target = goal === "wormhole";
    ctx.save();
    ctx.translate(wh.x, wh.y);
    ctx.rotate(time * 0.8);
    putLayer(ctx, s.disk);
    ctx.restore();
    if (target) putGlow(ctx, s.glows.get("yellow"), wh.x, wh.y, wh.r + 18, 0.5 + pulse * 0.5);
    ctx.strokeStyle = target ? HINT_YELLOW : "#EA80FC";
    ctx.lineWidth = target ? 3 : 2.5;
    for (let k = 0; k < 3; k++) {
      const a = time * 3 + (k * Math.PI * 2) / 3;
      ctx.beginPath();
      ctx.arc(wh.x, wh.y, wh.r - 3 + k * 2.5, a, a + 1.5);
      ctx.stroke();
    }
    let warping = false;
    if (table.ball?.warpUntil !== undefined) warping = true;
    for (const e of table.extras) if (e.warpUntil !== undefined) warping = true;
    const outR = 13 + Math.sin(time * 4) * 2 + (warping ? 8 : 0);
    ctx.globalAlpha = warping ? 1 : 0.65;
    ctx.drawImage(s.whiteHole.canvas, wh.outX - outR, wh.outY - outR, outR * 2, outR * 2);
    ctx.globalAlpha = 1;
  }

  // 出球道的救球燈
  for (const side of ["left", "right"] as const) {
    const x = side === "left" ? 24 : 346;
    const flash = flashOf(fx, `kickback-${side}`, 0.4);
    const lit = table.kickbacks[side] || flash > 0;
    if (lit) putGlow(ctx, s.glows.get("green"), x, 616, 14 + flash * 10, 0.7 + flash * 0.3);
    ctx.fillStyle = lit ? "#69F0AE" : "rgba(105,240,174,0.15)";
    ctx.beginPath();
    ctx.moveTo(x, 606);
    ctx.lineTo(x - 9, 622);
    ctx.lineTo(x + 9, 622);
    ctx.closePath();
    ctx.fill();
  }

  // 落靶
  for (const t of table.targets) {
    ctx.beginPath();
    ctx.roundRect(t.ax - 4, t.ay, 8, t.by - t.ay, 3);
    if (t.down) {
      ctx.strokeStyle = "rgba(255,171,64,0.3)";
      ctx.lineWidth = 1.5;
      ctx.stroke();
      continue;
    }
    ctx.fillStyle = "#FFB74D";
    ctx.fill();
    ctx.strokeStyle = goal === "targets" ? `rgba(255,234,0,${0.55 + pulse * 0.45})` : "#E65100";
    ctx.lineWidth = goal === "targets" ? 3 : 1.5;
    ctx.stroke();
    ctx.strokeStyle = "rgba(255,243,224,0.9)";
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(t.ax, t.ay + 4);
    ctx.lineTo(t.ax, t.by - 4);
    ctx.stroke();
  }

  // 三角彈射板
  for (const sl of table.slingshots) {
    const flash = flashOf(fx, sl.id, 0.2);
    ctx.beginPath();
    ctx.moveTo(sl.ax, sl.ay);
    ctx.lineTo(sl.bx, sl.by);
    ctx.lineTo(sl.cx, sl.cy);
    ctx.closePath();
    ctx.fillStyle = `rgba(150,60,200,${0.4 + flash * 0.45})`;
    ctx.fill();
    // 三角形裡兩顆小燈
    ctx.fillStyle = flash > 0 ? "#FFFFFF" : "rgba(255,255,255,0.55)";
    for (const k of [0.35, 0.6]) {
      const lx = sl.cx + ((sl.ax + sl.bx) / 2 - sl.cx) * k;
      const ly = sl.cy + ((sl.ay + sl.by) / 2 - sl.cy) * k;
      ctx.beginPath();
      ctx.arc(lx, ly, 2.5, 0, Math.PI * 2);
      ctx.fill();
    }
    const hint = goal === "slings";
    const edge = flash > 0 ? "#FFFFFF" : hint ? HINT_YELLOW : "#EA80FC";
    // 寬寬淡淡的一層當作光暈
    ctx.strokeStyle = hint ? `rgba(255,234,0,${0.25 + pulse * 0.3})` : `rgba(213,0,249,${0.3 + flash * 0.4})`;
    ctx.lineWidth = 10;
    ctx.beginPath();
    ctx.moveTo(sl.ax, sl.ay);
    ctx.lineTo(sl.bx, sl.by);
    ctx.stroke();
    ctx.strokeStyle = edge;
    ctx.lineWidth = 4;
    ctx.stroke();
  }

  // 星球彈射器
  for (const bump of table.bumpers) {
    const flash = flashOf(fx, bump.id, 0.25);
    const k = 1 + flash * 0.18;
    const [c1] = PLANET_COLORS[bump.id] ?? ["#FFFFFF"];
    putGlow(ctx, s.glows.get(bump.id), bump.x, bump.y, bump.r + 16 + flash * 14, 0.35 + flash * 0.6);
    ctx.strokeStyle = c1;
    ctx.globalAlpha = 0.55 + flash * 0.45;
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.arc(bump.x, bump.y, bump.r + 8 + flash * 8, 0, Math.PI * 2);
    ctx.stroke();
    ctx.globalAlpha = 1;
    if (goal === "planets") {
      ctx.strokeStyle = `rgba(255,234,0,${0.5 + pulse * 0.5})`;
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.arc(bump.x, bump.y, bump.r + 12 + pulse * 3, 0, Math.PI * 2);
      ctx.stroke();
    }
    const body = s.planets.get(bump.id);
    if (body) {
      ctx.save();
      ctx.translate(bump.x, bump.y);
      ctx.scale(k, k);
      ctx.translate(-bump.x, -bump.y);
      putLayer(ctx, body);
      ctx.restore();
    }
    if (flash > 0) {
      ctx.fillStyle = `rgba(255,255,255,${flash * 0.45})`;
      ctx.beginPath();
      ctx.arc(bump.x, bump.y, bump.r * k, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  // 小衛星（升級後才出現）
  const moons = activeMoons(table);
  for (let i = 0; i < moons; i++) {
    const m = table.moons[i];
    const flash = flashOf(fx, m.id, 0.25);
    if (flash > 0) putGlow(ctx, s.glows.get("white"), m.x, m.y, m.r + 14, flash);
    if (goal === "planets") {
      ctx.strokeStyle = `rgba(255,234,0,${0.5 + pulse * 0.5})`;
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.arc(m.x, m.y, m.r + 8, 0, Math.PI * 2);
      ctx.stroke();
    }
    putLayer(ctx, s.moon, m.x, m.y, 1 + flash * 0.2);
  }

  // 拉桿：頂板、彈簧、拉桿與把手
  {
    const px = PLUNGER_X;
    const tipY = PLUNGER_REST_Y + fx.visPull;
    const baseY = TABLE_H - 4;
    const knobY = tipY + 86;
    // 彈簧（拉越深壓得越扁）
    ctx.strokeStyle = "#CFD8DC";
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    const coils = 7;
    ctx.moveTo(px, tipY + 5);
    for (let i = 1; i <= coils * 2; i++) {
      const y = tipY + 5 + ((baseY - tipY - 5) * i) / (coils * 2);
      ctx.lineTo(px + (i % 2 === 0 ? -8 : 8), y);
    }
    ctx.stroke();
    // 底座
    ctx.fillStyle = "#546E7A";
    ctx.fillRect(LANE_X + 2, baseY, 390 - LANE_X - 4, 5);
    // 拉桿
    ctx.strokeStyle = "#B0BEC5";
    ctx.lineWidth = 5;
    ctx.beginPath();
    ctx.moveTo(px, baseY + 4);
    ctx.lineTo(px, knobY);
    ctx.stroke();
    // 頂板
    ctx.fillStyle = "#ECEFF1";
    ctx.beginPath();
    ctx.roundRect(px - 12, tipY, 24, 6, 3);
    ctx.fill();
    // 把手
    if (fx.pulling) putGlow(ctx, s.glows.get("pink"), px, knobY, KNOB_R + 18, 1);
    putLayer(ctx, s.knob, px, knobY);
    // 提示：彈珠就緒時，把手外有一圈跳動的光環，旁邊有一隻手指示「點這裡」
    if (fx.ready && !fx.pulling) {
      const p = (Math.sin(time * 6) + 1) / 2;
      ctx.strokeStyle = `rgba(255,234,0,${0.9 - p * 0.6})`;
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.arc(px, knobY, KNOB_R + 4 + p * 8, 0, Math.PI * 2);
      ctx.stroke();
      putLayer(ctx, s.hand, px - 46 + p * 6, knobY - 4);
    }
  }

  // 擋板
  drawFlipper(ctx, s, table.flippers.left);
  drawFlipper(ctx, s, table.flippers.right);

  // 下層的彈珠與拖尾
  const balls = table.ball ? [table.ball, ...table.extras] : table.extras;
  for (const b of balls) {
    if (b.onRamp || b.warpUntil !== undefined) continue;
    drawTrail(ctx, fx, b);
    drawBall(ctx, s, b, 1);
  }

  // 坡道（上層，蓋在下層的彈珠上面）
  putLayer(ctx, goal === "ramp" ? s.rampTarget : s.rampNormal);
  {
    // 入口斜坡上往上跑的箭頭
    const { left, bottom, rightAt } = rampSlope(table);
    ctx.lineWidth = 3;
    for (let k = 0; k < 3; k++) {
      const y = bottom - 8 - k * 11;
      const cx = (left + rightAt(y)) / 2;
      const p = (Math.sin(time * 7 - k * 1.2) + 1) / 2;
      ctx.strokeStyle = `rgba(255,255,255,${0.25 + p * 0.7})`;
      ctx.beginPath();
      ctx.moveTo(cx - 8, y + 4);
      ctx.lineTo(cx, y - 3);
      ctx.lineTo(cx + 8, y + 4);
      ctx.stroke();
    }
  }
  for (const b of balls) if (b.onRamp) drawBall(ctx, s, b, 1.3);

  // 任務提示箭頭：指向現在該打的目標
  {
    const bob = Math.sin(time * 6) * 4;
    if (goal === "targets") hintArrow(ctx, 340 + bob, 329, 0);
    else if (goal === "wormhole") {
      hintArrow(ctx, table.wormhole.x, table.wormhole.y - 26 + bob, Math.PI / 2);
    } else if (goal === "ramp") hintArrow(ctx, 92, 452 + bob, -Math.PI / 2);
    else if (goal === "planets") hintArrow(ctx, FIELD_CX, 307 + bob, Math.PI / 2);
    else if (goal === "stars") hintArrow(ctx, FIELD_CX, 140 - bob, -Math.PI / 2);
    else {
      // 兩邊的三角彈射板：箭頭垂直指著斜面
      const ang = Math.atan2(0.34, -0.94);
      hintArrow(ctx, 102 + bob * 0.9, 520 - bob * 0.3, ang);
      hintArrow(ctx, FIELD_CX * 2 - 102 - bob * 0.9, 520 - bob * 0.3, Math.PI - ang);
    }
  }

  // 分數跳字
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.font = "bold 18px Arial";
  for (const p of fx.popups) {
    const age = (time - p.t) / 0.9;
    ctx.fillStyle = `rgba(255,234,0,${Math.max(0, 1 - age)})`;
    ctx.fillText(p.text, p.x, p.y - age * 30);
  }
}
