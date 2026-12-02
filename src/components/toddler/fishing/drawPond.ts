/**
 * 釣魚池的 Canvas 繪圖：場景（草地、池塘、天氣）、特效、釣竿。
 */

import { effectProgress, isUnderwater, type Effect, type WeatherParticle } from "@/lib/fishing/effects";
import type { PondLayout, Rect } from "@/lib/fishing/layout";
import type { Scene } from "@/lib/fishing/scenes";
import { drawCatch } from "./CatchIcon";

export type { Rect };

/**
 * 不會動的背景：草地、草叢、池水的漸層、池底的石頭。
 * 畫一次存在離屏 canvas 裡，換場景或畫面大小變了才重畫。
 */
export function paintBackdrop(ctx: CanvasRenderingContext2D, layout: PondLayout, scene: Scene) {
  const { w, h, pond, grass } = layout;
  ctx.fillStyle = scene.grass;
  ctx.fillRect(0, 0, w, h);
  ctx.fillStyle = scene.grassDark;
  for (let i = 0; i < 14; i++) {
    const gx = grass.x + ((i * 137) % grass.w) + 10;
    const gy = grass.y + 20 + ((i * 53) % Math.max(1, grass.h - 40));
    ctx.beginPath();
    ctx.ellipse(gx, gy, 14, 5, 0, 0, Math.PI * 2);
    ctx.fill();
  }

  ctx.save();
  ctx.beginPath();
  ctx.roundRect(pond.x, pond.y, pond.w, pond.h, 40);
  ctx.clip();
  const water = ctx.createLinearGradient(0, pond.y, 0, pond.y + pond.h);
  water.addColorStop(0, scene.waterTop);
  water.addColorStop(1, scene.waterBottom);
  ctx.fillStyle = water;
  ctx.fillRect(pond.x, pond.y, pond.w, pond.h);
  ctx.fillStyle = "rgba(0,0,0,0.12)";
  for (let i = 0; i < 6; i++) {
    const sx = pond.x + 30 + ((i * 173) % (pond.w - 60));
    ctx.beginPath();
    ctx.ellipse(sx, pond.y + pond.h - 10, 22, 9, 0, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
}

/** 池塘裡會動的東西（月亮倒影、波紋、水草）；畫完後池塘仍是 clip 狀態，要呼叫 endWater */
export function beginWater(ctx: CanvasRenderingContext2D, pond: Rect, scene: Scene, time: number) {
  ctx.save();
  ctx.beginPath();
  ctx.roundRect(pond.x, pond.y, pond.w, pond.h, 40);
  ctx.clip();

  // 月亮倒影：一顆淡黃的圓，被水波切成幾條
  if (scene.moon) {
    const mx = pond.x + pond.w * 0.35;
    const my = pond.y + Math.min(110, pond.h * 0.3);
    ctx.fillStyle = "rgba(255,249,196,0.85)";
    for (let i = -3; i <= 3; i++) {
      const yy = my + i * 7;
      const half = Math.sqrt(Math.max(0, 26 * 26 - (i * 7) ** 2));
      const shift = Math.sin(time * 2 + i) * 4;
      ctx.fillRect(mx - half + shift, yy - 2.5, half * 2, 5);
    }
    ctx.fillStyle = "rgba(255,255,255,0.7)";
    for (let i = 0; i < 12; i++) {
      const sx = pond.x + ((i * 97) % pond.w);
      const sy = pond.y + 20 + ((i * 61) % (pond.h * 0.45));
      ctx.globalAlpha = 0.3 + 0.3 * Math.sin(time * 3 + i);
      ctx.fillRect(sx, sy, 2, 2);
    }
    ctx.globalAlpha = 1;
  }

  // 波紋
  ctx.strokeStyle = "rgba(255,255,255,0.35)";
  ctx.lineWidth = 2;
  const rows = pond.h < 320 ? 4 : 6;
  for (let row = 0; row < rows; row++) {
    const y = pond.y + 30 + row * (pond.h / rows);
    ctx.beginPath();
    for (let x = pond.x; x <= pond.x + pond.w; x += 8) {
      const yy = y + Math.sin(x / 28 + time * 1.5 + row) * 4;
      if (x === pond.x) ctx.moveTo(x, yy);
      else ctx.lineTo(x, yy);
    }
    ctx.stroke();
  }

  // 水草
  ctx.strokeStyle = "rgba(46,125,50,0.55)";
  ctx.lineWidth = 4;
  ctx.lineCap = "round";
  for (let i = 0; i < 5; i++) {
    const sx = pond.x + 60 + ((i * 211) % (pond.w - 120));
    const sway = Math.sin(time * 1.2 + i);
    ctx.beginPath();
    ctx.moveTo(sx, pond.y + pond.h);
    ctx.quadraticCurveTo(sx + sway * 12, pond.y + pond.h - 40, sx + sway * 20, pond.y + pond.h - 70);
    ctx.stroke();
  }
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

/** 結束池塘 clip，畫池邊的薄冰與荷葉 */
export function endWater(ctx: CanvasRenderingContext2D, pond: Rect, scene: Scene) {
  ctx.restore();

  if (scene.ice) {
    ctx.save();
    ctx.strokeStyle = "rgba(255,255,255,0.75)";
    ctx.lineWidth = 10;
    ctx.beginPath();
    ctx.roundRect(pond.x + 3, pond.y + 3, pond.w - 6, pond.h - 6, 38);
    ctx.stroke();
    ctx.restore();
  }

  ctx.fillStyle = scene.lilyPad;
  ctx.beginPath();
  ctx.ellipse(pond.x + 60, pond.y + 40, 26, 16, 0, 0, Math.PI * 2);
  ctx.ellipse(pond.x + pond.w - 80, pond.y + 60, 30, 18, 0, 0, Math.PI * 2);
  ctx.fill();
  if (scene.id === "spring") {
    drawFlower(ctx, pond.x + 66, pond.y + 36, 11);
  } else if (scene.id === "autumn") {
    ctx.save();
    ctx.translate(pond.x + pond.w - 76, pond.y + 56);
    ctx.rotate(0.5);
    drawLeaf(ctx, 22, "#C77B30");
    ctx.restore();
  } else if (scene.id === "night") {
    drawCatch(ctx, "frog", pond.x + pond.w - 80, pond.y + 52, 22, false);
  }
}

const LEAF_COLORS = ["#E64A19", "#F9A825", "#C77B30"];

/** 螢火蟲的光暈：畫一次存起來，每一格用 drawImage 貼 */
let glowSprite: HTMLCanvasElement | null = null;
const GLOW_SIZE = 48;

function getGlow(): HTMLCanvasElement {
  if (!glowSprite) {
    glowSprite = document.createElement("canvas");
    glowSprite.width = glowSprite.height = GLOW_SIZE;
    const g = glowSprite.getContext("2d");
    if (g) {
      const r = GLOW_SIZE / 2;
      const grad = g.createRadialGradient(r, r, 0, r, r, r);
      grad.addColorStop(0, "rgba(238,255,65,1)");
      grad.addColorStop(1, "rgba(238,255,65,0)");
      g.fillStyle = grad;
      g.fillRect(0, 0, GLOW_SIZE, GLOW_SIZE);
    }
  }
  return glowSprite;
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
    const glow = getGlow();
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
      ctx.font = `900 ${e.size}px sans-serif`;
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.lineWidth = 6;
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
  ctx.strokeStyle = "#8D6E63";
  ctx.lineWidth = 7;
  ctx.lineCap = "round";
  ctx.beginPath();
  ctx.moveTo(base.x, base.y);
  ctx.quadraticCurveTo(cx, cy, out.x, out.y);
  ctx.stroke();
  ctx.strokeStyle = "#5D4037";
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(base.x, base.y);
  ctx.lineTo(base.x + ux * 46, base.y + uy * 46);
  ctx.stroke();
  ctx.restore();
}

/** 整個畫面蓋一層顏色（夜晚、黃昏） */
export function drawTint(ctx: CanvasRenderingContext2D, w: number, h: number, scene: Scene) {
  if (!scene.tint) return;
  ctx.fillStyle = scene.tint;
  ctx.fillRect(0, 0, w, h);
}
