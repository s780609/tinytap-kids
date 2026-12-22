/**
 * 太空彈珠台的小圖：尺寸改變時先畫好，每一格只用 drawImage 貼上去，
 * 不在每一格用 shadowBlur 或建一堆漸層。
 */

import { BALL_R, TABLE_H, TABLE_W, type Flipper, type Table } from "@/lib/pinball/pinballPhysics";
import { buildSky, drawTable } from "./spaceBackground";
import { HINT_YELLOW, PLANET_COLORS, makeGlow, makeLayer, type Layer, type SpaceSprites, type View } from "./spaceKit";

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
export function rampSlope(table: Table) {
  const e = table.ramp.entry;
  const left = e.x0 - 3;
  const bottom = e.y + 8;
  const top = e.y - 36;
  const rightAt = (y: number) => left + 26 + (15 * (y - top)) / (bottom - top);
  return { left, bottom, top, rightAt };
}

/** 小地圖的底：整台縮小，星球和坡道塗成一塊一塊的色塊 */
function buildMini(view: View, table: Layer, t: Table): HTMLCanvasElement | null {
  const map = view.map;
  if (!map) return null;
  const c = document.createElement("canvas");
  c.width = Math.round(map.w * view.dpr);
  c.height = Math.round(map.h * view.dpr);
  const ctx = c.getContext("2d");
  if (!ctx) return null;
  ctx.scale(c.width / table.w, c.height / table.h);
  ctx.translate(-table.x, -table.y);
  ctx.drawImage(table.canvas, table.x, table.y, table.w, table.h);
  ctx.lineCap = "round";
  for (const b of t.bumpers) {
    ctx.fillStyle = PLANET_COLORS[b.id]?.[0] ?? "#FFFFFF";
    ctx.beginPath();
    ctx.arc(b.x, b.y, b.r + 6, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.strokeStyle = "#69F0AE";
  ctx.lineWidth = 12;
  ctx.beginPath();
  t.ramp.path.forEach((pt, i) => (i === 0 ? ctx.moveTo(pt.x, pt.y) : ctx.lineTo(pt.x, pt.y)));
  ctx.stroke();
  ctx.strokeStyle = "#FF4081";
  ctx.lineWidth = 16;
  ctx.beginPath();
  for (const f of [t.flippers.left, t.flippers.right]) {
    ctx.moveTo(f.px, f.py);
    ctx.lineTo(f.px + Math.cos(f.restAngle) * f.length, f.py + Math.sin(f.restAngle) * f.length);
  }
  ctx.stroke();
  return c;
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
  const wh = table.wormhole;
  const diskR = wh.r + 16;
  const pad = 14;
  const tableLayer = makeLayer(view, -pad, -pad, TABLE_W + pad * 2, TABLE_H + pad * 2, (ctx) => drawTable(ctx, table));
  return {
    sky: buildSky(view),
    table: tableLayer,
    mini: view.map ? buildMini(view, tableLayer, table) : null,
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
  };
}
