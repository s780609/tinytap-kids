/**
 * 賽車的美術：車子、路上的東西、五種場景的地面與路面，全部用 Canvas 畫。
 * 這裡的函式都以「邏輯單位」作畫（路寬 ROAD_W），縮放由呼叫的人先設好 transform。
 */
import { rand } from "@/lib/tank/rng";
import { ROAD_W } from "@/lib/racing/constants";
import type { ItemKind, TrackId } from "@/lib/racing/constants";
import type { CarDef } from "@/lib/racing/cars";

type Ctx = CanvasRenderingContext2D;
type Rng = { seed: number };

const TAU = Math.PI * 2;

function disc(ctx: Ctx, x: number, y: number, r: number, fill: string): void {
  ctx.fillStyle = fill;
  ctx.beginPath();
  ctx.arc(x, y, r, 0, TAU);
  ctx.fill();
}

function oval(ctx: Ctx, x: number, y: number, rx: number, ry: number, fill: string, rot = 0): void {
  ctx.fillStyle = fill;
  ctx.beginPath();
  ctx.ellipse(x, y, rx, ry, rot, 0, TAU);
  ctx.fill();
}

function box(ctx: Ctx, x: number, y: number, w: number, h: number, r: number, fill: string): void {
  ctx.fillStyle = fill;
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, r);
  ctx.fill();
}

function starPath(ctx: Ctx, x: number, y: number, outer: number, inner: number, points = 5, rot = -Math.PI / 2): void {
  ctx.beginPath();
  for (let i = 0; i < points * 2; i++) {
    const r = i % 2 === 0 ? outer : inner;
    const a = rot + (i * Math.PI) / points;
    if (i === 0) ctx.moveTo(x + Math.cos(a) * r, y + Math.sin(a) * r);
    else ctx.lineTo(x + Math.cos(a) * r, y + Math.sin(a) * r);
  }
  ctx.closePath();
}

export function drawStar(ctx: Ctx, x: number, y: number, r: number, fill: string, rot = -Math.PI / 2): void {
  ctx.fillStyle = fill;
  starPath(ctx, x, y, r, r * 0.48, 5, rot);
  ctx.fill();
}

// ---------- 車子（車頭朝上，中心在原點，約 50 × 62） ----------

function wheels(ctx: Ctx, halfW: number, front: number, back: number, w = 9, h = 17): void {
  ctx.fillStyle = "#2B2B2B";
  for (const y of [front, back]) {
    ctx.beginPath();
    ctx.roundRect(-halfW - w / 2, y - h / 2, w, h, 3);
    ctx.roundRect(halfW - w / 2, y - h / 2, w, h, 3);
    ctx.fill();
  }
}

function headlights(ctx: Ctx, y: number, dx: number): void {
  disc(ctx, -dx, y, 4, "#FFF59D");
  disc(ctx, dx, y, 4, "#FFF59D");
}

function tailLights(ctx: Ctx, y: number, dx: number): void {
  box(ctx, -dx - 4, y - 2, 8, 4, 2, "#FF5252");
  box(ctx, dx - 4, y - 2, 8, 4, 2, "#FF5252");
}

const GLASS = "#B3E5FC";

export function drawCar(ctx: Ctx, car: Pick<CarDef, "style" | "body" | "dark" | "accent">): void {
  const { body, dark, accent } = car;
  ctx.lineJoin = "round";
  switch (car.style) {
    case "sport": {
      wheels(ctx, 25, -17, 19);
      box(ctx, -22, 24, 44, 7, 3, dark);
      box(ctx, -25, -31, 50, 60, 10, body);
      box(ctx, -4, -31, 8, 60, 0, accent);
      box(ctx, -17, -12, 34, 26, 7, dark);
      box(ctx, -14, -9, 28, 9, 3, GLASS);
      headlights(ctx, -26, 15);
      tailLights(ctx, 26, 15);
      break;
    }
    case "truck": {
      wheels(ctx, 25, -18, 20);
      box(ctx, -25, -6, 50, 37, 5, dark);
      box(ctx, -21, -2, 42, 29, 3, accent);
      ctx.strokeStyle = "rgba(0,0,0,0.18)";
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(-7, -2);
      ctx.lineTo(-7, 27);
      ctx.moveTo(7, -2);
      ctx.lineTo(7, 27);
      ctx.stroke();
      box(ctx, -25, -32, 50, 30, 9, body);
      box(ctx, -18, -22, 36, 16, 5, dark);
      box(ctx, -15, -20, 30, 7, 3, GLASS);
      headlights(ctx, -27, 16);
      tailLights(ctx, 28, 16);
      break;
    }
    case "bus": {
      wheels(ctx, 25, -20, 22);
      box(ctx, -25, -34, 50, 68, 9, body);
      box(ctx, -25, -2, 50, 6, 0, accent);
      box(ctx, -19, -27, 38, 54, 6, dark);
      box(ctx, -16, -25, 32, 8, 3, GLASS);
      ctx.fillStyle = GLASS;
      for (let i = 0; i < 4; i++) {
        ctx.fillRect(-17, -12 + i * 10, 5, 7);
        ctx.fillRect(12, -12 + i * 10, 5, 7);
      }
      box(ctx, -8, -10, 16, 30, 4, body);
      headlights(ctx, -30, 16);
      tailLights(ctx, 30, 16);
      break;
    }
    case "jeep": {
      wheels(ctx, 26, -18, 19, 12, 20);
      box(ctx, -24, -30, 48, 58, 6, body);
      box(ctx, -24, -30, 48, 9, 4, dark);
      box(ctx, -18, -14, 36, 30, 4, dark);
      box(ctx, -15, -12, 30, 8, 2, GLASS);
      ctx.strokeStyle = accent;
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(-12, 0);
      ctx.lineTo(-12, 12);
      ctx.moveTo(0, 0);
      ctx.lineTo(0, 12);
      ctx.moveTo(12, 0);
      ctx.lineTo(12, 12);
      ctx.stroke();
      disc(ctx, 0, 29, 9, "#2B2B2B");
      disc(ctx, 0, 29, 4, "#9E9E9E");
      headlights(ctx, -26, 15);
      break;
    }
    case "sweet": {
      wheels(ctx, 25, -17, 19);
      box(ctx, -25, -31, 50, 61, 16, body);
      ctx.fillStyle = accent;
      for (const [x, y] of [[-17, -22], [16, -20], [-18, 20], [17, 21], [0, -25], [-20, 0], [20, 1]]) {
        ctx.beginPath();
        ctx.arc(x, y, 3.2, 0, TAU);
        ctx.fill();
      }
      box(ctx, -16, -13, 32, 28, 10, dark);
      box(ctx, -13, -10, 26, 9, 4, GLASS);
      // 車頂的蝴蝶結
      ctx.fillStyle = accent;
      ctx.beginPath();
      ctx.moveTo(0, 7);
      ctx.lineTo(-10, 1);
      ctx.lineTo(-10, 13);
      ctx.closePath();
      ctx.moveTo(0, 7);
      ctx.lineTo(10, 1);
      ctx.lineTo(10, 13);
      ctx.closePath();
      ctx.fill();
      disc(ctx, 0, 7, 3, body);
      headlights(ctx, -26, 14);
      tailLights(ctx, 27, 14);
      break;
    }
    case "rocket": {
      wheels(ctx, 24, -10, 20);
      // 尾翼
      ctx.fillStyle = accent;
      ctx.beginPath();
      ctx.moveTo(-20, 10);
      ctx.lineTo(-30, 32);
      ctx.lineTo(-12, 28);
      ctx.closePath();
      ctx.moveTo(20, 10);
      ctx.lineTo(30, 32);
      ctx.lineTo(12, 28);
      ctx.closePath();
      ctx.fill();
      // 尖尖的車身
      ctx.fillStyle = body;
      ctx.beginPath();
      ctx.moveTo(0, -36);
      ctx.quadraticCurveTo(24, -20, 22, 4);
      ctx.lineTo(22, 22);
      ctx.quadraticCurveTo(22, 30, 14, 30);
      ctx.lineTo(-14, 30);
      ctx.quadraticCurveTo(-22, 30, -22, 22);
      ctx.lineTo(-22, 4);
      ctx.quadraticCurveTo(-24, -20, 0, -36);
      ctx.fill();
      box(ctx, -3, -30, 6, 58, 3, accent);
      oval(ctx, 0, -4, 12, 15, dark);
      oval(ctx, 0, -7, 9, 9, GLASS);
      box(ctx, -10, 28, 20, 6, 2, dark);
      break;
    }
  }
}

/** 路上別的車的四種配色 */
const TRAFFIC_COLORS: readonly Pick<CarDef, "body" | "dark" | "accent">[] = [
  { body: "#AB47BC", dark: "#6A1B9A", accent: "#F3E5F5" },
  { body: "#26A69A", dark: "#00695C", accent: "#E0F2F1" },
  { body: "#FF8A65", dark: "#D84315", accent: "#FFF3E0" },
  { body: "#ECEFF1", dark: "#78909C", accent: "#4FC3F7" },
];

// ---------- 路上的東西（中心在原點，約 40 × 40） ----------

function bubble(ctx: Ctx, color: string): void {
  disc(ctx, 0, 0, 23, "rgba(255,255,255,0.92)");
  ctx.strokeStyle = color;
  ctx.lineWidth = 3.5;
  ctx.beginPath();
  ctx.arc(0, 0, 21, 0, TAU);
  ctx.stroke();
}

function heartPath(ctx: Ctx, s: number): void {
  ctx.beginPath();
  ctx.moveTo(0, s * 0.9);
  ctx.bezierCurveTo(-s * 1.5, -s * 0.2, -s * 0.7, -s * 1.25, 0, -s * 0.45);
  ctx.bezierCurveTo(s * 0.7, -s * 1.25, s * 1.5, -s * 0.2, 0, s * 0.9);
  ctx.closePath();
}

export function drawItem(ctx: Ctx, kind: ItemKind, variant: number): void {
  ctx.lineJoin = "round";
  ctx.lineCap = "round";
  switch (kind) {
    case "coin": {
      disc(ctx, 0, 0, 19, "#F9A825");
      disc(ctx, 0, -1, 17, "#FFD54F");
      drawStar(ctx, 0, 0, 10, "#F9A825");
      ctx.strokeStyle = "rgba(255,255,255,0.7)";
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.arc(0, -1, 13.5, Math.PI * 1.1, Math.PI * 1.55);
      ctx.stroke();
      break;
    }
    case "rock": {
      const flip = variant % 2 === 0 ? 1 : -1;
      const r = 20 + (variant > 1 ? 2 : 0);
      oval(ctx, 0, r * 0.5, r, r * 0.3, "rgba(0,0,0,0.18)");
      ctx.fillStyle = "#8D6E63";
      ctx.strokeStyle = "#5D4037";
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(-r * flip, r * 0.5);
      ctx.lineTo(-r * 0.6 * flip, -r);
      ctx.lineTo(r * 0.3 * flip, -r * 0.8);
      ctx.lineTo(r * flip, -r * 0.2);
      ctx.lineTo(r * 0.7 * flip, r * 0.5);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = "#A1887F";
      ctx.beginPath();
      ctx.moveTo(-r * 0.5 * flip, -r * 0.75);
      ctx.lineTo(r * 0.2 * flip, -r * 0.6);
      ctx.lineTo(-r * 0.1 * flip, -r * 0.1);
      ctx.lineTo(-r * 0.6 * flip, 0);
      ctx.closePath();
      ctx.fill();
      break;
    }
    case "castle": {
      oval(ctx, 0, 16, 23, 6, "rgba(0,0,0,0.15)");
      ctx.fillStyle = "#E6B566";
      ctx.strokeStyle = "#B98536";
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(-21, 16);
      ctx.lineTo(-17, -2);
      ctx.lineTo(17, -2);
      ctx.lineTo(21, 16);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      for (const x of [-15, 0, 15]) {
        const top = x === 0 ? -18 : -11;
        ctx.fillStyle = "#F2C97D";
        ctx.beginPath();
        ctx.rect(x - 6, top, 12, -top + 2);
        ctx.fill();
        ctx.stroke();
        ctx.fillStyle = "#B98536";
        ctx.fillRect(x - 6, top - 3, 3.5, 3);
        ctx.fillRect(x + 2.5, top - 3, 3.5, 3);
      }
      box(ctx, -4, 6, 8, 10, 4, "#B98536");
      ctx.strokeStyle = "#8D6E63";
      ctx.beginPath();
      ctx.moveTo(0, -21);
      ctx.lineTo(0, -30);
      ctx.stroke();
      ctx.fillStyle = variant % 2 === 0 ? "#EF5350" : "#42A5F5";
      ctx.beginPath();
      ctx.moveTo(0, -30);
      ctx.lineTo(10, -27);
      ctx.lineTo(0, -24);
      ctx.closePath();
      ctx.fill();
      break;
    }
    case "log": {
      oval(ctx, 0, 12, 27, 6, "rgba(0,0,0,0.2)");
      box(ctx, -27, -11, 54, 22, 10, "#8D5A2B");
      ctx.strokeStyle = "#5D3A1A";
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.roundRect(-27, -11, 54, 22, 10);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(-10, -5);
      ctx.lineTo(8, -5);
      ctx.moveTo(-4, 3);
      ctx.lineTo(12, 3);
      ctx.stroke();
      oval(ctx, -20, 0, 6, 10, "#E0B77A");
      ctx.strokeStyle = "#B98536";
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.ellipse(-20, 0, 3, 5.5, 0, 0, TAU);
      ctx.stroke();
      if (variant % 2 === 0) {
        oval(ctx, 14, -12, 6, 3.5, "#66BB6A", -0.5);
      }
      break;
    }
    case "snowman": {
      oval(ctx, 2, 17, 19, 5, "rgba(69,90,100,0.25)");
      disc(ctx, 0, 6, 16, "#FFFFFF");
      ctx.strokeStyle = "#B0BEC5";
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.arc(0, 6, 16, 0, TAU);
      ctx.stroke();
      disc(ctx, 0, -11, 11, "#FFFFFF");
      ctx.beginPath();
      ctx.arc(0, -11, 11, 0, TAU);
      ctx.stroke();
      box(ctx, -12, -3, 24, 5, 2, variant % 2 === 0 ? "#EF5350" : "#42A5F5");
      disc(ctx, -4, -13, 1.8, "#37474F");
      disc(ctx, 4, -13, 1.8, "#37474F");
      ctx.fillStyle = "#FF8A65";
      ctx.beginPath();
      ctx.moveTo(0, -10);
      ctx.lineTo(9, -8);
      ctx.lineTo(0, -6.5);
      ctx.closePath();
      ctx.fill();
      disc(ctx, 0, 4, 1.8, "#37474F");
      disc(ctx, 0, 11, 1.8, "#37474F");
      box(ctx, -8, -25, 16, 6, 2, "#455A64");
      box(ctx, -11, -20, 22, 3, 1.5, "#455A64");
      break;
    }
    case "cone": {
      oval(ctx, 0, 15, 20, 5, "rgba(0,0,0,0.3)");
      box(ctx, -17, 10, 34, 8, 3, "#E65100");
      ctx.fillStyle = "#FF7043";
      ctx.beginPath();
      ctx.moveTo(-12, 12);
      ctx.lineTo(-3, -19);
      ctx.quadraticCurveTo(0, -22, 3, -19);
      ctx.lineTo(12, 12);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = "#FFFFFF";
      ctx.beginPath();
      ctx.moveTo(-9.5, 3);
      ctx.lineTo(-7.5, -4);
      ctx.lineTo(7.5, -4);
      ctx.lineTo(9.5, 3);
      ctx.closePath();
      ctx.fill();
      break;
    }
    case "traffic": {
      const colors = TRAFFIC_COLORS[variant % TRAFFIC_COLORS.length];
      ctx.save();
      ctx.scale(0.92, 0.92);
      drawCar(ctx, { style: variant % 2 === 0 ? "sport" : "truck", ...colors });
      ctx.restore();
      break;
    }
    case "puddle":
    case "mud":
    case "ice": {
      const fill = kind === "puddle" ? "#4FC3F7" : kind === "mud" ? "#6D4C41" : "#E1F5FE";
      const rim = kind === "puddle" ? "#0288D1" : kind === "mud" ? "#4E342E" : "#81D4FA";
      const rot = variant - 1.5;
      // 不規則的一灘：一個大橢圓加兩個小的
      const blobs = [
        [0, 0, 21, 12, rot * 0.3],
        [12, 6, 10, 7, 0.4],
        [-13, -6, 9, 6, -0.3],
      ];
      for (const [bx, by, rx, ry, br] of blobs) oval(ctx, bx, by, rx + 1.5, ry + 1.5, rim, br);
      for (const [bx, by, rx, ry, br] of blobs) oval(ctx, bx, by, rx, ry, fill, br);
      ctx.strokeStyle = kind === "mud" ? "rgba(255,255,255,0.3)" : "rgba(255,255,255,0.9)";
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      if (kind === "ice") {
        ctx.moveTo(-12, -4);
        ctx.lineTo(-2, 2);
        ctx.lineTo(-6, 8);
        ctx.moveTo(-2, 2);
        ctx.lineTo(10, -2);
      } else {
        ctx.arc(-6, 0, 9, Math.PI * 1.1, Math.PI * 1.6);
        ctx.moveTo(8, -6);
        ctx.arc(8, -3, 4, Math.PI * 1.5, Math.PI * 1.9);
      }
      ctx.stroke();
      break;
    }
    case "magnet": {
      bubble(ctx, "#EF5350");
      ctx.lineCap = "butt";
      ctx.strokeStyle = "#E53935";
      ctx.lineWidth = 8;
      ctx.beginPath();
      ctx.moveTo(-8, 11);
      ctx.lineTo(-8, -1);
      ctx.arc(0, -1, 8, Math.PI, 0);
      ctx.lineTo(8, 11);
      ctx.stroke();
      ctx.fillStyle = "#CFD8DC";
      ctx.fillRect(-12, 7, 8, 5);
      ctx.fillRect(4, 7, 8, 5);
      break;
    }
    case "shield": {
      bubble(ctx, "#29B6F6");
      ctx.fillStyle = "#29B6F6";
      ctx.beginPath();
      ctx.moveTo(0, -14);
      ctx.lineTo(12, -9);
      ctx.quadraticCurveTo(12, 8, 0, 15);
      ctx.quadraticCurveTo(-12, 8, -12, -9);
      ctx.closePath();
      ctx.fill();
      drawStar(ctx, 0, 0, 7, "#FFFFFF");
      break;
    }
    case "boost": {
      bubble(ctx, "#FFA000");
      ctx.fillStyle = "#FFB300";
      ctx.strokeStyle = "#F57C00";
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(4, -16);
      ctx.lineTo(-9, 2);
      ctx.lineTo(-1, 2);
      ctx.lineTo(-4, 16);
      ctx.lineTo(9, -3);
      ctx.lineTo(1, -3);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      break;
    }
    case "heart": {
      bubble(ctx, "#F06292");
      ctx.fillStyle = "#EC407A";
      heartPath(ctx, 13);
      ctx.fill();
      oval(ctx, -5, -5, 3, 2, "rgba(255,255,255,0.7)", -0.6);
      break;
    }
  }
}

// ---------- 場景：地面、路面、路邊的東西 ----------

/** 場景貼圖的長度（邏輯單位）：車道虛線週期 35 的整數倍，上下可以無縫接起來 */
export const TILE_LEN = 700;
const DASH_PERIOD = 35;

/** 每個場景撒東西用的固定種子：同一條賽道每次看起來都一樣 */
const SCENE_SEED: Readonly<Record<TrackId, number>> = {
  meadow: 101,
  beach: 202,
  forest: 303,
  snow: 404,
  night: 505,
};

/** 在上下邊界附近的東西多畫一份，貼圖才接得起來 */
function wrapY(y: number, r: number, fn: (y: number) => void): void {
  fn(y);
  if (y + r > TILE_LEN) fn(y - TILE_LEN);
  if (y - r < 0) fn(y + TILE_LEN);
}

/**
 * 在路的兩邊撒東西。per：每多少面積放一個；margin：離路邊至少多遠；r：東西的半徑（接縫用）。
 * gl 或 gr 給 0 代表那一邊不放。
 */
function scatter(
  rng: Rng,
  gl: number,
  gr: number,
  per: number,
  margin: number,
  r: number,
  fn: (x: number, y: number, side: -1 | 1) => void
): void {
  for (const side of [-1, 1] as const) {
    const g = side < 0 ? gl : gr;
    if (g <= 0) continue;
    const span = Math.max(0, g - margin);
    const count = Math.max(1, Math.round((Math.max(g, 24) * TILE_LEN) / per));
    for (let i = 0; i < count; i++) {
      const off = margin + rand(rng) * span;
      const x = side < 0 ? -off : ROAD_W + off;
      const y = rand(rng) * TILE_LEN;
      wrapY(y, r, (yy) => fn(x, yy, side));
    }
  }
}

interface RoadLook {
  fill: string;
  edge: string;
  edgeWidth: number;
  dash: string;
  dashWidth: number;
}

function paintRoad(ctx: Ctx, look: RoadLook): void {
  ctx.fillStyle = look.fill;
  ctx.fillRect(0, 0, ROAD_W, TILE_LEN);
  ctx.fillStyle = look.dash;
  for (const x of [ROAD_W / 3, (ROAD_W * 2) / 3]) {
    for (let y = 0; y < TILE_LEN; y += DASH_PERIOD) {
      ctx.fillRect(x - look.dashWidth / 2, y, look.dashWidth, 20);
    }
  }
  ctx.fillStyle = look.edge;
  ctx.fillRect(-look.edgeWidth / 2, 0, look.edgeWidth, TILE_LEN);
  ctx.fillRect(ROAD_W - look.edgeWidth / 2, 0, look.edgeWidth, TILE_LEN);
}

/** 路面上隨機的小斑點（碎石、沙、雪…） */
function speckle(ctx: Ctx, rng: Rng, count: number, color: string, size: number): void {
  ctx.fillStyle = color;
  for (let i = 0; i < count; i++) {
    const x = 6 + rand(rng) * (ROAD_W - 12);
    const y = rand(rng) * TILE_LEN;
    const s = size * (0.5 + rand(rng));
    ctx.fillRect(x, y, s, s);
  }
}

function flower(ctx: Ctx, x: number, y: number, petal: string, r: number): void {
  ctx.fillStyle = petal;
  ctx.beginPath();
  for (let i = 0; i < 5; i++) {
    const a = (i / 5) * TAU;
    ctx.moveTo(x + Math.cos(a) * r, y + Math.sin(a) * r);
    ctx.arc(x + Math.cos(a) * r, y + Math.sin(a) * r, r * 0.75, 0, TAU);
  }
  ctx.fill();
  disc(ctx, x, y, r * 0.6, "#FFEB3B");
}

function tree(ctx: Ctx, rng: Rng, x: number, y: number, r: number, shades: readonly string[]): void {
  oval(ctx, x + r * 0.25, y + r * 0.3, r * 1.05, r, "rgba(0,0,0,0.18)");
  disc(ctx, x, y, r, shades[0]);
  for (let i = 0; i < 5; i++) {
    const a = rand(rng) * TAU;
    disc(ctx, x + Math.cos(a) * r * 0.45, y + Math.sin(a) * r * 0.45, r * 0.55, shades[1 + (i % 2)]);
  }
  disc(ctx, x - r * 0.25, y - r * 0.3, r * 0.3, shades[3]);
}

function pine(ctx: Ctx, x: number, y: number, r: number): void {
  oval(ctx, x + r * 0.3, y + r * 0.35, r, r * 0.9, "rgba(69,90,100,0.2)");
  ctx.fillStyle = "#2E7D32";
  starPath(ctx, x, y, r, r * 0.62, 8, 0.2);
  ctx.fill();
  ctx.fillStyle = "#43A047";
  starPath(ctx, x, y, r * 0.68, r * 0.4, 8, 0.6);
  ctx.fill();
  ctx.fillStyle = "#FFFFFF";
  starPath(ctx, x, y, r * 0.4, r * 0.22, 8, 0.2);
  ctx.fill();
}

function paintMeadow(ctx: Ctx, rng: Rng, gl: number, gr: number): void {
  ctx.fillStyle = "#81C784";
  ctx.fillRect(-gl - 2, 0, gl + ROAD_W + gr + 4, TILE_LEN);
  scatter(rng, gl, gr, 9000, 30, 60, (x, y) => oval(ctx, x, y, 34 + rand(rng) * 20, 20 + rand(rng) * 12, "#93D197"));
  ctx.strokeStyle = "#5FA864";
  ctx.lineWidth = 2;
  ctx.lineCap = "round";
  scatter(rng, gl, gr, 2200, 6, 8, (x, y) => {
    ctx.beginPath();
    ctx.moveTo(x - 4, y);
    ctx.lineTo(x - 6, y - 7);
    ctx.moveTo(x, y);
    ctx.lineTo(x, y - 9);
    ctx.moveTo(x + 4, y);
    ctx.lineTo(x + 6, y - 7);
    ctx.stroke();
  });
  const petals = ["#FFFFFF", "#F8BBD0", "#FFF59D", "#CE93D8"];
  scatter(rng, gl, gr, 3200, 9, 8, (x, y) => flower(ctx, x, y, petals[Math.floor(rand(rng) * petals.length)], 3.6));
  const shades = ["#43A047", "#4CAF50", "#66BB6A", "#A5D6A7"];
  scatter(rng, gl, gr, 16000, 26, 30, (x, y) => tree(ctx, rng, x, y, 16 + rand(rng) * 8, shades));
  paintRoad(ctx, { fill: "#616161", edge: "#FFFFFF", edgeWidth: 4, dash: "#FFD54F", dashWidth: 3 });
  speckle(ctx, rng, 90, "rgba(255,255,255,0.07)", 3);
}

function paintBeach(ctx: Ctx, rng: Rng, gl: number, gr: number): void {
  // 右邊沙灘，左邊一小條沙灘之後是海
  ctx.fillStyle = "#FFE0A3";
  ctx.fillRect(-gl - 2, 0, gl + ROAD_W + gr + 4, TILE_LEN);
  const shore = Math.min(gl * 0.45, 46);
  if (gl > shore) {
    const sea = ctx.createLinearGradient(-gl, 0, -shore, 0);
    sea.addColorStop(0, "#1E88E5");
    sea.addColorStop(1, "#4DD0E1");
    ctx.fillStyle = sea;
    ctx.beginPath();
    ctx.moveTo(-gl - 2, 0);
    for (let y = 0; y <= TILE_LEN; y += 10) {
      ctx.lineTo(-shore + Math.sin((y / TILE_LEN) * TAU * 4) * 5, y);
    }
    ctx.lineTo(-gl - 2, TILE_LEN);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = "rgba(255,255,255,0.9)";
    ctx.lineWidth = 4;
    ctx.beginPath();
    for (let y = 0; y <= TILE_LEN; y += 10) {
      const x = -shore + Math.sin((y / TILE_LEN) * TAU * 4) * 5;
      if (y === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    }
    ctx.stroke();
    ctx.strokeStyle = "rgba(255,255,255,0.5)";
    ctx.lineWidth = 2.5;
    ctx.lineCap = "round";
    const seaSpan = gl - shore - 20;
    const waves = Math.round((Math.max(seaSpan, 0) * TILE_LEN) / 5000);
    for (let i = 0; i < waves; i++) {
      const x = -shore - 16 - rand(rng) * seaSpan;
      const y = rand(rng) * TILE_LEN;
      wrapY(y, 8, (yy) => {
        ctx.beginPath();
        ctx.moveTo(x - 12, yy);
        ctx.quadraticCurveTo(x - 6, yy - 6, x, yy);
        ctx.quadraticCurveTo(x + 6, yy + 6, x + 12, yy);
        ctx.stroke();
      });
    }
  }
  scatter(rng, Math.min(shore, gl), gr, 900, 6, 4, (x, y) => disc(ctx, x, y, 1.4, "#E6BE7A"));
  scatter(rng, 0, gr, 7000, 12, 10, (x, y) => {
    // 貝殼
    ctx.fillStyle = "#FFF3E0";
    ctx.strokeStyle = "#FFAB91";
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.arc(x, y, 6, Math.PI, 0);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineTo(x - 3, y - 5);
    ctx.moveTo(x, y);
    ctx.lineTo(x + 3, y - 5);
    ctx.stroke();
  });
  scatter(rng, 0, gr, 12000, 16, 12, (x, y) => drawStar(ctx, x, y, 8, "#FF8A65", rand(rng) * TAU));
  const stripes = ["#EF5350", "#42A5F5", "#66BB6A", "#FFCA28"];
  scatter(rng, 0, gr, 26000, 44, 34, (x, y) => {
    // 海灘傘（從上面看）和毛巾
    const color = stripes[Math.floor(rand(rng) * stripes.length)];
    box(ctx, x + 16, y - 10, 20, 40, 4, "#FFFFFF");
    box(ctx, x + 16, y - 2, 20, 8, 0, color);
    box(ctx, x + 16, y + 14, 20, 8, 0, color);
    oval(ctx, x + 4, y + 5, 26, 25, "rgba(0,0,0,0.15)");
    for (let i = 0; i < 8; i++) {
      ctx.fillStyle = i % 2 === 0 ? color : "#FFFFFF";
      ctx.beginPath();
      ctx.moveTo(x, y);
      ctx.arc(x, y, 25, (i / 8) * TAU, ((i + 1) / 8) * TAU);
      ctx.closePath();
      ctx.fill();
    }
    disc(ctx, x, y, 3, "#FFFFFF");
  });
  paintRoad(ctx, { fill: "#8A8279", edge: "#FFFFFF", edgeWidth: 4, dash: "#FFFFFF", dashWidth: 3 });
  // 被風吹上路面的沙
  speckle(ctx, rng, 140, "rgba(255,224,163,0.35)", 3);
  ctx.fillStyle = "rgba(255,224,163,0.55)";
  for (let i = 0; i < 10; i++) {
    const side = i % 2 === 0 ? 0 : ROAD_W;
    const y = rand(rng) * TILE_LEN;
    wrapY(y, 30, (yy) => {
      ctx.beginPath();
      ctx.ellipse(side, yy, 9 + rand(rng) * 6, 26, 0, 0, TAU);
      ctx.fill();
    });
  }
}

function paintForest(ctx: Ctx, rng: Rng, gl: number, gr: number): void {
  ctx.fillStyle = "#4E8B4A";
  ctx.fillRect(-gl - 2, 0, gl + ROAD_W + gr + 4, TILE_LEN);
  scatter(rng, gl, gr, 8000, 30, 50, (x, y) => oval(ctx, x, y, 30 + rand(rng) * 20, 22, "#437F41"));
  // 泥土路：沒有白線，車道用淺色的車轍表示
  ctx.fillStyle = "#A9825A";
  ctx.fillRect(0, 0, ROAD_W, TILE_LEN);
  ctx.fillStyle = "rgba(255,255,255,0.1)";
  for (const lane of [0, 1, 2]) {
    const cx = (lane + 0.5) * (ROAD_W / 3);
    ctx.fillRect(cx - 21, 0, 9, TILE_LEN);
    ctx.fillRect(cx + 12, 0, 9, TILE_LEN);
  }
  ctx.fillStyle = "rgba(93,58,26,0.35)";
  for (const x of [ROAD_W / 3, (ROAD_W * 2) / 3]) {
    for (let y = 0; y < TILE_LEN; y += DASH_PERIOD) ctx.fillRect(x - 1.5, y, 3, 20);
  }
  speckle(ctx, rng, 160, "rgba(93,58,26,0.3)", 4);
  for (let i = 0; i < 26; i++) {
    const x = 10 + rand(rng) * (ROAD_W - 20);
    const y = rand(rng) * TILE_LEN;
    wrapY(y, 6, (yy) => oval(ctx, x, yy, 4, 3, "#C9B79C", rand(rng) * 3));
  }
  // 路邊長短不一的草
  ctx.fillStyle = "#4E8B4A";
  for (const side of [0, ROAD_W]) {
    ctx.beginPath();
    for (let y = 0; y <= TILE_LEN; y += 14) {
      const bulge = 3 + ((y / 14) % 3) * 2.5;
      ctx.moveTo(side, y);
      ctx.arc(side, y, bulge + 2, 0, TAU);
    }
    ctx.fill();
  }
  scatter(rng, gl, gr, 5000, 8, 8, (x, y) => {
    // 香菇
    box(ctx, x - 2, y - 1, 4, 7, 2, "#FFF8E1");
    ctx.fillStyle = "#E53935";
    ctx.beginPath();
    ctx.arc(x, y, 6.5, Math.PI, 0);
    ctx.closePath();
    ctx.fill();
    disc(ctx, x - 2.5, y - 3, 1.3, "#FFFFFF");
    disc(ctx, x + 2.5, y - 2.5, 1.1, "#FFFFFF");
  });
  const shades = ["#1B5E20", "#2E7D32", "#388E3C", "#66BB6A"];
  scatter(rng, gl, gr, 5200, 20, 40, (x, y) => tree(ctx, rng, x, y, 22 + rand(rng) * 14, shades));
}

function paintSnow(ctx: Ctx, rng: Rng, gl: number, gr: number): void {
  ctx.fillStyle = "#F4F8FB";
  ctx.fillRect(-gl - 2, 0, gl + ROAD_W + gr + 4, TILE_LEN);
  scatter(rng, gl, gr, 7000, 30, 50, (x, y) => oval(ctx, x, y, 34 + rand(rng) * 22, 18 + rand(rng) * 10, "#E1ECF4"));
  scatter(rng, gl, gr, 30000, 60, 40, (x, y) => {
    // 結冰的小池塘
    oval(ctx, x, y, 34, 24, "#B3E5FC");
    oval(ctx, x - 6, y - 5, 16, 8, "rgba(255,255,255,0.6)", -0.3);
  });
  paintRoad(ctx, { fill: "#7B909C", edge: "#FFFFFF", edgeWidth: 4, dash: "#FFFFFF", dashWidth: 3 });
  // 路面上的薄冰反光
  ctx.strokeStyle = "rgba(255,255,255,0.16)";
  ctx.lineWidth = 3;
  ctx.lineCap = "round";
  for (let i = 0; i < 36; i++) {
    const x = 10 + rand(rng) * (ROAD_W - 40);
    const y = rand(rng) * TILE_LEN;
    wrapY(y, 14, (yy) => {
      ctx.beginPath();
      ctx.moveTo(x, yy);
      ctx.lineTo(x + 14, yy - 12);
      ctx.stroke();
    });
  }
  // 兩邊鏟到路旁的雪堆
  ctx.fillStyle = "#FFFFFF";
  for (const side of [0, ROAD_W]) {
    ctx.beginPath();
    for (let y = 0; y <= TILE_LEN; y += 20) {
      const r = 7 + ((y / 20) % 4) * 1.6;
      ctx.moveTo(side, y);
      ctx.arc(side, y, r, 0, TAU);
    }
    ctx.fill();
  }
  scatter(rng, gl, gr, 9000, 14, 12, (x, y) => {
    oval(ctx, x + 2, y + 3, 11, 7, "rgba(69,90,100,0.15)");
    oval(ctx, x, y, 10, 7, "#FFFFFF");
  });
  scatter(rng, gl, gr, 6500, 22, 34, (x, y) => pine(ctx, x, y, 20 + rand(rng) * 10));
}

function paintNight(ctx: Ctx, rng: Rng, gl: number, gr: number): void {
  ctx.fillStyle = "#1C2A3A";
  ctx.fillRect(-gl - 2, 0, gl + ROAD_W + gr + 4, TILE_LEN);
  // 人行道
  ctx.fillStyle = "#3A4A5C";
  ctx.fillRect(-20, 0, 20, TILE_LEN);
  ctx.fillRect(ROAD_W, 0, 20, TILE_LEN);
  ctx.fillStyle = "rgba(0,0,0,0.25)";
  for (let y = 0; y < TILE_LEN; y += 28) {
    ctx.fillRect(-20, y, 20, 1.5);
    ctx.fillRect(ROAD_W, y, 20, 1.5);
  }
  const walls = ["#34495E", "#3E4C6D", "#4A3F5C", "#2F4858"];
  scatter(rng, gl, gr, 9000, 26, 70, (x, y, side) => {
    // 從上面看的大樓：屋頂加一圈亮著的窗戶
    const w = 54 + rand(rng) * 40;
    const h = 60 + rand(rng) * 60;
    const left = side < 0 ? x - w : x;
    box(ctx, left + 5, y - h / 2 + 6, w, h, 4, "rgba(0,0,0,0.3)");
    box(ctx, left, y - h / 2, w, h, 4, walls[Math.floor(rand(rng) * walls.length)]);
    ctx.fillStyle = "rgba(255,255,255,0.06)";
    ctx.fillRect(left + 6, y - h / 2 + 6, w - 12, h - 12);
    for (let wy = y - h / 2 + 10; wy < y + h / 2 - 12; wy += 14) {
      for (let wx = left + 9; wx < left + w - 12; wx += 13) {
        const lit = rand(rng);
        if (lit < 0.55) {
          ctx.fillStyle = lit < 0.12 ? "#80DEEA" : "#FFE082";
          ctx.fillRect(wx, wy, 6, 7);
        }
      }
    }
  });
  paintRoad(ctx, { fill: "#2B3440", edge: "#FFD54F", edgeWidth: 3, dash: "#E0E0E0", dashWidth: 3 });
  speckle(ctx, rng, 70, "rgba(255,255,255,0.05)", 3);
  // 路燈：一左一右交錯，光暈照到路面
  for (let i = 0; i < 4; i++) {
    const side = i % 2 === 0 ? -1 : 1;
    const x = side < 0 ? -9 : ROAD_W + 9;
    const y = (i + 0.5) * (TILE_LEN / 4);
    const glow = ctx.createRadialGradient(x, y, 2, x, y, 86);
    glow.addColorStop(0, "rgba(255,236,160,0.55)");
    glow.addColorStop(1, "rgba(255,236,160,0)");
    ctx.fillStyle = glow;
    ctx.fillRect(x - 86, y - 86, 172, 172);
    disc(ctx, x, y, 5, "#90A4AE");
    disc(ctx, x + side * -7, y, 4, "#FFF8E1");
  }
}

/**
 * 畫一整張場景貼圖。呼叫前 transform 要設成：原點在路的左邊線、單位是邏輯單位。
 * gl／gr：路的左邊、右邊各看得到多寬的地面。
 */
export function paintScene(ctx: Ctx, track: TrackId, gl: number, gr: number): void {
  const rng = { seed: SCENE_SEED[track] };
  if (track === "meadow") paintMeadow(ctx, rng, gl, gr);
  else if (track === "beach") paintBeach(ctx, rng, gl, gr);
  else if (track === "forest") paintForest(ctx, rng, gl, gr);
  else if (track === "snow") paintSnow(ctx, rng, gl, gr);
  else paintNight(ctx, rng, gl, gr);
}
