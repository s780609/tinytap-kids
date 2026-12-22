import { test } from "node:test";
import assert from "node:assert/strict";
import { H, W, WEAPON_MAX } from "./constants.ts";
import { DIFFICULTIES } from "./difficulty.ts";
import { ENEMIES, BOSS_PHASES, bossPhaseIndex, isMid } from "./enemies.ts";
import { BOSS_ENTER, DIVE_ENTER, pathPos } from "./paths.ts";
import { recolor } from "./looks.ts";
import { STAGES } from "./stages.ts";
import { missileShots, pickUp, weaponItemKind, weaponShots } from "./weapons.ts";
import type { Loadout } from "./weapons.ts";
import {
  BOMB_TICKS,
  BOSS_DOWN_TICKS,
  INVULN_TICKS,
  MEDAL_VALUES,
  RESPAWN_TICKS,
  carryOver,
  continueCarry,
  createStage,
  damage,
  nextLoopCarry,
  stageBonus,
  startCarry,
  step,
} from "./sim.ts";
import type { Carry, GameEvent, GameState, Input } from "./sim.ts";

const classic = DIFFICULTIES.classic;
const IDLE: Input = { tx: null, ty: null, dx: 0, dy: 0, bomb: false };

/** 空場地：不出敵人、不出大魔王 */
function blank(seed = 1, cfg = classic, carry: Carry = startCarry(cfg)): GameState {
  const s = createStage(cfg, 0, carry, seed);
  s.spawnIdx = s.def.spawns.length;
  s.bossSpawned = true;
  s.player.invuln = 0;
  return s;
}

function run(s: GameState, ticks: number, input: Input = IDLE): GameEvent[] {
  const events: GameEvent[] = [];
  for (let i = 0; i < ticks; i++) step(s, input, events);
  return events;
}

function addEnemy(s: GameState, kind: keyof typeof ENEMIES, x: number, y: number) {
  s.enemies.push({
    id: s.nextId++, kind, path: { type: "line", x, y, vx: 0, vy: 0 }, age: 0, x, y,
    hp: ENEMIES[kind].hp, maxHp: ENEMIES[kind].hp, flash: 0, drop: ENEMIES[kind].drop,
    spin: 0, aim: 0, phase: 0, phaseAge: 0,
  });
  return s.enemies[s.enemies.length - 1];
}

// ---------- 武器與道具 ----------

test("紅色散彈：等級越高子彈越多，全部往上飛", () => {
  let last = 0;
  for (let lv = 1; lv <= WEAPON_MAX; lv++) {
    const shots = weaponShots("vulcan", lv, 120, 300);
    assert.ok(shots.length >= last);
    assert.ok(shots.every((b) => b.vy < 0));
    last = shots.length;
  }
  assert.equal(weaponShots("vulcan", 1, 120, 300).length, 2);
  assert.equal(last, 9);
});

test("藍色雷射：等級越高越粗、越痛", () => {
  const a = weaponShots("laser", 1, 0, 0)[0];
  const b = weaponShots("laser", 8, 0, 0)[0];
  assert.ok(b.w > a.w && b.dmg > a.dmg);
});

test("飛彈：等級越高發數越多", () => {
  assert.equal(missileShots("homing", 1, 0, 0).length, 2);
  assert.equal(missileShots("nuclear", 4, 0, 0).length, 5);
});

test("撿武器：同色升級、換色保留等級；滿級再撿加分", () => {
  const l: Loadout = { weapon: { kind: "vulcan", level: 1 }, missile: null, bombs: 3 };
  pickUp(l, "weapon", 0); // 紅
  assert.deepEqual(l.weapon, { kind: "vulcan", level: 2 });
  pickUp(l, "weapon", 130); // 藍
  assert.deepEqual(l.weapon, { kind: "laser", level: 3 });
  l.weapon = { kind: "plasma", level: WEAPON_MAX };
  assert.equal(weaponItemKind(250), "plasma");
  assert.ok(pickUp(l, "weapon", 250) > 0);
  assert.equal(l.weapon.level, WEAPON_MAX);
  pickUp(l, "missile", 0);
  assert.deepEqual(l.missile, { kind: "homing", level: 1 });
  pickUp(l, "bomb", 0);
  assert.equal(l.bombs, 4);
});

// ---------- 路線 ----------

test("路線：直線、繞圈後往上飛走、停住再離開、地面跟著捲動", () => {
  assert.deepEqual(pathPos({ type: "line", x: 10, y: 0, vx: 1, vy: 2 }, 5, 0), { x: 15, y: 10 });
  const sw = { type: "swoop", x: 40, side: 1 } as const;
  const a = pathPos(sw, 200, 0);
  const b = pathPos(sw, 260, 0);
  assert.ok(b.y < a.y, "繞完圈後往上");
  assert.ok(Math.abs(b.x - 120) < 1e-6);
  const hv = { type: "hover", x: 100, y: 80, stay: 100, leave: -1 } as const;
  assert.equal(pathPos(hv, 70, 0).y, 80);
  assert.equal(pathPos(hv, 170, 0).y, 80);
  assert.ok(pathPos(hv, 250, 0).y < 0);
  assert.deepEqual(pathPos({ type: "ground", x: 50, y: -14, vx: 0, vy: 0 }, 100, 0.6), { x: 50, y: 46 });
  assert.ok(pathPos({ type: "boss" }, BOSS_ENTER, 0).y > 40);
});

// ---------- 關卡資料 ----------

test("五關：出場表依時間排序、都在大魔王之前、x 在畫面內、每關都有小魔王、大魔王都不一樣", () => {
  assert.equal(STAGES.length, 5);
  for (const st of STAGES) {
    for (let i = 1; i < st.spawns.length; i++) assert.ok(st.spawns[i].t >= st.spawns[i - 1].t);
    assert.ok(st.spawns.every((sp) => sp.t < st.bossAt));
    assert.ok(st.spawns.every((sp) => !("x" in sp.path) || (sp.path.x >= 0 && sp.path.x <= W)));
    assert.ok(BOSS_PHASES[st.boss]);
    const mids = st.spawns.filter((sp) => isMid(sp.kind));
    assert.ok(mids.length >= 1, `${st.name} 要有小魔王`);
    assert.ok(mids.every((sp) => BOSS_PHASES[sp.kind]));
  }
  assert.equal(new Set(STAGES.map((st) => st.boss)).size, 5);
  // 新敵人有出場
  const kinds = new Set(STAGES.flatMap((st) => st.spawns.map((sp) => sp.kind)));
  for (const k of ["diver", "bomber", "mine"] as const) assert.ok(kinds.has(k));
});

test("大魔王依血量換階段", () => {
  assert.equal(bossPhaseIndex("boss3", 1), 0);
  assert.equal(bossPhaseIndex("boss3", 0.5), 1);
  assert.equal(bossPhaseIndex("boss3", 0.2), 2);
});

// ---------- 模擬 ----------

test("拖曳：飛機往手指位置移動，不會超出畫面", () => {
  const s = blank();
  run(s, 120, { ...IDLE, tx: 400, ty: -100 });
  assert.equal(s.player.x, W - 8);
  assert.equal(s.player.y, 16);
});

test("自動連射，打倒敵人加分並掉道具", () => {
  const s = blank();
  const e = addEnemy(s, "carrier", s.player.x, 200);
  const events = run(s, 120);
  assert.ok(e.hp <= 0);
  assert.equal(s.score, ENEMIES.carrier.points);
  assert.ok(events.some((ev) => ev.type === "boom"));
  assert.equal(s.items.length, 1);
  assert.equal(s.items[0].kind, "weapon");
});

test("撿到道具", () => {
  const s = blank();
  s.items.push({ id: 999, kind: "medal", x: s.player.x, y: s.player.y, vx: 0, vy: 0, age: 0 });
  const events = run(s, 1);
  assert.ok(events.some((ev) => ev.type === "item"));
  assert.equal(s.medals, 1);
  assert.equal(s.items.length, 0);
});

test("中彈：少一條命、武器退回 1 級、重生後有無敵時間；命用完就結束", () => {
  const s = blank();
  s.weapon = { kind: "laser", level: 5 };
  s.missile = { kind: "homing", level: 2 };
  s.ebullets.push({ x: s.player.x, y: s.player.y, vx: 0, vy: 0, r: 2.5 });
  assert.ok(run(s, 1).some((ev) => ev.type === "playerDie"));
  assert.equal(s.lives, 2);
  assert.equal(s.weapon.level, 1);
  assert.equal(s.missile, null);
  run(s, RESPAWN_TICKS);
  assert.equal(s.player.alive, true);
  assert.ok(s.player.invuln > INVULN_TICKS - 5);

  s.lives = 1;
  s.player.invuln = 0;
  s.ebullets.push({ x: s.player.x, y: s.player.y, vx: 0, vy: 0, r: 2.5 });
  run(s, 1);
  const events = run(s, RESPAWN_TICKS);
  assert.equal(s.phase, "lost");
  assert.ok(events.some((ev) => ev.type === "gameOver"));
});

test("輕鬆模式死掉只掉 2 級、保留飛彈", () => {
  const s = createStage(DIFFICULTIES.easy, 0, startCarry(DIFFICULTIES.easy), 1);
  s.player.invuln = 0;
  s.weapon = { kind: "laser", level: 5 };
  s.missile = { kind: "homing", level: 2 };
  s.ebullets.push({ x: s.player.x, y: s.player.y, vx: 0, vy: 0, r: 2.5 });
  run(s, 1);
  assert.equal(s.weapon.level, 3);
  assert.deepEqual(s.missile, { kind: "homing", level: 2 });
});

test("炸彈：消掉敵彈、炸傷全場、扣一顆、期間無敵", () => {
  const s = blank();
  const e = addEnemy(s, "gunship", 60, 60);
  for (let i = 0; i < 20; i++) s.ebullets.push({ x: 10 + i * 10, y: 100, vx: 0, vy: 1, r: 2.5 });
  const events = run(s, 1, { ...IDLE, bomb: true });
  assert.ok(events.some((ev) => ev.type === "bomb"));
  assert.equal(s.bombs, 2);
  assert.equal(s.ebullets.length, 0);
  run(s, 40);
  assert.ok(e.hp < ENEMIES.gunship.hp - 40);
  assert.ok(s.player.invuln > 0);
  run(s, BOMB_TICKS);
  assert.equal(s.bomb, null);
});

test("電漿光束自動鎖定前方敵人", () => {
  const s = blank();
  s.weapon = { kind: "plasma", level: 8 };
  const e = addEnemy(s, "tank", 30, 100);
  run(s, 1);
  assert.equal(s.plasmaTarget, e.id);
  run(s, 10);
  assert.ok(e.hp <= 0);
});

test("敵人會朝玩家開火；輕鬆模式子彈比較慢", () => {
  const fire = (cfg: typeof classic) => {
    const s = createStage(cfg, 0, startCarry(cfg), 1);
    s.spawnIdx = s.def.spawns.length;
    s.bossSpawned = true;
    s.player.invuln = 9999;
    addEnemy(s, "turret", 30, 100); // 避開自己的自動連射
    let shots: GameState["ebullets"] = [];
    for (let i = 0; i < 400 && shots.length === 0; i++) {
      step(s, IDLE, []);
      shots = s.ebullets;
    }
    return shots;
  };
  const c = fire(classic);
  const e = fire(DIFFICULTIES.easy);
  assert.equal(c.length, 3);
  assert.ok(c[1].vy > 0, "往下朝玩家");
  assert.ok(Math.hypot(e[0].vx, e[0].vy) < Math.hypot(c[0].vx, c[0].vy));
});

test("時間到出警告與大魔王，打倒後全場爆炸、過關", () => {
  const s = createStage(classic, 0, startCarry(classic), 1);
  s.spawnIdx = s.def.spawns.length;
  s.player.invuln = 1e9;
  s.tick = s.def.bossAt - 200;
  const events = run(s, 200);
  assert.ok(events.some((ev) => ev.type === "warning"));
  const boss = s.enemies.find((e) => e.kind === "boss1");
  assert.ok(boss);
  damage(s, boss, 9999, []);
  assert.ok(boss.hp > 0, "還沒降落完不會受傷");
  run(s, BOSS_ENTER);
  const ev2: GameEvent[] = [];
  damage(s, boss, 9999, ev2);
  assert.ok(ev2.some((ev) => ev.type === "bossDown"));
  assert.equal(s.phase, "bossDown");
  assert.equal(s.score, ENEMIES.boss1.points);
  const ev3 = run(s, BOSS_DOWN_TICKS);
  assert.equal(s.phase, "cleared");
  assert.ok(ev3.some((ev) => ev.type === "stageClear"));
  const carry = carryOver(s);
  assert.equal(carry.score, s.score);
  assert.equal(createStage(classic, 1, carry, 2).stage, 2);
});

test("分數到門檻加一條命", () => {
  const s = blank();
  s.score = 49900;
  addEnemy(s, "carrier", s.player.x, 200);
  const events = run(s, 120);
  assert.ok(events.some((ev) => ev.type === "extraLife"));
  assert.equal(s.lives, 4);
});

test("同樣的種子與輸入，整關結果完全相同；不碰的話整關會正常跑完", () => {
  const play = () => {
    const s = createStage(classic, 0, startCarry(classic), 7);
    for (let i = 0; i < 6000 && s.phase === "playing"; i++) {
      step(s, { tx: 120 + Math.sin(i / 50) * 80, ty: H - 40, dx: 0, dy: 0, bomb: i % 900 === 0 }, []);
    }
    return JSON.stringify(s);
  };
  assert.equal(play(), play());
});

// ---------- 新敵人與彈幕 ----------

function addPath(s: GameState, kind: keyof typeof ENEMIES, path: GameState["enemies"][number]["path"]) {
  const e = addEnemy(s, kind, 0, 0);
  e.path = path;
  return e;
}

test("俯衝機：降下來瞄準一會兒，再朝玩家當時的位置直衝", () => {
  const s = blank();
  s.player.invuln = 1e9;
  s.player.x = 60;
  const e = addPath(s, "diver", { type: "dive", x: 180, y: 60, wait: 30 });
  e.hp = 999; // 不要被自動連射打掉
  run(s, DIVE_ENTER + 29);
  assert.equal(e.dash ?? null, null);
  assert.deepEqual([e.x, e.y], [180, 60]);
  run(s, 1);
  assert.ok(e.dash);
  assert.ok(e.dash.vx < 0 && e.dash.vy > 0, "往左下（玩家方向）衝");
  const y0 = e.y;
  run(s, 10);
  assert.ok(e.y > y0 + 20);
});

test("種子彈：先減速，時間到重新瞄準玩家射出", () => {
  const s = blank();
  s.player.invuln = 1e9;
  s.ebullets.push({ x: 40, y: 40, vx: 1.5, vy: 0, r: 2.5, wait: 20, launch: 3 });
  run(s, 10);
  const b = s.ebullets[0];
  assert.ok(Math.hypot(b.vx, b.vy) < 1);
  run(s, 10);
  assert.ok(Math.abs(Math.hypot(b.vx, b.vy) - 3) < 1e-9);
  const want = Math.atan2(s.player.y - b.y, s.player.x - b.x);
  assert.ok(Math.abs(Math.atan2(b.vy, b.vx) - want) < 0.05, "朝向玩家");
});

test("彈幕牆：一整排直直往下，每次左右錯開", () => {
  const s = blank();
  s.player.invuln = 1e9;
  s.player.x = 10; // 避開自己的子彈
  const e = addEnemy(s, "mid2", 120, 60);
  e.maxHp = 1e6;
  e.hp = 4e5; // 半血以下：第二階段有彈幕牆
  const xsAt = () => s.ebullets.filter((b) => b.vx === 0 && !b.wait).map((b) => Math.round(b.x)).sort((a, b) => a - b);
  for (let i = 0; i < 400 && xsAt().length === 0; i++) run(s, 1);
  const first = xsAt();
  assert.ok(first.length >= 8);
  assert.ok(s.ebullets.filter((b) => b.vx === 0).every((b) => b.vy > 0));
  s.ebullets.length = 0;
  for (let i = 0; i < 400 && xsAt().length === 0; i++) run(s, 1);
  assert.notDeepEqual(xsAt(), first);
});

test("水雷：經典模式打爆會炸出一圈子彈，輕鬆模式不會", () => {
  for (const cfg of [classic, DIFFICULTIES.easy]) {
    const s = blank(1, cfg);
    const m = addEnemy(s, "mine", 120, 60);
    damage(s, m, 99, []);
    assert.equal(s.ebullets.length, cfg.revenge ? ENEMIES.mine.burst : 0);
  }
});

// ---------- 小魔王 ----------

test("小魔王：分階段換彈幕，打倒後子彈全消、灑出勳章與道具", () => {
  const s = blank();
  const e = addEnemy(s, "mid1", 120, 60);
  s.ebullets.push({ x: 50, y: 50, vx: 0, vy: 0, r: 2.5 });
  e.hp = e.maxHp * 0.4;
  run(s, 1);
  assert.equal(e.phase, 1);
  const events: GameEvent[] = [];
  damage(s, e, 9999, events);
  assert.ok(events.some((ev) => ev.type === "midDown"));
  assert.equal(s.ebullets.length, 0);
  assert.equal(s.items.filter((it) => it.kind === "medal").length, 5);
  assert.ok(s.items.some((it) => it.kind === "weapon"));
  assert.equal(s.score, ENEMIES.mid1.points);
  assert.equal(s.phase, "playing", "小魔王不會結束關卡");
});

test("小魔王待太久會飛走（不給分）", () => {
  const s = blank();
  s.player.x = 10;
  s.player.invuln = 1e9;
  const e = addPath(s, "mid1", { type: "hover", x: 120, y: 72, stay: 100, leave: -1 });
  e.hp = e.maxHp = 1e6;
  run(s, 400);
  assert.ok(!s.enemies.includes(e));
  assert.equal(s.kills, 0);
});

// ---------- 計分 ----------

test("勳章連鎖：連續撿越來越值錢，漏掉一個就歸零", () => {
  const s = blank();
  s.player.invuln = 1e9;
  const medalAt = (x: number, y: number, vy = 0) => s.items.push({ id: s.nextId++, kind: "medal", x, y, vx: 0, vy, age: 0 });
  let total = 0;
  for (let i = 0; i < 4; i++) {
    medalAt(s.player.x, s.player.y);
    const ev = run(s, 1);
    assert.ok(ev.some((e) => e.type === "item" && e.chain === i));
    total += MEDAL_VALUES[i];
  }
  assert.equal(s.score, total);
  assert.equal(s.medalChain, 4);
  assert.ok(s.pops.length > 0, "有飄起來的分數");
  medalAt(20, H - 2, 3);
  const ev = run(s, 10);
  assert.ok(ev.some((e) => e.type === "medalLost"));
  assert.equal(s.medalChain, 0);
});

test("勳章連鎖會帶到下一關；經典模式死掉歸零，輕鬆模式保留", () => {
  const s = blank();
  s.medalChain = 3;
  assert.equal(createStage(classic, 1, carryOver(s), 1).medalChain, 3);
  for (const cfg of [classic, DIFFICULTIES.easy]) {
    const g = blank(1, cfg);
    g.medalChain = 3;
    g.ebullets.push({ x: g.player.x, y: g.player.y, vx: 0, vy: 0, r: 2.5 });
    run(g, 1);
    assert.equal(g.medalChain, cfg.keepChain ? 3 : 0);
  }
});

test("過關獎勵：沒死過、剩下的炸彈、擊破率，過關時加進分數", () => {
  const s = blank();
  s.spawned = 10;
  s.kills = 8;
  s.bombs = 2;
  const b = stageBonus(s);
  assert.deepEqual(b, { noMiss: 5000, bombs: 2000, ratePct: 80, rate: 8000, total: 15000 });
  s.misses = 1;
  assert.equal(stageBonus(s).noMiss, 0);

  const g = createStage(classic, 0, startCarry(classic), 1);
  g.spawnIdx = g.def.spawns.length;
  g.player.invuln = 1e9;
  g.tick = g.def.bossAt - 1;
  run(g, BOSS_ENTER + 2);
  const boss = g.enemies.find((e) => e.kind === "boss1")!;
  damage(g, boss, 9999, []);
  const before = g.score;
  run(g, BOSS_DOWN_TICKS);
  assert.equal(g.phase, "cleared");
  assert.ok(g.bonus && g.bonus.total > 0);
  assert.equal(g.score, before + g.bonus.total);
});

test("第二輪：帶著裝備進下一輪，分數加倍、子彈更快、小飛機會回擊", () => {
  const s = blank();
  s.score = 1234;
  s.weapon = { kind: "laser", level: 6 };
  const carry = nextLoopCarry(s);
  assert.equal(carry.loop, 2);
  const g = blank(1, classic, carry);
  assert.equal(g.loop, 2);
  assert.deepEqual(g.weapon, { kind: "laser", level: 6 });
  const e = addEnemy(g, "fighter", 120, 40);
  damage(g, e, 99, []);
  assert.equal(g.score, 1234 + ENEMIES.fighter.points * 2);
  assert.equal(g.ebullets.length, 1, "回擊一發");
  const b = g.ebullets[0];
  // 第一輪同樣的敵人不會回擊；第二輪砲台子彈比較快
  const one = blank();
  damage(one, addEnemy(one, "fighter", 120, 40), 99, []);
  assert.equal(one.ebullets.length, 0);
  assert.ok(Math.hypot(b.vx, b.vy) > 2);
});

test("舊的 Carry（沒有第幾輪、勳章連鎖）也能開新關", () => {
  const old = { score: 100, lives: 2, bombs: 1, weapon: { kind: "vulcan" as const, level: 3 }, missile: null, nextLifeIdx: 0 };
  const g = createStage(classic, 2, old, 1);
  assert.equal(g.loop, 1);
  assert.equal(g.medalChain, 0);
  assert.equal(g.stage, 3);
});

test("五關都能從頭跑到過關（不碰的話）", () => {
  for (let i = 0; i < STAGES.length; i++) {
    const s = createStage(classic, i, startCarry(classic), 3);
    s.weapon = { kind: "laser", level: 8 };
    for (let t = 0; t < 20000 && s.phase !== "cleared"; t++) {
      s.player.invuln = 999;
      const boss = s.enemies.find((e) => e.kind.startsWith("boss"));
      step(s, { tx: boss ? boss.x : 120, ty: 280, dx: 0, dy: 0, bomb: false }, []);
    }
    assert.equal(s.phase, "cleared", STAGES[i].name);
    assert.ok(s.ebullets.length <= 500);
  }
});

// ---------- 地圖配色 ----------

test("地圖配色：白天不變、雪地把草地換成雪、夜晚變暗", () => {
  assert.deepEqual(recolor("day", 182, 213, 60), [182, 213, 60]);
  const [r, g, b] = recolor("snow", 182, 213, 60);
  assert.ok(r > 220 && g > 220 && b > 220);
  const n = recolor("night", 182, 213, 60);
  assert.ok(n[0] + n[1] + n[2] < 182 + 213 + 60 - 200);
  const d = recolor("dusk", 223, 246, 245);
  assert.ok(d[0] > d[2], "黃昏偏暖");
});

test("接關：帶著進關時的武器、飛彈與輪數，命和炸彈補到開局數量，分數從 0 算", () => {
  const entry: Carry = {
    score: 123456, lives: 1, bombs: 0, weapon: { kind: "laser", level: 6 },
    missile: { kind: "homing", level: 3 }, nextLifeIdx: 2, loop: 2, medalChain: 4,
  };
  const c = continueCarry(classic, entry);
  assert.deepEqual(c, {
    score: 0, lives: classic.lives, bombs: classic.bombs, weapon: { kind: "laser", level: 6 },
    missile: { kind: "homing", level: 3 }, nextLifeIdx: 0, loop: 2, medalChain: 0,
  });
  c.weapon.level = 1;
  assert.equal(entry.weapon.level, 6, "不能改到原本那份");
  assert.equal(continueCarry(classic, { ...entry, bombs: 7 }).bombs, 7);
});
