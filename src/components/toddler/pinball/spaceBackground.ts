/**
 * 太空彈珠台不會動的底圖：後面的星空，和檯面本身（牆、星雲、星球底座…）。
 */

import { LANE_X, TABLE_H, type Table } from "@/lib/pinball/pinballPhysics";
import { sparkle, tableOutline, type View } from "./spaceKit";

/** 固定順序的假亂數，每次重畫星星都在同一個地方 */
function seeded(seed: number) {
  return () => {
    seed = (seed * 1664525 + 1013904223) % 4294967296;
    return seed / 4294967296;
  };
}

export function buildSky(view: View): HTMLCanvasElement {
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
  const rand = seeded(7);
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
  return off;
}

/** 檯面（用檯面座標作畫） */
export function drawTable(ctx: CanvasRenderingContext2D, table: Table) {
  const rand = seeded(11);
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
}
