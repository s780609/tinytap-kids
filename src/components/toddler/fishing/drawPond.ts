/**
 * 釣魚池的 Canvas 繪圖：場景（對岸、池水、岸邊、天氣）、特效、釣竿。
 */

import { effectProgress, isUnderwater, type Effect, type WeatherParticle } from "@/lib/fishing/effects";
import type { PondLayout, Rect } from "@/lib/fishing/layout";
import type { Scene } from "@/lib/fishing/scenes";
import { drawCatch } from "./CatchIcon";

/** 水邊的波浪線往岸上凸出去多少（px） */
const SHORE_WAVE = 7;

/** 岸邊的波浪線：直拿時由左到右、橫拿時由上到下；time 會動，水就像在拍岸 */
function shorePath(ctx: CanvasRenderingContext2D, layout: PondLayout, offset: number, time = 0) {
  const { grass, landscape } = layout;
  const len = landscape ? layout.h : layout.w;
  for (let d = 0; d <= len + 12; d += 12) {
    const wave = Math.sin(d / 34) * SHORE_WAVE + Math.sin(d / 13 + 1) * 2 + Math.sin(time * 1.4 + d / 60) * 2;
    if (landscape) ctx.lineTo(grass.x + offset + wave, d);
    else ctx.lineTo(d, grass.y + offset + wave);
  }
}

/** 之後畫的東西只出現在水裡，邊緣跟著岸邊的波浪線 */
export function clipWater(ctx: CanvasRenderingContext2D, layout: PondLayout) {
  ctx.beginPath();
  if (layout.landscape) ctx.moveTo(-20, 0);
  else ctx.moveTo(0, -20);
  shorePath(ctx, layout, -5);
  if (layout.landscape) ctx.lineTo(-20, layout.h);
  else ctx.lineTo(layout.w, -20);
  ctx.clip();
}

/** 對岸：一排圓圓的樹叢，上面那排按鈕就浮在這裡，不會蓋到魚 */
function paintFarBank(ctx: CanvasRenderingContext2D, layout: PondLayout, scene: Scene) {
  const { w, pond } = layout;
  const line = pond.y - 10;
  ctx.fillStyle = scene.grass;
  ctx.fillRect(0, 0, w, line - 4);
  // 樹叢：後面一排深、前面一排亮
  for (const [color, r, dy, step] of [
    [scene.grassDark, 34, -30, 58],
    [scene.lilyPad, 24, -14, 41],
  ] as const) {
    ctx.fillStyle = color;
    ctx.beginPath();
    for (let i = 0, x = -10; x < w + r; i++, x += step) {
      const rr = r * (0.8 + ((i * 7) % 5) * 0.1);
      ctx.moveTo(x + rr, line + dy);
      ctx.arc(x, line + dy, rr, 0, Math.PI * 2);
    }
    ctx.rect(0, line + dy, w, -dy);
    ctx.fill();
  }
  // 倒映在水面上的一條暗影
  const shade = ctx.createLinearGradient(0, line, 0, line + 46);
  shade.addColorStop(0, "rgba(10,40,70,0.34)");
  shade.addColorStop(1, "rgba(10,40,70,0)");
  ctx.fillStyle = shade;
  ctx.fillRect(0, line, w, 46);
}

/**
 * 不會動的背景：池水、池底的石頭、對岸的樹叢、岸邊的沙和草。
 * 畫一次存在離屏 canvas 裡，換場景或畫面大小變了才重畫。
 */
export function paintBackdrop(ctx: CanvasRenderingContext2D, layout: PondLayout, scene: Scene) {
  const { w, h, water, grass, landscape } = layout;
  const deep = ctx.createLinearGradient(0, 0, 0, water.h);
  deep.addColorStop(0, scene.waterTop);
  deep.addColorStop(1, scene.waterBottom);
  ctx.fillStyle = deep;
  ctx.fillRect(0, 0, w, h);

  // 池底的石頭，離岸越近越多
  for (let i = 0; i < 16; i++) {
    const along = (i * 0.379) % 1;
    const away = 26 + ((i * 47) % 90);
    const x = landscape ? water.w - away : along * w;
    const y = landscape ? h * (0.2 + along * 0.8) : water.h - away;
    const r = 10 + ((i * 13) % 14);
    ctx.fillStyle = `rgba(0,30,60,${0.11 - away * 0.0006})`;
    ctx.beginPath();
    ctx.ellipse(x, y, r * 1.5, r * 0.8, 0, 0, Math.PI * 2);
    ctx.fill();
  }
  paintFarBank(ctx, layout, scene);

  // 岸邊：淺水 → 濕沙 → 草地
  for (const [offset, color] of [
    [-26, "rgba(255,255,255,0.14)"],
    [-13, "rgba(255,255,255,0.18)"],
    [-3, scene.ice ? "#FFFFFF" : "#EBD3A2"],
    [9, scene.grassDark],
    [15, scene.grass],
  ] as const) {
    ctx.fillStyle = color;
    ctx.beginPath();
    if (landscape) ctx.moveTo(w, 0);
    else ctx.moveTo(0, h);
    shorePath(ctx, layout, offset);
    ctx.lineTo(w, h);
    ctx.fill();
  }

  // 草叢：三片葉子一撮
  ctx.strokeStyle = scene.grassDark;
  ctx.lineCap = "round";
  ctx.lineWidth = 3;
  ctx.beginPath();
  for (let i = 0; i < 16; i++) {
    const gx = grass.x + 24 + ((i * 137) % Math.max(1, grass.w - 40));
    const gy = grass.y + 40 + ((i * 53) % Math.max(1, grass.h - 44));
    for (const lean of [-5, 0, 5]) {
      ctx.moveTo(gx + lean * 0.4, gy);
      ctx.lineTo(gx + lean, gy - (lean === 0 ? 11 : 8));
    }
  }
  ctx.stroke();
}

/** 月亮倒影：中間一輪完整的月亮，下面的光被水波拉成一段一段，越遠越窄 */
function drawMoon(ctx: CanvasRenderingContext2D, pond: Rect, time: number) {
  const r = Math.max(24, Math.min(40, pond.w * 0.07));
  const x = pond.x + pond.w * 0.24;
  const y = pond.y + r + 48;
  ctx.save();
  ctx.globalAlpha = 0.55 + Math.sin(time * 0.9) * 0.05;
  ctx.drawImage(getGlow("255,244,190"), x - r * 3, y - r * 3, r * 6, r * 6);
  ctx.globalAlpha = 0.95;
  ctx.fillStyle = "#FFF6CF";
  ctx.beginPath();
  // 邊緣跟著水波輕輕晃，看得出來是映在水裡的
  for (let a = 0; a < Math.PI * 2; a += 0.2) {
    const wob = Math.sin(a * 5 + time * 2) * 0.9 * Math.abs(Math.sin(a));
    ctx.lineTo(x + Math.cos(a) * (r + wob * 1.6), y + Math.sin(a) * r);
  }
  ctx.fill();
  ctx.fillStyle = "rgba(226,205,140,0.6)";
  for (const [dx, dy, rr] of [[-0.35, -0.2, 0.2], [0.3, 0.1, 0.26], [-0.1, 0.45, 0.14], [0.2, -0.5, 0.12]]) {
    ctx.beginPath();
    ctx.arc(x + dx * r, y + dy * r, rr * r, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.fillStyle = "#FFF3C0";
  for (let i = 0; i < 6; i++) {
    const half = r * (0.95 - i * 0.13) * (0.85 + 0.15 * Math.sin(time * 2.2 + i * 1.3));
    ctx.globalAlpha = 0.5 - i * 0.075;
    ctx.beginPath();
    ctx.ellipse(x + Math.sin(time * 1.6 + i * 1.1) * 4, y + r * 1.4 + i * r * 0.36, half, r * 0.085, 0, 0, Math.PI * 2);
    ctx.fill();
  }
  // 星星的倒影
  ctx.fillStyle = "#FFFFFF";
  for (let i = 0; i < 14; i++) {
    ctx.globalAlpha = 0.3 + 0.3 * Math.sin(time * 2.4 + i);
    ctx.beginPath();
    ctx.arc(pond.x + ((i * 97 + 40) % pond.w), pond.y + 14 + ((i * 61) % (pond.h * 0.5)), 1.4, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
}

/** 水裡會動的東西（月亮倒影、水光、水草），魚畫在這些上面 */
export function drawWater(ctx: CanvasRenderingContext2D, layout: PondLayout, scene: Scene, time: number) {
  const { pond } = layout;
  if (scene.moon) drawMoon(ctx, pond, time);

  // 水光：一小段一小段的弧線慢慢漂，不畫整條橫線，看起來比較像水
  ctx.strokeStyle = "rgba(255,255,255,0.3)";
  ctx.lineCap = "round";
  ctx.lineWidth = 3;
  const n = Math.round((pond.w * pond.h) / 15000);
  ctx.beginPath();
  for (let i = 0; i < n; i++) {
    const x = pond.x + ((i * 167 + time * (6 + (i % 3) * 3)) % (pond.w + 80)) - 40;
    const y = pond.y + 16 + ((i * 0.618) % 1) * (pond.h - 30) + Math.sin(time * 1.2 + i) * 3;
    const half = 10 + ((i * 11) % 14);
    ctx.moveTo(x - half, y);
    ctx.quadraticCurveTo(x - half / 2, y - 6, x, y);
    ctx.quadraticCurveTo(x + half / 2, y + 6, x + half, y);
  }
  ctx.stroke();

  // 水草
  ctx.strokeStyle = "rgba(30,110,60,0.5)";
  ctx.lineWidth = 5;
  const weeds = Math.max(4, Math.round(pond.w / 110));
  ctx.beginPath();
  for (let i = 0; i < weeds; i++) {
    const x = pond.x + ((i + 0.35 + ((i * 7) % 4) * 0.12) / weeds) * pond.w;
    const y = pond.y + pond.h + 6;
    const tall = 44 + ((i * 29) % 34);
    const sway = Math.sin(time * 1.2 + i);
    ctx.moveTo(x, y);
    ctx.quadraticCurveTo(x + sway * 9, y - tall * 0.55, x + sway * 15, y - tall);
    ctx.moveTo(x + 9, y);
    ctx.quadraticCurveTo(x + 9 + sway * 6, y - tall * 0.35, x + 14 + sway * 10, y - tall * 0.62);
  }
  ctx.stroke();
}

/** 楓葉的輪廓（中心在原點、寬高各 1），畫的時候再放大 */
const LEAF: readonly (readonly [number, number])[] = [
  [0, -0.5], [0.1, -0.25], [0.3, -0.35], [0.25, -0.1], [0.5, -0.1], [0.3, 0.1], [0.38, 0.3], [0.1, 0.22],
  [0.03, 0.32], [0.03, 0.5], [-0.03, 0.5], [-0.03, 0.32], [-0.1, 0.22], [-0.38, 0.3], [-0.3, 0.1],
  [-0.5, -0.1], [-0.25, -0.1], [-0.3, -0.35], [-0.1, -0.25],
];

function drawLeaf(ctx: CanvasRenderingContext2D, size: number, color: string) {
  ctx.fillStyle = color;
  ctx.beginPath();
  for (let i = 0; i < LEAF.length; i++) {
    const [x, y] = LEAF[i];
    if (i === 0) ctx.moveTo(x * size, y * size);
    else ctx.lineTo(x * size, y * size);
  }
  ctx.closePath();
  ctx.fill();
}

function drawFlower(ctx: CanvasRenderingContext2D, x: number, y: number, r: number) {
  ctx.fillStyle = "#F8BBD0";
  for (let i = 0; i < 5; i++) {
    const a = (i / 5) * Math.PI * 2 - Math.PI / 2;
    ctx.beginPath();
    ctx.arc(x + Math.cos(a) * r * 0.55, y + Math.sin(a) * r * 0.55, r * 0.45, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.fillStyle = "#FFD54F";
  ctx.beginPath();
  ctx.arc(x, y, r * 0.3, 0, Math.PI * 2);
  ctx.fill();
}

/** 一片荷葉：有缺口、有葉脈 */
function drawPad(ctx: CanvasRenderingContext2D, x: number, y: number, r: number, color: string, turn: number) {
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(1, 0.62);
  ctx.fillStyle = "rgba(0,30,60,0.18)";
  ctx.beginPath();
  ctx.arc(0, r * 0.2, r, 0, Math.PI * 2);
  ctx.fill();
  ctx.rotate(turn);
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.moveTo(0, 0);
  ctx.arc(0, 0, r, 0.28, Math.PI * 2 - 0.28);
  ctx.fill();
  ctx.strokeStyle = "rgba(255,255,255,0.28)";
  ctx.lineWidth = 2;
  ctx.beginPath();
  for (let i = 1; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2;
    ctx.moveTo(Math.cos(a) * r * 0.2, Math.sin(a) * r * 0.2);
    ctx.lineTo(Math.cos(a) * r * 0.78, Math.sin(a) * r * 0.78);
  }
  ctx.stroke();
  ctx.restore();
}

/** 浮在水面上的東西（荷葉、薄冰）與拍岸的水花，蓋在魚上面 */
export function drawSurface(ctx: CanvasRenderingContext2D, layout: PondLayout, scene: Scene, time: number) {
  const { pond } = layout;
  const k = layout.fishScale;
  // 荷葉靠著對岸，不擋住池子中間
  const x = pond.x + pond.w * 0.9;
  const y = pond.y + 14 + Math.sin(time * 0.8) * 2;
  drawPad(ctx, x - 44 * k, y + 14 * k, 17 * k, scene.lilyPad, 2.4);
  drawPad(ctx, x, y, 26 * k, scene.lilyPad, 0.7);
  if (scene.id === "spring") drawFlower(ctx, x, y - 6, 12 * k);
  else if (scene.id === "night" || scene.id === "rain") drawCatch(ctx, "frog", x, y - 12 * k, 24 * k, false);
  else if (scene.id === "autumn") {
    ctx.save();
    ctx.translate(x, y - 2);
    ctx.rotate(0.5);
    drawLeaf(ctx, 24 * k, "#C77B30");
    ctx.restore();
  }
  if (scene.ice) {
    // 浮冰
    ctx.fillStyle = "rgba(255,255,255,0.85)";
    for (const [fx, fy, r] of [[0.1, 0.03, 26], [0.36, 0, 18], [0.62, 0.04, 22]]) {
      const ix = pond.x + pond.w * fx;
      const iy = pond.y + pond.h * fy + Math.sin(time + fx * 9) * 2;
      ctx.beginPath();
      ctx.moveTo(ix - r * k, iy);
      ctx.lineTo(ix - r * 0.4 * k, iy - r * 0.42 * k);
      ctx.lineTo(ix + r * 0.7 * k, iy - r * 0.34 * k);
      ctx.lineTo(ix + r * k, iy + r * 0.12 * k);
      ctx.lineTo(ix + r * 0.2 * k, iy + r * 0.44 * k);
      ctx.fill();
    }
  }
  ctx.strokeStyle = "rgba(255,255,255,0.65)";
  ctx.lineWidth = 3;
  ctx.beginPath();
  shorePath(ctx, layout, -7, time);
  ctx.stroke();
}

const LEAF_COLORS = ["#E64A19", "#F9A825", "#C77B30"];

/** 光暈（螢火蟲、月亮）：每種顏色畫一次存起來，每一格用 drawImage 貼 */
const glows = new Map<string, HTMLCanvasElement>();
const GLOW_SIZE = 64;

function getGlow(rgb: string): HTMLCanvasElement {
  let sprite = glows.get(rgb);
  if (!sprite) {
    sprite = document.createElement("canvas");
    sprite.width = sprite.height = GLOW_SIZE;
    const g = sprite.getContext("2d");
    if (g) {
      const r = GLOW_SIZE / 2;
      const grad = g.createRadialGradient(r, r, 0, r, r, r);
      grad.addColorStop(0, `rgba(${rgb},1)`);
      grad.addColorStop(1, `rgba(${rgb},0)`);
      g.fillStyle = grad;
      g.fillRect(0, 0, GLOW_SIZE, GLOW_SIZE);
    }
    glows.set(rgb, sprite);
  }
  return sprite;
}

/** 天氣粒子（畫在最上層） */
export function drawWeather(ctx: CanvasRenderingContext2D, scene: Scene, list: WeatherParticle[]) {
  const kind = scene.weather;
  if (kind === "none") return;
  ctx.save();
  if (kind === "rain") {
    ctx.strokeStyle = "rgba(225,245,254,0.6)";
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    for (const p of list) {
      ctx.moveTo(p.x, p.y);
      ctx.lineTo(p.x - p.size * 0.08, p.y - p.size);
    }
    ctx.stroke();
  } else if (kind === "snow") {
    ctx.fillStyle = "rgba(255,255,255,0.9)";
    ctx.beginPath();
    for (const p of list) {
      ctx.moveTo(p.x + p.size, p.y);
      ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2);
    }
    ctx.fill();
  } else if (kind === "petals") {
    ctx.fillStyle = "rgba(248,187,208,0.95)";
    ctx.beginPath();
    for (const p of list) {
      ctx.moveTo(p.x + Math.cos(p.rot) * p.size, p.y + Math.sin(p.rot) * p.size);
      ctx.ellipse(p.x, p.y, p.size, p.size * 0.55, p.rot, 0, Math.PI * 2);
    }
    ctx.fill();
  } else if (kind === "leaves") {
    for (let i = 0; i < list.length; i++) {
      const p = list[i];
      ctx.save();
      ctx.translate(p.x, p.y);
      ctx.rotate(Math.sin(p.rot) * 0.8);
      drawLeaf(ctx, p.size, LEAF_COLORS[i % LEAF_COLORS.length]);
      ctx.restore();
    }
  } else if (kind === "fireflies") {
    const glow = getGlow("238,255,65");
    for (const p of list) {
      ctx.globalAlpha = 0.35 + 0.65 * Math.max(0, Math.sin(p.phase * 2.2 + p.rot * 3));
      const r = p.size * 6;
      ctx.drawImage(glow, p.x - r, p.y - r, r * 2, r * 2);
    }
  }
  ctx.restore();
}

function drawStar(ctx: CanvasRenderingContext2D, x: number, y: number, r: number) {
  ctx.beginPath();
  for (let i = 0; i < 8; i++) {
    const a = (i * Math.PI) / 4;
    const rr = i % 2 === 0 ? r : r * 0.3;
    ctx.lineTo(x + Math.cos(a) * rr, y + Math.sin(a) * rr);
  }
  ctx.closePath();
  ctx.fill();
}

function drawHeart(ctx: CanvasRenderingContext2D, x: number, y: number, r: number) {
  ctx.beginPath();
  ctx.moveTo(x, y + r);
  ctx.bezierCurveTo(x - r * 1.6, y - r * 0.1, x - r * 0.7, y - r * 1.3, x, y - r * 0.4);
  ctx.bezierCurveTo(x + r * 0.7, y - r * 1.3, x + r * 1.6, y - r * 0.1, x, y + r);
  ctx.fill();
}

/** 畫特效；layer 是 "water" 只畫水裡的（漣漪、泡泡、墨汁），"air" 只畫水面上的，不給就全部畫 */
export function drawEffects(ctx: CanvasRenderingContext2D, effects: Effect[], layer?: "water" | "air") {
  for (const e of effects) {
    if (layer && isUnderwater(e) !== (layer === "water")) continue;
    const p = effectProgress(e);
    ctx.save();
    if (e.kind === "ripple") {
      ctx.strokeStyle = `rgba(255,255,255,${0.8 * (1 - p)})`;
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      const r = 4 + e.size * p;
      ctx.ellipse(e.x, e.y, r, r * 0.4, 0, 0, Math.PI * 2);
      ctx.stroke();
    } else if (e.kind === "drop") {
      ctx.globalAlpha = 1 - p;
      ctx.fillStyle = e.color;
      ctx.beginPath();
      ctx.arc(e.x, e.y, e.size, 0, Math.PI * 2);
      ctx.fill();
    } else if (e.kind === "bubble") {
      ctx.strokeStyle = `rgba(255,255,255,${0.85 * (1 - p)})`;
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.arc(e.x, e.y, e.size, 0, Math.PI * 2);
      ctx.stroke();
    } else if (e.kind === "ink") {
      ctx.globalAlpha = 0.55 * (1 - p);
      ctx.fillStyle = e.color;
      ctx.beginPath();
      ctx.arc(e.x, e.y, e.size * (1 + p * 1.2), 0, Math.PI * 2);
      ctx.fill();
    } else if (e.kind === "sparkle") {
      ctx.globalAlpha = Math.sin(p * Math.PI);
      ctx.fillStyle = e.color;
      drawStar(ctx, e.x, e.y, e.size);
    } else if (e.kind === "heart") {
      // 先彈出來，最後淡出
      ctx.globalAlpha = p > 0.7 ? (1 - p) / 0.3 : 1;
      ctx.fillStyle = e.color;
      drawHeart(ctx, e.x, e.y, e.size * Math.min(1, p / 0.15));
    } else if (e.kind === "confetti") {
      ctx.globalAlpha = p > 0.8 ? (1 - p) / 0.2 : 1;
      ctx.translate(e.x, e.y);
      ctx.rotate(e.rot);
      ctx.fillStyle = e.color;
      ctx.fillRect(-e.size / 2, -e.size / 4, e.size, e.size / 2);
    } else if (e.kind === "exclaim") {
      // 先彈大再縮回，最後淡出
      const pop = p < 0.15 ? p / 0.15 : 1 + Math.sin(Math.min(1, (p - 0.15) / 0.2) * Math.PI) * 0.15;
      ctx.globalAlpha = p > 0.75 ? (1 - p) / 0.25 : 1;
      ctx.translate(e.x, e.y - p * 10);
      ctx.scale(pop, pop);
      ctx.font = `800 ${e.size}px "TinyTap", sans-serif`;
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.lineWidth = e.size * 0.18;
      ctx.lineJoin = "round";
      ctx.strokeStyle = "#FFFFFF";
      ctx.strokeText("！", 0, 0);
      ctx.fillStyle = e.color;
      ctx.fillText("！", 0, 0);
    }
    ctx.restore();
  }
}

/**
 * 釣竿：bend（0～1）越大，竿尖越往 pull 的方向彎。把實際的竿尖位置（釣線從這裡出去）寫進 out。
 */
export function drawRod(
  ctx: CanvasRenderingContext2D,
  base: { x: number; y: number },
  tip: { x: number; y: number },
  pullX: number,
  pullY: number,
  bend: number,
  out: { x: number; y: number }
) {
  const dx = pullX - tip.x;
  const dy = pullY - tip.y;
  const d = Math.hypot(dx, dy) || 1;
  out.x = tip.x + (dx / d) * bend * 34;
  out.y = tip.y + (dy / d) * bend * 34;
  const cx = base.x + (tip.x - base.x) * 0.6;
  const cy = base.y + (tip.y - base.y) * 0.6;
  // 握把的方向跟著釣竿（直向往右上，橫向往左上）
  const len = Math.hypot(tip.x - base.x, tip.y - base.y) || 1;
  const ux = (tip.x - base.x) / len;
  const uy = (tip.y - base.y) / len;

  ctx.save();
  ctx.lineCap = "round";
  const pole = (width: number, color: string) => {
    ctx.strokeStyle = color;
    ctx.lineWidth = width;
    ctx.beginPath();
    ctx.moveTo(base.x, base.y);
    ctx.quadraticCurveTo(cx, cy, out.x, out.y);
    ctx.stroke();
  };
  pole(11, "#7A4B2E");
  pole(6, "#C98A54");
  // 握把與捲線的輪子
  ctx.strokeStyle = "#3B4A8C";
  ctx.lineWidth = 15;
  ctx.beginPath();
  ctx.moveTo(base.x, base.y);
  ctx.lineTo(base.x + ux * 52, base.y + uy * 52);
  ctx.stroke();
  // 竿尖的紅色環
  ctx.fillStyle = "#F2545B";
  ctx.beginPath();
  ctx.arc(out.x, out.y, 5, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

/** 整個畫面蓋一層顏色（夜晚、黃昏） */
export function drawTint(ctx: CanvasRenderingContext2D, w: number, h: number, scene: Scene) {
  if (!scene.tint) return;
  ctx.fillStyle = scene.tint;
  ctx.fillRect(0, 0, w, h);
}
