import type { CoverKind } from "@/lib/wipe/wipeScenes";
import { babySfx } from "./babySfx";

/**
 * 擦窗戶的遮蓋物：在 canvas 上畫一層霧、泡泡、雪、泥巴或落葉，各有自己的擦拭聲音。
 * 只在換一張圖、畫面大小改變時畫一次，擦的時候只用 destination-out 挖掉，不重畫。
 */

/** 擦的時候發出的聲音（babySfx 裡同一種聲音有最短間隔，不會疊在一起） */
export const COVER_SOUND: Record<CoverKind, () => void> = {
  fog: () => babySfx.squeak(),
  bubbles: () => babySfx.bubblePop(),
  snow: () => babySfx.crunch(),
  mud: () => babySfx.squelch(),
  leaves: () => babySfx.rustle(),
};

type Ctx = CanvasRenderingContext2D;

function circle(ctx: Ctx, x: number, y: number, r: number) {
  ctx.beginPath();
  ctx.arc(x, y, r, 0, Math.PI * 2);
  ctx.fill();
}

/** 平均撒開的點（黃金角螺旋），每次換圖時加一點亂數，不會每次一模一樣 */
function scatter(count: number, w: number, h: number, jitter: number): [number, number, number][] {
  const out: [number, number, number][] = [];
  for (let i = 0; i < count; i++) {
    const u = ((i * 0.618034 + jitter) % 1) * w;
    const v = (((i + 0.5) / count) * h + Math.random() * 30 - 15 + h) % h;
    out.push([u, v, Math.random()]);
  }
  return out;
}

function fill(ctx: Ctx, w: number, h: number, from: string, to: string) {
  const g = ctx.createLinearGradient(0, 0, w, h);
  g.addColorStop(0, from);
  g.addColorStop(1, to);
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, w, h);
}

function paintFog(ctx: Ctx, w: number, h: number) {
  fill(ctx, w, h, "rgba(236,239,241,0.97)", "rgba(207,216,220,0.97)");
  for (const [x, y, k] of scatter(40, w, h, Math.random())) {
    const r = 4 + k * 9;
    ctx.fillStyle = "rgba(255,255,255,0.7)";
    circle(ctx, x, y, r);
    ctx.fillStyle = "rgba(144,164,174,0.35)";
    circle(ctx, x + r * 0.3, y + r * 0.4, r * 0.7);
  }
}

function paintBubbles(ctx: Ctx, w: number, h: number) {
  fill(ctx, w, h, "rgba(225,245,254,0.98)", "rgba(243,229,245,0.98)");
  ctx.lineWidth = 2;
  for (const [x, y, k] of scatter(Math.round((w * h) / 2200), w, h, Math.random())) {
    const r = 10 + k * 26;
    ctx.fillStyle = "rgba(255,255,255,0.55)";
    circle(ctx, x, y, r);
    ctx.strokeStyle = k > 0.5 ? "rgba(129,212,250,0.8)" : "rgba(244,143,177,0.6)";
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.stroke();
    ctx.fillStyle = "rgba(255,255,255,0.95)";
    circle(ctx, x - r * 0.35, y - r * 0.35, r * 0.22);
  }
}

function paintSnow(ctx: Ctx, w: number, h: number) {
  fill(ctx, w, h, "rgba(255,255,255,0.99)", "rgba(227,242,253,0.99)");
  // 軟軟的雪堆
  for (const [x, y, k] of scatter(26, w, h, Math.random())) {
    const r = 18 + k * 26;
    ctx.fillStyle = "rgba(187,222,251,0.35)";
    circle(ctx, x + 3, y + 5, r);
    ctx.fillStyle = "rgba(255,255,255,0.95)";
    circle(ctx, x, y, r);
  }
  // 亮晶晶的小雪花
  ctx.strokeStyle = "rgba(144,202,249,0.85)";
  ctx.lineWidth = 2;
  ctx.lineCap = "round";
  for (const [x, y, k] of scatter(30, w, h, Math.random())) {
    const r = 4 + k * 5;
    ctx.beginPath();
    for (let a = 0; a < 3; a++) {
      const t = (a * Math.PI) / 3;
      ctx.moveTo(x - Math.cos(t) * r, y - Math.sin(t) * r);
      ctx.lineTo(x + Math.cos(t) * r, y + Math.sin(t) * r);
    }
    ctx.stroke();
  }
}

function paintMud(ctx: Ctx, w: number, h: number) {
  fill(ctx, w, h, "rgba(141,110,99,0.99)", "rgba(109,76,65,0.99)");
  for (const [x, y, k] of scatter(34, w, h, Math.random())) {
    ctx.fillStyle = k > 0.5 ? "rgba(93,64,55,0.7)" : "rgba(161,136,127,0.55)";
    ctx.beginPath();
    ctx.ellipse(x, y, 12 + k * 26, 8 + k * 14, k * 3, 0, Math.PI * 2);
    ctx.fill();
  }
  // 小泥點
  ctx.fillStyle = "rgba(78,52,46,0.6)";
  for (const [x, y, k] of scatter(50, w, h, Math.random())) circle(ctx, x, y, 2 + k * 4);
  // 往下滴的泥巴
  ctx.fillStyle = "rgba(93,64,55,0.85)";
  for (let i = 0; i < 7; i++) {
    const x = ((i + 0.5) / 7) * w + Math.random() * 20 - 10;
    const len = 20 + Math.random() * 40;
    ctx.fillRect(x - 4, 0, 8, len);
    circle(ctx, x, len, 6);
  }
}

const LEAF_COLORS = ["#FF7043", "#FFCA28", "#E64A19", "#FFA726", "#A1887F", "#F4511E"];

function paintLeaves(ctx: Ctx, w: number, h: number) {
  fill(ctx, w, h, "rgba(215,168,110,0.99)", "rgba(188,140,90,0.99)");
  const leaves = scatter(Math.round((w * h) / 900), w, h, Math.random());
  leaves.forEach(([x, y, k], i) => {
    const len = 22 + k * 20;
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(k * Math.PI * 2 + i);
    ctx.fillStyle = LEAF_COLORS[i % LEAF_COLORS.length];
    ctx.beginPath();
    ctx.moveTo(-len, 0);
    ctx.quadraticCurveTo(0, -len * 0.6, len, 0);
    ctx.quadraticCurveTo(0, len * 0.6, -len, 0);
    ctx.fill();
    ctx.strokeStyle = "rgba(93,64,55,0.5)";
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(-len - 5, 0);
    ctx.lineTo(len * 0.8, 0);
    ctx.stroke();
    ctx.restore();
  });
}

const PAINTERS: Record<CoverKind, (ctx: Ctx, w: number, h: number) => void> = {
  fog: paintFog,
  bubbles: paintBubbles,
  snow: paintSnow,
  mud: paintMud,
  leaves: paintLeaves,
};

/** 在 canvas 上畫一層新的遮蓋物（canvas 的像素大小在外面設好、座標已經換成 CSS px） */
export function paintCover(ctx: Ctx, kind: CoverKind, w: number, h: number): void {
  ctx.globalCompositeOperation = "source-over";
  ctx.clearRect(0, 0, w, h);
  PAINTERS[kind](ctx, w, h);
  // 中間一隻揮手的手，告訴寶寶可以擦（不用讀字）
  ctx.globalAlpha = 0.55;
  ctx.font = `${Math.round(Math.min(w, h) * 0.16)}px sans-serif`;
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillText("👋", w / 2, h / 2);
  ctx.globalAlpha = 1;
}
