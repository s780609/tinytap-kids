/**
 * 太空彈珠台每一格的繪圖：貼上底圖與小圖，再畫會動的東西。
 */

import {
  BALL_R,
  FIELD_CX,
  LANE_X,
  PLUNGER_REST_Y,
  TABLE_H,
  activeMoons,
  flipperTip,
  type Ball,
  type Flipper,
  type Table,
} from "@/lib/pinball/pinballPhysics";
import {
  FLASH_LIFE,
  HINT_YELLOW,
  PLANET_COLORS,
  RIPPLE_LIFE,
  SHAKE_LIFE,
  SPARK_LIFE,
  TRAIL_LEN,
  hintArrow,
  putGlow,
  putLayer,
  sparkle,
  starPath,
  type SpaceFx,
  type SpaceSprites,
  type View,
} from "./spaceKit";
import { rampSlope } from "./spaceSprites";

const PLUNGER_X = (LANE_X + 390) / 2;

/** 檯面上會一閃一閃的小星星（固定位置，伺服器與瀏覽器一致） */
const TWINKLES = Array.from({ length: 26 }, (_, i) => {
  const a = i * 2.39996;
  const r = Math.sqrt((i + 0.5) / 26);
  return {
    x: 185 + Math.cos(a) * r * 160,
    y: 330 + Math.sin(a) * r * 260,
    size: 1.5 + (i % 3),
    phase: i * 1.7,
  };
}).filter((t) => t.x > 22 && t.x < 350 && t.y > 60 && t.y < 600);


/** 記錄每顆彈珠的拖尾；彈珠進蟲洞時清掉，出來才不會拖一條線 */
export function recordTrails(fx: SpaceFx, table: Table) {
  const push = (b: Ball | null) => {
    if (!b) return;
    let t = fx.trails.get(b);
    if (!t) {
      t = { xs: new Float32Array(TRAIL_LEN), ys: new Float32Array(TRAIL_LEN), n: 0, head: 0 };
      fx.trails.set(b, t);
    }
    if (b.warpUntil !== undefined) {
      t.n = 0;
      return;
    }
    t.xs[t.head] = b.x;
    t.ys[t.head] = b.y;
    t.head = (t.head + 1) % TRAIL_LEN;
    t.n = Math.min(TRAIL_LEN, t.n + 1);
  };
  push(table.ball);
  for (const e of table.extras) push(e);
}

/** 推進火花、光圈與震動，過期的拿掉 */
export function updateImpacts(fx: SpaceFx, dt: number) {
  let keep = 0;
  for (const p of fx.sparks) {
    if (fx.time - p.t >= SPARK_LIFE) continue;
    p.x += p.vx * dt;
    p.y += p.vy * dt;
    p.vx *= 1 - 3 * dt;
    p.vy = p.vy * (1 - 3 * dt) + 320 * dt;
    fx.sparks[keep++] = p;
  }
  fx.sparks.length = keep;
  if (fx.ripples.length > 0 && fx.time - fx.ripples[0].t >= RIPPLE_LIFE) {
    fx.ripples = fx.ripples.filter((r) => fx.time - r.t < RIPPLE_LIFE);
  }
  if (fx.shake > 0) fx.shake = Math.max(0, fx.shake - dt);
}

/** 撞到後的閃光強度（1 → 0） */
function flashOf(fx: SpaceFx, id: string, dur: number): number {
  const at = fx.flash.get(id);
  return at === undefined ? 0 : Math.max(0, 1 - (fx.time - at) / dur);
}

function drawTrail(ctx: CanvasRenderingContext2D, fx: SpaceFx, b: Ball) {
  const t = fx.trails.get(b);
  if (!t || t.n === 0) return;
  for (let i = 0; i < t.n; i++) {
    const idx = (t.head - t.n + i + TRAIL_LEN) % TRAIL_LEN;
    const a = (i + 1) / t.n;
    ctx.fillStyle = `rgba(128,216,255,${a * 0.28})`;
    ctx.beginPath();
    ctx.arc(t.xs[idx], t.ys[idx], BALL_R * (0.4 + a * 0.5), 0, Math.PI * 2);
    ctx.fill();
  }
}

function drawBall(ctx: CanvasRenderingContext2D, s: SpaceSprites, b: Ball, scale: number) {
  if (b.warpUntil !== undefined) return;
  if (b.onRamp) {
    // 彈珠落在坡道面上的影子
    ctx.fillStyle = "rgba(0,0,0,0.45)";
    ctx.beginPath();
    ctx.ellipse(b.x + 3, b.y + 6, BALL_R * scale, BALL_R * scale * 0.7, 0, 0, Math.PI * 2);
    ctx.fill();
  }
  putLayer(ctx, s.ball, b.x, b.y, scale);
}

function drawFlipper(ctx: CanvasRenderingContext2D, s: SpaceSprites, f: Flipper) {
  const tip = flipperTip(f);
  const a = Math.atan2(tip.y - f.py, tip.x - f.px);
  // 右擋板上下翻過來，亮面才會一樣朝上
  const flip = f.side === "right" ? -1 : 1;
  ctx.save();
  ctx.translate(f.px + 2, f.py + 4);
  ctx.rotate(a);
  ctx.scale(1, flip);
  putLayer(ctx, s.flipperShadow);
  ctx.restore();
  ctx.save();
  ctx.translate(f.px, f.py);
  ctx.rotate(a);
  ctx.scale(1, flip);
  putLayer(ctx, s.flipper);
  ctx.restore();
}

export function drawFrame(
  ctx: CanvasRenderingContext2D,
  view: View,
  table: Table,
  fx: SpaceFx,
  s: SpaceSprites
) {
  const time = fx.time;
  const goal = fx.goal;
  const pulse = (Math.sin(time * 8) + 1) / 2;
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.drawImage(s.sky, 0, 0);

  const shake = fx.shake > 0 ? fx.shakePower * (fx.shake / SHAKE_LIFE) : 0;
  const shakeX = Math.sin(time * 95) * shake;
  const shakeY = Math.cos(time * 78) * shake * 0.7;
  ctx.setTransform(
    view.dpr * view.scale,
    0,
    0,
    view.dpr * view.scale,
    view.dpr * (view.ox + shakeX * view.scale),
    view.dpr * (view.oy + (shakeY - view.cam) * view.scale)
  );
  putLayer(ctx, s.table);
  ctx.lineCap = "round";
  ctx.lineJoin = "round";

  // 單向門（彈珠進檯面後關上）
  if (table.ball && !table.ball.inLane) {
    const g = table.gate;
    ctx.strokeStyle = "rgba(0,229,255,0.7)";
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(g.ax, g.ay);
    ctx.lineTo(g.bx, g.by);
    ctx.stroke();
  }

  // 一閃一閃的小星星
  for (const tw of TWINKLES) {
    const a = (Math.sin(time * 2.2 + tw.phase) + 1) / 2;
    if (a < 0.15) continue;
    ctx.fillStyle = `rgba(255,255,255,${a * 0.75})`;
    sparkle(ctx, tw.x, tw.y, tw.size * (0.6 + a * 0.6));
    ctx.fill();
  }

  // 星星通道燈
  for (const r of table.rollovers) {
    if (r.lit) {
      putGlow(ctx, s.glows.get("yellow"), r.x, r.y, r.r + 18, 1);
      starPath(ctx, r.x, r.y, r.r + 2);
      ctx.fillStyle = "#FFD740";
      ctx.fill();
      starPath(ctx, r.x, r.y - 1, r.r * 0.55);
      ctx.fillStyle = "#FFFDE7";
      ctx.fill();
    } else {
      starPath(ctx, r.x, r.y, r.r + 2);
      ctx.fillStyle = `rgba(255,234,0,${0.12 + Math.sin(time * 3 + r.x) * 0.05})`;
      ctx.fill();
      const hint = goal === "stars";
      ctx.strokeStyle = hint ? `rgba(255,234,0,${0.6 + pulse * 0.4})` : "rgba(255,234,0,0.55)";
      ctx.lineWidth = hint ? 2.5 : 1.5;
      ctx.stroke();
    }
  }

  // 黑洞（入口）與白洞（出口）
  {
    const wh = table.wormhole;
    const target = goal === "wormhole";
    ctx.save();
    ctx.translate(wh.x, wh.y);
    ctx.rotate(time * 0.8);
    putLayer(ctx, s.disk);
    ctx.restore();
    if (target) putGlow(ctx, s.glows.get("yellow"), wh.x, wh.y, wh.r + 18, 0.5 + pulse * 0.5);
    ctx.strokeStyle = target ? HINT_YELLOW : "#EA80FC";
    ctx.lineWidth = target ? 3 : 2.5;
    for (let k = 0; k < 3; k++) {
      const a = time * 3 + (k * Math.PI * 2) / 3;
      ctx.beginPath();
      ctx.arc(wh.x, wh.y, wh.r - 3 + k * 2.5, a, a + 1.5);
      ctx.stroke();
    }
    let warping = false;
    if (table.ball?.warpUntil !== undefined) warping = true;
    for (const e of table.extras) if (e.warpUntil !== undefined) warping = true;
    const outR = 13 + Math.sin(time * 4) * 2 + (warping ? 8 : 0);
    ctx.globalAlpha = warping ? 1 : 0.65;
    ctx.drawImage(s.whiteHole.canvas, wh.outX - outR, wh.outY - outR, outR * 2, outR * 2);
    ctx.globalAlpha = 1;
  }

  // 出球道的救球燈
  for (const side of ["left", "right"] as const) {
    const x = side === "left" ? 24 : 346;
    const flash = flashOf(fx, `kickback-${side}`, 0.4);
    const lit = table.kickbacks[side] || flash > 0;
    if (lit) putGlow(ctx, s.glows.get("green"), x, 616, 14 + flash * 10, 0.7 + flash * 0.3);
    ctx.fillStyle = lit ? "#69F0AE" : "rgba(105,240,174,0.15)";
    ctx.beginPath();
    ctx.moveTo(x, 606);
    ctx.lineTo(x - 9, 622);
    ctx.lineTo(x + 9, 622);
    ctx.closePath();
    ctx.fill();
  }

  // 落靶
  for (const t of table.targets) {
    ctx.beginPath();
    ctx.roundRect(t.ax - 4, t.ay, 8, t.by - t.ay, 3);
    if (t.down) {
      ctx.strokeStyle = "rgba(255,171,64,0.3)";
      ctx.lineWidth = 1.5;
      ctx.stroke();
      continue;
    }
    ctx.fillStyle = "#FFB74D";
    ctx.fill();
    ctx.strokeStyle = goal === "targets" ? `rgba(255,234,0,${0.55 + pulse * 0.45})` : "#E65100";
    ctx.lineWidth = goal === "targets" ? 3 : 1.5;
    ctx.stroke();
    ctx.strokeStyle = "rgba(255,243,224,0.9)";
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(t.ax, t.ay + 4);
    ctx.lineTo(t.ax, t.by - 4);
    ctx.stroke();
  }

  // 三角彈射板
  for (const sl of table.slingshots) {
    const flash = flashOf(fx, sl.id, 0.2);
    ctx.beginPath();
    ctx.moveTo(sl.ax, sl.ay);
    ctx.lineTo(sl.bx, sl.by);
    ctx.lineTo(sl.cx, sl.cy);
    ctx.closePath();
    ctx.fillStyle = `rgba(150,60,200,${0.4 + flash * 0.45})`;
    ctx.fill();
    // 三角形裡兩顆小燈
    ctx.fillStyle = flash > 0 ? "#FFFFFF" : "rgba(255,255,255,0.55)";
    for (const k of [0.35, 0.6]) {
      const lx = sl.cx + ((sl.ax + sl.bx) / 2 - sl.cx) * k;
      const ly = sl.cy + ((sl.ay + sl.by) / 2 - sl.cy) * k;
      ctx.beginPath();
      ctx.arc(lx, ly, 2.5, 0, Math.PI * 2);
      ctx.fill();
    }
    const hint = goal === "slings";
    const edge = flash > 0 ? "#FFFFFF" : hint ? HINT_YELLOW : "#EA80FC";
    // 寬寬淡淡的一層當作光暈
    ctx.strokeStyle = hint ? `rgba(255,234,0,${0.25 + pulse * 0.3})` : `rgba(213,0,249,${0.3 + flash * 0.4})`;
    ctx.lineWidth = 10;
    ctx.beginPath();
    ctx.moveTo(sl.ax, sl.ay);
    ctx.lineTo(sl.bx, sl.by);
    ctx.stroke();
    ctx.strokeStyle = edge;
    ctx.lineWidth = 4;
    ctx.stroke();
  }

  // 星球彈射器
  for (const bump of table.bumpers) {
    const flash = flashOf(fx, bump.id, 0.25);
    const k = 1 + flash * 0.18;
    const [c1] = PLANET_COLORS[bump.id] ?? ["#FFFFFF"];
    putGlow(ctx, s.glows.get(bump.id), bump.x, bump.y, bump.r + 16 + flash * 14, 0.35 + flash * 0.6);
    ctx.strokeStyle = c1;
    ctx.globalAlpha = 0.55 + flash * 0.45;
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.arc(bump.x, bump.y, bump.r + 8 + flash * 8, 0, Math.PI * 2);
    ctx.stroke();
    ctx.globalAlpha = 1;
    if (goal === "planets") {
      ctx.strokeStyle = `rgba(255,234,0,${0.5 + pulse * 0.5})`;
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.arc(bump.x, bump.y, bump.r + 12 + pulse * 3, 0, Math.PI * 2);
      ctx.stroke();
    }
    const body = s.planets.get(bump.id);
    if (body) {
      ctx.save();
      ctx.translate(bump.x, bump.y);
      ctx.scale(k, k);
      ctx.translate(-bump.x, -bump.y);
      putLayer(ctx, body);
      ctx.restore();
    }
    if (flash > 0) {
      ctx.fillStyle = `rgba(255,255,255,${flash * 0.45})`;
      ctx.beginPath();
      ctx.arc(bump.x, bump.y, bump.r * k, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  // 小衛星（升級後才出現）
  const moons = activeMoons(table);
  for (let i = 0; i < moons; i++) {
    const m = table.moons[i];
    const flash = flashOf(fx, m.id, 0.25);
    if (flash > 0) putGlow(ctx, s.glows.get("white"), m.x, m.y, m.r + 14, flash);
    if (goal === "planets") {
      ctx.strokeStyle = `rgba(255,234,0,${0.5 + pulse * 0.5})`;
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.arc(m.x, m.y, m.r + 8, 0, Math.PI * 2);
      ctx.stroke();
    }
    putLayer(ctx, s.moon, m.x, m.y, 1 + flash * 0.2);
  }

  // 拉桿：頂板與彈簧（拉越深壓得越扁）；手指拉的那支大把手是 Launcher
  {
    const tipY = PLUNGER_REST_Y + fx.visPull;
    const baseY = TABLE_H - 4;
    ctx.strokeStyle = "#CFD8DC";
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    const coils = 7;
    ctx.moveTo(PLUNGER_X, tipY + 5);
    for (let i = 1; i <= coils * 2; i++) {
      const y = tipY + 5 + ((baseY - tipY - 5) * i) / (coils * 2);
      ctx.lineTo(PLUNGER_X + (i % 2 === 0 ? -8 : 8), y);
    }
    ctx.stroke();
    ctx.fillStyle = "#546E7A";
    ctx.fillRect(LANE_X + 2, baseY, 390 - LANE_X - 4, 5);
    ctx.fillStyle = "#ECEFF1";
    ctx.beginPath();
    ctx.roundRect(PLUNGER_X - 12, tipY, 24, 6, 3);
    ctx.fill();
  }

  // 擋板
  drawFlipper(ctx, s, table.flippers.left);
  drawFlipper(ctx, s, table.flippers.right);

  // 下層的彈珠與拖尾
  const balls = table.ball ? [table.ball, ...table.extras] : table.extras;
  for (const b of balls) {
    if (b.onRamp || b.warpUntil !== undefined) continue;
    drawTrail(ctx, fx, b);
    drawBall(ctx, s, b, 1);
  }

  // 坡道（上層，蓋在下層的彈珠上面）
  putLayer(ctx, goal === "ramp" ? s.rampTarget : s.rampNormal);
  {
    // 入口斜坡上往上跑的箭頭
    const { left, bottom, rightAt } = rampSlope(table);
    ctx.lineWidth = 3;
    for (let k = 0; k < 3; k++) {
      const y = bottom - 8 - k * 11;
      const cx = (left + rightAt(y)) / 2;
      const p = (Math.sin(time * 7 - k * 1.2) + 1) / 2;
      ctx.strokeStyle = `rgba(255,255,255,${0.25 + p * 0.7})`;
      ctx.beginPath();
      ctx.moveTo(cx - 8, y + 4);
      ctx.lineTo(cx, y - 3);
      ctx.lineTo(cx + 8, y + 4);
      ctx.stroke();
    }
  }
  for (const b of balls) if (b.onRamp) drawBall(ctx, s, b, 1.3);

  // 任務提示箭頭：指向現在該打的目標
  {
    const bob = Math.sin(time * 6) * 4;
    if (goal === "targets") hintArrow(ctx, 340 + bob, 329, 0);
    else if (goal === "wormhole") {
      hintArrow(ctx, table.wormhole.x, table.wormhole.y - 26 + bob, Math.PI / 2);
    } else if (goal === "ramp") hintArrow(ctx, 92, 452 + bob, -Math.PI / 2);
    else if (goal === "planets") hintArrow(ctx, FIELD_CX, 307 + bob, Math.PI / 2);
    else if (goal === "stars") hintArrow(ctx, FIELD_CX, 140 - bob, -Math.PI / 2);
    else {
      // 兩邊的三角彈射板：箭頭垂直指著斜面
      const ang = Math.atan2(0.34, -0.94);
      hintArrow(ctx, 102 + bob * 0.9, 520 - bob * 0.3, ang);
      hintArrow(ctx, FIELD_CX * 2 - 102 - bob * 0.9, 520 - bob * 0.3, Math.PI - ang);
    }
  }

  drawImpacts(ctx, fx);

  // 分數跳字
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.font = '800 20px "TinyTap", sans-serif';
  ctx.lineWidth = 4;
  for (const p of fx.popups) {
    const age = (time - p.t) / 0.9;
    const pop = age < 0.15 ? 0.7 + age * 4 : 1.3 - Math.min(0.3, (age - 0.15) * 2);
    ctx.globalAlpha = Math.max(0, 1 - age * age);
    ctx.save();
    ctx.translate(p.x, p.y - age * 30);
    ctx.scale(pop, pop);
    ctx.strokeStyle = "rgba(20,10,60,0.85)";
    ctx.strokeText(p.text, 0, 0);
    ctx.fillStyle = HINT_YELLOW;
    ctx.fillText(p.text, 0, 0);
    ctx.restore();
  }
  ctx.globalAlpha = 1;

  // 流星雨、任務完成：整張檯面亮一下
  if (fx.flashAll) {
    const k = 1 - (time - fx.flashAll.t) / FLASH_LIFE;
    if (k > 0) {
      ctx.globalAlpha = k * 0.4;
      ctx.fillStyle = fx.flashAll.color;
      ctx.fillRect(0, 0, 400, TABLE_H);
      ctx.globalAlpha = 1;
    }
  }

  if (view.follow) drawFollowHints(ctx, view, fx, s, balls);
}

/** 撞擊的光圈與火花 */
function drawImpacts(ctx: CanvasRenderingContext2D, fx: SpaceFx) {
  for (const r of fx.ripples) {
    const k = (fx.time - r.t) / RIPPLE_LIFE;
    if (k >= 1) continue;
    ctx.globalAlpha = 1 - k;
    ctx.strokeStyle = r.color;
    ctx.lineWidth = 6 * (1 - k) + 1;
    ctx.beginPath();
    ctx.arc(r.x, r.y, r.r + 6 + k * 34, 0, Math.PI * 2);
    ctx.stroke();
  }
  for (const p of fx.sparks) {
    const k = (fx.time - p.t) / SPARK_LIFE;
    if (k >= 1) continue;
    ctx.globalAlpha = 1 - k;
    ctx.strokeStyle = p.color;
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(p.x, p.y);
    ctx.lineTo(p.x - p.vx * 0.03, p.y - p.vy * 0.03);
    ctx.stroke();
  }
  ctx.globalAlpha = 1;
}

/** 鏡頭放大時：畫面外的球用箭頭標出來，旁邊的小地圖顯示整台 */
function drawFollowHints(
  ctx: CanvasRenderingContext2D,
  view: View,
  fx: SpaceFx,
  s: SpaceSprites,
  balls: readonly Ball[]
) {
  ctx.setTransform(view.dpr, 0, 0, view.dpr, 0, 0);
  for (const b of balls) {
    if (b.warpUntil !== undefined) continue;
    const above = b.y < view.cam - BALL_R;
    if (!above && b.y < view.cam + view.visible + BALL_R) continue;
    const x = view.ox + b.x * view.scale;
    ctx.fillStyle = "#80D8FF";
    ctx.beginPath();
    const y = above ? 8 : view.h - 8;
    const d = above ? 1 : -1;
    ctx.moveTo(x, y);
    ctx.lineTo(x - 11, y + 14 * d);
    ctx.lineTo(x + 11, y + 14 * d);
    ctx.closePath();
    ctx.fill();
  }
  // 等發射時小地圖的位置讓給拉桿
  const map = view.map;
  if (!map || !s.mini || fx.ready) return;
  const kx = map.w / s.table.w;
  const ky = map.h / s.table.h;
  ctx.fillStyle = "rgba(5,7,26,0.6)";
  ctx.beginPath();
  ctx.roundRect(map.x - 4, map.y - 4, map.w + 8, map.h + 8, 10);
  ctx.fill();
  ctx.drawImage(s.mini, map.x, map.y, map.w, map.h);
  ctx.strokeStyle = "rgba(255,255,255,0.75)";
  ctx.lineWidth = 2;
  ctx.beginPath();
  const top = Math.max(map.y, map.y + (view.cam - s.table.y) * ky);
  const bottom = Math.min(map.y + map.h, map.y + (view.cam + view.visible - s.table.y) * ky);
  ctx.roundRect(map.x - 1, top, map.w + 2, bottom - top, 5);
  ctx.stroke();
  ctx.fillStyle = "#FFFFFF";
  for (const b of balls) {
    if (b.warpUntil !== undefined) continue;
    ctx.beginPath();
    ctx.arc(map.x + (b.x - s.table.x) * kx, map.y + (b.y - s.table.y) * ky, 3.5, 0, Math.PI * 2);
    ctx.fill();
  }
}
