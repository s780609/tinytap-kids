/**
 * 沙畫的圖：沙的光影、木盤、從上往下看的擺飾、工具。
 * 呼叫前 ctx 已經平移、縮放成「一格 = 1」，座標直接用盤子的格子。
 */
import { SAND_DYES } from "@/lib/sand/bottle";
import { propInfo, RAKE_TINES, TRAY_COLS, TRAY_ROWS, type Area, type Pen, type Prop, type PropId, type Zen } from "@/lib/sand/zen";

type Ctx = CanvasRenderingContext2D;

const INK = "#1E2F5C";
export const FRAME = 7;
export const NATURAL_SAND = "#E9CFA0";

const BASE = [NATURAL_SAND, ...SAND_DYES.map((d) => d.hex)].map((hex) => {
  const v = parseInt(hex.slice(1), 16);
  return [(v >> 16) & 255, (v >> 8) & 255, v & 255];
});
/** 每一格固定的明暗，看起來才一粒一粒的 */
const GRAIN = Float32Array.from({ length: TRAY_COLS * TRAY_ROWS }, () => (Math.random() - 0.5) * 0.13);
/** 光從左上照過來：斜坡朝著光就亮、背著光就暗 */
const LIGHT = 0.6;

/** 把 area 裡的沙重新上光影，寫進 image */
export function shadeSand(z: Zen, image: ImageData, area: Area): void {
  const { height, color } = z;
  const px = image.data;
  for (let r = area.r0; r <= area.r1; r++) {
    for (let c = area.c0; c <= area.c1; c++) {
      const i = r * TRAY_COLS + c;
      const left = c > 0 ? height[i - 1] : height[i];
      const right = c < TRAY_COLS - 1 ? height[i + 1] : height[i];
      const up = r > 0 ? height[i - TRAY_COLS] : height[i];
      const down = r < TRAY_ROWS - 1 ? height[i + TRAY_COLS] : height[i];
      const lit = (right - left + (down - up) * 1.15) * LIGHT;
      const k = 1 + Math.max(-0.42, Math.min(0.24, lit)) + (height[i] - 1) * 0.13 + GRAIN[i];
      const [cr, cg, cb] = BASE[color[i]];
      const o = i * 4;
      px[o] = cr * k;
      px[o + 1] = cg * k;
      px[o + 2] = cb * k;
      px[o + 3] = 255;
    }
  }
}

export function drawTray(ctx: Ctx) {
  ctx.fillStyle = "rgba(40,60,50,0.22)";
  ctx.beginPath();
  ctx.roundRect(-FRAME, -FRAME + 4, TRAY_COLS + FRAME * 2, TRAY_ROWS + FRAME * 2, 12);
  ctx.fill();
  ctx.fillStyle = "#A8744A";
  ctx.beginPath();
  ctx.roundRect(-FRAME, -FRAME, TRAY_COLS + FRAME * 2, TRAY_ROWS + FRAME * 2, 12);
  ctx.fill();
  ctx.strokeStyle = "#C99563";
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.roundRect(-FRAME + 2, -FRAME + 2, TRAY_COLS + FRAME * 2 - 4, TRAY_ROWS + FRAME * 2 - 4, 10);
  ctx.stroke();
}

/** 木框落在沙上的影子 */
export function drawTrayShade(ctx: Ctx) {
  ctx.fillStyle = "rgba(70,40,15,0.22)";
  ctx.fillRect(0, 0, TRAY_COLS, 3);
  ctx.fillRect(0, 3, 3, TRAY_ROWS - 3);
}

function blob(ctx: Ctx, rx: number, ry: number, bumps: readonly number[]) {
  const n = bumps.length;
  const at = (k: number) => {
    const a = (k / n) * Math.PI * 2;
    return [Math.cos(a) * rx * bumps[k % n], Math.sin(a) * ry * bumps[k % n]] as const;
  };
  ctx.beginPath();
  for (let k = 0; k <= n; k++) {
    const [x, y] = at(k);
    const [nx, ny] = at(k + 1);
    if (k === 0) ctx.moveTo((x + nx) / 2, (y + ny) / 2);
    else ctx.quadraticCurveTo(x, y, (x + nx) / 2, (y + ny) / 2);
  }
  ctx.closePath();
}

/** lift 是拿在手上的程度（0～1）：影子變遠、變大一點 */
export function drawProp(ctx: Ctx, p: Prop, lift = 0) {
  const { rx, ry } = propInfo(p.id);
  ctx.save();
  ctx.translate(p.x, p.y);
  ctx.fillStyle = "rgba(70,40,15,0.3)";
  ctx.beginPath();
  ctx.ellipse(2.5 + lift * 6, 3.5 + lift * 8, rx, ry, p.id === "leaf" ? p.turn : 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.scale(1 + lift * 0.12, 1 + lift * 0.12);
  // 石頭的亮面永遠朝左上，不跟著轉
  if (p.id === "stone" || p.id === "rock") drawStone(ctx, rx, ry, p.id === "rock");
  else {
    ctx.rotate(p.turn);
    DRAW[p.id](ctx, rx);
  }
  ctx.restore();
}

function drawStone(ctx: Ctx, rx: number, ry: number, big: boolean) {
  const bumps = big ? [1, 0.94, 1.04, 0.97, 1.02, 0.95, 1.05] : [1, 1.03, 0.96, 1.02, 0.97, 1.03];
  ctx.fillStyle = big ? "#6F7E8C" : "#8E9BA6";
  ctx.strokeStyle = INK;
  ctx.lineWidth = 1.8;
  blob(ctx, rx, ry, bumps);
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = big ? "#8F9DA9" : "#B1BCC5";
  ctx.save();
  ctx.translate(-rx * 0.14, -ry * 0.18);
  blob(ctx, rx * 0.72, ry * 0.66, bumps);
  ctx.fill();
  ctx.restore();
  ctx.fillStyle = "rgba(255,255,255,0.55)";
  ctx.beginPath();
  ctx.ellipse(-rx * 0.36, -ry * 0.42, rx * 0.24, ry * 0.15, -0.4, 0, Math.PI * 2);
  ctx.fill();
}

const DRAW: Record<Exclude<PropId, "stone" | "rock">, (ctx: Ctx, r: number) => void> = {
  shell(ctx, r) {
    ctx.lineJoin = "round";
    ctx.strokeStyle = INK;
    ctx.lineWidth = 1.7;
    ctx.fillStyle = "#FFB3A0";
    ctx.beginPath();
    ctx.moveTo(-3, r * 0.82);
    for (let k = 0; k <= 6; k++) {
      const a = Math.PI * (1.08 + (k / 6) * 0.84);
      const m = Math.PI * (1.08 + ((k - 0.5) / 6) * 0.84);
      const x = Math.cos(a) * r;
      const y = r * 0.3 + Math.sin(a) * r * 1.15;
      if (k === 0) ctx.lineTo(x, y);
      else ctx.quadraticCurveTo(Math.cos(m) * r * 1.2, r * 0.3 + Math.sin(m) * r * 1.38, x, y);
    }
    ctx.lineTo(3, r * 0.82);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.strokeStyle = "#E8745F";
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    for (const a of [-0.62, -0.3, 0, 0.3, 0.62]) {
      ctx.moveTo(a * 4, r * 0.6);
      ctx.lineTo(Math.sin(a * 1.5) * r * 0.86, r * 0.3 - Math.cos(a * 1.5) * r * 0.98);
    }
    ctx.stroke();
  },
  starfish(ctx, r) {
    ctx.beginPath();
    for (let k = 0; k < 5; k++) {
      const a = -Math.PI / 2 + (k * Math.PI * 2) / 5;
      const m = a + Math.PI / 5;
      if (k === 0) ctx.moveTo(Math.cos(a - 0.12) * r, Math.sin(a - 0.12) * r);
      else ctx.lineTo(Math.cos(a - 0.12) * r, Math.sin(a - 0.12) * r);
      ctx.quadraticCurveTo(Math.cos(a) * r * 1.14, Math.sin(a) * r * 1.14, Math.cos(a + 0.12) * r, Math.sin(a + 0.12) * r);
      ctx.lineTo(Math.cos(m) * r * 0.46, Math.sin(m) * r * 0.46);
    }
    ctx.closePath();
    ctx.lineJoin = "round";
    ctx.fillStyle = "#FF8A4C";
    ctx.strokeStyle = INK;
    ctx.lineWidth = 1.8;
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = "#FFD0A8";
    for (let k = 0; k < 5; k++) {
      const a = -Math.PI / 2 + (k * Math.PI * 2) / 5;
      for (const d of [0.32, 0.56, 0.78]) {
        ctx.beginPath();
        ctx.arc(Math.cos(a) * r * d, Math.sin(a) * r * d, 1.7 - d * 0.9, 0, Math.PI * 2);
        ctx.fill();
      }
    }
  },
  leaf(ctx, r) {
    ctx.fillStyle = "#5CB85C";
    ctx.strokeStyle = INK;
    ctx.lineWidth = 1.7;
    ctx.lineCap = "round";
    ctx.beginPath();
    ctx.moveTo(-r * 0.8, 0);
    ctx.quadraticCurveTo(-r * 0.1, -r * 0.82, r, 0);
    ctx.quadraticCurveTo(-r * 0.1, r * 0.82, -r * 0.8, 0);
    ctx.fill();
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(-r * 1.1, 0);
    ctx.lineTo(-r * 0.8, 0);
    ctx.stroke();
    ctx.strokeStyle = "#A5E0A0";
    ctx.lineWidth = 1.1;
    ctx.beginPath();
    ctx.moveTo(-r * 0.7, 0);
    ctx.lineTo(r * 0.8, 0);
    for (const x of [-0.35, 0, 0.35]) {
      ctx.moveTo(r * x, 0);
      ctx.lineTo(r * (x + 0.2), -r * 0.22);
      ctx.moveTo(r * x, 0);
      ctx.lineTo(r * (x + 0.2), r * 0.22);
    }
    ctx.stroke();
  },
  bloom(ctx, r) {
    ctx.fillStyle = "#FF9CC4";
    ctx.strokeStyle = INK;
    ctx.lineWidth = 1.6;
    for (const fill of [false, true]) {
      for (let k = 0; k < 5; k++) {
        const a = -Math.PI / 2 + (k * Math.PI * 2) / 5;
        ctx.beginPath();
        ctx.ellipse(Math.cos(a) * r * 0.55, Math.sin(a) * r * 0.55, r * 0.48, r * 0.38, a, 0, Math.PI * 2);
        if (fill) ctx.fill();
        else ctx.stroke();
      }
    }
    ctx.fillStyle = "#FFD54F";
    ctx.beginPath();
    ctx.arc(0, 0, r * 0.28, 0, Math.PI * 2);
    ctx.fill();
    ctx.lineWidth = 1.2;
    ctx.stroke();
  },
};

/** 手上的工具，(dx, dy) 是耙子朝的方向 */
export function drawPen(ctx: Ctx, pen: Pen, x: number, y: number, dx: number, dy: number) {
  if (pen === "finger") return;
  ctx.save();
  ctx.translate(x, y);
  ctx.lineCap = "round";
  const line = (x1: number, y1: number, x2: number, y2: number, width: number, color: string) => {
    for (const [w, c] of [[width + 2.6, INK], [width, color]] as const) {
      ctx.strokeStyle = c;
      ctx.lineWidth = w;
      ctx.beginPath();
      ctx.moveTo(x1, y1);
      ctx.lineTo(x2, y2);
      ctx.stroke();
    }
  };
  if (pen === "stick") line(0, 0, 26, -44, 4.4, "#F2A65A");
  else if (pen === "rake") {
    // 柄永遠往上伸，手才不會把盤子遮住
    const flip = dy > 0 ? 1 : -1;
    ctx.rotate(Math.atan2(dy * flip, dx * flip) - Math.PI / 2);
    line(0, -8, 0, -62, 4, "#F2A65A");
    for (const t of RAKE_TINES) line(t, -7, t, 0, 1.6, "#FFD54F");
    line(RAKE_TINES[0] - 1, -8, RAKE_TINES[4] + 1, -8, 4, "#FF8A4C");
  } else {
    line(0, -10, 0, -52, 5, "#F2A65A");
    ctx.fillStyle = "#6BC6FF";
    ctx.strokeStyle = INK;
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.roundRect(-16, -14, 32, 9, 3);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = "#FFF4DC";
    ctx.beginPath();
    ctx.roundRect(-15, -5, 30, 9, 2);
    ctx.fill();
    ctx.stroke();
  }
  ctx.restore();
}
