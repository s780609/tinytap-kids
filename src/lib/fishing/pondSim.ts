/**
 * 釣魚池的模擬：丟竿 → 等魚咬餌 → 捲線 → 拉到竿尖 → 收下或丟回去，還有池裡魚的游動與輪替。
 * 只有資料和更新（座標是池塘正規化座標 0～1），發生的事放進事件佇列，
 * 畫面、音效、訊息由元件看事件決定。
 */

import {
  createSwimmer,
  createSwimmers,
  getCatchType,
  isReelDone,
  pickRandomKind,
  releaseSpot,
  shooAway,
  spawnFromEdge,
  tickPopulation,
  treasureContents,
  turnsFromAngle,
  updateSwimmer,
  REEL_TURNS_NEEDED,
  type CatchKind,
  type CatchType,
  type Swimmer,
} from "./fishingLogic.ts";
import { baitLikes, pickBiter, LURE_RADIUS, type Bait } from "./bait.ts";
import { assignSize, isBig } from "./fishSize.ts";

export type Phase = "idle" | "casting" | "waiting" | "hooked" | "landing";

/** 收線後的階段：拉到竿尖 → 掛著讓小朋友選 → 飛進水桶 / 草地，或丟回池塘 */
export type LandStage = "toTip" | "show" | "toTarget" | "toPond";

export interface Landing {
  stage: LandStage;
  /** 這個階段的進度（0～1） */
  t: number;
  /** 開始往竿尖拉時鉤子在哪 */
  fx: number;
  fy: number;
  /** 丟回池塘的落點 */
  nx: number;
  ny: number;
}

export interface PondSim {
  phase: Phase;
  swimmers: Swimmer[];
  hook: { x: number; y: number; fromX: number; fromY: number; t: number };
  /** 正游過來咬餌的那隻 */
  attracted: Swimmer | null;
  /** 上鉤的那隻 */
  hooked: Swimmer | null;
  landing: Landing;
  /** 鉤子落水後再過幾秒有魚來咬 */
  biteIn: number;
  /** 再過幾秒輪替一次池裡的魚 */
  spawnIn: number;
  sparkleIn: number;
  /** 捲線輪累積轉了幾度、完成幾圈、這隻魚要幾圈 */
  reelAccum: number;
  reelTurns: number;
  reelNeeded: number;
  /** 畫面晃動幅度（px），大魚拉扯時用 */
  shake: number;
  /** 浮標被拉下去的程度（0～1） */
  dip: number;
  /** 釣竿彎曲程度（0～1） */
  bend: number;
  /** 河豚鼓起來的程度（0～1） */
  puff: number;
  time: number;
}

/** 模擬需要知道的外在條件；元件留著同一個物件，有變再改欄位 */
export interface PondEnv {
  /** 竿尖在池塘正規化座標的位置 */
  tipX: number;
  tipY: number;
  /** 這種天氣會出現的一般魚 */
  allowed: readonly CatchKind[];
  /** 新游進來的魚偏好哪些種類（任務要的、喜歡這種餌的） */
  favor?: (c: CatchType) => boolean;
  bait: Bait;
  /** 新游進來的魚比較容易是大的（任務要釣大魚時） */
  bigBoost: boolean;
  rand: () => number;
}

export type PondEvent =
  /** 鉤子落水 */
  | { type: "landed" }
  /** 喜歡這種餌的魚注意到了（冒愛心） */
  | { type: "interest"; swimmer: Swimmer }
  /** 魚咬餌、上鉤 */
  | { type: "bite"; swimmer: Swimmer }
  /** 捲完一圈 */
  | { type: "turn"; swimmer: Swimmer }
  /** 圈數夠了，開始往上拉 */
  | { type: "reeled"; swimmer: Swimmer }
  /** 拉到竿尖 */
  | { type: "tip"; swimmer: Swimmer }
  /** 飛進水桶（垃圾是落到草地） */
  | { type: "kept"; swimmer: Swimmer }
  /** 丟回池塘、落水了 */
  | { type: "returned"; swimmer: Swimmer }
  /** 稀有獵物一閃一閃 */
  | { type: "sparkle"; swimmer: Swimmer };

export const CAST_DURATION = 0.7;
export const LAND_DURATION = 0.6;
export const FLY_DURATION = 0.6;
/** 捲線捲到最後，魚已經被拉到竿尖幾成的路（剩下的由 landing 一口氣拉完） */
export const REEL_PULL = 0.65;
/** 魚游向餌的速度（每秒移動的池寬比例） */
const APPROACH_SPEED = 0.35;
const SPARKLE_EVERY = 0.35;
/** 鉤子落水時最多幾隻魚冒愛心 */
const MAX_INTEREST = 4;

const startLanding = (fx = 0, fy = 0): Landing => ({ stage: "toTip", t: 0, fx, fy, nx: 0, ny: 0 });
/** 下一次族群輪替的間隔（秒） */
const nextSpawnDelay = (rand: () => number) => 3 + rand() * 4;

/** 開場：隨機放 count 隻這種天氣的魚，每隻都有自己的大小 */
export function createPond(
  count: number,
  allowed: readonly CatchKind[],
  rand: () => number = Math.random
): PondSim {
  return {
    phase: "idle",
    swimmers: createSwimmers(count, rand, allowed).map((s) => assignSize(s, rand)),
    hook: { x: 0.5, y: 0.5, fromX: 0.5, fromY: 0, t: 0 },
    attracted: null,
    hooked: null,
    landing: startLanding(),
    biteIn: 0,
    spawnIn: 3,
    sparkleIn: 0,
    reelAccum: 0,
    reelTurns: 0,
    reelNeeded: REEL_TURNS_NEEDED,
    shake: 0,
    dip: 0,
    bend: 0,
    puff: 0,
    time: 0,
  };
}

/** 丟竿到 (nx, ny)；只有閒著的時候可以丟，回傳有沒有丟出去 */
export function castHook(sim: PondSim, nx: number, ny: number, env: PondEnv): boolean {
  if (sim.phase !== "idle") return false;
  const hook = sim.hook;
  hook.fromX = env.tipX;
  hook.fromY = env.tipY;
  hook.x = Math.max(0.04, Math.min(0.96, nx));
  hook.y = Math.max(0.06, Math.min(0.96, ny));
  hook.t = 0;
  sim.reelAccum = 0;
  sim.reelTurns = 0;
  sim.phase = "casting";
  return true;
}

/** 捲線輪轉到累積 accum 度：每多一圈發一個事件，圈數夠了就開始往上拉 */
export function reelTo(sim: PondSim, accum: number, out: PondEvent[]): void {
  const hooked = sim.hooked;
  if (sim.phase !== "hooked" || !hooked) return;
  sim.reelAccum = accum;
  const turns = turnsFromAngle(accum, sim.reelNeeded);
  if (turns > sim.reelTurns) {
    sim.reelTurns = turns;
    if (getCatchType(hooked.kind).reaction === "strong") sim.shake = 5;
    out.push({ type: "turn", swimmer: hooked });
  }
  if (isReelDone(accum, sim.reelNeeded)) {
    sim.landing = startLanding(sim.hook.x, sim.hook.y);
    sim.phase = "landing";
    out.push({ type: "reeled", swimmer: hooked });
  }
}

/** 收線收到幾成（0～1） */
export const reelProgress = (sim: PondSim) => Math.min(1, Math.abs(sim.reelAccum) / (sim.reelNeeded * 360));

/** 掛在竿尖的時候才能決定 */
const showing = (sim: PondSim) => sim.phase === "landing" && sim.landing.stage === "show" && !!sim.hooked;

/** 收下：飛向水桶（垃圾飛向草地） */
export function keepCatch(sim: PondSim): boolean {
  if (!showing(sim)) return false;
  sim.landing.stage = "toTarget";
  sim.landing.t = 0;
  return true;
}

/** 丟回去：飛回池塘裡這種魚會出沒的深度 */
export function throwBack(sim: PondSim, rand: () => number = Math.random): boolean {
  if (!showing(sim) || !sim.hooked) return false;
  const spot = releaseSpot(sim.hooked.kind, rand);
  sim.landing.stage = "toPond";
  sim.landing.t = 0;
  sim.landing.nx = spot.x;
  sim.landing.ny = spot.y;
  return true;
}

/** 打開掛在竿尖的寶箱：變成裡面的東西，回傳是什麼（不是寶箱或還沒拉上來回傳 null） */
export function openTreasure(sim: PondSim, rand: () => number = Math.random): CatchType | null {
  const hooked = sim.hooked;
  if (!showing(sim) || !hooked || hooked.kind !== "treasure") return null;
  hooked.kind = treasureContents(rand);
  hooked.cm = undefined;
  assignSize(hooked, rand);
  return getCatchType(hooked.kind);
}

/** 從水桶放生：從池塘左邊游進來，大小跟釣到時一樣 */
export function releaseInto(sim: PondSim, kind: CatchKind, cm?: number, rand: () => number = Math.random): Swimmer {
  const s = createSwimmer(kind, rand);
  s.x = 0.06;
  s.dir = 1;
  s.cm = cm;
  assignSize(s, rand);
  sim.swimmers.push(s);
  return s;
}

/** 連續釣到的獎勵：一隻稀有朋友從池邊游進來（一出現就看得到，比較容易是大的） */
export function spawnLucky(sim: PondSim, kind: CatchKind, rand: () => number = Math.random): Swimmer {
  const s = assignSize(spawnFromEdge(kind, rand), rand, true);
  s.x = s.dir === 1 ? 0.04 : 0.96;
  sim.swimmers.push(s);
  return s;
}

const spawn = (env: PondEnv, favor?: (c: CatchType) => boolean): Swimmer =>
  assignSize(spawnFromEdge(pickRandomKind(env.rand, favor, env.allowed), env.rand), env.rand, env.bigBoost);

/**
 * 換天氣：不屬於新天氣的魚游走，換一批新天氣的魚游進來（正在咬餌、上鉤的那隻不動）。
 * 呼叫前先把 env.allowed 換成新天氣的魚。
 */
export function changeFish(sim: PondSim, env: PondEnv): void {
  const free = sim.swimmers.filter((s) => s !== sim.attracted && s !== sim.hooked);
  const leaving = shooAway(free, env.allowed);
  for (let i = 0; i < Math.min(leaving, 4); i++) sim.swimmers.push(spawn(env));
}

/** 池裡現在有哪些種類（出任務時優先挑池裡有的） */
export function pondKinds(sim: PondSim): CatchKind[] {
  return sim.swimmers.map((s) => s.kind);
}

/** 池裡現在有沒有不會馬上游走的大魚（出「釣大魚」任務前先看） */
export function hasBigFish(sim: PondSim): boolean {
  return sim.swimmers.some((s) => !s.leaving && s !== sim.hooked && isBig(s.kind, s.cm));
}

function finish(sim: PondSim): void {
  sim.hooked = null;
  sim.attracted = null;
  sim.reelTurns = 0;
  sim.phase = "idle";
}

/** 往前模擬 dt 秒，發生的事 push 進 out */
export function stepPond(sim: PondSim, dt: number, env: PondEnv, out: PondEvent[]): void {
  const { swimmers, hook } = sim;
  const rand = env.rand;
  sim.time += dt;

  // 一般游動（被吸引 / 上鉤的那隻另外處理）
  for (const s of swimmers) {
    if (s !== sim.attracted && s !== sim.hooked) updateSwimmer(s, dt, rand);
  }

  // 族群輪替：隨機生成新的魚，滿了就讓舊的游走
  sim.spawnIn -= dt;
  if (sim.spawnIn <= 0) {
    sim.spawnIn = nextSpawnDelay(rand);
    const free = swimmers.filter((s) => s !== sim.attracted && s !== sim.hooked);
    const before = free.length;
    tickPopulation(free, rand, env.favor, env.allowed);
    for (let i = before; i < free.length; i++) swimmers.push(assignSize(free[i], rand, env.bigBoost));
  }

  // 移除已經游出池塘的
  let keep = 0;
  for (let i = 0; i < swimmers.length; i++) {
    const s = swimmers[i];
    const gone = s.leaving && (s.x < -0.1 || s.x > 1.1) && s !== sim.attracted && s !== sim.hooked;
    if (!gone) swimmers[keep++] = s;
  }
  swimmers.length = keep;

  // 稀有獵物會一閃一閃，吸引小朋友去釣
  sim.sparkleIn -= dt;
  if (sim.sparkleIn <= 0) {
    sim.sparkleIn = SPARKLE_EVERY;
    for (const s of swimmers) {
      if (s !== sim.hooked && getCatchType(s.kind).isRare) out.push({ type: "sparkle", swimmer: s });
    }
  }

  sim.shake = Math.max(0, sim.shake - dt * 14);
  sim.dip = Math.max(0, sim.dip - dt * 0.8);

  const hookedType = sim.hooked ? getCatchType(sim.hooked.kind) : null;
  const strong = hookedType?.reaction === "strong";
  const p = sim.phase;
  let bendTarget = 0;
  if (p === "hooked") {
    bendTarget = strong ? 0.85 + Math.sin(sim.time * 9) * 0.15 : 0.4 + Math.sin(sim.time * 7) * 0.1;
  } else if (p === "landing" && sim.landing.stage === "toTip") {
    bendTarget = strong ? 0.7 : 0.45;
  } else if (p === "landing" && sim.landing.stage === "show") {
    // 魚掛在竿尖，釣竿被重量壓彎一點
    bendTarget = strong ? 0.45 : 0.25;
  }
  sim.bend += (bendTarget - sim.bend) * Math.min(1, dt * 8);
  const puffTarget = hookedType?.reaction === "puff" ? 1 : 0;
  sim.puff += (puffTarget - sim.puff) * Math.min(1, dt * 4);

  if (p === "casting") {
    hook.t = Math.min(1, hook.t + dt / CAST_DURATION);
    if (hook.t >= 1) {
      sim.phase = "waiting";
      sim.biteIn = 0.8 + rand() * 1.7;
      out.push({ type: "landed" });
      if (env.bait.likes !== null) {
        let n = 0;
        for (const s of swimmers) {
          if (n >= MAX_INTEREST) break;
          if (!baitLikes(env.bait, s.kind)) continue;
          if ((s.x - hook.x) ** 2 + (s.y - hook.y) ** 2 > LURE_RADIUS * LURE_RADIUS) continue;
          out.push({ type: "interest", swimmer: s });
          n++;
        }
      }
    }
  } else if (p === "waiting") {
    if (!sim.attracted) {
      sim.biteIn -= dt;
      if (sim.biteIn <= 0) {
        const target = pickBiter(swimmers, hook.x, hook.y, env.bait);
        if (target) {
          target.leaving = false;
          sim.attracted = target;
        } else {
          // 池裡剛好沒有東西：等一下再看
          sim.biteIn = 0.5;
        }
      }
    }
    const attracted = sim.attracted;
    if (attracted) {
      const dx = hook.x - attracted.x;
      const dy = hook.y - attracted.y;
      const d = Math.hypot(dx, dy);
      const step = APPROACH_SPEED * dt;
      if (d <= step || d < 0.02) {
        attracted.x = hook.x;
        attracted.y = hook.y;
        attracted.jumpT = undefined;
        const type = getCatchType(attracted.kind);
        sim.hooked = attracted;
        sim.attracted = null;
        sim.reelNeeded = type.reelTurns;
        sim.reelAccum = 0;
        sim.reelTurns = 0;
        sim.phase = "hooked";
        sim.dip = 1;
        // 收線時從這裡一路拉向竿尖
        hook.fromX = hook.x;
        hook.fromY = hook.y;
        if (type.reaction === "strong") sim.shake = 9;
        out.push({ type: "bite", swimmer: attracted });
      } else {
        attracted.dir = dx > 0 ? 1 : -1;
        attracted.x += (dx / d) * step;
        attracted.y += (dy / d) * step;
      }
    }
  } else if (p === "hooked" && sim.hooked) {
    const s = sim.hooked;
    const wiggle = strong ? 2.2 : 1;
    // 捲多少線，魚就被拉近多少；大魚會左右甩，快到了才沒力氣
    const k = reelProgress(sim);
    const swing = strong ? Math.sin(sim.time * 3.2) * 0.05 * (1 - k) : 0;
    const tx = hook.fromX + (env.tipX - hook.fromX) * k * REEL_PULL + swing;
    const ty = hook.fromY + (env.tipY - hook.fromY) * k * REEL_PULL;
    const follow = Math.min(1, dt * 7);
    hook.x += (Math.max(0.05, Math.min(0.95, tx)) - hook.x) * follow;
    hook.y += (ty - hook.y) * follow;
    s.phase += dt * 10;
    s.x = hook.x + Math.sin(s.phase) * 0.012 * wiggle;
    s.y = hook.y + 0.01 + Math.cos(s.phase * 0.7) * 0.008 * wiggle;
  } else if (p === "landing" && sim.hooked) {
    const l = sim.landing;
    const s = sim.hooked;
    if (l.stage === "toTip") {
      l.t = Math.min(1, l.t + dt / LAND_DURATION);
      const ease = 1 - (1 - l.t) ** 2;
      hook.x = l.fx + (env.tipX - l.fx) * ease;
      hook.y = l.fy + (env.tipY - l.fy) * ease;
      s.x = hook.x;
      s.y = hook.y + 0.01;
      if (l.t >= 1) {
        l.stage = "show";
        l.t = 0;
        out.push({ type: "tip", swimmer: s });
      }
    } else if (l.stage === "toTarget" || l.stage === "toPond") {
      l.t = Math.min(1, l.t + dt / FLY_DURATION);
      if (l.t >= 1) {
        if (l.stage === "toPond") {
          // 同一隻魚落水後繼續游，不補新的
          s.x = l.nx;
          s.y = s.baseY = s.targetY = l.ny;
          s.dir = rand() < 0.5 ? 1 : -1;
          s.leaving = false;
          s.jumpT = undefined;
          finish(sim);
          out.push({ type: "returned", swimmer: s });
        } else {
          // 補一隻這種天氣的魚，從池邊游進來（任務要的、喜歡這種餌的魚比較容易出現）
          const i = swimmers.indexOf(s);
          if (i >= 0) swimmers.splice(i, 1);
          finish(sim);
          out.push({ type: "kept", swimmer: s });
          swimmers.push(spawn(env, env.favor));
        }
      }
    }
  }
}
