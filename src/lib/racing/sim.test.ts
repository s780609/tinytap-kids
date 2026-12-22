import { test } from "node:test";
import assert from "node:assert/strict";
import {
  BOOST_TICKS,
  CAR_MARGIN,
  COUNTDOWN_TICKS,
  ENDING_TICKS,
  HIT_GRACE_TICKS,
  HOLD_REPEAT_TICKS,
  LANE_X,
  MAGNET_TICKS,
  MAX_HITS,
  SLIP_TICKS,
  SPAWN_AHEAD,
  TARGET_MIN,
} from "./constants.ts";
import type { Item, ItemKind, RaceEvent, RaceInput, RaceState, TrackDef } from "./constants.ts";
import { TRACKS, starsFor } from "./tracks.ts";
import { baseSpeed, createRace, laneOf, nextLaneX, raceProgress, stepRace } from "./sim.ts";

const NONE: RaceInput = { steer: 0, targetX: null };
const MEADOW = TRACKS[0];

/** 跳過倒數，並把出題停掉（rowTimer 設很大），方便單獨測一種行為 */
function racing(track: TrackDef = MEADOW, seed = 1): RaceState {
  const s = createRace(track, seed);
  const events: RaceEvent[] = [];
  for (let i = 0; i < COUNTDOWN_TICKS; i++) stepRace(s, NONE, events);
  assert.equal(s.phase, "racing");
  s.rowTimer = 1e9;
  return s;
}

let testId = 9000;
function put(s: RaceState, kind: ItemKind, x: number, y: number): Item {
  const it: Item = { id: testId++, kind, x, y, variant: 0 };
  s.items.push(it);
  return it;
}

function run(s: RaceState, ticks: number, input: RaceInput = NONE): RaceEvent[] {
  const events: RaceEvent[] = [];
  for (let i = 0; i < ticks; i++) stepRace(s, input, events);
  return events;
}

const types = (events: RaceEvent[]) => events.map((e) => e.type);

test("倒數 3、2、1 之後出發，倒數時路不會動", () => {
  const s = createRace(MEADOW, 5);
  const events: RaceEvent[] = [];
  for (let i = 0; i < COUNTDOWN_TICKS - 1; i++) stepRace(s, NONE, events);
  assert.equal(s.phase, "countdown");
  assert.equal(s.dist, 0);
  assert.equal(s.items.length, 0);
  assert.deepEqual(events, [
    { type: "count", n: 3 },
    { type: "count", n: 2 },
    { type: "count", n: 1 },
  ]);
  stepRace(s, NONE, events);
  assert.equal(s.phase, "racing");
  assert.equal(events[events.length - 1].type, "go");
  assert.equal(s.speed, MEADOW.speedStart);
});

test("同一個種子、同樣的操作，結果一模一樣", () => {
  const play = (seed: number) => {
    const s = createRace(TRACKS[4], seed);
    const events: RaceEvent[] = [];
    for (let i = 0; i < 3000; i++) {
      stepRace(s, { steer: i % 240 < 120 ? -1 : 1, targetX: null }, events);
    }
    return { s, events };
  };
  assert.deepEqual(play(11), play(11));
  assert.notDeepEqual(play(11).s.items, play(12).s.items);
});

test("按一下左右鍵換到隔壁車道的正中間，車子平滑開過去", () => {
  const s = racing();
  run(s, 1, { steer: 1, targetX: null });
  assert.equal(s.targetX, LANE_X[2]);
  run(s, 2);
  assert.ok(s.carX > 0.5 && s.carX < 0.7, "不會瞬間跳過去");
  run(s, 60);
  assert.ok(Math.abs(s.carX - LANE_X[2]) < 0.01);
  assert.equal(laneOf(s.carX), 2);
  // 已經在最右邊：再按也不會開出路面
  run(s, 5, { steer: 1, targetX: null });
  run(s, 60);
  assert.equal(s.targetX, LANE_X[2]);
  assert.ok(s.carX <= 1 - CAR_MARGIN + 1e-9);
  // 放開再按一次就再換一條
  run(s, 1, { steer: -1, targetX: null });
  run(s, 1);
  run(s, 1, { steer: -1, targetX: null });
  assert.equal(s.targetX, LANE_X[0]);
});

test("按住不放：隔一下才再換一條車道，最後停在最旁邊的車道中間", () => {
  const s = racing();
  const left: RaceInput = { steer: -1, targetX: null };
  run(s, 1, { steer: 0, targetX: LANE_X[2] });
  run(s, 1, left);
  assert.equal(s.targetX, LANE_X[1], "一按下去馬上換一條");
  run(s, HOLD_REPEAT_TICKS - 1, left);
  assert.equal(s.targetX, LANE_X[1], "還沒按夠久不會再換");
  run(s, 1, left);
  assert.equal(s.targetX, LANE_X[0]);
  run(s, 300, left);
  assert.equal(s.targetX, LANE_X[0]);
  assert.ok(Math.abs(s.carX - LANE_X[0]) < 0.01 && s.carX >= CAR_MARGIN - 1e-9);
});

test("手指停在兩條車道中間時，按左右鍵會開到那一邊最近的車道中間", () => {
  assert.equal(nextLaneX(0.4, 1), LANE_X[1]);
  assert.equal(nextLaneX(0.4, -1), LANE_X[0]);
  assert.equal(nextLaneX(0.52, 1), LANE_X[2], "差一點點也算已經在中間車道");
  assert.equal(nextLaneX(0.9, 1), 0.9, "最右邊再往右就不動");
  assert.equal(nextLaneX(0.9, -1), LANE_X[2]);
  assert.equal(nextLaneX(TARGET_MIN, -1), TARGET_MIN);
});

test("手指指到哪裡車子就開到哪裡，超出路面會被拉回來", () => {
  const s = racing();
  run(s, 60, { steer: 0, targetX: LANE_X[0] });
  assert.ok(Math.abs(s.carX - LANE_X[0]) < 0.01);
  assert.equal(laneOf(s.carX), 0);
  run(s, 120, { steer: 0, targetX: 5 });
  assert.ok(s.carX <= 1 - CAR_MARGIN + 1e-9 && s.carX > 0.85);
  // 手指放開後停在原地
  const x = s.carX;
  run(s, 30);
  assert.ok(Math.abs(s.carX - x) < 0.01);
});

test("手指按在路上：車子追得比左右鍵緊，六分之一秒內就到手指下面", () => {
  const drag = racing();
  const keys = racing();
  run(drag, 10, { steer: 0, targetX: LANE_X[2] });
  run(keys, 10, { steer: 1, targetX: null });
  assert.ok(drag.carX > keys.carX);
  assert.ok(LANE_X[2] - drag.carX < 0.02);
});

test("吃到金幣加一、金幣消失；隔壁車道的吃不到", () => {
  const s = racing();
  put(s, "coin", 0.5, 60);
  put(s, "coin", LANE_X[0], 60);
  const events = run(s, 60);
  assert.equal(s.coins, 1);
  assert.equal(types(events).filter((t) => t === "coin").length, 1);
  assert.ok(s.items.every((it) => it.kind !== "coin" || it.x !== 0.5));
});

test("撞到石頭扣一顆愛心、慢下來再恢復，閃爍時不會連續被撞", () => {
  const s = racing();
  put(s, "rock", 0.5, 40);
  put(s, "rock", 0.5, 120);
  const before = s.speed;
  const events = run(s, 20);
  assert.equal(s.hits, 1);
  assert.deepEqual(types(events), ["hit"]);
  assert.ok(s.speed < before * 0.8, "撞到會慢下來");
  assert.ok(s.graceTicks > 0);
  // 第二顆石頭在閃爍期間通過，不會再扣
  run(s, 60);
  assert.equal(s.hits, 1);
  run(s, 120);
  assert.equal(s.graceTicks, 0);
  assert.ok(Math.abs(s.speed - baseSpeed(s.track, s.dist)) < 0.05, "速度會恢復");
  assert.equal(HIT_GRACE_TICKS, 90);
});

test("撞三次就休息：慢慢停下來，然後結束", () => {
  const s = racing();
  const events: RaceEvent[] = [];
  for (let n = 0; n < MAX_HITS; n++) {
    s.graceTicks = 0;
    put(s, "rock", s.carX, 20);
    for (let i = 0; i < 10; i++) stepRace(s, NONE, events);
  }
  assert.equal(s.hits, MAX_HITS);
  assert.equal(s.phase, "ending");
  assert.equal(s.outcome, "rest");
  assert.ok(types(events).includes("rest"));
  put(s, "rock", s.carX, 10);
  const more = run(s, ENDING_TICKS);
  assert.equal(s.hits, MAX_HITS, "收尾時不會再被撞");
  assert.equal(s.phase, "done");
  assert.equal(s.speed, 0);
  assert.deepEqual(types(more), ["done"]);
  const dist = s.dist;
  run(s, 30);
  assert.equal(s.dist, dist, "結束後不再前進");
});

test("護盾擋掉一次撞擊", () => {
  const s = racing();
  put(s, "shield", 0.5, 30);
  let events = run(s, 15);
  assert.ok(s.shield);
  assert.deepEqual(events, [{ type: "power", kind: "shield" }]);
  put(s, "rock", 0.5, 30);
  events = run(s, 15);
  assert.equal(s.hits, 0);
  assert.equal(s.shield, false);
  assert.deepEqual(types(events), ["shieldPop"]);
  assert.equal(s.smashed, 1);
});

test("加速時比較快、撞到東西會把它撞飛，結束後回到原本的速度", () => {
  const s = racing();
  put(s, "boost", 0.5, 30);
  run(s, 60);
  assert.ok(s.boostTicks > 0);
  assert.ok(s.speed > baseSpeed(s.track, s.dist) * 1.4);
  put(s, "rock", 0.5, 40);
  put(s, "traffic", 0.5, 120);
  put(s, "puddle", 0.5, 200);
  const events = run(s, BOOST_TICKS - 61);
  assert.equal(s.hits, 0);
  assert.equal(s.smashed, 2);
  assert.equal(s.slipTicks, 0, "加速時不會打滑");
  assert.deepEqual(types(events), ["smash", "smash"]);
  const end = run(s, 2);
  assert.deepEqual(end, [{ type: "powerEnd", kind: "boost" }]);
  assert.ok(s.graceTicks > 0, "加速剛結束有一點緩衝");
  run(s, 90);
  assert.ok(Math.abs(s.speed - baseSpeed(s.track, s.dist)) < 0.05);
});

test("磁鐵會把附近的金幣吸過來，時間到就失效", () => {
  const far = racing();
  put(far, "coin", LANE_X[0], 80);
  run(far, 60);
  assert.equal(far.coins, 0, "沒有磁鐵吃不到隔壁車道的金幣");

  const s = racing();
  put(s, "magnet", 0.5, 20);
  put(s, "coin", LANE_X[0], 80);
  put(s, "coin", LANE_X[2], 140);
  run(s, 80);
  assert.equal(s.coins, 2);
  const events = run(s, MAGNET_TICKS);
  assert.equal(s.magnetTicks, 0);
  assert.deepEqual(events, [{ type: "powerEnd", kind: "magnet" }]);
});

test("愛心補回一顆，不會超過滿的", () => {
  const s = racing();
  s.hits = 2;
  put(s, "heart", 0.5, 20);
  run(s, 15);
  assert.equal(s.hits, 1);
  s.hits = 0;
  put(s, "heart", 0.5, 20);
  run(s, 15);
  assert.equal(s.hits, 0);
});

test("壓到水坑會打滑一下：不扣愛心、方向盤變鈍、滑不到隔壁車道", () => {
  const s = racing(TRACKS[1]);
  put(s, "puddle", 0.5, 20);
  const events = run(s, 10);
  assert.deepEqual(types(events), ["slip"]);
  assert.equal(s.hits, 0);
  assert.ok(s.slipTicks > 0);
  const slow = racing(TRACKS[1]);
  run(slow, 10);
  // 同樣往左打 10 tick，打滑的那台移動得比較少
  const a = s.carX;
  run(s, 10, { steer: 0, targetX: LANE_X[0] });
  const b = slow.carX;
  run(slow, 10, { steer: 0, targetX: LANE_X[0] });
  assert.ok(Math.abs(s.carX - a) < Math.abs(slow.carX - b) * 0.6);

  const drift = racing(TRACKS[1]);
  put(drift, "puddle", 0.5, 20);
  run(drift, SLIP_TICKS + 20);
  assert.equal(drift.slipTicks, 0);
  assert.equal(laneOf(drift.carX), 1);
  assert.ok(Math.abs(drift.carX - 0.5) < 0.05, "滑完會回到原本的位置附近");
});

test("別的車靠近得比石頭慢", () => {
  const s = racing(TRACKS[4]);
  const rock = put(s, "cone", LANE_X[0], 600);
  const car = put(s, "traffic", LANE_X[2], 600);
  run(s, 60);
  assert.ok(car.y > rock.y + 50);
  assert.ok(car.y < 600);
});

test("掉到後面的東西會被清掉", () => {
  const s = racing();
  put(s, "rock", LANE_X[0], 100);
  run(s, 200);
  assert.equal(s.items.length, 0);
});

test("速度從起跑速度線性增加到終點速度；進度 0～1", () => {
  for (const track of TRACKS) {
    assert.equal(baseSpeed(track, 0), track.speedStart);
    assert.equal(baseSpeed(track, track.length), track.speedEnd);
    assert.equal(baseSpeed(track, track.length * 3), track.speedEnd);
    assert.ok(baseSpeed(track, track.length / 2) > track.speedStart);
  }
  const s = racing();
  assert.ok(raceProgress(s) >= 0 && raceProgress(s) < 0.01);
  s.dist = s.track.length * 2;
  assert.equal(raceProgress(s), 1);
});

test("一條比一條長、快、出題密；第一條不比原本的單一關卡難", () => {
  for (let i = 1; i < TRACKS.length; i++) {
    const a = TRACKS[i - 1];
    const b = TRACKS[i];
    assert.ok(b.length > a.length);
    assert.ok(b.speedStart > a.speedStart && b.speedEnd > a.speedEnd);
    assert.ok(b.rowTicks <= a.rowTicks);
    assert.ok(b.starCoins[0] >= a.starCoins[0] && b.starCoins[1] >= a.starCoins[1]);
  }
  // 原本：起始速度 3、最快 7、每 60 格出一個、四成是石頭、目標 30 金幣
  assert.ok(MEADOW.speedStart <= 3 && MEADOW.speedEnd < 7);
  assert.ok(MEADOW.rowTicks >= 60);
  assert.ok(MEADOW.obstacleRate < 0.4);
  assert.equal(MEADOW.doubleRate, 0);
  assert.ok(MEADOW.starCoins[1] <= 30);
});

test("星星：到終點 1 顆，金幣夠再加；中途休息 0 顆", () => {
  const [two, three] = MEADOW.starCoins;
  assert.equal(starsFor(MEADOW, 0, "finish"), 1);
  assert.equal(starsFor(MEADOW, two, "finish"), 2);
  assert.equal(starsFor(MEADOW, three, "finish"), 3);
  assert.equal(starsFor(MEADOW, 999, "rest"), 0);
});

/**
 * 照著出題時的安全車道開的機器人。
 * drag：像手指直接指過去；hold：只用左右鍵（比較慢）。
 */
function botRun(track: TrackDef, seed: number, mode: "drag" | "hold") {
  const s = createRace(track, seed);
  const events: RaceEvent[] = [];
  const rows: { y: number; safe: number }[] = [];
  let seen = 0;
  let ticks = 0;
  while (s.phase !== "done" && ticks++ < 60 * 300) {
    const next = rows.find((r) => r.y > -36);
    const lane = next ? next.safe : s.gen.safeLane;
    const input: RaceInput = { steer: 0, targetX: null };
    if (mode === "drag") input.targetX = LANE_X[lane];
    else {
      const d = LANE_X[lane] - s.targetX;
      input.steer = d > 0.012 ? 1 : d < -0.012 ? -1 : 0;
    }
    stepRace(s, input, events);
    if (s.gen.rows > seen) {
      seen = s.gen.rows;
      rows.push({ y: SPAWN_AHEAD, safe: s.gen.safeLane });
    }
    for (const r of rows) r.y -= s.speed;
    while (rows.length > 0 && rows[0].y < -200) rows.shift();
  }
  return { s, events };
}

test("每條賽道都有路可走：照安全車道開（手指或左右鍵）一次都不會撞到，也拿得到三顆星", () => {
  for (const track of TRACKS) {
    for (const mode of ["drag", "hold"] as const) {
      for (let seed = 1; seed <= 25; seed++) {
        const { s, events } = botRun(track, seed, mode);
        const label = `${track.id} ${mode} 種子 ${seed}`;
        assert.equal(s.phase, "done", label);
        assert.equal(s.outcome, "finish", label);
        assert.equal(s.hits, 0, label);
        assert.ok(!types(events).includes("hit"), label);
        assert.ok(!types(events).includes("slip"), label);
        assert.equal(starsFor(track, s.coins, "finish"), 3, `${label}：只拿到 ${s.coins} 個金幣`);
        assert.equal(types(events).filter((t) => t === "finish").length, 1);
        assert.equal(events[events.length - 1].type, "done");
      }
    }
  }
});

test("終點線前後是空的，一趟大約一分多鐘", () => {
  for (const track of TRACKS) {
    const { s } = botRun(track, 3, "drag");
    const secs = s.ticks / 60;
    assert.ok(secs > 60 && secs < 110, `${track.id} 跑了 ${secs.toFixed(0)} 秒`);
    assert.ok(s.dist >= track.length);
    // 過線時畫面上不該還有擋路的東西在車子前面等著（別的車開得慢，可能還在後面）
    assert.ok(s.items.every((it) => it.kind === "traffic" || it.y < SPAWN_AHEAD));
  }
});
