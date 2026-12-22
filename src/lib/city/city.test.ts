import { test } from "node:test";
import assert from "node:assert/strict";
import {
  BLOCK,
  DISTRICT_NAMES,
  LIGHT_CYCLE,
  MAP_N,
  ROADS,
  T,
  TILE,
  createMap,
  districtAt,
  entryPoint,
  exitsAt,
  hasLights,
  isRoadIndex,
  isLampTile,
  isSolid,
  lampFacing,
  lightFor,
  tileAt,
} from "./map.ts";
import {
  BUSTED_SHOW,
  BUST_TICKS,
  CALM_TICKS,
  CAR_SPECS,
  DAY_TICKS,
  DELIVERY_STOPS,
  GARAGE_COST,
  HELI_LEVEL,
  RACE_POINTS,
  clockHour,
  createGame,
  darkness,
  findCar,
  forwardSpeed,
  heliSees,
  laneFromPosition,
  raceRoute,
  roadsideSpot,
  step,
} from "./sim.ts";
import type { Car, GameEvent, GameState, Input, Ped } from "./sim.ts";

const idle: Input = { dx: 0, dy: 0, action: false, horn: false, handbrake: false };

function run(s: GameState, ticks: number, input: Partial<Input> = {}): GameEvent[] {
  const events: GameEvent[] = [];
  for (let i = 0; i < ticks; i++) step(s, { ...idle, ...input }, events);
  return events;
}

/** 只留玩家：清掉車流、行人、錢，專心測某件事 */
function empty(): GameState {
  const s = createGame(1);
  s.cars = [];
  s.peds = [];
  s.coins = [];
  return s;
}

function car(s: GameState, x: number, y: number, angle: number, kind: Car["kind"] = "sedan", driver: Car["driver"] = "none"): Car {
  const c: Car = {
    id: s.nextId++,
    kind,
    color: "#fff",
    x,
    y,
    angle,
    vx: 0,
    vy: 0,
    hp: CAR_SPECS[kind].hp,
    wrecked: false,
    driver,
    ai: null,
    chase: false,
    stuck: 0,
    backing: 0,
    braking: false,
    skidFrom: null,
    door: 0,
    held: false,
    siren: false,
  };
  s.cars.push(c);
  return c;
}

/** 第一條東西向馬路往東那一線的某一點（兩個路口中間） */
const EAST_LANE = { x: (BLOCK * 3 + 6) * TILE, y: (BLOCK * 2 + 1.5) * TILE };

test("地圖：道路格狀相連、警察局門口能走、有停車場的車", () => {
  const m = createMap();
  for (let i = 0; i < MAP_N; i++) {
    assert.equal(tileAt(m, i, 0), T.Road);
    assert.equal(tileAt(m, 0, i), T.Road);
    assert.equal(tileAt(m, i, MAP_N - 1), T.Road);
  }
  assert.ok(!isSolid(tileAt(m, Math.floor(m.station.x / TILE), Math.floor(m.station.y / TILE))));
  assert.ok(m.parked.length >= 4);
  assert.ok(m.buildings.some((b) => b.police));
  for (const b of m.buildings) assert.equal(tileAt(m, b.x, b.y), T.Building);
  assert.deepEqual(createMap().tiles, m.tiles, "同一個種子產生一樣的城市");
});

test("路口：角落只能往裡面開，中間的路口不准迴轉", () => {
  assert.deepEqual(exitsAt(0, 0, 2).sort(), [1]);
  assert.deepEqual(exitsAt(3, 3, 0).sort(), [0, 1, 3]);
  assert.ok(exitsAt(ROADS - 1, 3, 0).every((d) => d !== 0));
});

test("接上車道：目標點在車子前方", () => {
  const ai = laneFromPosition(EAST_LANE.x, EAST_LANE.y, 0);
  assert.equal(ai.dir, 0);
  assert.ok(ai.tx > EAST_LANE.x);
  assert.equal(ai.ty, EAST_LANE.y);
  const west = laneFromPosition(EAST_LANE.x, EAST_LANE.y - TILE, Math.PI);
  assert.equal(west.dir, 2);
  assert.ok(west.tx < EAST_LANE.x);
  const e = entryPoint(0, 4, 2);
  assert.equal(e.y, EAST_LANE.y);
});

test("開局：在警察局門口走路，附近有車流、行人和錢", () => {
  const s = createGame(1);
  assert.equal(s.player.car, null);
  assert.ok(s.cars.some((c) => c.driver === "ai"));
  assert.ok(s.cars.some((c) => c.driver === "none"));
  assert.ok(s.peds.length > 5);
  assert.ok(s.coins.length > 5);
});

test("走路：推搖桿會走、撞到大樓會停住", () => {
  const s = empty();
  s.player.x = EAST_LANE.x;
  s.player.y = EAST_LANE.y;
  run(s, 60, { dx: 1 });
  assert.ok(s.player.x > EAST_LANE.x + 100, `只走到 ${s.player.x}`);
  // 往北走一直撞牆：不會穿進大樓
  run(s, 300, { dy: -1 });
  const t = tileAt(s.map, Math.floor(s.player.x / TILE), Math.floor(s.player.y / TILE));
  assert.ok(!isSolid(t));
});

/** 按上車，等上車動作跑完（走到門邊、開門、坐進去） */
function enter(s: GameState): number {
  run(s, 1, { action: true });
  for (let i = 0; i < 200 && s.player.car === null; i++) run(s, 1);
  run(s, 10);
  return s.player.car ?? -1;
}

test("上車動作：先走到駕駛座門邊、開門、坐進去，不是瞬間移動", () => {
  const s = empty();
  s.player.x = EAST_LANE.x + 5;
  s.player.y = EAST_LANE.y + 30;
  const c = car(s, EAST_LANE.x, EAST_LANE.y, 0);
  run(s, 1, { action: true });
  assert.equal(s.player.car, null, "按下去還沒上車");
  assert.ok(s.player.entering);
  let maxDoor = 0;
  let sawIn = false;
  for (let i = 0; i < 200 && s.player.car === null; i++) {
    run(s, 1);
    maxDoor = Math.max(maxDoor, c.door);
    if (s.player.entering?.phase === "in") sawIn = true;
  }
  assert.equal(s.player.car, c.id);
  assert.equal(maxDoor, 1, "車門有打開");
  assert.ok(sawIn);
  run(s, 12);
  assert.equal(c.door, 0, "坐進去之後關門");
  assert.equal(s.player.entering, null);
});

test("上車、開車往搖桿方向跑、往後推會煞車再倒車、下車", () => {
  const s = empty();
  s.player.x = EAST_LANE.x;
  s.player.y = EAST_LANE.y + 14;
  const c = car(s, EAST_LANE.x, EAST_LANE.y, 0);
  assert.equal(enter(s), c.id);
  run(s, 60, { dx: 1 });
  assert.ok(forwardSpeed(c) > 150, `速度 ${forwardSpeed(c)}`);
  assert.ok(c.x > EAST_LANE.x + 100);
  run(s, 90, { dx: -1 });
  assert.ok(forwardSpeed(c) < 0, "往後推到最後會倒車");
  run(s, 30);
  run(s, 1, { action: true });
  run(s, 20);
  assert.equal(s.player.car, null);
  assert.equal(c.driver, "none");
  assert.equal(c.door, 0);
  assert.ok(Math.hypot(s.player.x - c.x, s.player.y - c.y) > 10, "從車門走出來");
});

test("開車轉彎：往下推，車頭會轉向南邊", () => {
  const s = empty();
  const c = car(s, EAST_LANE.x, EAST_LANE.y, 0, "sedan", "player");
  s.player.car = c.id;
  run(s, 30, { dx: 1 });
  run(s, 25, { dx: 0.3, dy: 1 });
  assert.ok(c.angle > 0.6, `角度 ${c.angle}`);
});

test("撞牆：彈回來、受損，太慢的碰撞不扣血", () => {
  const s = empty();
  // 往北衝向馬路北邊的人行道後面那棟（或邊界）
  const c = car(s, EAST_LANE.x, EAST_LANE.y, -Math.PI / 2, "sedan", "player");
  s.player.car = c.id;
  const events = run(s, 120, { dy: -1 });
  assert.ok(c.hp < CAR_SPECS.sedan.hp || events.some((e) => e.type === "crash"));
  const t = tileAt(s.map, Math.floor(c.x / TILE), Math.floor(c.y / TILE));
  assert.ok(!isSolid(t), "車子不會卡進大樓");
});

test("車流：開一陣子都還在馬路上", () => {
  const s = createGame(3);
  run(s, 900);
  const traffic = s.cars.filter((c) => c.driver === "ai");
  assert.ok(traffic.length > 5);
  const onRoad = traffic.filter((c) => tileAt(s.map, Math.floor(c.x / TILE), Math.floor(c.y / TILE)) === T.Road);
  assert.ok(onRoad.length >= traffic.length * 0.85, `${onRoad.length}/${traffic.length} 在路上`);
  const moved = traffic.filter((c) => Math.hypot(c.vx, c.vy) > 20);
  assert.ok(moved.length >= traffic.length * 0.4, "大部分的車在動");
});

test("撿錢：走過去就加錢", () => {
  const s = empty();
  s.player.x = EAST_LANE.x;
  s.player.y = EAST_LANE.y;
  s.coins = [{ id: 999, x: EAST_LANE.x + 40, y: EAST_LANE.y, value: 50 }];
  const events = run(s, 30, { dx: 1 });
  assert.equal(s.cash, 50);
  assert.ok(events.some((e) => e.type === "coin"));
});

test("撞到行人：跌倒（會再爬起來），通緝一顆星", () => {
  const s = empty();
  const c = car(s, EAST_LANE.x, EAST_LANE.y, 0, "sedan", "player");
  s.player.car = c.id;
  c.vx = 200;
  s.peds = [
    { id: 500, x: EAST_LANE.x + 30, y: EAST_LANE.y, angle: 0, state: "down", timer: 0, tx: 0, ty: 0, dir: 0, shirt: "#f00", hair: "#000", speed: 30, phase: 0, wet: 0, robbed: false },
  ];
  // 讓他站著（down 計時 0 → 下一步起身成 walk），不會先閃開
  s.peds[0].state = "walk";
  s.peds[0].tx = s.peds[0].x;
  s.peds[0].ty = s.peds[0].y;
  const events = run(s, 10, { dx: 1 });
  const pd = s.peds.find((p) => p.id === 500)!;
  assert.ok(pd.state === "down" || events.some((e) => e.type === "pedHit") || pd.state === "flee");
  if (pd.state === "down") {
    assert.equal(s.wanted, 1);
    run(s, 160);
    assert.notEqual(pd.state, "down", "躺一下就爬起來");
  }
});

test("通緝：附近沒有警車一陣子就降一級", () => {
  const s = empty();
  s.wanted = 1;
  // 不讓警車生出來：把生成的警車都丟掉
  for (let i = 0; i < CALM_TICKS + 5; i++) {
    step(s, idle, []);
    s.cars = s.cars.filter((c) => !c.chase);
  }
  assert.equal(s.wanted, 0);
});

test("被警車貼住：被抓到、罰兩成的錢，過一會兒從警察局重新出發", () => {
  const s = empty();
  s.cash = 100;
  s.wanted = 2;
  s.player.x = EAST_LANE.x;
  s.player.y = EAST_LANE.y;
  const cop = car(s, EAST_LANE.x + 22, EAST_LANE.y, Math.PI, "police", "police");
  cop.chase = true;
  const events: GameEvent[] = [];
  for (let i = 0; i < BUST_TICKS + 5; i++) {
    cop.x = s.player.x + 22;
    cop.y = s.player.y;
    cop.vx = 0;
    cop.vy = 0;
    step(s, idle, events);
  }
  const busted = events.find((e) => e.type === "busted");
  assert.ok(busted && busted.type === "busted");
  assert.equal(busted.fine, 20);
  assert.equal(s.cash, 80);
  assert.equal(s.wanted, 0);
  run(s, BUSTED_SHOW + 1);
  assert.ok(Math.hypot(s.player.x - s.map.station.x, s.player.y - s.map.station.y) < 1);
});

test("偷有司機的車：司機跑掉；偷警車通緝", () => {
  const s = empty();
  s.player.x = EAST_LANE.x;
  s.player.y = EAST_LANE.y + 16;
  const cop = car(s, EAST_LANE.x, EAST_LANE.y, 0, "police", "police");
  assert.equal(enter(s), cop.id);
  assert.ok(s.wanted >= 1);
  assert.ok(s.peds.some((p) => p.state === "flee"));
  assert.equal(findCar(s, s.player.car)?.driver, "player");
});

test("同樣的種子與輸入，結果完全相同", () => {
  const play = () => {
    const s = createGame(42);
    for (let i = 0; i < 600; i++) step(s, { ...idle, dx: Math.sin(i / 50), dy: Math.cos(i / 70), action: i === 100 }, []);
    return JSON.stringify({ p: s.player, c: s.cars.map((c) => [c.x.toFixed(3), c.y.toFixed(3)]), cash: s.cash });
  };
  assert.equal(play(), play());
});

/** 某個人身邊的錢（城市自己也會在遠處生錢，只算附近的） */
function coinsNear(s: GameState, p: { x: number; y: number }) {
  return s.coins.filter((c) => Math.hypot(c.x - p.x, c.y - p.y) < 40).length;
}

function ped(s: GameState, x: number, y: number) {
  const p = {
    id: s.nextId++,
    x,
    y,
    angle: 0,
    state: "walk" as Ped["state"],
    timer: 0,
    tx: x,
    ty: y,
    dir: 0 as const,
    shirt: "#f00",
    hair: "#000",
    speed: 0,
    phase: 0,
    wet: 0,
    robbed: false,
  };
  s.peds.push(p);
  return p;
}

test("出拳：打到前面的路人會跌倒、掉錢、通緝；過一下會爬起來", () => {
  const s = empty();
  s.player.x = EAST_LANE.x;
  s.player.y = EAST_LANE.y;
  s.player.angle = 0;
  const p = ped(s, EAST_LANE.x + 15, EAST_LANE.y);
  const events = run(s, 1, { punch: true });
  assert.ok(events.some((e) => e.type === "punch"));
  run(s, 12);
  assert.equal(p.state, "down");
  assert.equal(coinsNear(s, p), 1, "掉了錢");
  assert.equal(s.wanted, 1);
  // 同一個人再打不會再掉錢
  run(s, 160);
  assert.notEqual(p.state, "down");
  p.x = s.player.x + 15;
  p.y = s.player.y;
  p.state = "walk";
  s.player.angle = 0;
  s.coins = [];
  run(s, 1, { punch: true });
  run(s, 12);
  assert.equal(coinsNear(s, p), 0, "錢已經被搶過了");
});

test("出拳：沒打到人就只是揮空", () => {
  const s = empty();
  s.player.x = EAST_LANE.x;
  s.player.y = EAST_LANE.y;
  const p = ped(s, EAST_LANE.x - 15, EAST_LANE.y);
  s.player.angle = 0;
  run(s, 1, { punch: true });
  run(s, 20);
  assert.equal(coinsNear(s, p), 0);
  assert.equal(s.wanted, 0);
});

test("水槍：自動瞄準路人，噴到會丟錢跑走", () => {
  const s = empty();
  s.player.x = EAST_LANE.x;
  s.player.y = EAST_LANE.y;
  s.player.angle = 0;
  // 稍微偏一點也會自動瞄準
  const p = ped(s, EAST_LANE.x + 120, EAST_LANE.y + 20);
  const events = run(s, 30, { shoot: true });
  assert.ok(events.some((e) => e.type === "shoot"));
  assert.ok(events.some((e) => e.type === "scare"));
  assert.ok(p.wet > 0);
  assert.equal(p.robbed, true, "丟下錢了");
});

test("水槍：噴有司機的車，司機嚇得下車，車子可以直接開走", () => {
  const s = empty();
  s.player.x = EAST_LANE.x;
  s.player.y = EAST_LANE.y - 60;
  s.player.angle = Math.PI / 2;
  const c = car(s, EAST_LANE.x, EAST_LANE.y, 0, "taxi", "ai");
  const events = run(s, 20, { shoot: true });
  assert.ok(events.some((e) => e.type === "carjack"));
  assert.equal(c.driver, "none");
  assert.ok(s.peds.some((p) => p.state === "flee"));
  s.player.x = EAST_LANE.x;
  s.player.y = EAST_LANE.y - 24;
  assert.equal(enter(s), c.id);
});

test("坐在車上不能出拳、開水槍", () => {
  const s = empty();
  const c = car(s, EAST_LANE.x, EAST_LANE.y, 0, "sedan", "player");
  s.player.car = c.id;
  const events = run(s, 20, { punch: true, shoot: true });
  assert.ok(!events.some((e) => e.type === "punch" || e.type === "shoot"));
});

// ---------- 分區、紅綠燈、日夜 ----------

test("地圖：有修車噴漆廠、快遞中心、賽車俱樂部，光圈的位置走得到；分成五區", () => {
  const m = createMap();
  assert.equal(m.spots.filter((sp) => sp.kind === "garage").length, 2);
  assert.equal(m.spots.filter((sp) => sp.kind === "delivery").length, 1);
  assert.equal(m.spots.filter((sp) => sp.kind === "race").length, 1);
  for (const sp of m.spots) assert.equal(tileAt(m, Math.floor(sp.x / TILE), Math.floor(sp.y / TILE)), T.Parking);
  for (const sign of ["警察局", "修車噴漆", "快遞中心", "賽車俱樂部"]) assert.ok(m.buildings.some((b) => b.sign === sign), sign);
  assert.equal(districtAt(m.station.x, m.station.y), "downtown");
  assert.equal(districtAt(100, 1400), "homes");
  assert.equal(districtAt(2600, 1400), "docks");
  assert.equal(districtAt(1400, 100), "north");
  assert.equal(districtAt(1400, 2600), "seaside");
  assert.equal(Object.keys(DISTRICT_NAMES).length, 5);
  // 住宅區是小房子，市中心是高樓
  const at = (b: { x: number; y: number }) => districtAt((b.x + 0.5) * TILE, (b.y + 0.5) * TILE);
  assert.ok(m.buildings.some((b) => b.style === "house" && at(b) === "homes"));
  assert.ok(m.buildings.filter((b) => b.style === "tower").every((b) => at(b) === "downtown" && b.height > 0.2));
});

test("紅綠燈：兩個方向不會同時綠燈，四個角落沒有燈", () => {
  assert.equal(hasLights(0, 0), false);
  assert.equal(hasLights(ROADS - 1, ROADS - 1), false);
  assert.equal(hasLights(0, 3), true);
  assert.equal(lightFor(123, 0, 0, 0), "green");
  const seen = new Set<string>();
  for (let t = 0; t < LIGHT_CYCLE; t++) {
    const ew = lightFor(t, 3, 2, 0);
    const ns = lightFor(t, 3, 2, 1);
    assert.ok(ew === "red" || ns === "red", `tick ${t}：${ew} / ${ns}`);
    assert.equal(lightFor(t, 3, 2, 2), ew, "對向同一個燈號");
    seen.add(ew);
  }
  assert.deepEqual([...seen].sort(), ["green", "red", "yellow"]);
});

test("車流：紅燈會在路口前停下來，綠燈再走", () => {
  const s = empty();
  const c = car(s, EAST_LANE.x, EAST_LANE.y, 0, "sedan", "ai");
  c.ai = laneFromPosition(c.x, c.y, c.angle);
  const { ix, iy } = c.ai;
  // 把時間調到這個路口東西向剛變紅燈
  while (!(lightFor(s.tick, ix, iy, 0) === "red" && lightFor(s.tick - 1, ix, iy, 0) === "yellow")) s.tick++;
  const edge = ix * BLOCK * TILE;
  for (let i = 0; i < 240; i++) {
    step(s, idle, []);
    s.cars = s.cars.filter((o) => o === c);
    assert.equal(lightFor(s.tick, ix, iy, 0), "red");
    assert.ok(c.x + CAR_SPECS.sedan.length / 2 < edge + 4, `tick ${i}：車頭 ${c.x} 衝進路口 ${edge}`);
  }
  assert.ok(Math.abs(forwardSpeed(c)) < 3, "停著等紅燈");
  assert.ok(edge - c.x < 90, "停在停止線附近，不是老遠就停");
  let passed = false;
  for (let i = 0; i < 400 && !passed; i++) {
    step(s, idle, []);
    s.cars = s.cars.filter((o) => o === c);
    passed = Math.hypot(c.x - EAST_LANE.x, c.y - EAST_LANE.y) > edge - EAST_LANE.x + 2 * TILE;
  }
  assert.ok(passed, "綠燈後開過路口");
});

test("日夜：開局是白天，過半天變晚上，一天後又天亮", () => {
  assert.equal(darkness(0), 0);
  assert.ok(clockHour(0) > 7 && clockHour(0) < 9);
  let darkest = 0;
  for (let t = 0; t < DAY_TICKS; t += 60) {
    const d = darkness(t);
    assert.ok(d >= 0 && d <= 1);
    darkest = Math.max(darkest, d);
  }
  assert.equal(darkest, 1);
  assert.equal(darkness(DAY_TICKS), 0);
});

// ---------- 新車種 ----------

test("公車、消防車這些長車：開得動、撞牆會被擋住", () => {
  for (const kind of ["bus", "firetruck", "ambulance", "pickup"] as const) {
    const s = empty();
    const c = car(s, EAST_LANE.x, EAST_LANE.y, 0, kind, "player");
    s.player.car = c.id;
    run(s, 90, { dx: 1 });
    assert.ok(forwardSpeed(c) > 80, `${kind} 速度 ${forwardSpeed(c)}`);
    // 轉向北邊，一路撞進大樓
    run(s, 240, { dy: -1 });
    for (const off of [-0.3, 0, 0.3]) {
      const x = c.x + Math.cos(c.angle) * CAR_SPECS[kind].length * off;
      const y = c.y + Math.sin(c.angle) * CAR_SPECS[kind].length * off;
      assert.ok(!isSolid(tileAt(s.map, Math.floor(x / TILE), Math.floor(y / TILE))), `${kind} 卡進牆裡`);
    }
  }
});

test("鳴笛：開警車按喇叭是開關鳴笛，下車就關掉", () => {
  const s = empty();
  const c = car(s, EAST_LANE.x, EAST_LANE.y, 0, "ambulance", "player");
  s.player.car = c.id;
  let events = run(s, 1, { horn: true });
  assert.equal(c.siren, true);
  assert.ok(events.some((e) => e.type === "siren" && e.on));
  assert.ok(!events.some((e) => e.type === "horn"));
  events = run(s, 1, { horn: true });
  assert.equal(c.siren, false);
  run(s, 1, { horn: true });
  run(s, 1, { action: true });
  run(s, 30);
  assert.equal(s.player.car, null);
  assert.equal(c.siren, false);
});

test("消防車：按住水槍會從車頭往前噴水，噴到路人會嚇跑", () => {
  const s = empty();
  const c = car(s, EAST_LANE.x, EAST_LANE.y, 0, "firetruck", "player");
  s.player.car = c.id;
  ped(s, EAST_LANE.x + 150, EAST_LANE.y);
  const events = run(s, 40, { shoot: true });
  assert.ok(events.filter((e) => e.type === "shoot").length > 3);
  assert.ok(events.some((e) => e.type === "scare"), "前面的路人被噴到");
  assert.equal(c.driver, "player", "不會噴到自己的車");
});

// ---------- 工作 ----------

/** 把車瞬間移到工作的目標點停好，等到這一趟完成 */
function arrive(s: GameState, c: Car): GameEvent[] {
  const m = s.mission!;
  const before = `${m.phase}/${m.done}`;
  const events: GameEvent[] = [];
  for (let i = 0; i < 60 && s.mission && `${s.mission.phase}/${s.mission.done}` === before; i++) {
    c.x = m.target.x;
    c.y = m.target.y;
    c.vx = 0;
    c.vy = 0;
    step(s, idle, events);
    s.cars = s.cars.filter((o) => o === c);
  }
  return events;
}

test("路邊停車點：在車道上、不在路口，旁邊是人行道", () => {
  const s = empty();
  for (let i = 0; i < 30; i++) {
    const spot = roadsideSpot(s, s.player, 300, 900);
    assert.ok(spot);
    const tx = Math.floor(spot.x / TILE);
    const ty = Math.floor(spot.y / TILE);
    assert.equal(tileAt(s.map, tx, ty), T.Road);
    assert.ok(!(isRoadIndex(tx) && isRoadIndex(ty)), "不在路口");
    assert.equal(tileAt(s.map, Math.floor(spot.sx / TILE), Math.floor(spot.sy / TILE)), T.Sidewalk);
    assert.equal(Math.hypot(spot.sx - spot.x, spot.sy - spot.y), TILE);
  }
});

test("計程車：按載客 → 接客人 → 送到目的地收車資 → 下一位；時間到就收工", () => {
  const s = empty();
  const c = car(s, EAST_LANE.x, EAST_LANE.y, 0, "taxi", "player");
  s.player.car = c.id;
  let events = run(s, 1, { job: true });
  assert.ok(events.some((e) => e.type === "missionStart" && e.kind === "taxi"));
  const m = s.mission!;
  assert.equal(m.phase, "pickup");
  const waiting = s.peds.find((p) => p.id === m.passenger)!;
  assert.equal(waiting.state, "wait");
  assert.equal(Math.hypot(waiting.x - m.target.x, waiting.y - m.target.y), TILE, "客人站在停車點旁邊的人行道");
  // 衝過去不停不算
  c.x = m.target.x;
  c.y = m.target.y;
  c.vx = 200;
  run(s, 3);
  assert.equal(s.mission!.phase, "pickup");

  arrive(s, c);
  assert.equal(s.mission!.phase, "dropoff");
  assert.ok(!s.peds.some((p) => p.id === waiting.id), "客人上車了");
  assert.equal(s.cash, 0);

  events = arrive(s, c);
  const paid = events.find((e) => e.type === "missionStep" && e.pay > 0);
  assert.ok(paid && paid.type === "missionStep" && paid.pay >= 20);
  assert.equal(s.cash, paid.pay);
  assert.equal(s.mission!.done, 1);
  assert.equal(s.mission!.phase, "pickup", "接著找下一位客人");
  assert.ok(s.peds.some((p) => p.id === s.mission!.passenger && p.state === "wait"));

  s.mission!.timer = 2;
  events = run(s, 3);
  const end = events.find((e) => e.type === "missionEnd");
  assert.ok(end && end.type === "missionEnd" && end.success && end.reason === "time" && end.done === 1);
  assert.equal(s.mission, null);
  assert.ok(!s.peds.some((p) => p.state === "wait"), "沒接到的客人自己走了");
});

test("計程車：不是計程車不能載客；載客中下車就取消", () => {
  const s = empty();
  const sedan = car(s, EAST_LANE.x, EAST_LANE.y, 0, "sedan", "player");
  s.player.car = sedan.id;
  let events = run(s, 1, { job: true });
  assert.equal(s.mission, null);
  assert.ok(events.some((e) => e.type === "hint" && e.code === "needTaxi"));

  sedan.kind = "taxi";
  run(s, 1, { job: true });
  assert.ok(s.mission);
  run(s, 1, { action: true });
  events = run(s, 30);
  const end = events.find((e) => e.type === "missionEnd");
  assert.ok(end && end.type === "missionEnd" && !end.success && end.reason === "left");
  assert.equal(s.mission, null);
});

test("快遞：開車進光圈接工作，送完全部包裹有獎金；貨車多賺五成", () => {
  const earn = (kind: Car["kind"]) => {
    const s = empty();
    const spot = s.map.spots.find((sp) => sp.kind === "delivery")!;
    const c = car(s, spot.x, spot.y, 0, kind, "player");
    s.player.car = c.id;
    const events = run(s, 1);
    assert.ok(events.some((e) => e.type === "missionStart" && e.kind === "delivery"));
    assert.equal(s.mission!.total, DELIVERY_STOPS);
    for (let i = 0; i < DELIVERY_STOPS; i++) {
      // 每一趟都剩一樣多時間，小費才一樣
      s.mission!.timer = 600;
      events.push(...arrive(s, c));
    }
    const end = events.find((e) => e.type === "missionEnd");
    assert.ok(end && end.type === "missionEnd" && end.success && end.done === DELIVERY_STOPS);
    assert.equal(s.mission, null);
    assert.equal(s.cash, end.earned);
    return s.cash;
  };
  const sedan = earn("sedan");
  const van = earn("van");
  assert.ok(sedan >= DELIVERY_STOPS * 40 + 150);
  assert.ok(van > sedan * 1.2, `貨車 ${van}、轎車 ${sedan}`);
});

test("快遞：走路進光圈只會提示要開車；時間到算失敗", () => {
  const s = empty();
  const spot = s.map.spots.find((sp) => sp.kind === "delivery")!;
  s.player.x = spot.x;
  s.player.y = spot.y;
  let events = run(s, 5);
  assert.equal(s.mission, null);
  assert.equal(events.filter((e) => e.type === "hint" && e.code === "needCar").length, 1, "只提示一次");

  const c = car(s, spot.x + 200, spot.y, 0, "sedan", "player");
  s.player.car = c.id;
  run(s, 2);
  assert.equal(s.mission, null, "不在光圈上");
  c.x = spot.x;
  c.y = spot.y;
  run(s, 1);
  const started = s.mission as GameState["mission"];
  assert.ok(started);
  started.timer = 2;
  events = run(s, 3);
  const end = events.find((e) => e.type === "missionEnd");
  assert.ok(end && end.type === "missionEnd" && !end.success && end.reason === "time");
  events = run(s, 30);
  assert.equal(s.mission, null, "還停在光圈上不會馬上又接一次");
});

test("計時賽：路線沿著路口一格一格走，衝過全部檢查點就完賽領獎金", () => {
  const s = empty();
  const spot = s.map.spots.find((sp) => sp.kind === "race")!;
  const route = raceRoute(s, spot);
  assert.equal(route.length, RACE_POINTS);
  let prev = route[0];
  for (const p of route) {
    const tx = Math.floor(p.x / TILE);
    const ty = Math.floor(p.y / TILE);
    assert.ok(isRoadIndex(tx) && isRoadIndex(ty), "檢查點在路口");
    assert.ok(tx >= 0 && ty >= 0 && tx < MAP_N && ty < MAP_N);
    const d = Math.abs(p.x - prev.x) + Math.abs(p.y - prev.y);
    assert.ok(d === 0 || d === BLOCK * TILE, "一次走一個街區");
    prev = p;
  }

  const c = car(s, spot.x, spot.y, 0, "sports", "player");
  s.player.car = c.id;
  const events = run(s, 1);
  assert.ok(events.some((e) => e.type === "missionStart" && e.kind === "race"));
  for (let i = 0; i < RACE_POINTS; i++) {
    c.x = s.mission!.target.x;
    c.y = s.mission!.target.y;
    c.vx = 250; // 不用停，衝過去就算
    events.push(...run(s, 1));
    c.vx = 0;
  }
  const end = events.find((e) => e.type === "missionEnd");
  assert.ok(end && end.type === "missionEnd" && end.success && end.done === RACE_POINTS);
  assert.ok(s.cash >= 150);
  assert.equal(s.mission, null);
});

test("工作中被警察抓到：工作取消", () => {
  const s = empty();
  const c = car(s, EAST_LANE.x, EAST_LANE.y, 0, "taxi", "player");
  s.player.car = c.id;
  run(s, 1, { job: true });
  assert.ok(s.mission);
  s.wanted = 1;
  const cop = car(s, c.x + 40, c.y, Math.PI, "police", "police");
  cop.chase = true;
  const events: GameEvent[] = [];
  for (let i = 0; i < BUST_TICKS + 5; i++) {
    cop.x = c.x + 40;
    cop.y = c.y;
    cop.vx = 0;
    step(s, idle, events);
  }
  assert.ok(events.some((e) => e.type === "busted"));
  assert.ok(events.some((e) => e.type === "missionEnd" && e.reason === "busted"));
  assert.equal(s.mission, null);
});

// ---------- 修車噴漆廠、甜甜圈、直升機 ----------

test("修車噴漆廠：付錢修好、換顏色、通緝歸零；一次進來只收一次錢", () => {
  const s = empty();
  const spot = s.map.spots.find((sp) => sp.kind === "garage")!;
  const c = car(s, spot.x, spot.y, 0, "sedan", "player");
  s.player.car = c.id;
  c.hp = 20;
  s.cash = 100;
  s.wanted = 2;
  const events = run(s, 1);
  assert.ok(events.some((e) => e.type === "garage"));
  assert.equal(s.cash, 100 - GARAGE_COST);
  assert.equal(c.hp, CAR_SPECS.sedan.hp);
  assert.notEqual(c.color, "#fff");
  assert.equal(s.wanted, 0);
  run(s, 30);
  assert.equal(s.cash, 100 - GARAGE_COST, "停在裡面不會一直扣錢");
});

test("修車噴漆廠：錢不夠、警察在旁邊、開警車都不行", () => {
  const setup = (kind: Car["kind"] = "sedan") => {
    const s = empty();
    const spot = s.map.spots.find((sp) => sp.kind === "garage")!;
    const c = car(s, spot.x, spot.y, 0, kind, "player");
    s.player.car = c.id;
    s.wanted = 1;
    s.cash = 100;
    return { s, c };
  };
  const hint = (events: GameEvent[]) => events.find((e) => e.type === "hint");

  const poor = setup();
  poor.s.cash = GARAGE_COST - 1;
  let h = hint(run(poor.s, 1));
  assert.ok(h && h.type === "hint" && h.code === "garageCash");
  assert.equal(poor.s.wanted, 1);

  const watched = setup();
  const cop = car(watched.s, watched.c.x + 120, watched.c.y, 0, "police", "police");
  cop.chase = true;
  h = hint(run(watched.s, 1));
  assert.ok(h && h.type === "hint" && h.code === "garageWatched");
  assert.equal(watched.s.cash, 100);

  const stolen = setup("police");
  h = hint(run(stolen.s, 1));
  assert.ok(h && h.type === "hint" && h.code === "garagePolice");
  assert.equal(stolen.s.wanted, 1);

  // 高速衝過去不算，慢下來才修
  const fast = setup();
  fast.c.vx = 250;
  assert.ok(!run(fast.s, 1).some((e) => e.type === "garage"));
  assert.equal(fast.s.cash, 100);
});

test("甜甜圈：被通緝時撿到少一顆星；沒被通緝就當零用錢", () => {
  const s = empty();
  s.player.x = EAST_LANE.x;
  s.player.y = EAST_LANE.y;
  s.wanted = 2;
  s.coins = [{ id: 900, x: s.player.x + 4, y: s.player.y, value: 20, donut: true }];
  let events = run(s, 1);
  assert.equal(s.wanted, 1);
  assert.equal(s.cash, 0);
  assert.ok(events.some((e) => e.type === "donut" && e.level === 1));

  s.wanted = 0;
  s.coins = [{ id: 901, x: s.player.x + 4, y: s.player.y, value: 20, donut: true }];
  events = run(s, 1);
  assert.equal(s.cash, 20);
  assert.ok(events.some((e) => e.type === "coin"));
});

test("直升機：通緝三顆星出動、飛過來照著你；通緝解除就飛回去", () => {
  const s = empty();
  s.player.x = EAST_LANE.x;
  s.player.y = EAST_LANE.y;
  s.wanted = HELI_LEVEL - 1;
  run(s, 5);
  assert.equal(s.heli, null);
  s.wanted = HELI_LEVEL;
  const events = run(s, 1);
  assert.ok(events.some((e) => e.type === "heli"));
  assert.ok(s.heli);
  assert.equal(heliSees(s), false, "剛起飛還沒飛到");
  for (let i = 0; i < 600 && !heliSees(s); i++) {
    s.calm = 0;
    step(s, idle, []);
    s.cars = [];
  }
  assert.ok(heliSees(s), "飛到頭上了");

  // 被照著：通緝降得比較慢（要兩倍時間）
  s.calm = 0;
  for (let i = 0; i < 100; i++) {
    step(s, idle, []);
    s.cars = [];
  }
  assert.equal(s.calm, 50);

  s.wanted = 0;
  for (let i = 0; i < 900 && s.heli; i++) step(s, idle, []);
  assert.equal(s.heli, null, "飛回警察局");
});

test("路燈的燈臂都朝向馬路", () => {
  let n = 0;
  for (let ty = 0; ty < MAP_N; ty++) {
    for (let tx = 0; tx < MAP_N; tx++) {
      if (!isLampTile(tx, ty)) continue;
      const [dx, dy] = lampFacing(tx, ty);
      assert.ok(isRoadIndex(dx !== 0 ? tx + dx : ty + dy), `(${tx}, ${ty})`);
      n++;
    }
  }
  assert.ok(n > 0);
});
