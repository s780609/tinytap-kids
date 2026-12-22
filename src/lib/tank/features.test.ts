/*
 * 後來加進來的玩法：泥地、炸藥桶、兩棲車、大魔王、過關獎勵與星等、黏性十字鍵。
 * 測試手法跟 sim.test.ts 一樣：直接改寫 state 欄位來隔離行為。
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import { T, BOSS_SIZE, BOSS_SPAWN } from "./constants.ts";
import type { Bullet, Carry, DifficultyConfig, GameEvent, GameState, Input, Tank } from "./constants.ts";
import { DIFFICULTIES } from "./difficulty.ts";
import { STAGES } from "./stages.ts";
import {
  createStage,
  step,
  tally,
  carryOver,
  continueCarry,
  bossHpFor,
  BLAST_CHAIN_TICKS,
  GRENADE_BOSS_DAMAGE,
  MUD_SPEED_MUL,
  PLAYER_SPEED,
} from "./sim.ts";
import { blastTerrain, bulletBarrelTile, crushBricks, rectBlocksTank, removeBarrel } from "./terrain.ts";
import { canOccupy } from "./movement.ts";
import {
  BONUS_BASE,
  BONUS_NO_DEATH,
  BONUS_STREAK_STEP,
  BONUS_TIME_MAX,
  baseRingIntact,
  computeResult,
  parTicksFor,
} from "./bonus.ts";
import { dirFromPad, dirFromPadSticky } from "./input.ts";

const N = 26;
const RING: [number, number][] = [
  [11, 23], [12, 23], [13, 23], [14, 23],
  [11, 24], [14, 24],
  [11, 25], [14, 25],
];
function safeGrid(): Uint8Array {
  const g = new Uint8Array(N * N);
  for (const [c, r] of RING) g[r * N + c] = T.STEEL;
  return g;
}
/** 把一整格（2×2 子格）設成某種地形 */
function setTile(g: Uint8Array, col: number, row: number, v: number): void {
  for (let r = row * 2; r < row * 2 + 2; r++) for (let c = col * 2; c < col * 2 + 2; c++) g[r * N + c] = v;
}
const tileIs = (g: Uint8Array, col: number, row: number, v: number) =>
  [0, 1].every((dr) => [0, 1].every((dc) => g[(row * 2 + dr) * N + col * 2 + dc] === v));

let uid = 9000;
function makeTank(p: Partial<Tank>): Tank {
  return {
    id: uid++, side: "enemy", kind: "basic", x: 0, y: 0, dir: 2, acc: 0, hp: 1, bonus: false,
    shield: 0, reload: 0, aiTimer: 1e9, fireTimer: 1e9, slide: 0, blocked: false, moving: false, ...p,
  };
}
function makeBullet(p: Partial<Bullet>): Bullet {
  return { id: uid++, ownerId: -1, side: "player", x: 0, y: 0, dir: 0, speed: 2, breaksSteel: false, ...p };
}
const freshCarry = (cfg: DifficultyConfig): Carry => ({ score: 0, lives: cfg.lives, stars: 0, nextLifeIdx: 0 });

/** 安靜的測試關卡：鋼外圈空地圖、沒有敵人、不出生、玩家在 (64,96) 朝上 */
function setup(cfg: DifficultyConfig = DIFFICULTIES.classic, seed = 1): GameState {
  const s = createStage(cfg, 0, freshCarry(cfg), seed);
  s.grid = safeGrid();
  s.terrainVersion++;
  s.enemies = [];
  s.sparkles = [];
  s.bullets = [];
  s.powerUp = null;
  s.spawnCooldown = 1e9;
  s.freeze = 0;
  s.shovel = 0;
  s.player = makeTank({ side: "player", kind: "player", x: 64, y: 96, dir: 0, aiTimer: 0, fireTimer: 0 });
  s.playerSparkle = null;
  s.respawnTimer = 0;
  return s;
}
const IDLE: Input = { dir: null, fire: false };
function run(s: GameState, n: number, input: Input = IDLE, events: GameEvent[] = []): GameEvent[] {
  for (let i = 0; i < n; i++) step(s, input, events);
  return events;
}
const has = (ev: GameEvent[], type: GameEvent["type"]) => ev.some((e) => e.type === type);

// ───────── 泥地 ─────────

test("泥地：玩家與敵車都變慢，離開泥地恢復；大魔王不受影響", () => {
  const dist = (mud: boolean) => {
    const s = setup();
    s.freeze = 1e6;
    if (mud) for (let col = 0; col < 13; col++) for (let row = 0; row < 9; row++) setTile(s.grid, col, row, T.MUD);
    const p = s.player!;
    p.x = 64;
    p.y = 128;
    run(s, 80, { dir: 0, fire: false });
    return 128 - p.y;
  };
  const normal = dist(false);
  const slow = dist(true);
  assert.equal(normal, 80 * PLAYER_SPEED);
  assert.ok(Math.abs(slow - normal * MUD_SPEED_MUL) <= 1, `泥地走了 ${slow}，平地 ${normal}`);

  // 敵車：從 y=1 出發走 12 tick（還沒到 8px 格點，AI 不會改方向），泥地上走得比較短
  const enemyDist = (kind: Tank["kind"], mud: boolean) => {
    const s = setup();
    s.player = null;
    s.respawnTimer = 1e9;
    if (mud) for (let col = 0; col < 13; col++) for (let row = 0; row < 9; row++) setTile(s.grid, col, row, T.MUD);
    const e = makeTank({ kind, x: 160, y: 1, dir: 2, size: kind === "boss" ? BOSS_SIZE : undefined, hp: 20 });
    s.enemies = [e];
    run(s, 12);
    return e.y - 1;
  };
  assert.equal(enemyDist("basic", false), 6);
  assert.equal(enemyDist("basic", true), 3);
  assert.equal(enemyDist("boss", true), enemyDist("boss", false));
  assert.ok(enemyDist("boss", false) > 0);
});

// ───────── 兩棲車 ─────────

test("兩棲車開得過水，其他車和玩家不行；水上一樣會被子彈打中", () => {
  const g = safeGrid();
  setTile(g, 3, 3, T.WATER);
  assert.equal(rectBlocksTank(g, 48, 48, 16, 16), true);
  assert.equal(rectBlocksTank(g, 48, 48, 16, 16, true), false);
  assert.equal(canOccupy(g, 48, 40, 48, 32, []), false);
  assert.equal(canOccupy(g, 48, 40, 48, 32, [], 16, true), true);
  // 鋼、磚、炸藥桶連兩棲車也過不去
  for (const v of [T.STEEL, T.BRICK, T.BARREL]) {
    const h = safeGrid();
    setTile(h, 3, 3, v);
    assert.equal(rectBlocksTank(h, 48, 48, 16, 16, true), true);
  }

  // 一條橫貫地圖的河：跑 3000 tick，兩棲車會開進水裡、過到對岸；一般敵車永遠在河的北邊
  const cross = (kind: Tank["kind"]) => {
    const s = setup();
    s.player = null;
    s.respawnTimer = 1e9;
    for (let col = 0; col < 13; col++) setTile(s.grid, col, 3, T.WATER);
    const e = makeTank({ kind, x: 160, y: 0, dir: 2, aiTimer: 0 });
    s.enemies = [e];
    let maxY = 0;
    for (let i = 0; i < 3000; i++) {
      step(s, IDLE, []);
      maxY = Math.max(maxY, e.y);
    }
    return maxY;
  };
  assert.ok(cross("amphi") >= 64, "兩棲車應該過了河");
  assert.equal(cross("power"), 32, "一般敵車被水擋住");

  const s = setup();
  s.freeze = 1e6;
  setTile(s.grid, 4, 2, T.WATER);
  const e = makeTank({ kind: "amphi", x: 64, y: 32 });
  s.enemies = [e];
  run(s, 60, { dir: null, fire: true });
  assert.equal(s.enemies.length, 0);
  assert.equal(s.kills.amphi, 1);
  assert.equal(s.score, 300);
  assert.ok(tally(s).rows.some((r) => r.kind === "amphi" && r.count === 1 && r.points === 300));
});

// ───────── 炸藥桶 ─────────

test("炸藥桶：擋路、被子彈打到就爆，3×3 格內的磚炸光、鋼和水留著", () => {
  const s = setup();
  s.freeze = 1e6;
  setTile(s.grid, 4, 2, T.BARREL);
  setTile(s.grid, 3, 1, T.BRICK);
  setTile(s.grid, 5, 3, T.BRICK);
  setTile(s.grid, 5, 1, T.STEEL);
  setTile(s.grid, 3, 3, T.WATER);
  setTile(s.grid, 6, 2, T.BRICK); // 範圍外
  assert.equal(rectBlocksTank(s.grid, 64, 32, 16, 16), true, "炸藥桶會擋路");
  assert.deepEqual(bulletBarrelTile(s.grid, makeBullet({ x: 70, y: 44 })), [4, 2]);
  assert.equal(bulletBarrelTile(s.grid, makeBullet({ x: 70, y: 60 })), null);

  const v0 = s.terrainVersion;
  const ev = run(s, 40, { dir: null, fire: true });
  assert.ok(has(ev, "barrel"));
  assert.ok(s.terrainVersion > v0);
  assert.ok(tileIs(s.grid, 4, 2, T.EMPTY), "桶子不見了");
  assert.ok(tileIs(s.grid, 3, 1, T.EMPTY), "左上的磚炸掉");
  assert.ok(tileIs(s.grid, 5, 3, T.EMPTY), "右下的磚炸掉");
  assert.ok(tileIs(s.grid, 5, 1, T.STEEL), "鋼還在");
  assert.ok(tileIs(s.grid, 3, 3, T.WATER), "水還在");
  assert.ok(tileIs(s.grid, 6, 2, T.BRICK), "範圍外的磚還在");
  assert.equal(s.blasts.length, 0);
});

test("炸藥桶：範圍內的敵車扣 2 血（玩家引爆的算分），敵方自己引爆的不算分", () => {
  const s = setup();
  s.freeze = 1e6;
  setTile(s.grid, 4, 2, T.BARREL);
  const near = makeTank({ kind: "basic", x: 80, y: 32 });
  const armor = makeTank({ kind: "armor", x: 48, y: 16, hp: 4 });
  const far = makeTank({ kind: "fast", x: 160, y: 32 });
  s.enemies = [near, armor, far];
  run(s, 40, { dir: null, fire: true });
  assert.ok(!s.enemies.includes(near), "旁邊的普通車被炸掉");
  assert.equal(armor.hp, 2, "裝甲車扣 2");
  assert.ok(s.enemies.includes(far), "遠處的沒事");
  assert.equal(s.score, 100);
  assert.equal(s.kills.basic, 1);

  // 敵方子彈引爆：敵車照樣被炸，但不給分、不進結算表
  const t = setup();
  t.freeze = 1e6;
  t.player = null;
  t.respawnTimer = 1e9;
  setTile(t.grid, 4, 2, T.BARREL);
  t.enemies = [makeTank({ kind: "basic", x: 80, y: 32 })];
  t.bullets.push(makeBullet({ side: "enemy", x: 70, y: 0, dir: 2 }));
  run(t, 40);
  assert.equal(t.enemies.length, 0);
  assert.equal(t.score, 0);
  assert.equal(t.kills.basic, 0);
  assert.equal(t.destroyed, 1);
});

test("炸藥桶：連鎖引爆有時間差；經典會炸到自己（有護盾沒事），輕鬆不會", () => {
  const s = setup();
  s.freeze = 1e6;
  s.player = null;
  s.respawnTimer = 1e9;
  setTile(s.grid, 2, 2, T.BARREL);
  setTile(s.grid, 3, 2, T.BARREL);
  setTile(s.grid, 4, 2, T.BARREL);
  s.bullets.push(makeBullet({ x: 38, y: 60, dir: 0 }));
  const ev: GameEvent[] = [];
  let first = -1;
  let last = -1;
  for (let i = 0; i < 80; i++) {
    const before = ev.filter((e) => e.type === "barrel").length;
    step(s, IDLE, ev);
    if (ev.filter((e) => e.type === "barrel").length > before) {
      if (first < 0) first = i;
      last = i;
    }
  }
  assert.equal(ev.filter((e) => e.type === "barrel").length, 3, "三桶都爆了");
  assert.ok(last - first >= BLAST_CHAIN_TICKS * 2 - 1, `連鎖應該一桶接一桶（${first}→${last}）`);
  assert.ok([2, 3, 4].every((col) => tileIs(s.grid, col, 2, T.EMPTY)));

  const hurt = (cfg: DifficultyConfig, shield: number) => {
    const t = setup(cfg);
    t.freeze = 1e6;
    setTile(t.grid, 4, 4, T.BARREL);
    const p = t.player!;
    p.y = 80; // 緊貼桶子下緣
    p.shield = shield;
    const lives = t.lives;
    run(t, 10, { dir: null, fire: true });
    assert.ok(tileIs(t.grid, 4, 4, T.EMPTY));
    return { died: t.lives < lives, deaths: t.deaths };
  };
  assert.deepEqual(hurt(DIFFICULTIES.classic, 0), { died: true, deaths: 1 });
  assert.deepEqual(hurt(DIFFICULTIES.classic, 100), { died: false, deaths: 0 });
  assert.deepEqual(hurt(DIFFICULTIES.easy, 0), { died: false, deaths: 0 });
});

test("blastTerrain／removeBarrel／crushBricks 的邊界", () => {
  const g = new Uint8Array(N * N);
  setTile(g, 0, 0, T.BARREL);
  setTile(g, 1, 1, T.BARREL);
  setTile(g, 1, 0, T.BRICK);
  assert.equal(removeBarrel(g, 5, 5), false);
  assert.equal(removeBarrel(g, 0, 0), true);
  assert.deepEqual(blastTerrain(g, 0, 0), [[1, 1]], "角落不會出界，回傳被波及的桶");
  assert.ok(tileIs(g, 1, 0, T.EMPTY));
  assert.ok(tileIs(g, 1, 1, T.EMPTY));

  const h = new Uint8Array(N * N);
  setTile(h, 2, 2, T.BRICK);
  setTile(h, 3, 2, T.STEEL);
  assert.equal(crushBricks(h, 30, 30, 32, 32), 4);
  assert.ok(tileIs(h, 2, 2, T.EMPTY));
  assert.ok(tileIs(h, 3, 2, T.STEEL), "鋼碾不動");
  assert.equal(crushBricks(h, -8, -8, 32, 32), 0);
});

// ───────── 大魔王 ─────────

test("大魔王：最後一台、從正中央出生、佔 2×2 格、出生時壓碎腳下的磚", () => {
  const cfg = DIFFICULTIES.classic;
  const s = createStage(cfg, 4, freshCarry(cfg), 3);
  assert.equal(s.hasBoss, true);
  assert.equal(s.queue.length, 20);
  assert.equal(s.queue[19].kind, "boss");
  assert.equal(s.queue[19].bonus, false);
  assert.equal(createStage(cfg, 0, freshCarry(cfg), 3).hasBoss, false);
  assert.ok(s.parTicks > createStage(cfg, 0, freshCarry(cfg), 3).parTicks, "大魔王關的標準時間比較長");

  s.queue = s.queue.slice(19);
  s.player = null;
  s.respawnTimer = 1e9;
  const ev: GameEvent[] = [];
  step(s, IDLE, ev);
  assert.ok(has(ev, "bossAppear"));
  assert.equal(s.sparkles.length, 1);
  assert.deepEqual([s.sparkles[0].x, s.sparkles[0].y], [BOSS_SPAWN.x, BOSS_SPAWN.y]);
  run(s, 121);
  assert.equal(s.enemies.length, 1);
  const boss = s.enemies[0];
  assert.equal(boss.kind, "boss");
  assert.equal(boss.size, BOSS_SIZE);
  assert.equal(boss.hp, STAGES[4].boss!.classic);
  assert.equal(boss.maxHp, boss.hp);
  assert.equal(bossHpFor(DIFFICULTIES.easy, 5), STAGES[4].boss!.easy);
  // 出現的那一刻基地外圈自動變鋼牆，時間到會變回磚
  assert.equal(s.shovel > 0 && s.shovel <= cfg.bossShieldTicks, true);
  for (const [c, r] of RING) assert.equal(s.grid[r * N + c], T.STEEL);
  // 第 5 關第 1 列中間本來是磚：出生的範圍內已經被壓碎
  for (let r = 0; r < 4; r++) for (let c = 11; c < 15; c++) assert.notEqual(s.grid[r * N + c], T.BRICK);
});

test("大魔王：出生位置被佔住就等，不會改去別的出生點", () => {
  const s = setup();
  s.spawnCooldown = 0;
  s.queue = [{ kind: "boss", bonus: false }];
  s.player!.x = 96;
  s.player!.y = 8;
  run(s, 30);
  assert.equal(s.sparkles.length, 0);
  assert.equal(s.queue.length, 1);
  s.player!.y = 96;
  run(s, 1);
  assert.equal(s.sparkles.length, 1);
});

test("大魔王：會碾碎磚牆前進、被鋼擋住；一次發射兩顆並排的砲彈", () => {
  const s = setup();
  s.player = null;
  s.respawnTimer = 1e9;
  // 兩側鋼牆夾出一條剛好 2 格寬的走道（第 6、7 欄），中間橫一排磚、底下一排鋼
  for (let row = 0; row < 7; row++) {
    setTile(s.grid, 5, row, T.STEEL);
    setTile(s.grid, 8, row, T.STEEL);
  }
  for (let col = 0; col < 13; col++) if (col < 5 || col > 8 || col === 6 || col === 7) setTile(s.grid, col, 3, T.BRICK);
  for (let col = 5; col <= 8; col++) setTile(s.grid, col, 7, T.STEEL);
  const boss = makeTank({ kind: "boss", size: BOSS_SIZE, hp: 10, maxHp: 10, x: 96, y: 0, dir: 2, aiTimer: 0 });
  s.enemies = [boss];
  const ev: GameEvent[] = [];
  let maxY = 0;
  for (let i = 0; i < 4000; i++) {
    step(s, IDLE, ev);
    maxY = Math.max(maxY, boss.y);
    assert.equal(boss.x, 96, "鋼牆碾不過去");
  }
  assert.equal(maxY, 112 - BOSS_SIZE, "碾過磚牆，停在鋼牆前");
  assert.ok(has(ev, "brick"));
  for (let c = 12; c < 16; c++) for (let r = 6; r < 8; r++) assert.equal(s.grid[r * N + c], T.EMPTY, "路上的磚被碾掉");
  assert.equal(s.grid[6 * N + 2], T.BRICK, "沒經過的磚還在");

  s.bullets = [];
  boss.dir = 2;
  boss.fireTimer = 0;
  s.freeze = 0;
  boss.aiTimer = 1e9;
  boss.x = 96;
  boss.y = 17;
  run(s, 1);
  const mine = s.bullets.filter((b) => b.ownerId === boss.id);
  assert.equal(mine.length, 2);
  assert.equal(mine[0].y, mine[1].y);
  assert.equal(Math.abs(mine[0].x - mine[1].x), 16);
  assert.equal((mine[0].x + mine[1].x) / 2 + 2, boss.x + BOSS_SIZE / 2, "兩顆對稱在車身中線兩側");
  assert.ok(mine.every((b) => b.breaksSteel === false && b.dir === 2));
});

test("大魔王：要打很多下，打倒 2000 分＋bossDown；手榴彈只扣血、炸不死", () => {
  const s = setup();
  s.freeze = 1e6;
  const boss = makeTank({ kind: "boss", size: BOSS_SIZE, hp: 5, maxHp: 5, x: 56, y: 16 });
  s.enemies = [boss];
  const ev: GameEvent[] = [];
  let shots = 0;
  for (let i = 0; i < 2000 && s.enemies.length > 0; i++) {
    const before = boss.hp;
    step(s, { dir: null, fire: true }, ev);
    if (boss.hp < before) shots++;
  }
  assert.equal(shots, 5);
  assert.equal(s.enemies.length, 0);
  assert.ok(has(ev, "bossDown"));
  assert.equal(ev.filter((e) => e.type === "armorHit").length, 4);
  assert.equal(s.score, 2000);
  assert.equal(s.kills.boss, 1);
  assert.deepEqual(
    tally(s).rows.map((r) => r.kind),
    ["basic", "fast", "power", "armor", "boss"]
  );

  const t = setup();
  t.freeze = 1e6;
  const big = makeTank({ kind: "boss", size: BOSS_SIZE, hp: 10, maxHp: 10, x: 150, y: 16 });
  const small = makeTank({ kind: "basic", x: 16, y: 16 });
  t.enemies = [big, small];
  t.powerUp = { kind: "grenade", x: t.player!.x, y: t.player!.y, ticks: 300 };
  run(t, 1);
  assert.deepEqual(t.enemies, [big]);
  assert.equal(big.hp, 10 - GRENADE_BOSS_DAMAGE);
  assert.equal(t.score, 500);
  assert.equal(t.phase, "playing", "大魔王還在就不會過關");
});

test("大魔王擋得住別的坦克，別的坦克也擋得住它（碰撞用各自的大小）", () => {
  const g = safeGrid();
  const boss = makeTank({ kind: "boss", size: BOSS_SIZE, x: 64, y: 64 });
  assert.equal(canOccupy(g, 40, 80, 39, 80, [boss]), true, "相接不算");
  assert.equal(canOccupy(g, 49, 80, 48, 80, [boss]), false);
  assert.equal(canOccupy(g, 96, 80, 97, 80, [boss]), true);
  assert.equal(canOccupy(g, 95, 80, 96, 80, [boss]), false);
  const small = makeTank({ x: 100, y: 64 });
  assert.equal(canOccupy(g, 69, 40, 68, 40, [small], BOSS_SIZE), false);
  assert.equal(canOccupy(g, 68, 40, 67, 40, [small], BOSS_SIZE), true);
});

// ───────── 過關獎勵 ─────────

test("標準時間：每台 4.5 秒＋45 秒，大魔王關多 30 秒", () => {
  assert.equal(parTicksFor(20, false), 20 * 270 + 2700);
  assert.equal(parTicksFor(10, true) - parTicksFor(10, false), 1800);
});

test("過關結算：無傷、基地完好、時間、連續無傷各自加分；星等 1～3", () => {
  const grid = safeGrid();
  const par = parTicksFor(10, false); // 90 秒
  const perfect = computeResult({ tick: 60 * 60, parTicks: par, deaths: 0, streak: 0, grid });
  assert.equal(perfect.seconds, 60);
  assert.equal(perfect.parSeconds, 90);
  assert.deepEqual(perfect.bonuses, [
    { id: "noDeath", points: BONUS_NO_DEATH },
    { id: "base", points: BONUS_BASE },
    { id: "time", points: 300 },
  ]);
  assert.equal(perfect.bonusTotal, BONUS_NO_DEATH + BONUS_BASE + 300);
  assert.equal(perfect.stars, 3);
  assert.equal(perfect.streak, 1);

  // 死過一次、超時、外圈缺一塊：只有 1 顆星、沒有獎勵、連續歸零
  const broken = safeGrid();
  broken[23 * N + 11] = T.EMPTY;
  assert.equal(baseRingIntact(grid), true);
  assert.equal(baseRingIntact(broken), false);
  const poor = computeResult({ tick: par + 1, parTicks: par, deaths: 1, streak: 4, grid: broken });
  assert.deepEqual(poor.bonuses, []);
  assert.equal(poor.bonusTotal, 0);
  assert.equal(poor.stars, 1);
  assert.equal(poor.streak, 0);

  // 無傷但超時 → 2 星；有死但很快 → 2 星
  assert.equal(computeResult({ tick: par + 1, parTicks: par, deaths: 0, streak: 0, grid }).stars, 2);
  assert.equal(computeResult({ tick: 10, parTicks: par, deaths: 2, streak: 0, grid }).stars, 2);
  // 時間獎勵有上限；剛好踩線沒有時間分但算達標
  assert.equal(computeResult({ tick: 0, parTicks: 1e6, deaths: 1, streak: 0, grid: broken }).bonusTotal, BONUS_TIME_MAX);
  const onLine = computeResult({ tick: par, parTicks: par, deaths: 1, streak: 0, grid: broken });
  assert.equal(onLine.fast, true);
  assert.equal(onLine.bonusTotal, 0);
  // 連續無傷：第 2 關起加分，最多算 5 關
  const streakPts = (streak: number) =>
    computeResult({ tick: par + 1, parTicks: par, deaths: 0, streak, grid: broken }).bonuses.find((b) => b.id === "streak")?.points ?? 0;
  assert.equal(streakPts(0), 0);
  assert.equal(streakPts(1), 2 * BONUS_STREAK_STEP);
  assert.equal(streakPts(3), 4 * BONUS_STREAK_STEP);
  assert.equal(streakPts(9), 5 * BONUS_STREAK_STEP);
  // 可以直接指定結算用的時間
  assert.equal(computeResult({ tick: par + 500, parTicks: par, deaths: 0, streak: 0, grid }, par - 600).fast, true);
});

test("sim 過關：時間不含過關後的 3 秒；死過就沒有無傷獎勵、連續歸零；獎勵分會觸發加命", () => {
  const clear = (prepare: (s: GameState) => void) => {
    const s = setup(DIFFICULTIES.classic);
    s.freeze = 1e6;
    s.queue = [];
    s.enemies = [makeTank({ x: 64, y: 32 })];
    prepare(s);
    const ev = run(s, 400, { dir: null, fire: true });
    assert.equal(s.phase, "cleared");
    return { s, ev };
  };
  const a = clear((s) => {
    s.streak = 2;
  });
  assert.ok(a.s.result);
  assert.equal(a.s.result.noDeath, true);
  assert.equal(a.s.result.streak, 3);
  assert.ok(a.s.result.seconds <= 1, "只算到最後一台被打倒");
  assert.equal(a.s.score, 100 + a.s.result.bonusTotal);
  assert.equal(carryOver(a.s).streak, 3);
  assert.equal(createStage(DIFFICULTIES.classic, 1, carryOver(a.s), 1).streak, 3);

  const b = clear((s) => {
    s.streak = 2;
    s.deaths = 1;
  });
  assert.equal(b.s.result!.noDeath, false);
  assert.equal(b.s.result!.stars, 2);
  assert.equal(carryOver(b.s).streak, 0);

  const c = clear((s) => {
    s.score = 19500;
  });
  assert.ok(c.s.score >= 20000);
  assert.equal(c.s.lives, DIFFICULTIES.classic.lives + 1);
  assert.ok(has(c.ev, "extraLife"));

  // 沒過關時 carryOver 沿用帶進來的連續數
  const d = setup();
  d.streak = 4;
  assert.equal(carryOver(d).streak, 4);
  assert.equal(createStage(DIFFICULTIES.classic, 0, freshCarry(DIFFICULTIES.classic), 1).streak, 0);
});

test("被打爆會記在 deaths", () => {
  const s = setup();
  s.freeze = 1e6;
  const p = s.player!;
  s.bullets.push(makeBullet({ side: "enemy", x: p.x + 6, y: p.y - 12, dir: 2 }));
  run(s, 20);
  assert.equal(s.deaths, 1);
});

// ───────── 二十關都跑得動 ─────────

test("二十關兩種難度各跑 4000 tick 不出錯，同種子結果相同", () => {
  const DIRS = [0, 1, 2, 3, null] as const;
  for (const cfg of [DIFFICULTIES.classic, DIFFICULTIES.easy]) {
    for (let i = 0; i < STAGES.length; i++) {
      const sim = () => {
        const s = createStage(cfg, i, freshCarry(cfg), 100 + i);
        const ev: GameEvent[] = [];
        for (let t = 0; t < 4000; t++) step(s, { dir: DIRS[Math.floor(t / 37) % 5], fire: t % 7 < 3 }, ev);
        return s;
      };
      const a = sim();
      assert.equal(JSON.stringify(a), JSON.stringify(sim()), `第 ${i + 1} 關`);
      for (const t of [...a.enemies, ...(a.player ? [a.player] : [])]) {
        const size = t.size ?? 16;
        assert.ok(t.x >= 0 && t.y >= 0 && t.x + size <= 208 && t.y + size <= 208, `第 ${i + 1} 關有坦克出界`);
      }
    }
  }
});

// ───────── 黏性十字鍵 ─────────

test("黏性十字鍵：斜角附近不會抖動，明顯換方向才換軸，同軸反向立刻換", () => {
  const R = 75;
  assert.equal(dirFromPadSticky(5, 5, R, 1), null, "死區");
  // 沒有前一個方向時跟原本的判斷一樣
  for (const [dx, dy] of [[40, 10], [-40, 10], [10, 40], [10, -40], [30, 31]]) {
    assert.equal(dirFromPadSticky(dx, dy, R, null), dirFromPad(dx, dy, R));
  }
  // 往右走時手指稍微偏上超過 45 度：維持往右
  assert.equal(dirFromPad(30, -33, R), 0);
  assert.equal(dirFromPadSticky(30, -33, R, 1), 1);
  // 偏很多才換成往上，換了之後往回一點也不會馬上換回來
  assert.equal(dirFromPadSticky(30, -45, R, 1), 0);
  assert.equal(dirFromPadSticky(33, -30, R, 0), 0);
  assert.equal(dirFromPadSticky(45, -30, R, 0), 1);
  // 同一軸上的反方向立刻換
  assert.equal(dirFromPadSticky(-30, -33, R, 1), 3);
  assert.equal(dirFromPadSticky(10, 40, R, 0), 2);
});

test("接關：分數歸零、命補滿，子彈等級是進關時的樣子", () => {
  const entry = { score: 9900, lives: 1, stars: 2 as const, nextLifeIdx: 1, streak: 3 };
  for (const cfg of Object.values(DIFFICULTIES)) {
    assert.deepEqual(continueCarry(cfg, entry), { score: 0, lives: cfg.lives, stars: 2, nextLifeIdx: 0, streak: 0 });
  }
});
