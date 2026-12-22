/**
 * 動物樂團舞台上會動的東西：樂手和朋友的跳躍、判定字、碎星星、彩帶。
 * 遊玩畫面和「佈置舞台」的小舞台共用；只管狀態，不畫圖。
 */
import { LANE_COUNT } from "@/lib/rhythm/chart";
import type { Judgement } from "@/lib/rhythm/judge";
import type { Layout } from "@/lib/rhythm/playfield";
import { fireworkOnBeat, heatLevel } from "@/lib/rhythm/stage";
import { burstFirework, updateSparks, type Spark } from "./stageRender";

export const TEXT_LIFE = 0.55;
export const RING_LIFE = 0.35;
const GRAVITY = 1800;
export const MAX_PARTICLES = 60;
/** 朋友最多幾位（跟 UNLOCKS 裡的一樣多） */
const GUEST_COUNT = 4;

export interface Geometry extends Layout {
  w: number;
  h: number;
  dpr: number;
}

interface Hopper {
  y: number;
  vy: number;
}

export interface MemberFx extends Hopper {
  /** 沒打到時抖一下的剩餘時間 */
  shake: number;
  /** 樂器敲下去的動作，1 → 0 */
  punch: number;
}

export interface Particle {
  kind: "note" | "star" | "drop";
  color: string;
  x: number;
  y: number;
  vx: number;
  vy: number;
  age: number;
  life: number;
  size: number;
}

export interface Fx {
  time: number;
  members: MemberFx[];
  guests: Hopper[];
  texts: { j: Judgement; age: number }[];
  laneFlash: number[];
  rings: { lane: number; age: number; perfect: boolean }[];
  particles: Particle[];
  sparks: Spark[];
  banner: { text: string; age: number } | null;
  /** 連擊里程碑時整個舞台亮一下，1 → 0 */
  stageFlash: number;
  /** 舞台熱度 0～100 */
  heat: number;
  /** 已經處理過的拍（從第一顆音符起算） */
  lastBeat: number;
  seed: number;
}

export const newFx = (): Fx => ({
  time: 0,
  members: Array.from({ length: LANE_COUNT }, () => ({ y: 0, vy: 0, shake: 0, punch: 0 })),
  guests: Array.from({ length: GUEST_COUNT }, () => ({ y: 0, vy: 0 })),
  texts: Array.from({ length: LANE_COUNT }, () => ({ j: "good" as Judgement, age: TEXT_LIFE })),
  laneFlash: Array.from({ length: LANE_COUNT }, () => 0),
  rings: [],
  particles: [],
  sparks: [],
  banner: null,
  stageFlash: 0,
  heat: 0,
  lastBeat: -1,
  seed: 1,
});

export const jump = (a: Hopper, height: number) => {
  a.vy = Math.min(a.vy, -Math.sqrt(2 * GRAVITY * height));
};

/** 全部樂手（和朋友）一起跳 */
export function everyoneJump(fx: Fx, height: number) {
  fx.members.forEach((a) => jump(a, height));
  fx.guests.forEach((a) => jump(a, height * 0.7));
}

export function addParticle(fx: Fx, p: Omit<Particle, "age">) {
  if (fx.particles.length < MAX_PARTICLES) fx.particles.push({ ...p, age: 0 });
}

/** 樂器冒出一個音符 */
export function popNote(fx: Fx, g: Layout, lane: number, color: string) {
  addParticle(fx, {
    kind: "note",
    color,
    x: g.animalX[lane] + g.animalSize * 0.42,
    y: g.animalY - g.animalSize * 0.1,
    vx: 30 + Math.random() * 50,
    vy: -150 - Math.random() * 60,
    life: 0.9,
    size: 20 + Math.random() * 6,
  });
}

function fall(a: Hopper, dt: number) {
  a.vy += GRAVITY * dt;
  a.y += a.vy * dt;
  if (a.y > 0) {
    a.y = 0;
    a.vy = 0;
  }
}

export function updateFx(fx: Fx, dt: number) {
  fx.time += dt;
  for (const a of fx.members) {
    fall(a, dt);
    a.shake = Math.max(0, a.shake - dt);
    a.punch = Math.max(0, a.punch - dt * 5);
  }
  for (const a of fx.guests) fall(a, dt);
  for (const t of fx.texts) if (t.age < TEXT_LIFE) t.age += dt;
  for (let i = 0; i < fx.laneFlash.length; i++) fx.laneFlash[i] = Math.max(0, fx.laneFlash[i] - dt * 4);
  fx.stageFlash = Math.max(0, fx.stageFlash - dt * 1.8);
  let keep = 0;
  for (const r of fx.rings) {
    r.age += dt;
    if (r.age < RING_LIFE) fx.rings[keep++] = r;
  }
  fx.rings.length = keep;
  keep = 0;
  for (const p of fx.particles) {
    p.age += dt;
    if (p.age >= p.life) continue;
    p.vy += 400 * dt;
    p.x += p.vx * dt;
    p.y += p.vy * dt;
    fx.particles[keep++] = p;
  }
  fx.particles.length = keep;
  updateSparks(fx.sparks, dt);
  if (fx.banner) {
    fx.banner.age += dt;
    if (fx.banner.age > 1.1) fx.banner = null;
  }
}

/** 每過一拍：熱的時候朋友跟著跳、最熱的時候放煙火 */
export function onBeat(fx: Fx, g: Layout | null, beatIndex: number) {
  const level = heatLevel(fx.heat);
  if (level >= 1) {
    fx.guests.forEach((a, i) => {
      if ((i + beatIndex) % 2 === 0) jump(a, 6 + level * 4);
    });
  }
  if (g && fireworkOnBeat(level, beatIndex)) {
    const skyH = g.floorY - g.stage.y;
    burstFirework(
      fx.sparks,
      g.stage.x + g.stage.w * (0.2 + Math.random() * 0.6),
      g.stage.y + Math.min(skyH * 0.5, 70 + Math.random() * skyH * 0.2),
      fx.seed++
    );
  }
}

/** 離 x 最近的那位樂手 */
export function nearestMember(g: Layout, x: number): number {
  let near = 0;
  for (let i = 1; i < g.animalX.length; i++) {
    if (Math.abs(g.animalX[i] - x) < Math.abs(g.animalX[near] - x)) near = i;
  }
  return near;
}
