/**
 * 路邊站起來的東西：樹、松樹、棕櫚樹、海灘傘、大樓、路燈。
 * 鏡頭是斜斜往前看的，這些東西如果畫在地面貼圖上會被壓扁拉歪，所以另外畫成小圖，
 * 每一格依距離放大縮小，直直地立在路邊。
 */
import { rand } from "@/lib/tank/rng";
import { ROAD_W } from "@/lib/racing/constants";
import type { TrackId } from "@/lib/racing/constants";
import { TILE_LEN } from "./art";

type Ctx = CanvasRenderingContext2D;
type PropKind = "tree" | "darktree" | "pine" | "palm" | "parasol" | "building" | "lamp";

export interface RoadsideProp {
  kind: PropKind;
  variant: number;
  /** 底部中心：離路左邊線多遠（可以是負的）、在貼圖上的 y */
  x: number;
  y: number;
  scale: number;
  /** 左右翻面（路燈要朝向路） */
  flip: boolean;
}

/** 小圖的大小（邏輯單位）：底部中心對準地面 */
export const PROP_W = 110;
export const PROP_H = 150;
/** 底下留一點放影子 */
const FOOT = 10;

const TAU = Math.PI * 2;

/** 每條賽道兩邊站著什麼、多密（每多少面積一個）、離路邊至少多遠 */
const PLAN: Record<TrackId, { kinds: readonly PropKind[]; per: number; margin: number; seed: number; right?: boolean }> = {
  meadow: { kinds: ["tree"], per: 15000, margin: 42, seed: 11 },
  // 左邊是海，只有右邊的沙灘上有東西
  beach: { kinds: ["palm", "parasol", "parasol"], per: 13000, margin: 46, seed: 22, right: true },
  forest: { kinds: ["darktree", "darktree", "pine"], per: 7000, margin: 44, seed: 33 },
  snow: { kinds: ["pine"], per: 9000, margin: 42, seed: 44 },
  night: { kinds: ["building"], per: 10500, margin: 74, seed: 55 },
};

/** 這條賽道一段貼圖長度裡，路邊有哪些東西；由遠到近排好，畫的時候近的才會蓋住遠的 */
export function placeProps(track: TrackId, side: number): RoadsideProp[] {
  const plan = PLAN[track];
  const rng = { seed: plan.seed };
  const out: RoadsideProp[] = [];
  const count = Math.max(4, Math.round((side * TILE_LEN) / plan.per));
  for (const dir of plan.right ? [1] : [-1, 1]) {
    for (let i = 0; i < count; i++) {
      const off = plan.margin + rand(rng) * Math.max(20, side - plan.margin);
      out.push({
        kind: plan.kinds[Math.floor(rand(rng) * plan.kinds.length)],
        variant: Math.floor(rand(rng) * 4),
        x: dir < 0 ? -off : ROAD_W + off,
        // 平均分散再加一點亂數，才不會擠成一團
        y: ((i + rand(rng) * 0.9) / count) * TILE_LEN,
        scale: 0.8 + rand(rng) * 0.4,
        flip: rand(rng) < 0.5,
      });
    }
  }
  if (track === "night") {
    // 路燈一左一右交錯，位置跟貼圖上的光暈一樣
    for (let i = 0; i < 4; i++) {
      const left = i % 2 === 0;
      out.push({ kind: "lamp", variant: 0, x: left ? -9 : ROAD_W + 9, y: (i + 0.5) * (TILE_LEN / 4), scale: 1, flip: !left });
    }
  }
  return out.sort((a, b) => a.y - b.y);
}

function blob(ctx: Ctx, x: number, y: number, rx: number, ry: number, fill: string): void {
  ctx.fillStyle = fill;
  ctx.beginPath();
  ctx.ellipse(x, y, rx, ry, 0, 0, TAU);
  ctx.fill();
}

const GREENS = [
  ["#3E9A45", "#56B45C", "#7CCB7F"],
  ["#4AA33B", "#69BD55", "#96D67F"],
  ["#2F8F57", "#49A970", "#77C795"],
  ["#5BA63A", "#7CC158", "#A8DB85"],
];
const DARK_GREENS = [
  ["#1F5E2B", "#2F7A3A", "#4C9A53"],
  ["#256133", "#3A7F42", "#5DA25E"],
  ["#1B5A3C", "#2C7750", "#4B9870"],
  ["#39682A", "#508439", "#74A559"],
];

/** 圓圓的樹：樹幹加三層樹葉 */
function roundTree(ctx: Ctx, [dark, mid, light]: readonly string[]): void {
  ctx.fillStyle = "#7A4F33";
  ctx.beginPath();
  ctx.roundRect(-7, -48, 14, 50, 5);
  ctx.fill();
  blob(ctx, 0, -72, 40, 36, dark);
  blob(ctx, -22, -58, 24, 22, dark);
  blob(ctx, 23, -58, 23, 21, dark);
  blob(ctx, -4, -78, 32, 27, mid);
  blob(ctx, 17, -66, 18, 15, mid);
  blob(ctx, -13, -86, 15, 11, light);
}

function pineTree(ctx: Ctx, snowy: boolean): void {
  ctx.fillStyle = "#7A4F33";
  ctx.fillRect(-6, -24, 12, 26);
  const tier = (top: number, base: number, half: number, fill: string) => {
    ctx.fillStyle = fill;
    ctx.beginPath();
    ctx.moveTo(0, top);
    ctx.lineTo(half, base);
    ctx.quadraticCurveTo(0, base + 12, -half, base);
    ctx.closePath();
    ctx.fill();
  };
  const snow = (top: number, half: number) => {
    ctx.fillStyle = "#FFFFFF";
    ctx.beginPath();
    ctx.moveTo(0, top);
    ctx.lineTo(half, top + half * 1.25);
    ctx.quadraticCurveTo(half * 0.5, top + half * 0.9, 0, top + half * 1.3);
    ctx.quadraticCurveTo(-half * 0.5, top + half * 0.9, -half, top + half * 1.25);
    ctx.closePath();
    ctx.fill();
  };
  tier(-76, -20, 38, "#1F6B3A");
  if (snowy) snow(-76, 18);
  tier(-100, -48, 31, "#2A8148");
  if (snowy) snow(-100, 17);
  tier(-126, -76, 23, "#3A9A5A");
  if (snowy) snow(-126, 17);
}

function palmTree(ctx: Ctx): void {
  ctx.strokeStyle = "#A87546";
  ctx.lineCap = "round";
  ctx.lineWidth = 11;
  ctx.beginPath();
  ctx.moveTo(-6, 0);
  ctx.quadraticCurveTo(-4, -56, 12, -96);
  ctx.stroke();
  ctx.lineWidth = 11;
  ["#2F9A58", "#3FB36B", "#2F9A58", "#3FB36B", "#56C680", "#3FB36B"].forEach((color, i) => {
    ctx.strokeStyle = color;
    const a = [0.25, -0.25, Math.PI - 0.25, Math.PI + 0.25, -1.15, Math.PI + 1.15][i];
    ctx.beginPath();
    ctx.moveTo(12, -98);
    ctx.quadraticCurveTo(12 + Math.cos(a) * 24, -98 + Math.sin(a) * 24 - 14, 12 + Math.cos(a) * 41, -98 + Math.sin(a) * 38 + 12);
    ctx.stroke();
  });
  blob(ctx, 5, -90, 6, 6, "#8A5A33");
  blob(ctx, 18, -88, 6, 6, "#8A5A33");
}

const STRIPES = ["#F2545B", "#3D8BFD", "#38B36A", "#FF8A3D"];

function parasol(ctx: Ctx, variant: number): void {
  // 毛巾
  ctx.fillStyle = "#FFFFFF";
  ctx.beginPath();
  ctx.ellipse(16, -2, 30, 8, 0, 0, TAU);
  ctx.fill();
  ctx.fillStyle = STRIPES[(variant + 1) % 4];
  ctx.fillRect(4, -9, 7, 14);
  ctx.fillRect(22, -9, 7, 14);
  ctx.strokeStyle = "#FFFFFF";
  ctx.lineWidth = 5;
  ctx.lineCap = "round";
  ctx.beginPath();
  ctx.moveTo(-4, 0);
  ctx.lineTo(0, -66);
  ctx.stroke();
  for (let i = 0; i < 6; i++) {
    ctx.fillStyle = i % 2 ? "#FFFFFF" : STRIPES[variant];
    ctx.beginPath();
    ctx.moveTo(0, -84);
    ctx.quadraticCurveTo(-46 + i * 15.3 + (i < 3 ? 6 : 0), -80, -46 + i * 15.3, -44);
    ctx.quadraticCurveTo(-38 + i * 15.3, -52, -46 + (i + 1) * 15.3, -44);
    ctx.quadraticCurveTo(-46 + (i + 1) * 15.3 + (i < 2 ? 6 : 0), -80, 0, -84);
    ctx.fill();
  }
  blob(ctx, 0, -85, 4, 4, "#FFFFFF");
}

const WALLS = ["#40567A", "#54497C", "#3C6078", "#6A4A70"];

function building(ctx: Ctx, variant: number): void {
  const w = 84;
  const h = 92 + variant * 14;
  ctx.fillStyle = "rgba(0,0,0,0.28)";
  ctx.fillRect(-w / 2 + 10, -h + 8, w, h - 8);
  ctx.fillStyle = WALLS[variant];
  ctx.beginPath();
  ctx.roundRect(-w / 2, -h, w, h + 2, [8, 8, 0, 0]);
  ctx.fill();
  ctx.fillStyle = "rgba(255,255,255,0.14)";
  ctx.fillRect(-w / 2, -h + 8, w, 5);
  for (let row = 0; row * 20 < h - 42; row++) {
    for (let col = 0; col < 4; col++) {
      // 有的亮有的暗，每棟都不一樣
      const n = (row * 7 + col * 5 + variant * 3) % 9;
      ctx.fillStyle = n < 5 ? "#FFE082" : n === 5 ? "#8EE3EE" : "rgba(0,0,0,0.28)";
      ctx.beginPath();
      ctx.roundRect(-w / 2 + 9 + col * 18, -h + 21 + row * 20, 12, 13, 2);
      ctx.fill();
    }
  }
  ctx.fillStyle = "#FFCA3A";
  ctx.beginPath();
  ctx.roundRect(-9, -17, 18, 19, [5, 5, 0, 0]);
  ctx.fill();
}

function lamp(ctx: Ctx): void {
  ctx.strokeStyle = "#A9B7C9";
  ctx.lineWidth = 6;
  ctx.lineCap = "round";
  ctx.beginPath();
  ctx.moveTo(0, 0);
  ctx.lineTo(0, -92);
  ctx.quadraticCurveTo(0, -108, 18, -108);
  ctx.lineTo(24, -108);
  ctx.stroke();
  const glow = ctx.createRadialGradient(26, -102, 2, 26, -102, 26);
  glow.addColorStop(0, "rgba(255,240,170,0.9)");
  glow.addColorStop(1, "rgba(255,240,170,0)");
  ctx.fillStyle = glow;
  ctx.fillRect(0, -128, 54, 54);
  blob(ctx, 26, -103, 9, 5, "#FFF8DC");
}

/** 畫一個，原點在地面上；snowy 是雪地的松樹 */
function drawProp(ctx: Ctx, kind: PropKind, variant: number, snowy: boolean): void {
  if (kind !== "building") blob(ctx, 5, 1, kind === "lamp" ? 9 : 30, kind === "lamp" ? 3 : 8, "rgba(0,0,0,0.2)");
  if (kind === "tree") roundTree(ctx, GREENS[variant]);
  else if (kind === "darktree") roundTree(ctx, DARK_GREENS[variant]);
  else if (kind === "pine") pineTree(ctx, snowy);
  else if (kind === "palm") palmTree(ctx);
  else if (kind === "parasol") parasol(ctx, variant);
  else if (kind === "building") building(ctx, variant);
  else lamp(ctx);
}

/** 把 origin 移到小圖的底部中心再畫，k 是一個邏輯單位幾個像素 */
export function propSprite(prop: RoadsideProp, track: TrackId, k: number): HTMLCanvasElement {
  const c = document.createElement("canvas");
  c.width = Math.ceil(PROP_W * k);
  c.height = Math.ceil(PROP_H * k);
  const ctx = c.getContext("2d");
  if (ctx) {
    ctx.setTransform(k, 0, 0, k, c.width / 2, (PROP_H - FOOT) * k);
    drawProp(ctx, prop.kind, prop.variant, track === "snow");
  }
  return c;
}

/** 同一種同一個樣子的共用一張小圖 */
export const propKey = (p: RoadsideProp): string => `${p.kind}${p.kind === "pine" || p.kind === "lamp" || p.kind === "palm" ? 0 : p.variant}`;

/** 貼一個：x、y 是地面上那一點在畫面的位置，scale 是那裡一個邏輯單位幾 px */
export function stampProp(ctx: Ctx, img: HTMLCanvasElement, p: RoadsideProp, x: number, y: number, scale: number): void {
  const k = scale * p.scale;
  const w = PROP_W * k;
  const h = PROP_H * k;
  const top = y - (PROP_H - FOOT) * k;
  if (!p.flip) {
    ctx.drawImage(img, x - w / 2, top, w, h);
    return;
  }
  ctx.save();
  ctx.translate(x, top);
  ctx.scale(-1, 1);
  ctx.drawImage(img, -w / 2, 0, w, h);
  ctx.restore();
}
