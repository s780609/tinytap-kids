/**
 * 賽車的畫面：把模擬狀態畫到 Canvas 上（座標換算在 lib/racing/view.ts）。
 * 省重繪成本的做法：場景（地面、路面、路邊的東西）先畫成一張可以上下接起來的貼圖，
 * 每一格切成一條一條貼上去，越遠的縮得越小；路上的東西和車子先畫成小圖，只做 drawImage；
 * 特效用固定大小的粒子池，不在每一格配置物件。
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
import { depthAt, scaleAt, xAt, yAt, type View } from "@/lib/racing/view";
import { TILE_LEN, drawCar, drawItem, drawStar, paintScene } from "./art";
import { placeProps, propKey, propSprite, stampProp, type RoadsideProp } from "./roadside";

type Ctx = CanvasRenderingContext2D;

const TAU = Math.PI * 2;
/** 起跑線畫在車子前面一點點 */
const START_LINE_Y = 46;
/** 小圖的邊長（邏輯單位），放得下最大的東西加陰影 */
const SPRITE = 76;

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
  /** 加速的感覺（0～1）：慢慢進去、慢慢出來，畫面才不會一下子跳掉 */
  rush: number;
}

const POOL = 170;
const CONFETTI = ["#F2545B", "#FFCA3A", "#38B36A", "#3D8BFD", "#8465E8", "#FF8A3D"];

export function createFx(): Fx {
  const parts: Particle[] = [];
  for (let i = 0; i < POOL; i++) {
    parts.push({ kind: "puff", life: 0, max: 1, x: 0, y: 0, vx: 0, vy: 0, size: 0, rot: 0, vr: 0, color: "#fff", sx: 0, sy: 0, tx: 0, ty: 0 });
  }
  return { parts, next: 0, seed: 12345, tick: 0, rush: 0 };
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

/** 從左右兩邊往路中間噴的彩帶炮（過終點） */
export function fxCannon(fx: Fx, view: View, side: -1 | 1, count: number): void {
  const power = Math.sqrt(view.h) * 0.42;
  for (let i = 0; i < count; i++) {
    const p = alloc(fx, "confetti", 90 + Math.floor(rand(fx) * 50));
    p.x = side < 0 ? -6 : view.w + 6;
    p.y = view.h * 0.72;
    p.vx = -side * (0.3 + rand(fx) * 0.7) * power * 0.75;
    p.vy = -(0.6 + rand(fx) * 0.5) * power;
    p.size = 8 + rand(fx) * 7;
    p.rot = rand(fx) * TAU;
    p.vr = (rand(fx) - 0.5) * 0.5;
    p.color = CONFETTI[Math.floor(rand(fx) * CONFETTI.length)];
  }
}

/** boosting：正在加速 */
export function stepFx(fx: Fx, boosting: boolean): void {
  fx.tick++;
  fx.rush += ((boosting ? 1 : 0) - fx.rush) * 0.1;
  for (const p of fx.parts) {
    if (p.life <= 0) continue;
    p.life--;
    if (p.kind === "coin" || p.kind === "ring") continue;
    p.x += p.vx;
    p.y += p.vy;
    p.rot += p.vr;
    if (p.kind === "star") p.vy += 0.12;
    else if (p.kind === "confetti") {
      // 炮噴出來的先衝再飄，灑下來的速度不變
      p.vx *= 0.98;
      if (p.vy < 3.4) p.vy += 0.16;
    }
    else if (p.kind === "puff") p.size *= 1.03;
  }
}

// ---------- 預先畫好的貼圖與小圖 ----------

export interface Renderer {
  view: View;
  track: TrackId;
  /** 場景貼圖，最下面多接一段開頭，跨過接縫時不用切兩次 */
  tile: HTMLCanvasElement;
  /** 貼圖一個邏輯單位是幾個像素 */
  tileScale: number;
  /** 路的中心在貼圖上離左邊多遠（邏輯單位） */
  tileMid: number;
  /** 一條一條貼的時候，每條幾個裝置像素高 */
  strip: number;
  /** 路邊站著的東西與它們的小圖 */
  props: RoadsideProp[];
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

/** 貼圖尾巴多接這麼長（邏輯單位），比任何一條的高度都長 */
const TILE_PAD = 60;

function buildTile(view: View, track: TrackId): Pick<Renderer, "tile" | "tileScale" | "tileMid" | "strip"> {
  // 最遠那一排看得到最多路邊的風景，貼圖要那麼寬
  const farScale = scaleAt(view, Math.max(0, depthAt(view, 0)));
  const tileMid = Math.max(view.cx, view.w - view.cx) / farScale + 4;
  const wide = tileMid * 2;
  // 近的地方要清楚，但貼圖很大時縮到大約六百萬像素以內
  const tileScale = Math.min(view.k * view.dpr, Math.sqrt(6e6 / (wide * (TILE_LEN + TILE_PAD))));
  const tile = document.createElement("canvas");
  tile.width = Math.ceil(wide * tileScale);
  tile.height = Math.ceil((TILE_LEN + TILE_PAD) * tileScale);
  const ctx = tile.getContext("2d");
  if (ctx) {
    const side = tileMid - ROAD_W / 2;
    ctx.setTransform(tileScale, 0, 0, tileScale, side * tileScale, 0);
    paintScene(ctx, track, side, side);
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.drawImage(tile, 0, 0, tile.width, TILE_PAD * tileScale, 0, TILE_LEN * tileScale, tile.width, TILE_PAD * tileScale);
  }
  // 路邊往內斜得越多，條就要切得越細，邊線才不會變成鋸齒
  const slope = ((view.k - farScale) * ROAD_W) / 2 / view.carY;
  const strip = Math.max(2, Math.min(6, Math.round(1 / Math.max(0.05, slope))));
  return { tile, tileScale, tileMid, strip };
}

export function createRenderer(view: View, track: TrackId, car: CarDef): Renderer {
  const scale = view.k * view.dpr;
  const ground = buildTile(view, track);
  return {
    view,
    track,
    ...ground,
    props: placeProps(track, ground.tileMid - ROAD_W / 2),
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

/** 場景：從上到下一條一條貼，每一條用自己那個距離的比例 */
function drawGround(ctx: Ctx, r: Renderer, dist: number): void {
  const { view, tile, tileScale, tileMid, strip } = r;
  const { dpr, w } = view;
  const devW = ctx.canvas.width;
  const devH = ctx.canvas.height;
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  let far = depthAt(view, 0);
  for (let y = 0; y < devH; y += strip) {
    const near = depthAt(view, (y + strip) / dpr);
    const scale = scaleAt(view, (far + near) / 2);
    const v = (((-(dist + far)) % TILE_LEN) + TILE_LEN) % TILE_LEN;
    const sx = (tileMid - view.cx / scale) * tileScale;
    ctx.drawImage(tile, sx, v * tileScale, (w / scale) * tileScale, Math.max(0.5, (far - near) * tileScale), 0, y, devW, strip);
    far = near;
  }
}

/** 路邊的樹、大樓…：由遠到近立在地上 */
function drawRoadside(ctx: Ctx, r: Renderer, dist: number, near: number, far: number): void {
  const { view, props, sprites } = r;
  // 貼圖上 y 的地方，離車子 -y - dist（每 TILE_LEN 重複一次）
  const phase = ((dist % TILE_LEN) + TILE_LEN) % TILE_LEN;
  const first = Math.ceil((far + phase) / TILE_LEN) * TILE_LEN;
  for (let base = first; base - phase > near - TILE_LEN; base -= TILE_LEN) {
    for (const p of props) {
      const d = base - p.y - phase;
      // 高的東西腳還在畫面下面一點點，頭就看得到了，多畫一段
      if (d < near - 60 || d > far + 40) continue;
      const key = propKey(p);
      let img = sprites.get(key);
      if (!img) {
        img = propSprite(p, r.track, view.k * view.dpr);
        sprites.set(key, img);
      }
      const scale = scaleAt(view, d);
      const x = xAt(view, p.x / ROAD_W, d);
      if (x < -60 * scale || x > view.w + 60 * scale) continue;
      stampProp(ctx, img, p, x, yAt(view, d), scale);
    }
  }
}

/** 橫跨路面的一條帶子，從前方 d0 到 d1、路面 x0 到 x1 */
function roadQuad(ctx: Ctx, view: View, x0: number, x1: number, d0: number, d1: number): void {
  ctx.beginPath();
  ctx.moveTo(xAt(view, x0, d0), yAt(view, d0));
  ctx.lineTo(xAt(view, x1, d0), yAt(view, d0));
  ctx.lineTo(xAt(view, x1, d1), yAt(view, d1));
  ctx.lineTo(xAt(view, x0, d1), yAt(view, d1));
  ctx.fill();
}

/** 終點線的格子（畫在車子底下） */
function drawFinishLine(ctx: Ctx, view: View, d: number): void {
  for (let row = 0; row < 3; row++) {
    for (let col = 0; col < 12; col++) {
      ctx.fillStyle = (row + col) % 2 === 0 ? "#FFFFFF" : "#24305E";
      roadQuad(ctx, view, col / 12, (col + 1) / 12, d + row * 22, d + row * 22 + 22.6);
    }
  }
}

const BALLOONS = ["#F2545B", "#FFCA3A", "#3D8BFD", "#38B36A", "#8465E8"];

/** 終點拱門：兩根柱子、寫著「終點」的橫幅和兩邊的氣球（蓋在車子上面，車子從底下穿過去） */
function drawFinishArch(ctx: Ctx, view: View, d: number, tick: number): void {
  const k = scaleAt(view, d);
  const y = yAt(view, d);
  const left = xAt(view, 0, d) - 10 * k;
  const right = xAt(view, 1, d) + 10 * k;
  const top = y - 104 * k;
  for (const x of [left, right]) {
    ctx.fillStyle = "#FFFFFF";
    ctx.fillRect(x - 6 * k, top, 12 * k, 108 * k);
    ctx.fillStyle = "#F2545B";
    for (let i = 0; i < 4; i++) ctx.fillRect(x - 6 * k, top + (14 + i * 26) * k, 12 * k, 13 * k);
    // 氣球串
    for (let i = 0; i < 5; i++) {
      const side = x === left ? -1 : 1;
      const bx = x + side * (8 + (i % 2) * 15) * k + Math.sin(tick * 0.05 + i) * 2 * k;
      const by = top + (-6 + i * 15) * k;
      ctx.fillStyle = BALLOONS[i];
      ctx.beginPath();
      ctx.ellipse(bx, by, 11 * k, 13 * k, 0, 0, TAU);
      ctx.fill();
      ctx.fillStyle = "rgba(255,255,255,0.55)";
      ctx.beginPath();
      ctx.arc(bx - 4 * k, by - 5 * k, 2.6 * k, 0, TAU);
      ctx.fill();
    }
  }
  const w = right - left;
  const bandH = 40 * k;
  ctx.fillStyle = "#C23540";
  ctx.beginPath();
  ctx.roundRect(left - 8 * k, top - 14 * k, w + 16 * k, bandH + 5 * k, 10 * k);
  ctx.fill();
  ctx.fillStyle = "#F2545B";
  ctx.beginPath();
  ctx.roundRect(left - 8 * k, top - 14 * k, w + 16 * k, bandH, 10 * k);
  ctx.fill();
  // 橫幅兩頭的格子旗花樣，中間是字
  const cell = bandH / 4;
  for (const x0 of [left + 6 * k, right - 6 * k - cell * 4]) {
    for (let i = 0; i < 16; i++) {
      ctx.fillStyle = (i + Math.floor(i / 4)) % 2 ? "#24305E" : "#FFFFFF";
      ctx.fillRect(x0 + (i % 4) * cell, top - 14 * k + Math.floor(i / 4) * cell, cell + 0.4, cell + 0.4);
    }
  }
  ctx.fillStyle = "#FFFFFF";
  ctx.font = `800 ${30 * k}px "TinyTap", sans-serif`;
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillText("終點", (left + right) / 2, top + 7 * k);
}

function drawParticles(ctx: Ctx, r: Renderer, fx: Fx): void {
  const coin = sprite(r, "coin", 0);
  for (const p of fx.parts) {
    if (p.life <= 0) continue;
    const t = 1 - p.life / p.max;
    if (p.kind === "coin") {
      // 從吃到的地方飛向上面的金幣格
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
  // 加速時車子往前衝一點；過終點線之後一路往前開走，越來越小
  let ahead = fx.rush * 16;
  if (s.outcome === "finish") {
    const t = s.phase === "done" ? 999 : s.phaseTicks;
    ahead += t * t * 0.09;
    if (yAt(view, ahead) < -60 * scaleAt(view, ahead)) return;
  }
  const k = scaleAt(view, ahead);
  const x = xAt(view, s.carX, ahead);
  const y = yAt(view, ahead);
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
    // 殘影：車子後面拖著幾個淡淡的自己
    for (let i = 3; i > 0; i--) {
      ctx.globalAlpha = 0.13 * fx.rush * (4 - i);
      ctx.drawImage(r.car, x - size / 2, y - size / 2 + i * 15 * k, size, size);
    }
    ctx.globalAlpha = 1;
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
  let rot = Math.max(-0.28, Math.min(0.28, (s.targetX - s.carX) * 2.2));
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

/** 加速時畫面兩邊往外噴的速度線 */
function drawRush(ctx: Ctx, view: View, fx: Fx): void {
  if (fx.rush < 0.03) return;
  const { w, h, cx } = view;
  const oy = h * 0.12;
  const reach = Math.hypot(w, h) * 0.62;
  // 直拿時畫面窄，角度收小一點線才不會馬上跑出去
  const [lo, span] = view.landscape ? [0.42, 1.05] : [0.16, 0.36];
  ctx.fillStyle = `rgba(255,255,255,${0.55 * fx.rush})`;
  ctx.beginPath();
  for (let i = 0; i < 26; i++) {
    // 只在左右兩側，不蓋住正前方的路
    const side = i % 2 ? 1 : -1;
    const a = Math.PI / 2 - side * (lo + ((i * 0.618) % 1) * span);
    const t = ((fx.tick * 0.035 + i * 0.37) % 1) ** 1.4;
    const r0 = reach * (0.42 + t * 0.7);
    const r1 = r0 + reach * 0.2 * (0.5 + t);
    const half = 0.006 + 0.006 * t;
    ctx.moveTo(cx + Math.cos(a) * r0, oy + Math.sin(a) * r0);
    ctx.lineTo(cx + Math.cos(a - half) * r1, oy + Math.sin(a - half) * r1);
    ctx.lineTo(cx + Math.cos(a + half) * r1, oy + Math.sin(a + half) * r1);
  }
  ctx.fill();
}

/** 畫一格。ctx 是主畫布的 context，畫布的像素大小要等於 view.w × view.h × dpr */
export function drawFrame(ctx: Ctx, r: Renderer, s: RaceState, fx: Fx): void {
  const { view } = r;
  const { dpr } = view;

  // 1. 場景
  drawGround(ctx, r, s.dist);
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  const far = depthAt(view, 0);
  const near = depthAt(view, view.h);

  // 2. 起跑線與終點線
  const start = START_LINE_Y - s.dist;
  if (start > near - 10) {
    ctx.fillStyle = "rgba(255,255,255,0.9)";
    roadQuad(ctx, view, 0, 1, start - 3, start + 5);
  }
  const finish = s.track.length - s.dist;
  if (finish > near - 80 && finish < far) drawFinishLine(ctx, view, finish);

  drawRoadside(ctx, r, s.dist, near, far);

  // 3. 路上的東西：先畫貼在地上的（水坑），再由遠到近畫其他的
  for (let pass = 0; pass < 2; pass++) {
    for (let i = s.items.length - 1; i >= 0; i--) {
      const it = s.items[i];
      const cls = ITEM_CLASS[it.kind];
      if ((cls === "slick") !== (pass === 0)) continue;
      const size = SPRITE * scaleAt(view, it.y);
      const sy = yAt(view, it.y);
      if (sy < -size || sy > view.h + size) continue;
      const sx = xAt(view, it.x, it.y);
      const img = sprite(r, it.kind, it.variant);
      if (cls === "coin") {
        // 金幣左右翻轉
        const w = Math.max(size * Math.abs(Math.cos(fx.tick * 0.07 + it.id)), size * 0.12);
        ctx.drawImage(img, sx - w / 2, sy - size / 2, w, size);
      } else if (cls === "power") {
        const pulse = size * (1.12 + Math.sin(fx.tick * 0.15 + it.id) * 0.1);
        ctx.drawImage(img, sx - pulse / 2, sy - pulse / 2, pulse, pulse);
      } else {
        ctx.drawImage(img, sx - size / 2, sy - size / 2, size, size);
      }
    }
  }

  // 4. 夜晚：車頭燈照亮前面的路
  if (r.track === "night" && s.outcome !== "finish") {
    const beam = ctx.createLinearGradient(0, yAt(view, 30), 0, yAt(view, 330));
    beam.addColorStop(0, "rgba(255,245,180,0.36)");
    beam.addColorStop(1, "rgba(255,245,180,0)");
    ctx.fillStyle = beam;
    const x0 = 20 / ROAD_W;
    const x1 = 100 / ROAD_W;
    ctx.beginPath();
    ctx.moveTo(xAt(view, s.carX - x0, 28), yAt(view, 28));
    ctx.lineTo(xAt(view, s.carX - x1, 330), yAt(view, 330));
    ctx.lineTo(xAt(view, s.carX + x1, 330), yAt(view, 330));
    ctx.lineTo(xAt(view, s.carX + x0, 28), yAt(view, 28));
    ctx.fill();
  }

  drawPlayer(ctx, r, s, fx);
  if (finish > near - 160 && finish < far + 160) drawFinishArch(ctx, view, finish, fx.tick);
  drawRush(ctx, view, fx);
  drawParticles(ctx, r, fx);

  // 5. 雪地：飄雪（位置由計數器算出來，不用存狀態）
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

/** 賽道小圖：從車子的角度往前看一小段路，加上這條賽道會遇到的東西 */
export function paintTrackThumb(canvas: HTMLCanvasElement, track: TrackDef): void {
  const fit = fitCanvas(canvas);
  if (!fit) return;
  const { ctx, w, h } = fit;
  const roadW = Math.min(w * 0.62, h * 0.9);
  const scale = roadW / ROAD_W;
  const side = (w - roadW) / 2 / scale;
  ctx.save();
  ctx.translate(side * scale, 0);
  ctx.scale(scale, scale);
  paintScene(ctx, track.id, side, side);
  const rows = h / scale;
  for (const p of placeProps(track.id, side)) {
    // 只挑小圖範圍裡的，靠邊站好
    if (p.y > rows + 60 || p.y < 40) continue;
    stampProp(ctx, propSprite(p, track.id, 1), p, p.x, p.y, 1);
  }
  const props: [ItemKind, number, number][] = [
    [track.solids[0], 0, 0.26],
    ["coin", 1, 0.2],
    ["coin", 1, 0.52],
    [track.trafficRate > 0 ? "traffic" : (track.slick ?? "coin"), 2, 0.42],
  ];
  for (const [kind, lane, at] of props) {
    ctx.save();
    ctx.translate(LANE_X[lane] * ROAD_W, rows * at);
    ctx.scale(1.7, 1.7);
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
