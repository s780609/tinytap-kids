/**
 * 賽車的畫面：把模擬狀態畫到 Canvas 上。
 * 省重繪成本的做法：場景（地面、路面、路邊的東西）先畫成一張可以上下接起來的貼圖，
 * 路上的東西和車子先畫成小圖，每一格只做 drawImage；特效用固定大小的粒子池，不在每一格配置物件。
 */
import { rand } from "@/lib/tank/rng";
import {
  BOOST_TICKS,
  CAR_SIZE,
  ITEM_CLASS,
  LANE_X,
  MAGNET_RANGE,
  MAGNET_TICKS,
  ROAD_W,
  SLIP_TICKS,
} from "@/lib/racing/constants";
import type { ItemKind, RaceState, TrackDef, TrackId } from "@/lib/racing/constants";
import type { CarDef } from "@/lib/racing/cars";
import { TILE_LEN, drawCar, drawItem, drawStar, paintScene } from "./art";

type Ctx = CanvasRenderingContext2D;

const TAU = Math.PI * 2;
/** 起跑線畫在車子前面一點點 */
const START_LINE_Y = 46;
/** 小圖的邊長（邏輯單位），放得下最大的東西加陰影 */
const SPRITE = 76;

// ---------- 版面 ----------

export interface View {
  /** 畫面大小（CSS px）與裝置像素比 */
  w: number;
  h: number;
  dpr: number;
  /** 一個邏輯單位是幾個 CSS px */
  k: number;
  roadLeft: number;
  roadW: number;
  /** 車子中心在畫面上的 y */
  carY: number;
  landscape: boolean;
}

/**
 * 直向：左右鍵在畫面下方，車子要在按鍵上面；橫向：按鍵在兩側，車子可以低一點。
 * 不管哪種螢幕，車子前面至少看得到四百多個單位，反應時間才夠。
 */
export function computeView(w: number, h: number, dpr: number): View {
  const landscape = w > h;
  const bottom = landscape ? 62 : 164;
  const k = Math.max(0.4, Math.min((w * (landscape ? 0.5 : 0.84)) / ROAD_W, (h - bottom) / (landscape ? 410 : 440), 1.6));
  const roadW = ROAD_W * k;
  return { w, h, dpr, k, roadW, roadLeft: (w - roadW) / 2, carY: h - bottom, landscape };
}

// ---------- 特效粒子（畫面座標，CSS px） ----------

type FxKind = "star" | "coin" | "puff" | "ring" | "confetti";

interface Particle {
  kind: FxKind;
  life: number;
  max: number;
  x: number;
  y: number;
  vx: number;
  vy: number;
  size: number;
  rot: number;
  vr: number;
  color: string;
  /** 飛向收集欄的金幣：起點與終點 */
  sx: number;
  sy: number;
  tx: number;
  ty: number;
}

export interface Fx {
  parts: Particle[];
  next: number;
  seed: number;
  /** 動畫用的計數器（每個模擬 tick 加一） */
  tick: number;
}

const POOL = 110;
const CONFETTI = ["#EF5350", "#FFCA28", "#66BB6A", "#42A5F5", "#AB47BC", "#FF8A65"];

export function createFx(): Fx {
  const parts: Particle[] = [];
  for (let i = 0; i < POOL; i++) {
    parts.push({ kind: "puff", life: 0, max: 1, x: 0, y: 0, vx: 0, vy: 0, size: 0, rot: 0, vr: 0, color: "#fff", sx: 0, sy: 0, tx: 0, ty: 0 });
  }
  return { parts, next: 0, seed: 12345, tick: 0 };
}

export function resetFx(fx: Fx): void {
  for (const p of fx.parts) p.life = 0;
  fx.tick = 0;
}

function alloc(fx: Fx, kind: FxKind, life: number): Particle {
  const p = fx.parts[fx.next];
  fx.next = (fx.next + 1) % fx.parts.length;
  p.kind = kind;
  p.life = life;
  p.max = life;
  p.rot = 0;
  p.vr = 0;
  return p;
}

export function fxStars(fx: Fx, x: number, y: number, count: number, color: string, scale: number): void {
  for (let i = 0; i < count; i++) {
    const p = alloc(fx, "star", 26 + Math.floor(rand(fx) * 14));
    const a = rand(fx) * TAU;
    const v = (1.5 + rand(fx) * 2.5) * scale;
    p.x = x;
    p.y = y;
    p.vx = Math.cos(a) * v;
    p.vy = Math.sin(a) * v - 1.5 * scale;
    p.size = (5 + rand(fx) * 5) * scale;
    p.rot = rand(fx) * TAU;
    p.vr = (rand(fx) - 0.5) * 0.3;
    p.color = color;
  }
}

export function fxCoin(fx: Fx, x: number, y: number, tx: number, ty: number, size: number): void {
  const p = alloc(fx, "coin", 30);
  p.sx = x;
  p.sy = y;
  p.tx = tx;
  p.ty = ty;
  p.size = size;
}

export function fxPuff(fx: Fx, x: number, y: number, color: string, size: number): void {
  const p = alloc(fx, "puff", 22);
  p.x = x + (rand(fx) - 0.5) * size;
  p.y = y;
  p.vx = (rand(fx) - 0.5) * 0.6;
  p.vy = 1 + rand(fx);
  p.size = size;
  p.color = color;
}

export function fxRing(fx: Fx, x: number, y: number, color: string, size: number): void {
  const p = alloc(fx, "ring", 24);
  p.x = x;
  p.y = y;
  p.size = size;
  p.color = color;
}

export function fxConfetti(fx: Fx, w: number, count: number): void {
  for (let i = 0; i < count; i++) {
    const p = alloc(fx, "confetti", 100 + Math.floor(rand(fx) * 50));
    p.x = rand(fx) * w;
    p.y = -10 - rand(fx) * 120;
    p.vx = (rand(fx) - 0.5) * 2;
    p.vy = 2 + rand(fx) * 2.5;
    p.size = 6 + rand(fx) * 5;
    p.rot = rand(fx) * TAU;
    p.vr = (rand(fx) - 0.5) * 0.4;
    p.color = CONFETTI[Math.floor(rand(fx) * CONFETTI.length)];
  }
}

export function stepFx(fx: Fx): void {
  fx.tick++;
  for (const p of fx.parts) {
    if (p.life <= 0) continue;
    p.life--;
    if (p.kind === "coin" || p.kind === "ring") continue;
    p.x += p.vx;
    p.y += p.vy;
    p.rot += p.vr;
    if (p.kind === "star") p.vy += 0.12;
    else if (p.kind === "puff") p.size *= 1.03;
  }
}

// ---------- 預先畫好的貼圖與小圖 ----------

export interface Renderer {
  view: View;
  track: TrackId;
  /** 場景貼圖；tileH 是畫到畫面上時的高度（裝置像素） */
  tile: HTMLCanvasElement;
  tileH: number;
  sprites: Map<string, HTMLCanvasElement>;
  car: HTMLCanvasElement;
}

function makeSprite(scale: number, draw: (ctx: Ctx) => void): HTMLCanvasElement {
  const c = document.createElement("canvas");
  c.width = c.height = Math.ceil(SPRITE * scale);
  const ctx = c.getContext("2d");
  if (ctx) {
    ctx.setTransform(scale, 0, 0, scale, c.width / 2, c.height / 2);
    draw(ctx);
  }
  return c;
}

function buildTile(view: View, track: TrackId): { tile: HTMLCanvasElement; tileH: number } {
  const tileH = Math.max(1, Math.round(TILE_LEN * view.k * view.dpr));
  // 平板加高解析度時貼圖會很大，縮到大約六百萬像素以內
  const fullW = Math.ceil(view.w * view.dpr);
  const shrink = Math.min(1, Math.sqrt(6e6 / (fullW * tileH)));
  const tile = document.createElement("canvas");
  tile.width = Math.max(1, Math.round(fullW * shrink));
  tile.height = Math.max(1, Math.round(tileH * shrink));
  const ctx = tile.getContext("2d");
  if (ctx) {
    const sx = (tile.width / view.w) * view.k;
    const sy = tile.height / TILE_LEN;
    ctx.setTransform(sx, 0, 0, sy, (view.roadLeft / view.k) * sx, 0);
    paintScene(ctx, track, view.roadLeft / view.k, (view.w - view.roadLeft - view.roadW) / view.k);
  }
  return { tile, tileH };
}

export function createRenderer(view: View, track: TrackId, car: CarDef): Renderer {
  const scale = view.k * view.dpr;
  return {
    view,
    track,
    ...buildTile(view, track),
    sprites: new Map(),
    car: makeSprite(scale, (ctx) => drawCar(ctx, car)),
  };
}

function sprite(r: Renderer, kind: ItemKind, variant: number): HTMLCanvasElement {
  const key = kind === "coin" || ITEM_CLASS[kind] === "power" ? kind : `${kind}${variant}`;
  let s = r.sprites.get(key);
  if (!s) {
    s = makeSprite(r.view.k * r.view.dpr, (ctx) => drawItem(ctx, kind, variant));
    r.sprites.set(key, s);
  }
  return s;
}

// ---------- 每一格 ----------

function drawLine(ctx: Ctx, view: View, sy: number, finish: boolean): void {
  const { k, roadLeft, roadW } = view;
  if (!finish) {
    ctx.fillStyle = "rgba(255,255,255,0.9)";
    ctx.fillRect(roadLeft, sy - 3 * k, roadW, 6 * k);
    return;
  }
  const cell = roadW / 12;
  for (let row = 0; row < 3; row++) {
    for (let col = 0; col < 12; col++) {
      ctx.fillStyle = (row + col) % 2 === 0 ? "#FFFFFF" : "#263238";
      ctx.fillRect(roadLeft + col * cell, sy - (row - 0.5) * cell - cell, cell + 0.5, cell + 0.5);
    }
  }
  // 兩邊的旗桿和橫幅
  ctx.fillStyle = "#EF5350";
  ctx.fillRect(roadLeft - 7 * k, sy - 58 * k, 5 * k, 62 * k);
  ctx.fillRect(roadLeft + roadW + 2 * k, sy - 58 * k, 5 * k, 62 * k);
  ctx.fillStyle = "#FFCA28";
  ctx.fillRect(roadLeft - 7 * k, sy - 62 * k, roadW + 14 * k, 9 * k);
}

function drawParticles(ctx: Ctx, r: Renderer, fx: Fx): void {
  const coin = sprite(r, "coin", 0);
  for (const p of fx.parts) {
    if (p.life <= 0) continue;
    const t = 1 - p.life / p.max;
    if (p.kind === "coin") {
      // 從吃到的地方飛向右上角的收集欄
      const e = 1 - Math.pow(1 - t, 3);
      const cx = (p.sx + p.tx) / 2;
      const cy = Math.min(p.sy, p.ty) - 80;
      const x = (1 - e) * (1 - e) * p.sx + 2 * (1 - e) * e * cx + e * e * p.tx;
      const y = (1 - e) * (1 - e) * p.sy + 2 * (1 - e) * e * cy + e * e * p.ty;
      const size = p.size * (1 - e * 0.45);
      ctx.drawImage(coin, x - size / 2, y - size / 2, size, size);
    } else if (p.kind === "star") {
      ctx.globalAlpha = Math.min(1, (p.life / p.max) * 1.6);
      drawStar(ctx, p.x, p.y, p.size, p.color, p.rot);
    } else if (p.kind === "puff") {
      ctx.globalAlpha = (p.life / p.max) * 0.5;
      ctx.fillStyle = p.color;
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.size, 0, TAU);
      ctx.fill();
    } else if (p.kind === "ring") {
      ctx.globalAlpha = 1 - t;
      ctx.strokeStyle = p.color;
      ctx.lineWidth = 5 * (1 - t) + 1;
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.size * (0.5 + t * 1.4), 0, TAU);
      ctx.stroke();
    } else {
      ctx.globalAlpha = Math.min(1, p.life / 20);
      ctx.save();
      ctx.translate(p.x, p.y);
      ctx.rotate(p.rot);
      ctx.fillStyle = p.color;
      ctx.fillRect(-p.size / 2, -p.size / 4, p.size, p.size / 2);
      ctx.restore();
    }
    ctx.globalAlpha = 1;
  }
}

function timerArc(ctx: Ctx, x: number, y: number, radius: number, frac: number, color: string, width: number): void {
  ctx.strokeStyle = color;
  ctx.lineWidth = width;
  ctx.lineCap = "round";
  ctx.beginPath();
  ctx.arc(x, y, radius, -Math.PI / 2, -Math.PI / 2 + TAU * frac);
  ctx.stroke();
}

function drawPlayer(ctx: Ctx, r: Renderer, s: RaceState, fx: Fx): void {
  const { view } = r;
  const { k } = view;
  const x = view.roadLeft + s.carX * view.roadW;
  let y = view.carY;
  // 過終點線之後往前衝出畫面
  if (s.outcome === "finish") {
    const t = s.phase === "done" ? 999 : s.phaseTicks;
    y -= t * t * 0.07 * k;
    if (y < -80 * k) return;
  }
  const size = SPRITE * k;
  const boosting = s.boostTicks > 0;

  if (s.magnetTicks > 0) {
    const pulse = (fx.tick % 40) / 40;
    ctx.globalAlpha = 0.35 * (1 - pulse);
    ctx.strokeStyle = "#EF5350";
    ctx.lineWidth = 3 * k;
    ctx.beginPath();
    ctx.arc(x, y, MAGNET_RANGE * k * (1 - pulse * 0.75), 0, TAU);
    ctx.stroke();
    ctx.globalAlpha = 1;
  }
  if (boosting) {
    // 車尾的火焰
    const flick = 0.8 + ((fx.tick * 7) % 5) * 0.08;
    ctx.fillStyle = "#FF7043";
    ctx.beginPath();
    ctx.moveTo(x - 13 * k, y + 28 * k);
    ctx.lineTo(x, y + (28 + 44 * flick) * k);
    ctx.lineTo(x + 13 * k, y + 28 * k);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = "#FFEB3B";
    ctx.beginPath();
    ctx.moveTo(x - 7 * k, y + 28 * k);
    ctx.lineTo(x, y + (28 + 26 * flick) * k);
    ctx.lineTo(x + 7 * k, y + 28 * k);
    ctx.closePath();
    ctx.fill();
  }

  // 打滑轉一整圈；平常依轉向稍微歪頭；剛被撞到左右晃一下
  let rot = Math.max(-0.28, Math.min(0.28, (s.targetX - s.carX) * 1.8));
  if (s.slipTicks > 0) rot = (1 - s.slipTicks / SLIP_TICKS) * TAU * s.slipDir;
  const shake = s.bumpTicks > 0 ? Math.sin(s.bumpTicks * 1.3) * (s.bumpTicks / 45) * 5 * k : 0;
  // 無敵緩衝時閃爍（加速中不閃）
  const blink = s.graceTicks > 0 && !boosting && s.phase === "racing" && Math.floor(s.graceTicks / 6) % 2 === 0;

  ctx.fillStyle = "rgba(0,0,0,0.2)";
  ctx.beginPath();
  ctx.ellipse(x + shake + 3 * k, y + 5 * k, CAR_SIZE * 0.52 * k, CAR_SIZE * 0.64 * k, 0, 0, TAU);
  ctx.fill();

  ctx.save();
  ctx.translate(x + shake, y);
  ctx.rotate(rot);
  if (blink) ctx.globalAlpha = 0.45;
  ctx.drawImage(r.car, -size / 2, -size / 2, size, size);
  ctx.restore();

  if (s.shield) {
    const wob = 1 + Math.sin(fx.tick * 0.12) * 0.04;
    ctx.fillStyle = "rgba(129,212,250,0.28)";
    ctx.strokeStyle = "rgba(255,255,255,0.85)";
    ctx.lineWidth = 2.5 * k;
    ctx.beginPath();
    ctx.arc(x, y, 43 * k * wob, 0, TAU);
    ctx.fill();
    ctx.stroke();
    ctx.strokeStyle = "rgba(255,255,255,0.8)";
    ctx.beginPath();
    ctx.arc(x, y, 35 * k * wob, Math.PI * 1.15, Math.PI * 1.45);
    ctx.stroke();
  }
  // 道具還剩多久：繞著車子的一圈
  if (s.magnetTicks > 0) timerArc(ctx, x, y, 49 * k, s.magnetTicks / MAGNET_TICKS, "#EF5350", 4 * k);
  if (boosting) timerArc(ctx, x, y, 55 * k, s.boostTicks / BOOST_TICKS, "#FFB300", 4 * k);
}

/** 畫一格。ctx 是主畫布的 context，畫布的像素大小要等於 view.w × view.h × dpr */
export function drawFrame(ctx: Ctx, r: Renderer, s: RaceState, fx: Fx): void {
  const { view } = r;
  const { k, dpr } = view;
  const devW = ctx.canvas.width;
  const devH = ctx.canvas.height;

  // 1. 場景貼圖往下捲
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  const carDevY = Math.round(view.carY * dpr);
  const scroll = Math.round(s.dist * k * dpr);
  let top = ((carDevY + scroll) % r.tileH) - r.tileH;
  for (; top < devH; top += r.tileH) ctx.drawImage(r.tile, 0, top, devW, r.tileH);

  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  const toY = (y: number) => view.carY - y * k;

  // 2. 起跑線與終點線
  const startY = toY(START_LINE_Y - s.dist);
  if (startY < view.h + 10) drawLine(ctx, view, startY, false);
  const finishY = toY(s.track.length - s.dist);
  if (finishY > -80 * k && finishY < view.h + 80 * k) drawLine(ctx, view, finishY, true);

  // 3. 加速時的速度線
  if (s.boostTicks > 0) {
    ctx.fillStyle = "rgba(255,255,255,0.4)";
    for (let i = 0; i < 9; i++) {
      const x = view.roadLeft + ((i * 0.618 + 0.07) % 1) * view.roadW;
      const y = ((i * 131 + fx.tick * 26) % (view.h + 120)) - 60;
      ctx.fillRect(x, y, 2.5 * k, 46 * k);
    }
  }

  // 4. 路上的東西：先畫貼在地上的（水坑），再畫其他的
  const size = SPRITE * k;
  for (let pass = 0; pass < 2; pass++) {
    for (const it of s.items) {
      const cls = ITEM_CLASS[it.kind];
      if ((cls === "slick") !== (pass === 0)) continue;
      const sy = toY(it.y);
      if (sy < -size || sy > view.h + size) continue;
      const sx = view.roadLeft + it.x * view.roadW;
      const img = sprite(r, it.kind, it.variant);
      if (cls === "coin") {
        // 金幣左右翻轉
        const w = size * Math.abs(Math.cos(fx.tick * 0.07 + it.id));
        ctx.drawImage(img, sx - Math.max(w, size * 0.12) / 2, sy - size / 2, Math.max(w, size * 0.12), size);
      } else if (cls === "power") {
        const pulse = size * (1.08 + Math.sin(fx.tick * 0.15 + it.id) * 0.1);
        ctx.drawImage(img, sx - pulse / 2, sy - pulse / 2, pulse, pulse);
      } else {
        ctx.drawImage(img, sx - size / 2, sy - size / 2, size, size);
      }
    }
  }

  // 5. 夜晚：車頭燈照亮前面的路
  if (r.track === "night" && s.outcome !== "finish") {
    const x = view.roadLeft + s.carX * view.roadW;
    const beam = ctx.createLinearGradient(0, view.carY - 30 * k, 0, view.carY - 330 * k);
    beam.addColorStop(0, "rgba(255,245,180,0.34)");
    beam.addColorStop(1, "rgba(255,245,180,0)");
    ctx.fillStyle = beam;
    ctx.beginPath();
    ctx.moveTo(x - 20 * k, view.carY - 28 * k);
    ctx.lineTo(x - 95 * k, view.carY - 330 * k);
    ctx.lineTo(x + 95 * k, view.carY - 330 * k);
    ctx.lineTo(x + 20 * k, view.carY - 28 * k);
    ctx.closePath();
    ctx.fill();
  }

  drawPlayer(ctx, r, s, fx);
  drawParticles(ctx, r, fx);

  // 6. 雪地：飄雪（位置由計數器算出來，不用存狀態）
  if (r.track === "snow") {
    ctx.fillStyle = "rgba(255,255,255,0.85)";
    for (let i = 0; i < 34; i++) {
      const fall = fx.tick * (0.8 + (i % 5) * 0.25);
      const x = (i * 97.3 + Math.sin(fx.tick * 0.02 + i) * 14 + fall * 0.3) % view.w;
      const y = (i * 53.7 + fall) % (view.h + 10);
      const rad = 1.4 + (i % 3) * 0.7;
      ctx.beginPath();
      ctx.arc(x, y, rad, 0, TAU);
      ctx.fill();
    }
  }
}

// ---------- 選單上的小圖 ----------

function fitCanvas(canvas: HTMLCanvasElement): { ctx: Ctx; w: number; h: number } | null {
  const w = canvas.clientWidth;
  const h = canvas.clientHeight;
  const ctx = canvas.getContext("2d");
  if (!ctx || w === 0 || h === 0) return null;
  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  canvas.width = Math.round(w * dpr);
  canvas.height = Math.round(h * dpr);
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  ctx.clearRect(0, 0, w, h);
  return { ctx, w, h };
}

/** 賽道小圖：一小段路，加上這條賽道會遇到的東西 */
export function paintTrackThumb(canvas: HTMLCanvasElement, track: TrackDef): void {
  const fit = fitCanvas(canvas);
  if (!fit) return;
  const { ctx, w, h } = fit;
  const scale = (w * 0.66) / ROAD_W;
  const gl = (w * 0.17) / scale;
  ctx.save();
  ctx.translate(w * 0.17, 0);
  ctx.scale(scale, scale);
  paintScene(ctx, track.id, gl, gl);
  const rows = h / scale;
  const props: [ItemKind, number, number][] = [
    [track.solids[0], 0, 0.3],
    ["coin", 1, 0.2],
    ["coin", 1, 0.48],
    [track.trafficRate > 0 ? "traffic" : (track.slick ?? "coin"), 2, 0.62],
    ["coin", 0, 0.8],
  ];
  for (const [kind, lane, at] of props) {
    ctx.save();
    ctx.translate(LANE_X[lane] * ROAD_W, rows * at);
    ctx.scale(1.25, 1.25);
    drawItem(ctx, kind, 1);
    ctx.restore();
  }
  ctx.restore();
}

/** 車子小圖 */
export function paintCarThumb(canvas: HTMLCanvasElement, car: CarDef): void {
  const fit = fitCanvas(canvas);
  if (!fit) return;
  const { ctx, w, h } = fit;
  const scale = Math.min(w / 66, h / 78);
  ctx.translate(w / 2, h / 2);
  ctx.scale(scale, scale);
  drawCar(ctx, car);
}
