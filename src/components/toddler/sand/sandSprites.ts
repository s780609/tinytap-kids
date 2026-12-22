/**
 * 玩沙沙裡用 Canvas 路徑畫的小圖：裝飾、螃蟹、澆水壺、雲和太陽。
 * 全部以 CSS px 為單位，呼叫前 ctx 已經套好 dpr 的縮放。
 */

import type { ToolProfile } from "@/lib/sand/sandGrid";
import type { ToyKind } from "@/lib/sand/sandToys";

type Ctx = CanvasRenderingContext2D;

const OUTLINE = "rgba(93, 64, 55, 0.55)";

function star(ctx: Ctx, cx: number, cy: number, outer: number, inner: number, points: number, rot: number) {
  ctx.beginPath();
  for (let k = 0; k < points * 2; k++) {
    const a = rot + (k * Math.PI) / points;
    const rad = k % 2 === 0 ? outer : inner;
    const x = cx + Math.cos(a) * rad;
    const y = cy + Math.sin(a) * rad;
    if (k === 0) ctx.moveTo(x, y);
    else ctx.lineTo(x, y);
  }
  ctx.closePath();
}

/** 四角的小亮光 */
export function drawSparkle(ctx: Ctx, x: number, y: number, size: number, color: string, alpha: number) {
  ctx.save();
  ctx.globalAlpha = Math.max(0, Math.min(1, alpha));
  ctx.fillStyle = color;
  star(ctx, x, y, size, size * 0.32, 4, 0);
  ctx.fill();
  ctx.restore();
}

/**
 * 畫一個裝飾：(x, bottom) 是底部中心，w × h 是它佔的大小（px）。
 * t 是秒數，用來讓旗子飄、寶石閃。
 */
export function drawToy(ctx: Ctx, kind: ToyKind, x: number, bottom: number, w: number, h: number, t: number) {
  ctx.save();
  ctx.translate(x, bottom);
  ctx.lineJoin = "round";
  ctx.lineCap = "round";
  ctx.lineWidth = 1.5;
  ctx.strokeStyle = OUTLINE;
  const hw = w / 2;

  if (kind === "shell") {
    // 扇貝：底部收成一個小樞紐，往上張開
    ctx.fillStyle = "#FFCCBC";
    ctx.beginPath();
    ctx.moveTo(-hw * 0.3, 0);
    ctx.quadraticCurveTo(-hw * 1.15, -h * 0.35, -hw * 0.78, -h * 0.8);
    ctx.quadraticCurveTo(0, -h * 1.22, hw * 0.78, -h * 0.8);
    ctx.quadraticCurveTo(hw * 1.15, -h * 0.35, hw * 0.3, 0);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.strokeStyle = "rgba(216, 67, 21, 0.45)";
    ctx.lineWidth = 1.2;
    for (const k of [-0.62, -0.31, 0, 0.31, 0.62]) {
      ctx.beginPath();
      ctx.moveTo(k * hw * 0.3, -h * 0.08);
      ctx.lineTo(k * hw * 1.15, -h * (0.92 - Math.abs(k) * 0.22));
      ctx.stroke();
    }
  } else if (kind === "starfish") {
    ctx.fillStyle = "#FFA726";
    star(ctx, 0, -h * 0.5, h * 0.56, h * 0.26, 5, -Math.PI / 2);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = "#FFE0B2";
    for (let k = 0; k < 5; k++) {
      const a = -Math.PI / 2 + (k * Math.PI * 2) / 5;
      ctx.beginPath();
      ctx.arc(Math.cos(a) * h * 0.27, -h * 0.5 + Math.sin(a) * h * 0.27, 1.3, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.beginPath();
    ctx.arc(0, -h * 0.5, 1.6, 0, Math.PI * 2);
    ctx.fill();
  } else if (kind === "stone") {
    ctx.fillStyle = "#B0BEC5";
    ctx.beginPath();
    ctx.moveTo(-hw, 0);
    ctx.quadraticCurveTo(-hw * 1.05, -h * 0.75, -hw * 0.35, -h * 0.98);
    ctx.quadraticCurveTo(hw * 0.5, -h * 1.12, hw * 0.92, -h * 0.5);
    ctx.quadraticCurveTo(hw * 1.1, -h * 0.1, hw * 0.85, 0);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.strokeStyle = "rgba(255,255,255,0.7)";
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(-hw * 0.55, -h * 0.62);
    ctx.quadraticCurveTo(-hw * 0.3, -h * 0.84, hw * 0.05, -h * 0.84);
    ctx.stroke();
  } else if (kind === "flag") {
    // 旗桿插在沙裡，旗面隨時間飄
    const wave = Math.sin(t * 3) * hw * 0.12;
    ctx.strokeStyle = "#8D6E63";
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(-hw * 0.7, 0);
    ctx.lineTo(-hw * 0.7, -h);
    ctx.stroke();
    ctx.lineWidth = 1.5;
    ctx.strokeStyle = OUTLINE;
    ctx.fillStyle = "#EF5350";
    ctx.beginPath();
    ctx.moveTo(-hw * 0.7, -h);
    ctx.quadraticCurveTo(0, -h * 0.98 + wave, hw * 1.05, -h * 0.8 + wave);
    ctx.quadraticCurveTo(0, -h * 0.72 - wave, -hw * 0.7, -h * 0.58);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = "#FFD54F";
    ctx.beginPath();
    ctx.arc(-hw * 0.7, -h, 2.2, 0, Math.PI * 2);
    ctx.fill();
  } else {
    // 寶石：上寬下尖的切面寶石
    const top = -h;
    const girdle = -h * 0.66;
    ctx.fillStyle = "#4FC3F7";
    ctx.beginPath();
    ctx.moveTo(-hw * 0.55, top);
    ctx.lineTo(hw * 0.55, top);
    ctx.lineTo(hw, girdle);
    ctx.lineTo(0, 0);
    ctx.lineTo(-hw, girdle);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = "#B3E5FC";
    ctx.beginPath();
    ctx.moveTo(-hw * 0.55, top);
    ctx.lineTo(hw * 0.55, top);
    ctx.lineTo(hw * 0.35, girdle);
    ctx.lineTo(-hw * 0.35, girdle);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = "#0288D1";
    ctx.beginPath();
    ctx.moveTo(hw * 0.35, girdle);
    ctx.lineTo(hw, girdle);
    ctx.lineTo(0, 0);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = "rgba(1, 87, 155, 0.6)";
    ctx.beginPath();
    ctx.moveTo(-hw * 0.55, top);
    ctx.lineTo(hw * 0.55, top);
    ctx.lineTo(hw, girdle);
    ctx.lineTo(0, 0);
    ctx.lineTo(-hw, girdle);
    ctx.closePath();
    ctx.stroke();
    drawSparkle(ctx, hw * 0.6, top - 1, 4, "#FFFFFF", 0.5 + 0.5 * Math.sin(t * 5));
  }
  ctx.restore();
}

/**
 * 畫螃蟹：(x, foot) 是腳底中心，size 是身體寬度（px）。
 * phase 讓腳輪流動，lift 是跳起來的高度（px）。
 */
export function drawCrab(ctx: Ctx, x: number, foot: number, size: number, phase: number, lift: number) {
  const bw = size / 2;
  const bh = size * 0.3;
  ctx.save();
  ctx.translate(x, foot - lift);
  ctx.lineCap = "round";
  ctx.lineJoin = "round";

  // 腳：左右各三隻，輪流踩
  ctx.strokeStyle = "#D84315";
  ctx.lineWidth = 2;
  for (const side of [-1, 1]) {
    for (let k = 0; k < 3; k++) {
      const swing = Math.sin(phase * 2.4 + k * 2.1 + (side > 0 ? 1 : 0)) * 2;
      const hipX = side * bw * (0.45 + k * 0.2);
      ctx.beginPath();
      ctx.moveTo(hipX, -bh * 0.9);
      ctx.lineTo(hipX + side * 5, -bh * 0.5);
      ctx.lineTo(hipX + side * 6 + swing, 0);
      ctx.stroke();
    }
  }

  // 螯
  ctx.fillStyle = "#FF7043";
  ctx.strokeStyle = "rgba(191, 54, 12, 0.7)";
  ctx.lineWidth = 1.5;
  const wave = Math.sin(phase * 1.3) * 0.25;
  for (const side of [-1, 1]) {
    ctx.save();
    ctx.translate(side * bw * 1.05, -bh * 2.1);
    ctx.rotate(side * (0.5 + wave));
    ctx.beginPath();
    ctx.ellipse(0, 0, size * 0.17, size * 0.13, 0, 0.5, Math.PI * 2 - 0.5);
    ctx.lineTo(0, 0);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.restore();
    ctx.beginPath();
    ctx.moveTo(side * bw * 0.75, -bh * 1.4);
    ctx.lineTo(side * bw * 1.0, -bh * 1.9);
    ctx.strokeStyle = "#D84315";
    ctx.lineWidth = 2.5;
    ctx.stroke();
    ctx.strokeStyle = "rgba(191, 54, 12, 0.7)";
    ctx.lineWidth = 1.5;
  }

  // 身體
  ctx.fillStyle = "#FF7043";
  ctx.beginPath();
  ctx.ellipse(0, -bh * 1.25, bw, bh, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = "rgba(255,255,255,0.3)";
  ctx.beginPath();
  ctx.ellipse(-bw * 0.3, -bh * 1.55, bw * 0.4, bh * 0.3, -0.2, 0, Math.PI * 2);
  ctx.fill();

  // 眼睛（長在小柄上）
  for (const side of [-1, 1]) {
    const ex = side * bw * 0.32;
    const ey = -bh * 2.55;
    ctx.strokeStyle = "#D84315";
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(ex, -bh * 2);
    ctx.lineTo(ex, ey);
    ctx.stroke();
    ctx.fillStyle = "#FFFFFF";
    ctx.beginPath();
    ctx.arc(ex, ey, size * 0.09, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = "#3E2723";
    ctx.beginPath();
    ctx.arc(ex, ey, size * 0.045, 0, Math.PI * 2);
    ctx.fill();
  }

  // 微笑
  ctx.strokeStyle = "rgba(62, 39, 35, 0.7)";
  ctx.lineWidth = 1.3;
  ctx.beginPath();
  ctx.arc(0, -bh * 1.3, bw * 0.28, 0.2 * Math.PI, 0.8 * Math.PI);
  ctx.stroke();
  ctx.restore();
}

/** 澆水壺：壺嘴朝右下，(x, y) 是出水口 */
export function drawWateringCan(ctx: Ctx, x: number, y: number) {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(0.45);
  ctx.lineJoin = "round";
  ctx.lineCap = "round";
  ctx.strokeStyle = "rgba(1, 87, 155, 0.6)";
  ctx.lineWidth = 2;
  // 壺嘴
  ctx.fillStyle = "#4FC3F7";
  ctx.beginPath();
  ctx.moveTo(-4, -3);
  ctx.lineTo(-30, -20);
  ctx.lineTo(-30, -10);
  ctx.lineTo(-6, 5);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();
  // 蓮蓬頭
  ctx.fillStyle = "#0288D1";
  ctx.beginPath();
  ctx.ellipse(-2, 1, 4, 8, -0.55, 0, Math.PI * 2);
  ctx.fill();
  // 壺身
  ctx.fillStyle = "#29B6F6";
  ctx.beginPath();
  ctx.roundRect(-58, -34, 30, 34, 6);
  ctx.fill();
  ctx.stroke();
  // 提把
  ctx.lineWidth = 4;
  ctx.strokeStyle = "#0288D1";
  ctx.beginPath();
  ctx.arc(-58, -17, 12, Math.PI * 0.5, Math.PI * 1.5);
  ctx.stroke();
  ctx.restore();
}

/** 染色沙的顏色（第 1～3 種） */
export const DYE_COLORS = ["#F2799F", "#3FB8AF", "#9C7BEA"];

/** 裝沙的小桶，正著放，(x, y) 是桶子中心，s 是桶高；dyed 是彩色沙 */
export function drawPail(ctx: Ctx, x: number, y: number, s: number, dyed: boolean) {
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(s / 40, s / 40);
  ctx.lineJoin = "round";
  ctx.lineCap = "round";
  // 沙尖
  const tops = dyed ? DYE_COLORS : ["#E9CB96", "#F3DCAE", "#E9CB96"];
  tops.forEach((c, i) => {
    ctx.fillStyle = c;
    ctx.beginPath();
    ctx.ellipse((i - 1) * 9, -13, 10, i === 1 ? 10 : 7, 0, Math.PI, Math.PI * 2);
    ctx.fill();
  });
  ctx.fillStyle = "#F2545B";
  ctx.beginPath();
  ctx.moveTo(-19, -13);
  ctx.lineTo(19, -13);
  ctx.lineTo(14, 17);
  ctx.quadraticCurveTo(13.5, 20, 10, 20);
  ctx.lineTo(-10, 20);
  ctx.quadraticCurveTo(-13.5, 20, -14, 17);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = "#FFCA3A";
  star(ctx, 0, 4, 8, 3.8, 5, -Math.PI / 2);
  ctx.fill();
  ctx.fillStyle = "#C23540";
  ctx.beginPath();
  ctx.roundRect(-21, -15, 42, 5, 2.5);
  ctx.fill();
  ctx.restore();
}

/** 正在倒的桶子：桶口朝下對著 (x, y) */
export function drawPouringPail(ctx: Ctx, x: number, y: number, dyed: boolean) {
  ctx.save();
  ctx.translate(x - 20, y - 22);
  ctx.rotate((118 * Math.PI) / 180);
  drawPail(ctx, 0, 0, 46, dyed);
  ctx.restore();
}

/** 挖沙的圓鏟：鏟面是 (x, y) 半徑 r 的圓（跟真正推沙的範圍一樣大），柄往右上 */
export function drawShovel(ctx: Ctx, x: number, y: number, r: number) {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(Math.PI / 4);
  ctx.lineCap = "round";
  ctx.strokeStyle = "#FFCA3A";
  ctx.lineWidth = r * 0.36;
  ctx.beginPath();
  ctx.moveTo(0, -r * 0.8);
  ctx.lineTo(0, -r * 2.3);
  ctx.moveTo(-r * 0.55, -r * 2.4);
  ctx.lineTo(r * 0.55, -r * 2.4);
  ctx.stroke();
  ctx.fillStyle = "rgba(61, 139, 253, 0.82)";
  ctx.beginPath();
  ctx.arc(0, 0, r, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = "rgba(255, 255, 255, 0.75)";
  ctx.lineWidth = Math.max(1.5, r * 0.13);
  ctx.beginPath();
  ctx.arc(0, 0, r * 0.68, Math.PI * 0.95, Math.PI * 1.45);
  ctx.stroke();
  ctx.restore();
}

/** 模具剖面：外側是杯壁，底緣在 y，凹槽沿 profile 描出（透明，看得到沙填進去） */
export function drawMold(ctx: Ctx, tool: ToolProfile, x: number, y: number, wall: number) {
  const hw = tool.halfWidth;
  const top = y - tool.bodyHeight;
  ctx.save();
  ctx.lineJoin = "round";
  // 把手
  ctx.fillStyle = tool.color;
  ctx.strokeStyle = "rgba(0,0,0,0.2)";
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.roundRect(x - 16, top - 16, 32, 22, 9);
  ctx.fill();
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(x - hw - wall, y);
  ctx.lineTo(x - hw - wall, top + 8);
  ctx.quadraticCurveTo(x - hw - wall, top, x - hw - wall + 8, top);
  ctx.lineTo(x + hw + wall - 8, top);
  ctx.quadraticCurveTo(x + hw + wall, top, x + hw + wall, top + 8);
  ctx.lineTo(x + hw + wall, y);
  ctx.lineTo(x + hw, y);
  for (let dx = hw; dx >= -hw; dx -= 2) ctx.lineTo(x + dx, y + tool.profile(dx));
  ctx.lineTo(x - hw, y);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = "rgba(255,255,255,0.35)";
  ctx.beginPath();
  ctx.roundRect(x - hw, top + 4, hw * 2, 5, 2.5);
  ctx.fill();
  ctx.restore();
}

/** 天上的彩虹，(cx, cy) 是圓心 */
export function drawRainbow(ctx: Ctx, cx: number, cy: number, radius: number, alpha: number) {
  const band = radius * 0.075;
  ctx.save();
  ctx.globalAlpha = Math.max(0, alpha) * 0.85;
  ctx.lineWidth = band + 0.5;
  ["#F2545B", "#FF8A3D", "#FFCA3A", "#38B36A", "#3D8BFD", "#8465E8"].forEach((color, i) => {
    ctx.strokeStyle = color;
    ctx.beginPath();
    ctx.arc(cx, cy, radius - i * band, Math.PI, Math.PI * 2);
    ctx.stroke();
  });
  ctx.restore();
}

/** 雲：rain 是 0～1，下雨時顏色變深 */
export function drawCloud(ctx: Ctx, cx: number, cy: number, s: number, rain: number) {
  const mix = (a: number, b: number) => Math.round(a + (b - a) * rain);
  ctx.fillStyle = `rgba(${mix(255, 144)}, ${mix(255, 164)}, ${mix(255, 190)}, 0.95)`;
  ctx.beginPath();
  ctx.arc(cx, cy, 16 * s, 0, Math.PI * 2);
  ctx.arc(cx + 18 * s, cy - 8 * s, 20 * s, 0, Math.PI * 2);
  ctx.arc(cx + 40 * s, cy, 16 * s, 0, Math.PI * 2);
  ctx.rect(cx, cy, 40 * s, 16 * s);
  ctx.fill();
}

/** 太陽：t 是秒數（光暈慢慢呼吸），shine 是 0～1（被點到時放出光芒） */
export function drawSun(ctx: Ctx, cx: number, cy: number, t: number, shine: number) {
  const pulse = 1 + 0.05 * Math.sin(t * 1.6) + 0.25 * shine;
  if (shine > 0) {
    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate(t * 0.8);
    ctx.fillStyle = `rgba(255, 213, 79, ${0.7 * shine})`;
    star(ctx, 0, 0, 68, 40, 12, 0);
    ctx.fill();
    ctx.restore();
  }
  ctx.fillStyle = "rgba(255, 224, 130, 0.45)";
  ctx.beginPath();
  ctx.arc(cx, cy, 46 * pulse, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = shine > 0 ? "#FFD54F" : "#FFE082";
  ctx.beginPath();
  ctx.arc(cx, cy, 30, 0, Math.PI * 2);
  ctx.fill();
}
