/**
 * 出題：決定下一排路上要放什麼。
 * 保證永遠有路可走——有一條「安全車道」，一排最多往旁邊移一格，
 * 會撞到或打滑的東西都不會放在安全車道上；別的車開過來的那條車道在它離開前不會變成安全車道。
 */
import { rand, randInt } from "../tank/rng.ts";
import { LANES } from "./constants.ts";
import type { GenState, ItemKind, PowerKind, TrackDef } from "./constants.ts";

export interface RowItem {
  kind: ItemKind;
  lane: number;
  /** 比這一排的基準位置再往前多遠（一串金幣用） */
  dy: number;
  variant: number;
}

export interface RowInfo {
  /** 目前撞了幾次（撞過才會出愛心） */
  hits: number;
  /** 已經有護盾就不再出護盾 */
  shield: boolean;
  /** 別的車還占著的車道，沒有就是 -1 */
  busyLane: number;
}

/** 一串金幣的間距 */
export const TRAIL_GAP = 56;
/** 開頭幾排只有金幣，先暖身 */
export const WARMUP_ROWS = 2;

export function createGen(): GenState {
  return { safeLane: 1, rows: 0, sincePower: 0, nextPower: 4, prevBlocked: 0 };
}

function pick<T>(rng: { seed: number }, list: readonly T[]): T {
  return list[randInt(rng, 0, list.length - 1)];
}

function choosePower(rng: { seed: number }, track: TrackDef, info: RowInfo): PowerKind {
  // 只剩一顆愛心時更容易出愛心
  if (info.hits > 0 && rand(rng) < (info.hits >= 2 ? 0.8 : 0.5)) return "heart";
  const kind = pick(rng, track.powers);
  return kind === "shield" && info.shield ? "magnet" : kind;
}

/** 產生下一排；會更新 gen（安全車道、道具間隔…）與亂數種子 */
export function nextRow(rng: { seed: number }, gen: GenState, track: TrackDef, info: RowInfo): RowItem[] {
  const row: RowItem[] = [];
  const prevBlocked = gen.prevBlocked;
  gen.rows++;
  gen.sincePower++;
  gen.prevBlocked = 0;

  // 安全車道偶爾往旁邊移一格
  if (rand(rng) < track.weave) {
    const cand = gen.safeLane + (rand(rng) < 0.5 ? -1 : 1);
    const squeezed = (prevBlocked & (1 << cand)) !== 0;
    if (cand >= 0 && cand < LANES && cand !== info.busyLane && (track.squeeze || !squeezed)) {
      gen.safeLane = cand;
    }
  }
  const safe = gen.safeLane;
  const free: number[] = [];
  const others: number[] = [];
  for (let lane = 0; lane < LANES; lane++) {
    if (lane === info.busyLane) continue;
    free.push(lane);
    if (lane !== safe) others.push(lane);
  }
  const coinTrail = (lane: number) => {
    for (let i = 0; i < 3; i++) row.push({ kind: "coin", lane, dy: i * TRAIL_GAP, variant: 0 });
  };

  if (gen.rows > WARMUP_ROWS && gen.sincePower >= gen.nextPower) {
    gen.sincePower = 0;
    gen.nextPower = info.hits > 0 ? randInt(rng, 5, 7) : randInt(rng, 7, 10);
    const lane = rand(rng) < 0.7 ? safe : pick(rng, others);
    row.push({ kind: choosePower(rng, track, info), lane, dy: 0, variant: 0 });
    return row;
  }

  const r = gen.rows <= WARMUP_ROWS ? 1 : rand(rng);
  const slickAt = track.obstacleRate + track.slickRate;
  const trafficAt = slickAt + track.trafficRate;

  if (r < track.obstacleRate) {
    // 上一排已經擋掉兩條車道就不連續再擋兩條
    const prevCount = (prevBlocked & 1) + ((prevBlocked >> 1) & 1) + ((prevBlocked >> 2) & 1);
    const two = others.length >= 2 && prevCount < 2 && rand(rng) < track.doubleRate;
    const lanes = two ? others : [pick(rng, others)];
    for (const lane of lanes) {
      row.push({ kind: pick(rng, track.solids), lane, dy: 0, variant: randInt(rng, 0, 3) });
      gen.prevBlocked |= 1 << lane;
    }
    if (rand(rng) < 0.5) row.push({ kind: "coin", lane: safe, dy: 0, variant: 0 });
  } else if (r < slickAt && track.slick) {
    const lane = pick(rng, others);
    row.push({ kind: track.slick, lane, dy: 0, variant: randInt(rng, 0, 3) });
    gen.prevBlocked |= 1 << lane;
    if (rand(rng) < 0.4) coinTrail(safe);
  } else if (r < trafficAt && info.busyLane < 0) {
    const lane = pick(rng, others);
    row.push({ kind: "traffic", lane, dy: 0, variant: randInt(rng, 0, 3) });
    gen.prevBlocked |= 1 << lane;
  } else if (r < 0.94 || gen.rows <= WARMUP_ROWS) {
    const p = rand(rng);
    if (p < 0.45) {
      coinTrail(rand(rng) < 0.6 ? safe : pick(rng, free));
    } else if (p < 0.75) {
      row.push({ kind: "coin", lane: pick(rng, free), dy: 0, variant: 0 });
    } else {
      const skip = pick(rng, free);
      for (const lane of free) {
        if (lane !== skip || free.length < 3) row.push({ kind: "coin", lane, dy: 0, variant: 0 });
      }
    }
  }
  if (info.busyLane >= 0) gen.prevBlocked |= 1 << info.busyLane;
  return row;
}
