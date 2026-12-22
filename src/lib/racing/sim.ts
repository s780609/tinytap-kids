/**
 * 賽車模擬核心：固定步長 60 tick/秒、就地修改 state、不讀時間、不用 Math.random。
 * 每 tick：轉向 → 依階段推進（倒數／比賽／收尾）→ 出新的一排 → 移動路上的東西並判定碰撞。
 */
import { rand } from "../tank/rng.ts";
import {
  BEHIND_LIMIT,
  BOOST_FACTOR,
  BOOST_GRACE_TICKS,
  BOOST_TICKS,
  BUMP_TICKS,
  CAR_MARGIN,
  CAR_SIZE,
  COUNTDOWN_TICKS,
  DRAG_LERP,
  ENDING_TICKS,
  HIT_GRACE_TICKS,
  HOLD_REPEAT_TICKS,
  ITEM_CLASS,
  ITEM_SIZE,
  LANES,
  LANE_EPS,
  LANE_X,
  MAGNET_PULL,
  MAGNET_RANGE,
  MAGNET_TICKS,
  MAX_HITS,
  ROAD_W,
  SLIP_TICKS,
  SPAWN_AHEAD,
  STEER_LERP,
  TARGET_MAX,
  TARGET_MIN,
  TPS,
  TRAFFIC_PACE,
} from "./constants.ts";
import type { Item, RaceEvent, RaceInput, RaceState, SlickKind, SolidKind, TrackDef } from "./constants.ts";
import { createGen, nextRow } from "./spawn.ts";

/** 終點線前這麼遠就不再出東西 */
export const FINISH_CLEAR = 220;
/** 撞到的判定範圍（邏輯單位）：金幣和道具放寬一點，比較好吃到 */
const HIT_X = CAR_SIZE / 2 + ITEM_SIZE / 2 - 8;
const HIT_Y = CAR_SIZE * 0.6;
const GRAB_X = HIT_X + 7;
const GRAB_Y = HIT_Y + 6;
const TRAFFIC_Y = HIT_Y + 14;

const clamp = (v: number, lo: number, hi: number) => (v < lo ? lo : v > hi ? hi : v);

export function createRace(track: TrackDef, seed: number): RaceState {
  return {
    seed: seed >>> 0,
    track,
    phase: "countdown",
    outcome: null,
    phaseTicks: 0,
    ticks: 0,
    dist: 0,
    speed: 0,
    carX: 0.5,
    targetX: 0.5,
    holdDir: 0,
    holdTicks: 0,
    coins: 0,
    hits: 0,
    smashed: 0,
    graceTicks: 0,
    bumpTicks: 0,
    slipTicks: 0,
    slipDir: 1,
    magnetTicks: 0,
    boostTicks: 0,
    shield: false,
    items: [],
    nextId: 1,
    rowTimer: 1,
    gen: createGen(),
  };
}

/** 沒有加速、沒有被撞時，開到這裡該有的速度 */
export function baseSpeed(track: TrackDef, dist: number): number {
  const t = clamp(dist / track.length, 0, 1);
  return track.speedStart + (track.speedEnd - track.speedStart) * t;
}

/** 0～1：這一趟開了多少 */
export function raceProgress(s: RaceState): number {
  return clamp(s.dist / s.track.length, 0, 1);
}

/** x 落在哪一條車道 */
export function laneOf(x: number): number {
  return clamp(Math.floor(x * LANES), 0, LANES - 1);
}

/** 從 x 往 dir 那邊的下一條車道中心；已經在最旁邊的車道就不動 */
export function nextLaneX(x: number, dir: -1 | 1): number {
  if (dir > 0) {
    for (let i = 0; i < LANES; i++) if (LANE_X[i] > x + LANE_EPS) return LANE_X[i];
  } else {
    for (let i = LANES - 1; i >= 0; i--) if (LANE_X[i] < x - LANE_EPS) return LANE_X[i];
  }
  return x;
}

function steer(s: RaceState, input: RaceInput): void {
  if (input.targetX !== null) s.targetX = clamp(input.targetX, TARGET_MIN, TARGET_MAX);
  if (input.steer === 0) {
    s.holdDir = 0;
  } else if (input.steer !== s.holdDir) {
    // 剛按下去（或換了方向）：馬上換一條車道
    s.holdDir = input.steer;
    s.holdTicks = 0;
    s.targetX = nextLaneX(s.targetX, input.steer);
  } else if (++s.holdTicks % HOLD_REPEAT_TICKS === 0) {
    s.targetX = nextLaneX(s.targetX, input.steer);
  }
  const slipping = s.slipTicks > 0;
  const follow = input.targetX !== null ? DRAG_LERP : STEER_LERP;
  s.carX += (s.targetX - s.carX) * (slipping ? STEER_LERP * 0.3 : follow);
  if (slipping) s.carX += s.slipDir * 0.0022;
  s.carX = clamp(s.carX, CAR_MARGIN, 1 - CAR_MARGIN);
}

function busyLane(s: RaceState): number {
  for (const it of s.items) {
    if (it.kind === "traffic" && it.y > -HIT_Y * 2) return laneOf(it.x);
  }
  return -1;
}

function spawnRow(s: RaceState): void {
  const row = nextRow(s, s.gen, s.track, { hits: s.hits, shield: s.shield, busyLane: busyLane(s) });
  for (const r of row) {
    s.items.push({ id: s.nextId++, kind: r.kind, x: LANE_X[r.lane], y: SPAWN_AHEAD + r.dy, variant: r.variant });
  }
}

function tickTimers(s: RaceState, events: RaceEvent[]): void {
  if (s.graceTicks > 0) s.graceTicks--;
  if (s.bumpTicks > 0) s.bumpTicks--;
  if (s.slipTicks > 0) s.slipTicks--;
  if (s.magnetTicks > 0 && --s.magnetTicks === 0) events.push({ type: "powerEnd", kind: "magnet" });
  if (s.boostTicks > 0 && --s.boostTicks === 0) {
    s.graceTicks = Math.max(s.graceTicks, BOOST_GRACE_TICKS);
    events.push({ type: "powerEnd", kind: "boost" });
  }
}

/** 撞到會擋路的東西；回傳 true 代表這個東西要移除 */
function hitSolid(s: RaceState, it: Item, events: RaceEvent[]): boolean {
  if (s.boostTicks > 0) {
    s.smashed++;
    events.push({ type: "smash", x: it.x, y: it.y });
    return true;
  }
  if (s.graceTicks > 0) return false;
  if (s.shield) {
    s.shield = false;
    s.smashed++;
    s.graceTicks = BOOST_GRACE_TICKS;
    events.push({ type: "shieldPop", x: it.x, y: it.y });
    return true;
  }
  s.hits++;
  s.graceTicks = HIT_GRACE_TICKS;
  s.bumpTicks = BUMP_TICKS;
  events.push({ type: "hit", kind: it.kind as SolidKind, x: it.x, y: it.y });
  return true;
}

function collectPower(s: RaceState, it: Item, events: RaceEvent[]): void {
  if (it.kind === "magnet") s.magnetTicks = MAGNET_TICKS;
  else if (it.kind === "shield") s.shield = true;
  else if (it.kind === "boost") {
    s.boostTicks = BOOST_TICKS;
    s.slipTicks = 0;
    s.bumpTicks = 0;
  } else if (it.kind === "heart") s.hits = Math.max(0, s.hits - 1);
  else return;
  events.push({ type: "power", kind: it.kind });
}

/** 移動路上的東西；collide 為 false 時（收尾階段）只移動不判定 */
function stepItems(s: RaceState, events: RaceEvent[], collide: boolean): void {
  const items = s.items;
  let w = 0;
  for (let i = 0; i < items.length; i++) {
    const it = items[i];
    const cls = ITEM_CLASS[it.kind];
    it.y -= it.kind === "traffic" ? s.speed * (1 - TRAFFIC_PACE) : s.speed;
    if (collide) {
      if (cls === "coin" && s.magnetTicks > 0 && it.y > -GRAB_Y * 2) {
        const dx = (it.x - s.carX) * ROAD_W;
        const d = Math.hypot(dx, it.y);
        if (d < MAGNET_RANGE && d > 1) {
          const pull = Math.min(MAGNET_PULL, d);
          it.x -= ((dx / d) * pull) / ROAD_W;
          it.y -= (it.y / d) * pull;
        }
      }
      const ax = Math.abs(it.x - s.carX) * ROAD_W;
      const ay = Math.abs(it.y);
      if (cls === "coin") {
        if (ax < GRAB_X && ay < GRAB_Y) {
          s.coins++;
          events.push({ type: "coin", x: it.x, y: it.y });
          continue;
        }
      } else if (cls === "power") {
        if (ax < GRAB_X && ay < GRAB_Y) {
          collectPower(s, it, events);
          continue;
        }
      } else if (cls === "solid") {
        if (ax < HIT_X && ay < (it.kind === "traffic" ? TRAFFIC_Y : HIT_Y) && hitSolid(s, it, events)) continue;
      } else if (ax < HIT_X - 4 && ay < HIT_Y && s.slipTicks === 0 && s.boostTicks === 0) {
        s.slipTicks = SLIP_TICKS;
        s.slipDir = rand(s) < 0.5 ? -1 : 1;
        events.push({ type: "slip", kind: it.kind as SlickKind });
      }
    }
    if (it.y < -BEHIND_LIMIT) continue;
    items[w++] = it;
  }
  items.length = w;
}

function stepRacing(s: RaceState, events: RaceEvent[]): void {
  s.ticks++;
  tickTimers(s, events);

  const base = baseSpeed(s.track, s.dist);
  const bump = s.bumpTicks > 0 ? 1 - 0.55 * (s.bumpTicks / BUMP_TICKS) : 1;
  const target = base * (s.boostTicks > 0 ? BOOST_FACTOR : 1) * bump;
  s.speed += (target - s.speed) * 0.12;
  s.dist += s.speed;

  // 出題間隔跟著實際速度走：加速時路上不會變空，被撞慢下來時也不會擠在一起
  s.rowTimer -= s.speed / base;
  if (s.rowTimer <= 0) {
    s.rowTimer += s.track.rowTicks;
    if (s.dist + SPAWN_AHEAD < s.track.length - FINISH_CLEAR) spawnRow(s);
  }

  stepItems(s, events, true);

  if (s.hits >= MAX_HITS) {
    s.phase = "ending";
    s.outcome = "rest";
    s.phaseTicks = 0;
    s.magnetTicks = 0;
    s.boostTicks = 0;
    events.push({ type: "rest" });
  } else if (s.dist >= s.track.length) {
    s.phase = "ending";
    s.outcome = "finish";
    s.phaseTicks = 0;
    events.push({ type: "finish" });
  }
}

/** 前進一個 tick；事件 push 進 events */
export function stepRace(s: RaceState, input: RaceInput, events: RaceEvent[]): void {
  if (s.phase === "done") return;
  s.phaseTicks++;
  steer(s, input);

  if (s.phase === "countdown") {
    if ((s.phaseTicks - 1) % TPS === 0 && s.phaseTicks < COUNTDOWN_TICKS) {
      events.push({ type: "count", n: 3 - (s.phaseTicks - 1) / TPS });
    }
    if (s.phaseTicks >= COUNTDOWN_TICKS) {
      s.phase = "racing";
      s.phaseTicks = 0;
      s.speed = s.track.speedStart;
      events.push({ type: "go" });
    }
    return;
  }

  if (s.phase === "racing") {
    stepRacing(s, events);
    return;
  }

  // 收尾：到終點就繼續往前滑，要休息就慢慢停下來
  if (s.graceTicks > 0) s.graceTicks--;
  if (s.slipTicks > 0) s.slipTicks--;
  s.speed *= s.outcome === "rest" ? 0.94 : 0.985;
  s.dist += s.speed;
  stepItems(s, events, false);
  if (s.phaseTicks >= ENDING_TICKS) {
    s.phase = "done";
    s.speed = 0;
    events.push({ type: "done" });
  }
}
