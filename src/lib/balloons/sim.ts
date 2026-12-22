/**
 * 氣球點點樂的世界模擬（純邏輯，固定 60 tick/秒，亂數可重現）。
 * 氣球從下面飄上來；戳到就爆、沒戳到只是飄走，沒有任何失敗。
 * 座標單位是 CSS px，原點在左上角。
 */

import { rand, randInt } from "../tank/rng.ts";
import { growRainbow, rainbowArc, rainbowPoint, rainbowSlope } from "./rainbow.ts";

export const TICKS_PER_SEC = 60;
/** 每戳破這麼多顆就來一場小慶祝 */
export const CELEBRATE_EVERY = 10;
export const MAX_PARTICLES = 240;
export const MAX_CRITTERS = 3;
/** 手指按在空白處這麼久（tick）才開始吹氣球，短短拍一下只有火花 */
export const HOLD_TICKS = 10;
/** 慶祝持續多久（tick） */
export const PARTY_TICKS = 150;
const PARTY_BALLOON_EVERY = 8;
/** 小動物坐多久之後自己走掉（tick） */
const CRITTER_SIT_TICKS = 9 * TICKS_PER_SEC;
const CRITTER_HOP_TICKS = 26;
/** 慶祝時小動物從彩虹上溜下來要多久（tick），比慶祝短一點，落地時彩虹還在 */
const SLIDE_TICKS = 120;
/** 戳破的氣球飛出去的光點，多久飛到彩虹上（tick） */
const MOTE_TICKS = 28;
const STAR_RAIN_TICKS = 84;
/** 連續幾顆普通氣球之後，下一顆一定是特別的 */
const PITY_LIMIT = 5;
/** 天上快沒氣球時，新氣球一開始衝多快（平常上升速度的幾倍，衝一下就慢下來） */
const RUSH = 9;

export const PALETTE = [
  "#FF69B4",
  "#4FC3F7",
  "#FFD54F",
  "#81C784",
  "#CE93D8",
  "#FFB74D",
  "#EF5350",
  "#64B5F6",
];

export const RAINBOW_COLORS = ["#EF5350", "#FF9800", "#FFD54F", "#66BB6A", "#29B6F6", "#5C6BC0", "#AB47BC"];

export const SHAPES = ["round", "oval", "heart", "bear", "bunny"] as const;
export type BalloonShape = (typeof SHAPES)[number];

/**
 * normal：普通氣球；star：星星氣球（爆了下星星雨）；rainbow：彩虹氣球（彩虹掃過，整片連環爆）；
 * gift：吊著禮物的氣球（掉出一隻撐降落傘的小動物）；mama：大氣球（分成五顆小氣球）
 */
export type BalloonKind = "normal" | "star" | "rainbow" | "gift" | "mama";

export interface Balloon {
  id: number;
  kind: BalloonKind;
  shape: BalloonShape;
  /** 左右擺動的中心 */
  bx: number;
  x: number;
  y: number;
  r: number;
  vx: number;
  /** 目前的垂直速度（負的往上） */
  vy: number;
  /** 穩定後的上升速度（負的） */
  rise: number;
  swayAmp: number;
  swayPhase: number;
  swaySpeed: number;
  /** PALETTE 的索引 */
  color: number;
  /** 正在吹這顆氣球的手指（pointerId）；null = 自由飄 */
  holder: number | null;
  age: number;
  /** 慶祝時衝上來的小氣球，不算在場上的數量裡 */
  party: boolean;
}

export type ParticleKind = "dot" | "star" | "confetti" | "ring" | "mote";

export interface Particle {
  kind: ParticleKind;
  x: number;
  y: number;
  vx: number;
  vy: number;
  size: number;
  color: string;
  life: number;
  maxLife: number;
  gravity: number;
  rot: number;
  vr: number;
  /** mote（飛去彩虹的光點）：起點與終點，位置照 life 算，不用速度 */
  path?: { x0: number; y0: number; x1: number; y1: number };
}

export interface Critter {
  id: number;
  /** 第幾種動物（0 ~ critterKinds-1），畫面自己決定對應哪一隻 */
  animal: number;
  x: number;
  y: number;
  /** fall：撐降落傘往下飄；slide：慶祝時溜彩虹；sit：坐在草地上；leave：走出畫面 */
  state: "fall" | "slide" | "sit" | "leave";
  /** 進入目前狀態後過了幾 tick */
  t: number;
  /** 還在跳的 tick 數（0 = 沒在跳） */
  hop: number;
  dir: -1 | 1;
  size: number;
}

export interface Sweep {
  x: number;
  y: number;
  radius: number;
  max: number;
  speed: number;
  cool: number;
}

interface Hold {
  pointer: number;
  x: number;
  y: number;
  ticks: number;
  balloon: number | null;
}

export type BalloonEvent =
  | { type: "pop"; kind: BalloonKind; x: number; y: number; r: number; color: number; chain: boolean }
  | { type: "spark"; x: number; y: number }
  | { type: "puff"; level: number }
  | { type: "burst"; x: number; y: number }
  | { type: "split"; x: number; y: number }
  | { type: "starRain" }
  | { type: "rainbow" }
  | { type: "celebrate"; count: number }
  | { type: "critterOut"; id: number; animal: number }
  | { type: "critterLand"; id: number; animal: number }
  | { type: "critterTap"; id: number; animal: number }
  | { type: "critterGone"; id: number };

export interface World {
  seed: number;
  tick: number;
  w: number;
  h: number;
  /** 畫面底下讓給手勢列的高度，草地會墊高這麼多 */
  bottom: number;
  /** 氣球的基準半徑（跟著畫面大小） */
  base: number;
  /** 場上要維持的氣球數 */
  target: number;
  balloons: Balloon[];
  particles: Particle[];
  critters: Critter[];
  holds: Hold[];
  sweep: Sweep | null;
  starRain: number;
  party: number;
  /** 總共戳破幾顆 */
  pops: number;
  /** 這一輪慶祝前已經戳破的氣球顏色（長度 < CELEBRATE_EVERY） */
  streak: number[];
  /** 天上的彩虹現在長到哪裡（0～1），慢慢追上戳破的數量 */
  rainbow: number;
  celebrations: number;
  spawnCool: number;
  pity: number;
  nextId: number;
  critterKinds: number;
  lastAnimal: number;
  /** 這個 tick 之後發生的事（畫面讀完就清空） */
  events: BalloonEvent[];
}

const clamp = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, v));

function layout(world: World) {
  const { w, h } = world;
  world.base = clamp(Math.min(w, h) * 0.11, 34, 60);
  world.target = clamp(Math.round((w * h) / 42000) + 3, 6, 12);
}

/** 小動物站的地方（腳底），離畫面底下留一段，不會被切掉或壓到手勢列 */
export function groundY(world: World): number {
  return world.h - world.bottom - clamp(world.h * 0.045, 18, 40);
}

/** 草地從哪裡開始：小動物站在草地中間，氣球從草地後面升起來 */
export function hillY(world: World): number {
  return groundY(world) - world.base * 0.9;
}

/** 現在這個畫面大小的彩虹 */
export function worldRainbow(world: World) {
  return rainbowArc(world.w, world.h, hillY(world));
}

/** 吹氣球最大能吹到多大，再吹就爆 */
export function maxInflate(world: World): number {
  return world.base * 2.3;
}

export function createWorld(w: number, h: number, seed: number, critterKinds = 1, bottom = 0): World {
  const world: World = {
    seed: seed >>> 0,
    tick: 0,
    w,
    h,
    bottom,
    base: 40,
    target: 8,
    balloons: [],
    particles: [],
    critters: [],
    holds: [],
    sweep: null,
    starRain: 0,
    party: 0,
    pops: 0,
    streak: [],
    rainbow: 0,
    celebrations: 0,
    spawnCool: 0,
    pity: 0,
    nextId: 1,
    critterKinds: Math.max(1, critterKinds),
    lastAnimal: -1,
    events: [],
  };
  layout(world);
  // 一開始就有氣球散在畫面上，而且一定有禮物和星星可以發現
  const forced: BalloonKind[] = ["gift", "star"];
  for (let i = 0; i < world.target; i++) {
    const b = spawnBalloon(world, forced[i]);
    b.y = h * (0.18 + 0.7 * rand(world));
  }
  return world;
}

/** 畫面大小改變（轉向）：氣球、小動物按比例搬到新畫面裡 */
export function resizeWorld(world: World, w: number, h: number, bottom = world.bottom) {
  if (w === world.w && h === world.h && bottom === world.bottom) return;
  const sx = w / world.w;
  const sy = h / world.h;
  world.w = w;
  world.h = h;
  world.bottom = bottom;
  layout(world);
  for (const b of world.balloons) {
    b.bx *= sx;
    b.x *= sx;
    b.y *= sy;
  }
  for (const c of world.critters) {
    c.x *= sx;
    c.y = c.state === "fall" ? c.y * sy : groundY(world) - c.size / 2;
  }
  world.sweep = null;
}

function pickKind(world: World): BalloonKind {
  const hasRainbow = world.sweep !== null || world.balloons.some((b) => b.kind === "rainbow");
  const roll = rand(world);
  let kind: BalloonKind = "normal";
  if (roll < 0.12) kind = "star";
  else if (roll < 0.24) kind = "gift";
  else if (roll < 0.32) kind = "mama";
  else if (roll < 0.39) kind = "rainbow";
  if (kind === "normal" && world.pity >= PITY_LIMIT) {
    kind = (["star", "gift", "mama", "rainbow"] as const)[randInt(world, 0, 3)];
  }
  if (kind === "rainbow" && hasRainbow) kind = "star";
  return kind;
}

function spawnBalloon(world: World, forcedKind?: BalloonKind): Balloon {
  const kind = forcedKind ?? pickKind(world);
  world.pity = kind === "normal" ? world.pity + 1 : 0;
  const size = kind === "mama" ? 1.65 : 0.82 + 0.4 * rand(world);
  const r = world.base * size;
  const seconds = 9 + 6 * rand(world);
  const rise = -world.h / (seconds * TICKS_PER_SEC);
  const bx = r + rand(world) * Math.max(1, world.w - 2 * r);
  const b: Balloon = {
    id: world.nextId++,
    kind,
    shape: kind === "normal" ? SHAPES[randInt(world, 0, SHAPES.length - 1)] : "round",
    bx,
    x: bx,
    y: world.h + r * 1.6,
    r,
    vx: 0,
    vy: rise,
    rise,
    swayAmp: world.base * (0.15 + 0.45 * rand(world)),
    swayPhase: rand(world) * Math.PI * 2,
    swaySpeed: 0.012 + 0.016 * rand(world),
    color: randInt(world, 0, PALETTE.length - 1),
    holder: null,
    age: 0,
    party: false,
  };
  world.balloons.push(b);
  return b;
}

function addParticle(world: World, p: Particle) {
  if (world.particles.length < MAX_PARTICLES) world.particles.push(p);
}

function burstParticles(world: World, x: number, y: number, color: string, count: number, power: number) {
  for (let i = 0; i < count; i++) {
    const angle = (Math.PI * 2 * i) / count + (rand(world) - 0.5) * 0.6;
    const speed = power * (0.5 + rand(world));
    addParticle(world, {
      kind: "dot",
      x,
      y,
      vx: Math.cos(angle) * speed,
      vy: Math.sin(angle) * speed,
      size: 3 + rand(world) * 5,
      color,
      life: 0,
      maxLife: 36 + randInt(world, 0, 24),
      gravity: 0.09,
      rot: 0,
      vr: 0,
    });
  }
  addParticle(world, {
    kind: "ring",
    x,
    y,
    vx: 0,
    vy: 0,
    size: power * 5,
    color,
    life: 0,
    maxLife: 18,
    gravity: 0,
    rot: 0,
    vr: 0,
  });
}

function confetti(world: World, x: number, y: number, count: number, dir: number) {
  for (let i = 0; i < count; i++) {
    const angle = dir + (rand(world) - 0.5) * 1.1;
    const speed = 6 + rand(world) * 8;
    addParticle(world, {
      kind: "confetti",
      x,
      y,
      vx: Math.cos(angle) * speed,
      vy: Math.sin(angle) * speed,
      size: 5 + rand(world) * 5,
      color: RAINBOW_COLORS[randInt(world, 0, RAINBOW_COLORS.length - 1)],
      life: 0,
      maxLife: 80 + randInt(world, 0, 50),
      gravity: 0.13,
      rot: rand(world) * Math.PI * 2,
      vr: (rand(world) - 0.5) * 0.5,
    });
  }
}

function sparkle(world: World, x: number, y: number) {
  const colors = ["#FFD54F", "#FFFFFF", "#FFB74D"];
  for (let i = 0; i < 7; i++) {
    const angle = rand(world) * Math.PI * 2;
    const speed = 1 + rand(world) * 2.4;
    addParticle(world, {
      kind: i % 2 === 0 ? "star" : "dot",
      x,
      y,
      vx: Math.cos(angle) * speed,
      vy: Math.sin(angle) * speed,
      size: i % 2 === 0 ? 6 + rand(world) * 5 : 2 + rand(world) * 3,
      color: colors[i % colors.length],
      life: 0,
      maxLife: 26 + randInt(world, 0, 12),
      gravity: 0,
      rot: rand(world) * Math.PI,
      vr: 0.1,
    });
  }
}

/** 光點從戳破的氣球飛到彩虹的尖端，看得出來是「戳氣球讓彩虹變長」 */
function sendMote(world: World, x: number, y: number, color: string) {
  const tip = rainbowPoint(worldRainbow(world), (world.streak.length + 1) / CELEBRATE_EVERY, 0);
  for (let i = 0; i < 3; i++) {
    addParticle(world, {
      kind: "mote",
      x,
      y,
      vx: 0,
      vy: 0,
      size: 8 - i * 2,
      color,
      // 後面兩顆晚一點出發，像尾巴
      life: -i * 3,
      maxLife: MOTE_TICKS,
      gravity: 0,
      rot: 0,
      vr: 0,
      path: { x0: x, y0: y, x1: tip.x, y1: tip.y },
    });
  }
}

function addCritter(world: World, x: number, y: number, state: "fall" | "slide") {
  // 草地上太擠的話，請最早來的那隻先回家
  const staying = world.critters.filter((c) => c.state !== "leave");
  if (staying.length >= MAX_CRITTERS) {
    staying[0].state = "leave";
    staying[0].t = 0;
  }
  let animal = randInt(world, 0, world.critterKinds - 1);
  if (animal === world.lastAnimal) animal = (animal + 1) % world.critterKinds;
  world.lastAnimal = animal;
  const size = world.base * 1.7;
  const c: Critter = {
    id: world.nextId++,
    animal,
    x: clamp(x, size * 0.6, world.w - size * 0.6),
    y,
    state,
    t: 0,
    hop: 0,
    dir: x < world.w / 2 ? 1 : -1,
    size,
  };
  world.critters.push(c);
  world.events.push({ type: "critterOut", id: c.id, animal });
}

function celebrate(world: World) {
  world.celebrations++;
  world.streak = [];
  world.party = PARTY_TICKS;
  confetti(world, 0, world.h, 32, -Math.PI / 3);
  confetti(world, world.w, world.h, 32, (-Math.PI * 2) / 3);
  const foot = rainbowPoint(worldRainbow(world), 0);
  addCritter(world, foot.x, foot.y, "slide");
  world.events.push({ type: "celebrate", count: world.celebrations });
}

/** 戳破一顆氣球：粒子、特別氣球的驚喜、累計慶祝 */
function popBalloon(world: World, b: Balloon, chain: boolean) {
  const idx = world.balloons.indexOf(b);
  if (idx === -1) return;
  world.balloons.splice(idx, 1);
  for (const hold of world.holds) if (hold.balloon === b.id) hold.balloon = null;

  const color = PALETTE[b.color];
  burstParticles(world, b.x, b.y, color, b.kind === "mama" ? 18 : 12, 2 + b.r / 14);
  world.events.push({ type: "pop", kind: b.kind, x: b.x, y: b.y, r: b.r, color: b.color, chain });

  if (b.kind === "star") {
    world.starRain = STAR_RAIN_TICKS;
    world.events.push({ type: "starRain" });
  } else if (b.kind === "gift") {
    addCritter(world, b.x, b.y + b.r, "fall");
  } else if (b.kind === "rainbow" && !chain) {
    const max = Math.hypot(Math.max(b.x, world.w - b.x), Math.max(b.y, world.h - b.y)) + world.base;
    world.sweep = { x: b.x, y: b.y, radius: b.r, max, speed: max / 70, cool: 6 };
    world.events.push({ type: "rainbow" });
  } else if (b.kind === "mama" && !chain) {
    for (let i = 0; i < 5; i++) {
      const angle = -Math.PI / 2 + ((i - 2) * Math.PI) / 3.2;
      const child = spawnBalloon(world, "normal");
      child.r = b.r * 0.42;
      child.bx = clamp(b.x, child.r, world.w - child.r);
      child.x = child.bx;
      child.y = b.y;
      child.vx = Math.cos(angle) * world.base * 0.11;
      child.vy = Math.sin(angle) * world.base * 0.09;
      child.swayAmp *= 0.5;
      child.party = true;
    }
    world.events.push({ type: "split", x: b.x, y: b.y });
  }

  if (world.party === 0) sendMote(world, b.x, b.y, color);
  world.pops++;
  world.streak.push(b.color);
  if (world.streak.length >= CELEBRATE_EVERY) celebrate(world);
}

/** (x, y) 碰到的氣球；重疊時取最上層（最後加入的） */
export function balloonAt(world: World, x: number, y: number): Balloon | null {
  for (let i = world.balloons.length - 1; i >= 0; i--) {
    const b = world.balloons[i];
    if (b.holder !== null) continue;
    // 整顆都還躲在草地後面、看不到的不算
    if (b.y - b.r > hillY(world)) continue;
    // 寶寶的手指不準：判定範圍比畫出來的大一圈
    const reach = b.r * 1.15 + 14;
    const dx = x - b.x;
    const dy = (y - b.y) / 1.15;
    if (dx * dx + dy * dy <= reach * reach) return b;
  }
  return null;
}

function critterAt(world: World, x: number, y: number): Critter | null {
  for (let i = world.critters.length - 1; i >= 0; i--) {
    const c = world.critters[i];
    if (Math.abs(x - c.x) <= c.size * 0.65 && Math.abs(y - c.y) <= c.size * 0.7) return c;
  }
  return null;
}

/** 手指按下：碰到小動物牠會跳、碰到氣球就爆、空白處冒火花（按久一點會吹出新氣球） */
export function pointerDown(world: World, pointer: number, x: number, y: number) {
  // 小動物畫在氣球前面，所以先看有沒有摸到牠
  const critter = critterAt(world, x, y);
  if (critter) {
    critter.hop = CRITTER_HOP_TICKS;
    if (critter.state === "sit") critter.t = 0;
    world.events.push({ type: "critterTap", id: critter.id, animal: critter.animal });
    return;
  }
  const balloon = balloonAt(world, x, y);
  if (balloon) {
    popBalloon(world, balloon, false);
    return;
  }
  sparkle(world, x, y);
  world.events.push({ type: "spark", x, y });
  world.holds = world.holds.filter((h) => h.pointer !== pointer);
  world.holds.push({ pointer, x, y, ticks: 0, balloon: null });
}

/** 手指滑動：滑過的氣球也會爆；正在吹的氣球跟著手指走 */
export function pointerMove(world: World, pointer: number, x: number, y: number) {
  const hold = world.holds.find((h) => h.pointer === pointer);
  if (hold) {
    hold.x = x;
    hold.y = y;
  }
  const balloon = balloonAt(world, x, y);
  if (balloon) popBalloon(world, balloon, false);
}

/** 手指放開：吹到一半的氣球放手飄走 */
export function pointerUp(world: World, pointer: number) {
  const hold = world.holds.find((h) => h.pointer === pointer);
  if (!hold) return;
  world.holds = world.holds.filter((h) => h !== hold);
  const b = world.balloons.find((it) => it.id === hold.balloon);
  if (!b) return;
  b.holder = null;
  b.bx = b.x;
  b.swayPhase = -b.age * b.swaySpeed;
  b.vy = 0;
}

function stepHolds(world: World) {
  const limit = maxInflate(world);
  for (const hold of world.holds) {
    hold.ticks++;
    let b = world.balloons.find((it) => it.id === hold.balloon) ?? null;
    // 慶祝時場上氣球很多，先等一下，有空位就馬上吹出來（不會按了沒反應）
    if (!b && hold.balloon === null && hold.ticks >= HOLD_TICKS && world.balloons.length < world.target + 10) {
      b = spawnBalloon(world, "normal");
      b.shape = "round";
      b.r = world.base * 0.35;
      b.holder = hold.pointer;
      b.party = true;
      hold.balloon = b.id;
    }
    if (!b) continue;
    b.r += limit / (2.4 * TICKS_PER_SEC);
    b.bx = hold.x;
    b.x = hold.x;
    b.y = hold.y - b.r * 0.9;
    if (b.age % 14 === 0) {
      world.events.push({ type: "puff", level: clamp(b.r / limit, 0, 1) });
    }
    if (b.r >= limit) {
      // 吹太大了：砰！大爆炸，手指要放開再按才會吹下一顆
      confetti(world, b.x, b.y, 26, -Math.PI / 2);
      world.events.push({ type: "burst", x: b.x, y: b.y });
      b.holder = null;
      hold.balloon = -1;
      popBalloon(world, b, false);
    }
  }
}

function stepBalloons(world: World) {
  for (let i = world.balloons.length - 1; i >= 0; i--) {
    const b = world.balloons[i];
    b.age++;
    if (b.holder !== null) continue;
    b.vx *= 0.94;
    b.vy += (b.rise - b.vy) * 0.045;
    b.bx = clamp(b.bx + b.vx, b.r * 0.6, world.w - b.r * 0.6);
    b.y += b.vy;
    b.x = b.bx + Math.sin(b.swayPhase + b.age * b.swaySpeed) * b.swayAmp;
    // 飄出畫面上緣就離開，沒戳到也沒關係
    if (b.y < -b.r * 3) world.balloons.splice(i, 1);
  }

  if (world.spawnCool > 0) world.spawnCool--;
  const floating = world.balloons.filter((b) => !b.party).length;
  if (floating < world.target && world.spawnCool === 0) {
    const b = spawnBalloon(world);
    world.spawnCool = 18 + randInt(world, 0, 24);
    // 天上快被戳光了：新的衝快一點上來，小朋友不用等
    const hill = hillY(world);
    if (world.balloons.filter((it) => it.y < hill).length < world.target / 2) {
      b.vy = b.rise * RUSH;
      world.spawnCool = Math.round(world.spawnCool / 2);
    }
  }
}

function stepSweep(world: World) {
  const sweep = world.sweep;
  if (!sweep) return;
  sweep.radius += sweep.speed;
  if (sweep.cool > 0) sweep.cool--;
  if (sweep.cool === 0) {
    let nearest: Balloon | null = null;
    let best = Infinity;
    for (const b of world.balloons) {
      if (b.holder !== null || b.y > world.h + b.r) continue;
      const d = Math.hypot(b.x - sweep.x, b.y - sweep.y);
      if (d <= sweep.radius && d < best) {
        best = d;
        nearest = b;
      }
    }
    if (nearest) {
      popBalloon(world, nearest, true);
      sweep.cool = 4;
    } else if (sweep.radius >= sweep.max) {
      world.sweep = null;
    }
  }
}

function stepEffects(world: World) {
  const target = world.party > 0 ? 1 : world.streak.length / CELEBRATE_EVERY;
  world.rainbow = growRainbow(world.rainbow, target);

  if (world.starRain > 0) {
    world.starRain--;
    if (world.starRain % 3 === 0) {
      addParticle(world, {
        kind: "star",
        x: rand(world) * world.w,
        y: -12,
        vx: (rand(world) - 0.5) * 1.2,
        vy: 3 + rand(world) * 3,
        size: 9 + rand(world) * 9,
        color: rand(world) < 0.7 ? "#FFD54F" : "#FFFFFF",
        life: 0,
        maxLife: Math.ceil(world.h / 3) + 20,
        gravity: 0.02,
        rot: rand(world) * Math.PI,
        vr: (rand(world) - 0.5) * 0.2,
      });
    }
  }

  if (world.party > 0) {
    world.party--;
    // 慶祝完彩虹收起來，下一道從頭長
    if (world.party === 0) world.rainbow = 0;
    if (world.party % PARTY_BALLOON_EVERY === 0) {
      const b = spawnBalloon(world, "normal");
      b.party = true;
      b.r = world.base * (0.5 + 0.25 * rand(world));
      b.rise *= 3.2;
      b.vy = b.rise;
      b.swayAmp *= 0.5;
    }
  }

  for (let i = world.particles.length - 1; i >= 0; i--) {
    const p = world.particles[i];
    p.life++;
    if (p.life >= p.maxLife) {
      world.particles.splice(i, 1);
      continue;
    }
    if (p.path) {
      // 先往上飄一下再飛過去的弧線
      const t = Math.max(0, p.life / p.maxLife);
      const e = t * t;
      p.x = p.path.x0 + (p.path.x1 - p.path.x0) * e;
      p.y = p.path.y0 + (p.path.y1 - p.path.y0) * e - Math.sin(t * Math.PI) * 40;
      continue;
    }
    p.vx *= 0.98;
    p.vy += p.gravity;
    p.x += p.vx;
    p.y += p.vy;
    p.rot += p.vr;
  }
}

function stepCritters(world: World) {
  const ground = groundY(world);
  for (let i = world.critters.length - 1; i >= 0; i--) {
    const c = world.critters[i];
    c.t++;
    if (c.hop > 0) c.hop--;
    const rest = ground - c.size / 2;
    if (c.state === "fall") {
      c.y += world.h / (3.2 * TICKS_PER_SEC);
      c.x = clamp(c.x + Math.sin(c.t * 0.06) * 0.7, c.size * 0.6, world.w - c.size * 0.6);
      if (c.y >= rest) {
        c.y = rest;
        c.state = "sit";
        c.t = 0;
        c.hop = CRITTER_HOP_TICKS;
        world.events.push({ type: "critterLand", id: c.id, animal: c.animal });
      }
    } else if (c.state === "slide") {
      // 坐在彩虹最外圈上，越溜越快，最後落在右邊的草地
      const t = Math.min(1, c.t / SLIDE_TICKS);
      const p = rainbowPoint(worldRainbow(world), t * t * (1.6 - 0.6 * t));
      c.x = clamp(p.x, c.size * 0.6, world.w - c.size * 0.6);
      // 橫拿時彩虹頂端很靠近畫面上緣，不要讓牠的頭被切掉
      c.y = Math.max(c.size * 0.5, p.y - c.size * 0.4);
      if (t >= 1) {
        c.y = rest;
        c.dir = -1;
        c.state = "sit";
        c.t = 0;
        c.hop = CRITTER_HOP_TICKS;
        world.events.push({ type: "critterLand", id: c.id, animal: c.animal });
      }
    } else if (c.state === "sit") {
      c.y = rest;
      if (c.t >= CRITTER_SIT_TICKS) {
        c.state = "leave";
        c.t = 0;
      }
    } else {
      c.y = rest;
      c.x += c.dir * world.base * 0.06;
      if (c.x < -c.size || c.x > world.w + c.size) {
        world.critters.splice(i, 1);
        world.events.push({ type: "critterGone", id: c.id });
      }
    }
  }
}

/** 小動物跳起來的高度（0 = 站在地上），畫面用來位移 */
export function hopOffset(c: Critter): number {
  if (c.hop <= 0) return 0;
  const t = 1 - c.hop / CRITTER_HOP_TICKS;
  return Math.sin(t * Math.PI) * c.size * 0.45;
}

/** 小動物現在歪幾度：飄下來時左右晃、溜彩虹時貼著坡度、走路時搖搖擺擺 */
export function critterTilt(world: World, c: Critter): number {
  if (c.state === "fall") return Math.sin(c.t * 0.06) * 8;
  if (c.state === "leave") return Math.sin(c.t * 0.4) * 6;
  if (c.state === "sit") return 0;
  const t = Math.min(1, c.t / SLIDE_TICKS);
  return clamp(rainbowSlope(worldRainbow(world), t * t * (1.6 - 0.6 * t)), -45, 45);
}

/** 前進一個 tick */
export function stepWorld(world: World) {
  world.tick++;
  stepHolds(world);
  stepBalloons(world);
  stepSweep(world);
  stepEffects(world);
  stepCritters(world);
}
