/**
 * 坦克大戰模擬核心：固定步長 60 tick/秒、就地修改 state、不讀時間、不用 Math.random。
 * 每 tick 順序見計畫 2.4。
 */
import {
  T,
  GRID_N,
  SUB,
  TILE,
  TANK_SIZE,
  BULLET_SIZE,
  BASE_RECT,
  PLAYER_SPAWN,
  ENEMY_SPAWN_COLS,
  BOSS_SIZE,
  BOSS_SPAWN,
  DX,
  DY,
} from "./constants.ts";
import type {
  Bullet,
  Carry,
  DifficultyConfig,
  EnemyKind,
  GameEvent,
  GameState,
  Input,
  PowerKind,
  Rect,
  Side,
  Sparkle,
  Tank,
} from "./constants.ts";
import { STAGES, parseStageMap, parseEnemyQueue } from "./stages.ts";
import { applyBaseRing, blastTerrain, bulletBarrelTile, bulletTerrainHit, crushBricks, removeBarrel } from "./terrain.ts";
import { moveTank, rectsOverlap, snapForTurn, tankSize } from "./movement.ts";
import { computeResult, parTicksFor } from "./bonus.ts";
import { enemyThink } from "./ai.ts";
import { rand, randInt } from "./rng.ts";
import { POINTS } from "./score.ts";

export const TICK_SEC = 1 / 60;
export const PLAYER_SPEED = 0.75;
export const ENEMY_SPEED: Record<EnemyKind, number> = {
  basic: 0.5,
  fast: 1,
  power: 0.625,
  armor: 0.5,
  amphi: 0.625,
  boss: 0.3,
};
export const SPARKLE_TICKS = 60;
export const RESPAWN_DELAY = 60;
export const PHASE_TICKS = 180;
export const FIRE_INTERVAL = 10;
export const SLIDE_PX = 16;
export const POWER_POINTS = 500;
/** 結算表固定會列的四種；EXTRA_KINDS 有打倒才列 */
export const ENEMY_KINDS: readonly EnemyKind[] = ["basic", "fast", "power", "armor"];
export const EXTRA_KINDS: readonly EnemyKind[] = ["amphi", "boss"];
/** 泥地上的速度倍率（大魔王不受影響） */
export const MUD_SPEED_MUL = 0.6;
/** 炸藥桶：爆炸範圍是以桶為中心的 3×3 格，傷害 2，連鎖引爆間隔 8 tick */
export const BLAST_RADIUS = 24;
export const BLAST_DAMAGE = 2;
export const BLAST_CHAIN_TICKS = 8;
/** 手榴彈對大魔王只扣這麼多血 */
export const GRENADE_BOSS_DAMAGE = 3;
const POWER_KINDS: readonly PowerKind[] = ["star", "helmet", "clock", "shovel", "grenade", "tank"];

const S = TANK_SIZE;
const B = BULLET_SIZE;

function tankRect(t: Tank): Rect {
  const size = tankSize(t);
  return { x: t.x, y: t.y, w: size, h: size };
}

function sparkleSize(sp: Sparkle): number {
  return sp.enemy?.kind === "boss" ? BOSS_SIZE : S;
}

function allTanks(s: GameState): Tank[] {
  return s.player ? [...s.enemies, s.player] : s.enemies;
}

function newPlayer(s: GameState): Tank {
  return {
    id: s.nextId++,
    side: "player",
    kind: "player",
    x: PLAYER_SPAWN.x,
    y: PLAYER_SPAWN.y,
    dir: 0,
    acc: 0,
    hp: 1,
    bonus: false,
    shield: s.cfg.spawnShieldTicks,
    reload: 0,
    aiTimer: 0,
    fireTimer: 0,
    slide: 0,
    blocked: false,
    moving: false,
  };
}

export function spawnCooldownFor(cfg: DifficultyConfig, stage: number): number {
  return Math.max(cfg.spawnMin, cfg.spawnBase - (stage - 1) * cfg.spawnStep);
}

/** 建立一關；stageIndex 0 起算 */
export function createStage(cfg: DifficultyConfig, stageIndex: number, carry: Carry, seed: number): GameState {
  const def = STAGES[stageIndex];
  const grid = parseStageMap(def.map);
  const qstr = (cfg.id === "easy" ? def.enemies.easy : def.enemies.classic).slice(0, cfg.enemiesPerStage);
  const queue = parseEnemyQueue(qstr, cfg.bonusAt);
  const hasBoss = queue.some((q) => q.kind === "boss");
  const s: GameState = {
    cfg,
    stage: stageIndex + 1,
    grid,
    terrainVersion: 0,
    baseAlive: true,
    player: null,
    playerSparkle: null,
    respawnTimer: 0,
    lives: carry.lives,
    stars: carry.stars,
    enemies: [],
    sparkles: [],
    queue,
    spawnCooldown: 0,
    spawnCursor: 0,
    bullets: [],
    powerUp: null,
    freeze: 0,
    shovel: 0,
    kills: { basic: 0, fast: 0, power: 0, armor: 0, amphi: 0, boss: 0 },
    destroyed: 0,
    score: carry.score,
    nextLifeIdx: carry.nextLifeIdx,
    phase: "playing",
    phaseTimer: 0,
    deaths: 0,
    streak: carry.streak ?? 0,
    blasts: [],
    hasBoss,
    parTicks: parTicksFor(queue.length, hasBoss),
    result: null,
    tick: 0,
    seed: seed >>> 0,
    nextId: 1,
    fx: [],
  };
  s.player = newPlayer(s);
  if (cfg.startShovelTicks > 0) {
    applyBaseRing(s.grid, T.STEEL, []);
    s.shovel = cfg.startShovelTicks;
  }
  return s;
}

/** 固定步長：回傳這一幀要跑幾步與剩餘時間（秒） */
export function consumeTicks(acc: number, dt: number, maxSteps = 5): { steps: number; acc: number } {
  const total = acc + dt;
  const steps = Math.floor(total / TICK_SEC + 1e-9);
  if (steps > maxSteps) return { steps: maxSteps, acc: 0 };
  return { steps, acc: Math.max(0, total - steps * TICK_SEC) };
}

/** 結算表：四種基本敵車一定列，兩棲車與大魔王有打倒才列 */
export function tally(s: GameState): { rows: { kind: EnemyKind; count: number; points: number }[]; total: number } {
  const kinds = [...ENEMY_KINDS, ...EXTRA_KINDS.filter((k) => s.kills[k] > 0)];
  const rows = kinds.map((kind) => ({ kind, count: s.kills[kind], points: s.kills[kind] * POINTS[kind] }));
  return { rows, total: rows.reduce((sum, r) => sum + r.points, 0) };
}

/** 帶到下一關：過關後 streak 用結算出來的新值 */
export function carryOver(s: GameState): Carry {
  return {
    score: s.score,
    lives: s.lives,
    stars: s.stars,
    nextLifeIdx: s.nextLifeIdx,
    streak: s.result ? s.result.streak : s.streak,
  };
}

/**
 * 接關：從同一關開頭重來，分數從 0 算、命補滿，子彈等級是進這一關時的樣子，
 * 不用從一顆星都沒有重新打起。
 */
export function continueCarry(cfg: DifficultyConfig, entry: Carry): Carry {
  return { score: 0, lives: cfg.lives, stars: entry.stars, nextLifeIdx: 0, streak: 0 };
}

// ───────── 內部 ─────────

function addScore(s: GameState, points: number, x: number, y: number): void {
  s.score += points;
  s.fx.push({ kind: "score", x, y, ticks: 50, value: points });
}

function explode(s: GameState, events: GameEvent[], big: boolean, x: number, y: number): void {
  events.push({ type: "explode", big, x, y });
  s.fx.push({ kind: big ? "boomL" : "boomS", x, y, ticks: big ? 24 : 12, value: 0 });
}

function isFreeTile(s: GameState, x: number, y: number): boolean {
  for (let r = y / SUB; r < y / SUB + 2; r++) {
    for (let c = x / SUB; c < x / SUB + 2; c++) {
      const v = s.grid[r * GRID_N + c];
      if (v === T.BRICK || v === T.STEEL || v === T.WATER || v === T.BARREL) return false;
    }
  }
  return true;
}

function spawnPowerUp(s: GameState): void {
  const kind = POWER_KINDS[Math.floor(rand(s) * POWER_KINDS.length)];
  const good: [number, number][] = [];
  const any: [number, number][] = [];
  for (let row = 0; row < 13; row++) {
    for (let col = 0; col < 13; col++) {
      if (row >= 11 && col >= 5 && col <= 7) continue; // 基地區
      const x = col * TILE;
      const y = row * TILE;
      any.push([x, y]);
      if (isFreeTile(s, x, y)) good.push([x, y]);
    }
  }
  const list = good.length > 0 ? good : any;
  const [x, y] = list[Math.floor(rand(s) * list.length)];
  s.powerUp = { kind, x, y, ticks: s.cfg.powerUpTicks };
}

/** lateral：砲口往側邊偏幾 px（大魔王的雙管砲用） */
function fireBullet(s: GameState, t: Tank, speed: number, breaksSteel: boolean, lateral = 0): void {
  const size = tankSize(t);
  const vertical = t.dir === 0 || t.dir === 2;
  let x = t.x + size / 2 - B / 2 + (vertical ? lateral : 0);
  let y = t.y + size / 2 - B / 2 + (vertical ? 0 : lateral);
  if (t.dir === 0) y = t.y - B / 2;
  else if (t.dir === 2) y = t.y + size - B / 2;
  else if (t.dir === 1) x = t.x + size - B / 2;
  else x = t.x - B / 2;
  s.bullets.push({ id: s.nextId++, ownerId: t.id, side: t.side, x, y, dir: t.dir, speed, breaksSteel });
}

/** 敵人開火間隔：前面的關卡比較久，第 1 關是設定值的 1.6 倍，第 10 關回到設定值 */
function enemyFireDelay(s: GameState): number {
  const slow = 1.6 - 0.6 * Math.min(1, (s.stage - 1) / 9);
  return Math.round(randInt(s, s.cfg.enemyFireMin, s.cfg.enemyFireMax) * slow);
}

function ownBullets(s: GameState, id: number): number {
  let n = 0;
  for (const b of s.bullets) if (b.ownerId === id) n++;
  return n;
}

/** 坦克中心點踩著的地形 */
function terrainUnder(s: GameState, t: Tank): number {
  const half = tankSize(t) / 2;
  const c = Math.floor((t.x + half) / SUB);
  const r = Math.floor((t.y + half) / SUB);
  return s.grid[r * GRID_N + c];
}

function onIce(s: GameState, t: Tank): boolean {
  return terrainUnder(s, t) === T.ICE;
}

function mudMul(s: GameState, t: Tank): number {
  return t.kind !== "boss" && terrainUnder(s, t) === T.MUD ? MUD_SPEED_MUL : 1;
}

function killPlayer(s: GameState, events: GameEvent[]): void {
  const p = s.player;
  if (!p) return;
  s.player = null;
  s.deaths++;
  s.lives = Math.max(0, s.lives - 1);
  s.stars = s.cfg.starsOnDeath === "reset" ? 0 : (Math.max(0, s.stars - 1) as 0 | 1 | 2 | 3);
  explode(s, events, true, p.x + S / 2, p.y + S / 2);
  events.push({ type: "playerDown" });
  s.respawnTimer = RESPAWN_DELAY;
  if (s.lives <= 0 && s.phase === "playing") {
    s.phase = "losing";
    s.phaseTimer = PHASE_TICKS;
  }
}

/** 把一台敵車打爆；scored = 算分並記進結算表（手榴彈、敵方自己引爆的炸藥桶不算） */
function destroyEnemy(s: GameState, e: Tank, events: GameEvent[], scored: boolean): void {
  const kind = e.kind as EnemyKind;
  const half = tankSize(e) / 2;
  const cx = e.x + half;
  const cy = e.y + half;
  s.enemies = s.enemies.filter((x) => x !== e);
  explode(s, events, true, cx, cy);
  if (kind === "boss") {
    // 大魔王：四個角落再各炸一次
    for (const [ox, oy] of [[-9, -9], [9, -9], [-9, 9], [9, 9]]) {
      s.fx.push({ kind: "boomL", x: cx + ox, y: cy + oy, ticks: 24 + Math.abs(ox + oy), value: 0 });
    }
    events.push({ type: "bossDown" });
  }
  if (scored) {
    addScore(s, POINTS[kind], cx, cy);
    s.kills[kind]++;
  }
  s.destroyed++;
}

function hitEnemy(s: GameState, e: Tank, events: GameEvent[], damage = 1, scored = true): void {
  e.hp -= damage;
  if (e.bonus) {
    e.bonus = false;
    spawnPowerUp(s);
    events.push({ type: "powerAppear" });
  }
  if (e.hp <= 0) {
    destroyEnemy(s, e, events, scored);
  } else {
    e.flash = 6;
    events.push({ type: "armorHit" });
  }
}

/** 點燃 (col,row) 的炸藥桶：桶先從地形拿掉，delay tick 後爆開 */
function igniteBarrel(s: GameState, col: number, row: number, side: Side, delay: number): void {
  if (!removeBarrel(s.grid, col, row)) return;
  s.blasts.push({ col, row, ticks: delay, side });
  s.terrainVersion++;
}

function stepBlasts(s: GameState, events: GameEvent[]): void {
  if (s.blasts.length === 0) return;
  const due = s.blasts.filter((b) => b.ticks <= 0);
  s.blasts = s.blasts.filter((b) => b.ticks > 0);
  for (const b of s.blasts) b.ticks--;
  for (const b of due) {
    const cx = b.col * TILE + TILE / 2;
    const cy = b.row * TILE + TILE / 2;
    for (const [c, r] of blastTerrain(s.grid, b.col, b.row)) {
      s.blasts.push({ col: c, row: r, ticks: BLAST_CHAIN_TICKS, side: b.side });
    }
    s.terrainVersion++;
    events.push({ type: "barrel", x: cx, y: cy });
    explode(s, events, true, cx, cy);
    for (const [ox, oy] of [[-12, -12], [12, -12], [-12, 12], [12, 12]]) {
      s.fx.push({ kind: "boomL", x: cx + ox, y: cy + oy, ticks: 18, value: 0 });
    }
    const area: Rect = { x: cx - BLAST_RADIUS, y: cy - BLAST_RADIUS, w: BLAST_RADIUS * 2, h: BLAST_RADIUS * 2 };
    for (const e of [...s.enemies]) {
      if (rectsOverlap(area, tankRect(e))) hitEnemy(s, e, events, BLAST_DAMAGE, b.side === "player");
    }
    // 已經過關（clearing）之後就不會再炸到自己
    const p = s.player;
    const hurts = s.cfg.barrelHurtsPlayer && s.phase === "playing";
    if (p && hurts && p.shield <= 0 && rectsOverlap(area, tankRect(p))) killPlayer(s, events);
  }
}

function applyPowerUp(s: GameState, kind: PowerKind, events: GameEvent[]): void {
  const cfg = s.cfg;
  switch (kind) {
    case "star":
      s.stars = Math.min(3, s.stars + 1) as 0 | 1 | 2 | 3;
      break;
    case "helmet":
      if (s.player) s.player.shield = cfg.helmetTicks;
      break;
    case "clock":
      s.freeze = cfg.clockTicks;
      break;
    case "shovel":
      applyBaseRing(s.grid, T.STEEL, allTanks(s).map(tankRect));
      s.shovel = cfg.shovelTicks;
      s.terrainVersion++;
      break;
    case "grenade":
      for (const e of [...s.enemies]) {
        if (e.kind === "boss") {
          // 大魔王炸不死，只會扣血
          e.bonus = false;
          hitEnemy(s, e, events, GRENADE_BOSS_DAMAGE, false);
        } else {
          destroyEnemy(s, e, events, false);
        }
      }
      break;
    case "tank":
      s.lives++;
      events.push({ type: "extraLife" });
      break;
  }
}

function stepTimers(s: GameState): void {
  if (s.freeze > 0) s.freeze--;
  if (s.shovel > 0) {
    s.shovel--;
    if (s.shovel === 0) {
      applyBaseRing(s.grid, T.BRICK, allTanks(s).map(tankRect));
      s.terrainVersion++;
    }
  }
  if (s.powerUp) {
    s.powerUp.ticks--;
    if (s.powerUp.ticks <= 0) s.powerUp = null;
  }
  if (s.player) {
    if (s.player.shield > 0) s.player.shield--;
    if (s.player.reload > 0) s.player.reload--;
  }
  if (s.phaseTimer > 0) s.phaseTimer--;
  for (const e of s.enemies) if (e.flash) e.flash--;

  // 重生：延遲 → 出生閃光 → 坦克
  if (s.playerSparkle) {
    s.playerSparkle.ticks--;
    if (s.playerSparkle.ticks <= 0) {
      s.playerSparkle = null;
      s.player = newPlayer(s);
    }
  } else if (!s.player && s.lives > 0 && s.phase !== "losing" && s.phase !== "lost") {
    if (s.respawnTimer > 0) s.respawnTimer--;
    if (s.respawnTimer <= 0) s.playerSparkle = { x: PLAYER_SPAWN.x, y: PLAYER_SPAWN.y, ticks: SPARKLE_TICKS, enemy: null };
  }
}

/** 大魔王血量：關卡定義有寫就用，沒有（測試自建佇列）就用預設 */
export function bossHpFor(cfg: DifficultyConfig, stage: number): number {
  const def = STAGES[stage - 1]?.boss;
  if (def) return cfg.id === "easy" ? def.easy : def.classic;
  return cfg.id === "easy" ? 5 : 10;
}

function stepSpawns(s: GameState, events: GameEvent[]): void {
  const cfg = s.cfg;
  // 既有閃光倒數，時間到變坦克
  const keep: typeof s.sparkles = [];
  for (const sp of s.sparkles) {
    sp.ticks--;
    if (sp.ticks > 0) {
      keep.push(sp);
      continue;
    }
    if (!sp.enemy) continue;
    const kind = sp.enemy.kind;
    const tank: Tank = {
      id: s.nextId++,
      side: "enemy",
      kind,
      x: sp.x,
      y: sp.y,
      dir: 2,
      acc: 0,
      hp: kind === "armor" ? cfg.armorHp : 1,
      bonus: sp.enemy.bonus,
      shield: 0,
      reload: 0,
      aiTimer: randInt(s, 32, 160),
      fireTimer: enemyFireDelay(s),
      slide: 0,
      blocked: false,
      moving: true,
    };
    if (kind === "boss") {
      tank.size = BOSS_SIZE;
      tank.hp = bossHpFor(cfg, s.stage);
      tank.maxHp = tank.hp;
      if (crushBricks(s.grid, tank.x, tank.y, BOSS_SIZE, BOSS_SIZE) > 0) s.terrainVersion++;
    }
    s.enemies.push(tank);
  }
  s.sparkles = keep;

  if (s.spawnCooldown > 0) s.spawnCooldown--;
  if (s.phase !== "playing" || s.spawnCooldown > 0 || s.queue.length === 0) return;
  if (s.enemies.length + s.sparkles.length >= cfg.maxOnScreen) return;
  const tanks = allTanks(s);
  const isBusy = (spot: Rect) =>
    tanks.some((t) => rectsOverlap(spot, tankRect(t))) ||
    s.sparkles.some((sp) => {
      const size = sparkleSize(sp);
      return rectsOverlap(spot, { x: sp.x, y: sp.y, w: size, h: size });
    });
  if (s.queue[0].kind === "boss") {
    // 大魔王固定從上方正中央出來，位置被佔住就等
    const spot: Rect = { x: BOSS_SPAWN.x, y: BOSS_SPAWN.y, w: BOSS_SIZE, h: BOSS_SIZE };
    if (isBusy(spot)) return;
    s.sparkles.push({ x: spot.x, y: spot.y, ticks: SPARKLE_TICKS * 2, enemy: s.queue.shift()! });
    s.spawnCooldown = spawnCooldownFor(cfg, s.stage);
    // 基地自動升起鋼牆：鋼牆消失前要把大魔王打倒
    applyBaseRing(s.grid, T.STEEL, tanks.map(tankRect));
    s.shovel = Math.max(s.shovel, cfg.bossShieldTicks);
    s.terrainVersion++;
    events.push({ type: "bossAppear" });
    return;
  }
  for (let k = 0; k < ENEMY_SPAWN_COLS.length; k++) {
    const idx = (s.spawnCursor + k) % ENEMY_SPAWN_COLS.length;
    const spot: Rect = { x: ENEMY_SPAWN_COLS[idx] * TILE, y: 0, w: S, h: S };
    if (isBusy(spot)) continue;
    const enemy = s.queue.shift()!;
    if (enemy.bonus) s.powerUp = null;
    s.sparkles.push({ x: spot.x, y: spot.y, ticks: SPARKLE_TICKS, enemy });
    s.spawnCursor = (idx + 1) % ENEMY_SPAWN_COLS.length;
    s.spawnCooldown = spawnCooldownFor(cfg, s.stage);
    return;
  }
}

/** stepEnemies 重複使用的暫存陣列，避免每台敵車每 tick 都配置一個新陣列 */
const scratchTanks: Tank[] = [];

function stepPlayer(s: GameState, input: Input, events: GameEvent[]): void {
  const p = s.player;
  if (!p) return;
  const accept = s.phase !== "losing";
  const dir = accept ? input.dir : null;
  const others = s.enemies;
  if (dir !== null) {
    if (dir !== p.dir) snapForTurn(s.grid, p, dir, others);
    p.slide = 0;
    moveTank(s.grid, p, PLAYER_SPEED * mudMul(s, p), others);
    p.moving = true;
  } else {
    if (p.moving && onIce(s, p)) p.slide = SLIDE_PX;
    p.moving = false;
    if (p.slide > 0) {
      const moved = moveTank(s.grid, p, PLAYER_SPEED, others, p.slide);
      p.slide = p.blocked ? 0 : p.slide - moved;
    } else {
      p.acc = 0;
    }
  }
  if (accept && input.fire && p.reload <= 0) {
    const cap = s.stars >= 2 ? 2 : 1;
    if (ownBullets(s, p.id) < cap) {
      fireBullet(s, p, s.stars >= 1 ? 4 : 2, s.stars >= 3);
      p.reload = FIRE_INTERVAL;
      events.push({ type: "shoot", side: "player" });
    }
  }
}

function stepEnemies(s: GameState, events: GameEvent[]): void {
  if (s.freeze > 0) return;
  const cfg = s.cfg;
  const others = scratchTanks;
  for (const e of s.enemies) {
    others.length = 0;
    for (const o of s.enemies) if (o !== e) others.push(o);
    if (s.player) others.push(s.player);
    enemyThink(s, e, others);
    const boss = e.kind === "boss";
    if (boss) {
      // 碾碎正前方的磚牆
      const size = tankSize(e);
      if (crushBricks(s.grid, e.x + DX[e.dir], e.y + DY[e.dir], size, size) > 0) {
        s.terrainVersion++;
        events.push({ type: "brick" });
      }
    }
    moveTank(s.grid, e, ENEMY_SPEED[e.kind as EnemyKind] * cfg.enemySpeedMul * mudMul(s, e), others);
    if (e.fireTimer > 0) e.fireTimer--;
    if (e.fireTimer <= 0 && ownBullets(s, e.id) === 0) {
      const speed = (e.kind === "power" ? 4 : 2) * cfg.enemyBulletMul;
      if (boss) {
        fireBullet(s, e, speed, false, -8);
        fireBullet(s, e, speed, false, 8);
        e.fireTimer = Math.round(enemyFireDelay(s) * cfg.bossFireMul);
      } else {
        fireBullet(s, e, speed, false);
        e.fireTimer = enemyFireDelay(s);
      }
      events.push({ type: "shoot", side: "enemy" });
    }
  }
  others.length = 0;
}

function bulletRect(b: Bullet): Rect {
  return { x: b.x, y: b.y, w: B, h: B };
}

function stepBullets(s: GameState, events: GameEvent[]): void {
  if (s.bullets.length === 0) return;
  const dead = new Set<Bullet>();
  for (let sub = 0; sub < 4; sub++) {
    if (s.bullets.length === 0) return;
    dead.clear();
    // 移動＋地形＋基地
    for (const b of s.bullets) {
      const d = b.speed / 4;
      b.x += DX[b.dir] * d;
      b.y += DY[b.dir] * d;
      const barrel = bulletBarrelTile(s.grid, b);
      if (barrel) {
        dead.add(b);
        igniteBarrel(s, barrel[0], barrel[1], b.side, 0);
        continue;
      }
      const hit = bulletTerrainHit(s.grid, b);
      if (hit !== null) {
        dead.add(b);
        if (hit === "brick" || b.breaksSteel) s.terrainVersion++;
        if (b.side === "player") events.push({ type: hit });
        s.fx.push({ kind: "boomS", x: b.x + B / 2, y: b.y + B / 2, ticks: 10, value: 0 });
        continue;
      }
      if (rectsOverlap(bulletRect(b), BASE_RECT)) {
        dead.add(b);
        if (s.baseAlive) {
          s.baseAlive = false;
          events.push({ type: "baseDown" });
          explode(s, events, true, BASE_RECT.x + 8, BASE_RECT.y + 8);
          if (s.phase === "playing" || s.phase === "clearing") {
            s.phase = "losing";
            s.phaseTimer = PHASE_TICKS;
          }
        }
      }
    }
    // 異陣營子彈互撞
    for (let i = 0; i < s.bullets.length; i++) {
      const a = s.bullets[i];
      if (dead.has(a)) continue;
      for (let j = i + 1; j < s.bullets.length; j++) {
        const c = s.bullets[j];
        if (dead.has(c) || c.side === a.side) continue;
        if (rectsOverlap(bulletRect(a), bulletRect(c))) {
          dead.add(a);
          dead.add(c);
          break;
        }
      }
    }
    // 子彈打坦克
    for (const b of s.bullets) {
      if (dead.has(b)) continue;
      const br = bulletRect(b);
      if (b.side === "player") {
        const e = s.enemies.find((t) => rectsOverlap(br, tankRect(t)));
        if (e) {
          dead.add(b);
          hitEnemy(s, e, events);
        }
      } else if (s.player && rectsOverlap(br, tankRect(s.player))) {
        dead.add(b);
        if (s.player.shield <= 0) killPlayer(s, events);
      }
    }
    if (dead.size > 0) s.bullets = s.bullets.filter((b) => !dead.has(b));
  }
}

function stepPickup(s: GameState, events: GameEvent[]): void {
  const p = s.player;
  const pu = s.powerUp;
  if (!p || !pu) return;
  if (!rectsOverlap(tankRect(p), { x: pu.x, y: pu.y, w: TILE, h: TILE })) return;
  s.powerUp = null;
  applyPowerUp(s, pu.kind, events);
  addScore(s, POWER_POINTS, pu.x + TILE / 2, pu.y + TILE / 2);
  events.push({ type: "powerGet", kind: pu.kind });
}

function grantLives(s: GameState, events: GameEvent[]): void {
  const at = s.cfg.extraLifeAt;
  while (s.nextLifeIdx < at.length && s.score >= at[s.nextLifeIdx]) {
    s.nextLifeIdx++;
    s.lives++;
    events.push({ type: "extraLife" });
  }
}

function stepPhase(s: GameState, events: GameEvent[]): void {
  grantLives(s, events);
  if (s.phase === "playing" && s.queue.length === 0 && s.sparkles.length === 0 && s.enemies.length === 0) {
    s.phase = "clearing";
    s.phaseTimer = PHASE_TICKS;
    s.bullets = s.bullets.filter((b) => b.side !== "enemy");
  } else if (s.phase === "clearing" && s.phaseTimer <= 0) {
    s.phase = "cleared";
    // 過關時間只算到最後一台被打倒為止；獎勵分在這一刻加進總分
    s.result = computeResult(s, s.tick - PHASE_TICKS);
    s.score += s.result.bonusTotal;
    grantLives(s, events);
    events.push({ type: "stageClear" });
  } else if (s.phase === "losing" && s.phaseTimer <= 0) {
    s.phase = "lost";
    events.push({ type: "gameOver" });
  }
}

function stepFx(s: GameState): void {
  if (s.fx.length === 0) return;
  for (const f of s.fx) f.ticks--;
  s.fx = s.fx.filter((f) => f.ticks > 0);
}

/** 跑一個 tick；事件 push 進 events */
export function step(s: GameState, input: Input, events: GameEvent[]): void {
  if (s.phase === "cleared" || s.phase === "lost") return;
  s.tick++;
  stepTimers(s);
  stepSpawns(s, events);
  stepPlayer(s, input, events);
  stepEnemies(s, events);
  stepBullets(s, events);
  stepBlasts(s, events);
  stepPickup(s, events);
  stepPhase(s, events);
  stepFx(s);
}
