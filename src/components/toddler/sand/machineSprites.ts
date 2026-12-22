/**
 * 沙子機關的圖：盤面、木板、水車、桶子、染色圈、倒沙的漏斗。
 * 呼叫前 ctx 已經平移、縮放成「一格 = 1」，所以座標直接用盤面的格子。
 */
import {
  BOARD_COLS,
  BOARD_ROWS,
  bucketRect,
  HOPPER_MOUTH,
  wheelBlades,
  WHEEL_GOAL,
  type Bucket,
  type BucketState,
  type Dyer,
  type Gate,
  type Hopper,
  type MachineParts,
  type Plank,
  type Wheel,
  type WheelState,
} from "@/lib/sand/machine";
import { SAND_COLORS } from "./sandPalette";
import { DYE_COLORS } from "./sandSprites";

type Ctx = CanvasRenderingContext2D;

const INK = "#1E2F5C";
export const BOARD_COLOR = "#2B5A86";
const dyeColor = (dye: number | undefined) => (dye ? DYE_COLORS[dye - 1] : SAND_COLORS[0]);

function line(ctx: Ctx, p: Plank, width: number, color: string) {
  ctx.strokeStyle = color;
  ctx.lineWidth = width;
  ctx.beginPath();
  ctx.moveTo(p.x1, p.y1);
  ctx.lineTo(p.x2, p.y2);
  ctx.stroke();
}

function dot(ctx: Ctx, x: number, y: number, r: number, color: string) {
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.arc(x, y, r, 0, Math.PI * 2);
  ctx.fill();
}

/** 盤面：釘了洞洞的藍色板子，外面一圈木框 */
export function drawBoard(ctx: Ctx) {
  ctx.fillStyle = "#B98A66";
  ctx.beginPath();
  ctx.roundRect(-3, -3, BOARD_COLS + 6, BOARD_ROWS + 6, 6);
  ctx.fill();
  ctx.fillStyle = BOARD_COLOR;
  ctx.beginPath();
  ctx.roundRect(0, 0, BOARD_COLS, BOARD_ROWS, 3);
  ctx.fill();
  ctx.fillStyle = "rgba(255,255,255,0.09)";
  ctx.beginPath();
  for (let y = 10; y < BOARD_ROWS; y += 10) {
    for (let x = 10; x < BOARD_COLS; x += 10) {
      ctx.moveTo(x + 0.7, y);
      ctx.arc(x, y, 0.7, 0, Math.PI * 2);
    }
  }
  ctx.fill();
}

/** 小朋友畫的木板；ghost 是還沒放下或提示用的半透明樣子 */
export function drawPlank(ctx: Ctx, p: Plank, ghost = false) {
  ctx.save();
  ctx.lineCap = "round";
  if (ghost) ctx.globalAlpha = 0.55;
  line(ctx, p, 3.4, "#8A5A34");
  line(ctx, { ...p, y1: p.y1 - 0.3, y2: p.y2 - 0.3 }, 2.4, "#F2A65A");
  for (const [x, y] of [[p.x1, p.y1], [p.x2, p.y2]]) {
    dot(ctx, x, y, 2, "#FFD54F");
    dot(ctx, x, y, 0.8, "#8A5A34");
  }
  ctx.restore();
}

/** 放不下的地方：紅色虛線 */
export function drawBadLine(ctx: Ctx, p: Plank) {
  ctx.save();
  ctx.lineCap = "round";
  ctx.setLineDash([3, 4]);
  line(ctx, p, 2, "#FF7B7B");
  ctx.restore();
}

/** 本來就在盤面上的木頭：灰色石條，看得出來拿不掉 */
function drawFixed(ctx: Ctx, p: Plank) {
  ctx.lineCap = "round";
  line(ctx, p, 3.2, "#7F93A8");
  line(ctx, { ...p, y1: p.y1 - 0.4, y2: p.y2 - 0.4 }, 1.8, "#C9D6E3");
}

/** 門：紅白條紋；open 從 0 到 1 慢慢縮回左邊的柱子 */
function drawGate(ctx: Ctx, g: Gate, open: number) {
  const k = 1 - open;
  if (k > 0.02) {
    const p = { ...g, x2: g.x1 + (g.x2 - g.x1) * k, y2: g.y1 + (g.y2 - g.y1) * k };
    ctx.save();
    ctx.lineCap = "round";
    line(ctx, p, 3.4, "#E5484D");
    ctx.lineCap = "butt";
    ctx.setLineDash([4, 4]);
    line(ctx, p, 2.2, "#FFFFFF");
    ctx.restore();
  }
  dot(ctx, g.x1, g.y1, 2.6, "#FFD54F");
  dot(ctx, g.x1, g.y1, 1.1, "#E5484D");
}

function drawWheel(ctx: Ctx, w: Wheel, s: WheelState) {
  // 進度：轉得越多，外圈越滿
  ctx.lineCap = "round";
  ctx.lineWidth = 1.6;
  ctx.strokeStyle = "rgba(255,255,255,0.22)";
  ctx.beginPath();
  ctx.arc(w.x, w.y, w.r + 2.6, 0, Math.PI * 2);
  ctx.stroke();
  const k = Math.min(1, s.turned / WHEEL_GOAL);
  if (k > 0) {
    ctx.strokeStyle = s.done ? "#6BE08E" : "#FFD54F";
    ctx.beginPath();
    ctx.arc(w.x, w.y, w.r + 2.6, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * k);
    ctx.stroke();
  }
  const colors = ["#FF7B7B", "#FFD54F", "#6BC6FF"];
  wheelBlades(w, s.angle).forEach((b, i) => {
    line(ctx, b, 3.2, INK);
    line(ctx, b, 2, colors[i % 3]);
  });
  dot(ctx, w.x, w.y, 4, INK);
  dot(ctx, w.x, w.y, 3.1, s.done ? "#6BE08E" : "#FFFFFF");
  if (s.done) {
    ctx.strokeStyle = INK;
    ctx.lineWidth = 0.9;
    ctx.beginPath();
    ctx.moveTo(w.x - 1.4, w.y);
    ctx.lineTo(w.x - 0.3, w.y + 1.2);
    ctx.lineTo(w.x + 1.6, w.y - 1.2);
    ctx.stroke();
  }
}

/** 桶子的後面（沙會蓋在上面）：半透明的桶身和目標顏色 */
function drawBucketBack(ctx: Ctx, b: Bucket) {
  const { c0, c1, r0, r1 } = bucketRect(b);
  ctx.save();
  ctx.globalAlpha = 0.3;
  ctx.fillStyle = dyeColor(b.dye);
  ctx.fillRect(c0, r0, c1 - c0 + 1, r1 - r0 + 1);
  ctx.restore();
}

/** 桶子的前面：桶邊、表情；滿了會笑、打勾 */
function drawBucketFront(ctx: Ctx, b: Bucket, s: BucketState, t: number) {
  const { c0, c1, r0, r1 } = bucketRect(b);
  const color = b.dye ? dyeColor(b.dye) : "#FF8A4C";
  ctx.save();
  if (s.done) {
    const hop = Math.abs(Math.sin(t * 7)) * 1.2;
    ctx.translate(0, -hop);
  }
  ctx.lineCap = "round";
  ctx.lineJoin = "round";
  for (const [width, stroke] of [[3.4, INK], [2.2, color]] as const) {
    ctx.strokeStyle = stroke;
    ctx.lineWidth = width;
    ctx.beginPath();
    ctx.moveTo(c0 + 1, r0 + 0.5);
    ctx.lineTo(c0 + 1, r1);
    ctx.lineTo(c1, r1);
    ctx.lineTo(c1, r0 + 0.5);
    ctx.stroke();
  }
  const cx = (c0 + c1 + 1) / 2;
  const cy = (r0 + r1) / 2 + 1;
  // 臉：空的時候張嘴等沙，滿了瞇眼笑
  ctx.strokeStyle = INK;
  ctx.fillStyle = INK;
  ctx.lineWidth = 1;
  if (s.done) {
    for (const dx of [-4.5, 4.5]) {
      ctx.beginPath();
      ctx.arc(cx + dx, cy - 0.5, 1.6, Math.PI, 0);
      ctx.stroke();
    }
    ctx.beginPath();
    ctx.arc(cx, cy + 1.5, 2.8, 0, Math.PI);
    ctx.fill();
  } else {
    for (const dx of [-4.5, 4.5]) {
      dot(ctx, cx + dx, cy - 1, 1.9, "#FFFFFF");
      dot(ctx, cx + dx, cy - 1.4, 1.1, INK);
    }
    dot(ctx, cx, cy + 3.4, 1.3 + Math.sin(t * 3) * 0.2, INK);
  }
  ctx.restore();
}

/** 染色圈：前後兩半，沙從中間穿過去 */
function drawDyer(ctx: Ctx, d: Dyer, front: boolean) {
  const color = dyeColor(d.dye);
  ctx.lineCap = "round";
  for (const [width, stroke] of [[4.4, INK], [3, color]] as const) {
    ctx.strokeStyle = stroke;
    ctx.lineWidth = width;
    ctx.beginPath();
    ctx.ellipse(d.x, d.y, d.w / 2 + 1, 4, 0, front ? 0 : Math.PI, front ? Math.PI : Math.PI * 2);
    ctx.stroke();
  }
  if (!front) return;
  ctx.fillStyle = "rgba(255,255,255,0.75)";
  for (const k of [-0.6, 0, 0.6]) {
    ctx.beginPath();
    ctx.arc(d.x + k * d.w * 0.5, d.y + 4 * Math.sqrt(1 - k * k), 0.7, 0, Math.PI * 2);
    ctx.fill();
  }
}

/** 上面倒沙的大漏斗 */
function drawHopper(ctx: Ctx, h: Hopper, pouring: boolean) {
  const color = dyeColor(h.dye);
  ctx.lineJoin = "round";
  ctx.beginPath();
  ctx.moveTo(h.x - 13, 1);
  ctx.lineTo(h.x + 13, 1);
  ctx.lineTo(h.x + 4, HOPPER_MOUTH - 1.5);
  ctx.lineTo(h.x - 4, HOPPER_MOUTH - 1.5);
  ctx.closePath();
  ctx.fillStyle = color;
  ctx.fill();
  ctx.strokeStyle = INK;
  ctx.lineWidth = 1.4;
  ctx.stroke();
  // 關起來的時候口上有一塊板子
  if (!pouring) {
    ctx.fillStyle = "#E5484D";
    ctx.beginPath();
    ctx.roundRect(h.x - 5.5, HOPPER_MOUTH - 2.4, 11, 2.6, 1.2);
    ctx.fill();
  }
}

export interface PartsLook {
  wheels: readonly WheelState[];
  buckets: readonly BucketState[];
  /** 每一扇門打開多少（0～1） */
  gates: readonly number[];
  pouring: boolean;
  t: number;
}

/** 還沒開始動的樣子（關卡縮圖用） */
export const restingLook = (parts: MachineParts): PartsLook => ({
  wheels: (parts.wheels ?? []).map(() => ({ angle: Math.PI / 12, speed: 0, turned: 0, done: false })),
  buckets: parts.buckets.map(() => ({ fill: 0, done: false })),
  gates: (parts.gates ?? []).map(() => 0),
  pouring: true,
  t: 0,
});

/** 畫在沙後面的零件 */
export function drawPartsBack(ctx: Ctx, parts: MachineParts) {
  parts.buckets.forEach((b) => drawBucketBack(ctx, b));
  parts.dyers?.forEach((d) => drawDyer(ctx, d, false));
}

/** 畫在沙前面的零件 */
export function drawPartsFront(ctx: Ctx, parts: MachineParts, look: PartsLook) {
  parts.fixed?.forEach((p) => drawFixed(ctx, p));
  parts.gates?.forEach((g, i) => drawGate(ctx, g, look.gates[i] ?? 0));
  parts.wheels?.forEach((w, i) => drawWheel(ctx, w, look.wheels[i]));
  parts.buckets.forEach((b, i) => drawBucketFront(ctx, b, look.buckets[i], look.t));
  parts.dyers?.forEach((d) => drawDyer(ctx, d, true));
  parts.hoppers.forEach((h) => drawHopper(ctx, h, look.pouring));
}
