/**
 * 動物樂團每一格的畫面：舞台上的樂手、軌道與星星、按鈕、歌名與分數。
 * 佈景本身在 stageRender.ts，角色在 band.ts。
 */
import { LANE_COUNT, type Chart, type Difficulty } from "@/lib/rhythm/chart";
import type { Judgement, PlayState, Windows } from "@/lib/rhythm/judge";
import { HUD_H, countdownLabel, laneCue, noteY, songProgress } from "@/lib/rhythm/playfield";
import type { Song } from "@/lib/rhythm/songs";
import { heatLevel } from "@/lib/rhythm/stage";
import { drawGuest, drawInstrument, drawMember } from "./band";
import { RING_LIFE, TEXT_LIFE, type Fx, type Geometry, type Particle } from "./fx";
import {
  FONT,
  LANE_COLORS,
  drawHeatFx,
  drawSceneFx,
  drawSparks,
  fieldColor,
  paintField,
  paintStage,
  starPath,
} from "./stageRender";

type Ctx = CanvasRenderingContext2D;

/** 按鈕底下那一截厚度 */
const LANE_EDGES = ["#1F86B8", "#BE4C78", "#C9781C"];
/** 音符過線後還畫多久（秒） */
const PAST_SEC = 0.35;
/** 星星到線上前幾秒，按鈕開始亮起來 */
const CUE_LEAD = 0.55;

const JUDGE_TEXT: Record<Judgement, { text: string; color: string }> = {
  perfect: { text: "超棒！", color: "#FFE082" },
  good: { text: "不錯！", color: "#C5E1A5" },
  miss: { text: "差一點", color: "#D5DCEB" },
};

export interface Run {
  song: Song;
  difficulty: Difficulty;
  chart: Chart;
  approach: number;
  windows: Windows;
  state: PlayState;
  startCtx: number;
  bus: GainNode | null;
  harmonyBus: GainNode | null;
  toneIdx: number;
  clickIdx: number;
  /** state.notes 裡第一顆還需要畫的音符 */
  drawFrom: number;
  /** 前幾顆星星要用發亮的按鈕提示 */
  cueLimit: number;
  /** 分數的千分位字串，分數變了才重算 */
  scoreShown: number;
  scoreText: string;
  songTime: number;
  paused: boolean;
  finished: boolean;
}

/** 離屏畫布：佈景與軌道不會動的部分，換佈景或改尺寸才重畫 */
export interface StaticCache {
  key: string;
  stage: HTMLCanvasElement | null;
  field: HTMLCanvasElement | null;
}

function makeLayer(w: number, h: number, dpr: number): HTMLCanvasElement {
  const c = document.createElement("canvas");
  c.width = Math.max(1, Math.round(w * dpr));
  c.height = Math.max(1, Math.round(h * dpr));
  return c;
}

function ensureCache(cache: StaticCache, g: Geometry, sceneId: string): StaticCache {
  const key = `${sceneId}|${g.w}|${g.h}|${g.stage.h}|${g.lineY}|${g.dpr}`;
  if (cache.key === key) return cache;
  cache.key = key;
  const { stage } = g;
  cache.stage = makeLayer(stage.w, stage.h, g.dpr);
  const sctx = cache.stage.getContext("2d");
  if (sctx) {
    sctx.setTransform(g.dpr, 0, 0, g.dpr, -stage.x * g.dpr, -stage.y * g.dpr);
    paintStage(sctx, sceneId, g);
  }
  cache.field = null;
  if (g.h > g.fieldTop) {
    cache.field = makeLayer(g.lanesW, g.h - g.fieldTop, g.dpr);
    const fctx = cache.field.getContext("2d");
    if (fctx) {
      fctx.setTransform(g.dpr, 0, 0, g.dpr, -g.lanesLeft * g.dpr, -g.fieldTop * g.dpr);
      paintField(fctx, sceneId, g, g.h);
    }
  }
  return cache;
}

/** 舞台的底：佈景、會動的小東西、熱度的燈光、煙火 */
export function drawStageBase(ctx: Ctx, g: Geometry, cache: StaticCache, sceneId: string, fx: Fx, beat: number) {
  ensureCache(cache, g, sceneId);
  ctx.setTransform(g.dpr, 0, 0, g.dpr, 0, 0);
  ctx.fillStyle = fieldColor(sceneId);
  ctx.fillRect(0, 0, g.w, g.h);
  const { x, y, w, h } = g.stage;
  if (cache.stage) ctx.drawImage(cache.stage, x, y, w, h);
  drawSceneFx(ctx, sceneId, g, fx.time);
  drawHeatFx(ctx, g, heatLevel(fx.heat), fx.time, beat);
  if (fx.stageFlash > 0) {
    ctx.fillStyle = `rgba(255,240,180,${fx.stageFlash * 0.45})`;
    ctx.fillRect(x, y, w, h);
  }
}

/** 三位樂手與後面的朋友。mood：play 跟著拍子、idle 輕輕搖、bow 鞠躬 */
export function drawBand(
  ctx: Ctx,
  g: Geometry,
  fx: Fx,
  guests: readonly string[],
  mood: "play" | "idle" | "bow",
  beat: number
) {
  const bopOn = mood === "play" && beat >= -4;
  const phase = beat - Math.floor(beat);
  const bop = bopOn ? Math.pow(1 - phase, 3) : 0;
  const swing = bopOn ? Math.sin(beat * Math.PI) : 0;
  const amp = 1 + heatLevel(fx.heat) * 0.35;
  const size = g.animalSize;

  // 來幫忙的朋友站在後面的台子上
  if (guests.length > 0) {
    const gSize = size * 0.62;
    const gy = g.animalY - size * 0.78;
    const left = g.animalX[0];
    const span = g.animalX[g.animalX.length - 1] - left;
    const slot = span / (g.animalX.length - 1);
    const boxY = gy + gSize * 0.46;
    ctx.fillStyle = "rgba(20,10,50,0.4)";
    ctx.beginPath();
    ctx.roundRect(left - slot * 0.3, boxY, span + slot * 0.6, g.floorY - boxY, 8);
    ctx.fill();
    ctx.fillStyle = "rgba(255,255,255,0.3)";
    ctx.fillRect(left - slot * 0.3 + 6, boxY, span + slot * 0.6 - 12, 2);
    guests.forEach((id, i) => {
      // 站在樂手和樂手之間，才不會剛好被擋住
      const gap = guests.length <= 2 ? i + 0.5 : ((i + 0.5) / guests.length) * 2;
      const rot = Math.sin(fx.time * 2.2 + i * 1.9) * 0.1 * amp;
      drawGuest(ctx, id, left + slot * gap, gy + (fx.guests[i]?.y ?? 0), gSize, rot);
    });
  }

  fx.members.forEach((a, lane) => {
    let x = g.animalX[lane];
    let y = g.animalY + a.y;
    let rot = 0;
    if (bopOn) {
      // 每位有自己的律動：企鵝左右搖、貓咪橫著晃、狗狗點頭點得最用力
      y -= bop * 7;
      if (lane === 0) rot = swing * 0.09 * amp;
      else if (lane === 1) x += swing * 4 * amp;
      else y -= bop * 4 * amp;
    } else if (mood === "idle") {
      y -= Math.abs(Math.sin(fx.time * 2.2 + lane)) * 4;
    }
    if (mood === "bow") rot = Math.max(0, Math.sin(fx.time * 2.4 - lane * 0.5)) * 0.3;
    if (a.shake > 0) rot += Math.sin(a.shake * 40) * 0.16;
    ctx.fillStyle = "rgba(0,0,0,0.25)";
    ctx.beginPath();
    ctx.ellipse(g.animalX[lane], g.floorY + 8, size * 0.42, 6, 0, 0, Math.PI * 2);
    ctx.fill();
    const blink = (fx.time + lane * 1.3) % 3.7 < 0.13;
    drawMember(ctx, lane, x, y, size, rot, { punch: a.punch, sad: a.shake > 0, blink }, fx.time);
  });
}

function drawParticle(ctx: Ctx, p: Particle) {
  const s = p.size;
  ctx.globalAlpha = 1 - p.age / p.life;
  ctx.fillStyle = p.color;
  if (p.kind === "star") {
    starPath(ctx, p.x, p.y, s * 0.5);
    ctx.fill();
  } else if (p.kind === "drop") {
    ctx.beginPath();
    ctx.moveTo(p.x, p.y - s * 0.5);
    ctx.quadraticCurveTo(p.x + s * 0.42, p.y + s * 0.1, p.x, p.y + s * 0.4);
    ctx.quadraticCurveTo(p.x - s * 0.42, p.y + s * 0.1, p.x, p.y - s * 0.5);
    ctx.fill();
  } else {
    ctx.beginPath();
    ctx.ellipse(p.x - s * 0.18, p.y + s * 0.34, s * 0.24, s * 0.18, -0.4, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillRect(p.x, p.y - s * 0.5, s * 0.12, s * 0.84);
    ctx.beginPath();
    ctx.moveTo(p.x, p.y - s * 0.5);
    ctx.quadraticCurveTo(p.x + s * 0.5, p.y - s * 0.36, p.x + s * 0.36, p.y + s * 0.06);
    ctx.quadraticCurveTo(p.x + s * 0.3, p.y - s * 0.16, p.x, p.y - s * 0.2);
    ctx.fill();
  }
}

export function drawParticles(ctx: Ctx, fx: Fx) {
  drawSparks(ctx, fx.sparks);
  for (const p of fx.particles) drawParticle(ctx, p);
  ctx.globalAlpha = 1;
}

const laneX = (g: Geometry, lane: number) => g.lanesLeft + g.laneW * (lane + 0.5);

/** 軌道、掉下來的星星與命中的光圈 */
export function drawLanes(ctx: Ctx, g: Geometry, run: Run, fx: Fx, cache: StaticCache, held: readonly boolean[]) {
  const { lanesLeft, lanesW, laneW, lineY, fieldTop, h } = g;
  const t = run.songTime;
  const fieldCx = lanesLeft + lanesW / 2;
  const fieldCy = (fieldTop + lineY) / 2;

  if (cache.field) ctx.drawImage(cache.field, lanesLeft, fieldTop, lanesW, h - fieldTop);
  // 按下去的光柱：從線上往上打，越高越淡
  for (let lane = 0; lane < LANE_COUNT; lane++) {
    const glow = Math.max(fx.laneFlash[lane], held[lane] ? 0.55 : 0);
    if (glow <= 0) continue;
    const top = lineY - (lineY - fieldTop) * 0.8;
    const beam = ctx.createLinearGradient(0, top, 0, lineY);
    beam.addColorStop(0, `${LANE_COLORS[lane]}00`);
    beam.addColorStop(1, LANE_COLORS[lane]);
    ctx.globalAlpha = glow * 0.75;
    ctx.fillStyle = beam;
    ctx.fillRect(lanesLeft + lane * laneW + 2, top, laneW - 4, lineY - top);
  }
  ctx.globalAlpha = 1;

  // 大型半透明連擊數
  if (run.state.combo >= 3) {
    ctx.fillStyle = "rgba(255,255,255,0.17)";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.font = `800 72px ${FONT}`;
    ctx.fillText(String(run.state.combo), fieldCx, fieldCy - 14);
    ctx.font = `800 22px ${FONT}`;
    ctx.fillText("連擊", fieldCx, fieldCy + 38);
  }

  // 音符：跳過前面已經處理完的，後面還沒出現的也不用看
  const notes = run.state.notes;
  while (run.drawFrom < notes.length) {
    const ns = notes[run.drawFrom];
    if (ns.head === null || ns.holding || t <= ns.note.endTime + PAST_SEC) break;
    run.drawFrom++;
  }
  const noteR = Math.min(36, laneW * 0.27);
  ctx.save();
  ctx.beginPath();
  ctx.rect(lanesLeft, fieldTop, lanesW, h - fieldTop);
  ctx.clip();
  for (let i = run.drawFrom; i < notes.length; i++) {
    const ns = notes[i];
    const n = ns.note;
    if (n.time - run.approach > t) break;
    if (t > n.endTime + PAST_SEC) continue;
    const hitDone = ns.head !== null && ns.head !== "miss" && !ns.holding;
    if (hitDone) continue;
    const missed = ns.head === "miss" || ns.tail === "miss";
    const color = LANE_COLORS[n.lane];
    const x = laneX(g, n.lane);
    let headY = noteY(n.time, t, run.approach, fieldTop, lineY);
    if (ns.holding) headY = lineY;

    // 合奏星：跟要一起按的那顆用一條亮線連起來
    if (n.pairId !== undefined && n.pairId > n.id && ns.head === null) {
      const other = notes[n.pairId];
      if (other && other.note.id === n.pairId && other.head === null) {
        ctx.strokeStyle = "rgba(255,255,255,0.85)";
        ctx.lineWidth = 7;
        ctx.lineCap = "round";
        ctx.beginPath();
        ctx.moveTo(x, headY);
        ctx.lineTo(laneX(g, other.note.lane), headY);
        ctx.stroke();
      }
    }

    ctx.globalAlpha = missed ? 0.3 : 1;
    if (n.type === "hold") {
      const tailY = Math.min(headY, noteY(n.endTime, t, run.approach, fieldTop, lineY));
      const bw = noteR * 0.9;
      ctx.fillStyle = ns.holding ? `${color}EE` : `${color}99`;
      ctx.beginPath();
      ctx.roundRect(x - bw / 2, tailY - bw / 2, bw, headY - tailY + bw / 2, bw / 2);
      ctx.fill();
      ctx.fillStyle = "rgba(255,255,255,0.55)";
      ctx.fillRect(x - 3, tailY, 6, headY - tailY);
    }
    // 光暈
    ctx.fillStyle = `${color}44`;
    ctx.beginPath();
    ctx.arc(x, headY, noteR * 1.35, 0, Math.PI * 2);
    ctx.fill();
    // 伴奏星是白底彩色邊，跟主旋律的星星分得出來
    const echo = n.role === "echo";
    starPath(ctx, x, headY, echo ? noteR * 0.85 : noteR);
    ctx.lineJoin = "round";
    ctx.lineWidth = echo ? 4 : 5;
    ctx.strokeStyle = echo ? color : "#FFFFFF";
    ctx.stroke();
    ctx.fillStyle = echo ? "#FFFFFF" : color;
    ctx.fill();
    ctx.globalAlpha = 1;
  }
  ctx.restore();

  for (const r of fx.rings) {
    const k = r.age / RING_LIFE;
    ctx.globalAlpha = 1 - k;
    ctx.strokeStyle = r.perfect ? "#FFE082" : "#FFFFFF";
    ctx.lineWidth = 5;
    ctx.beginPath();
    ctx.arc(laneX(g, r.lane), lineY, noteR * (1 + k * 1.2), 0, Math.PI * 2);
    ctx.stroke();
  }
  ctx.globalAlpha = 1;
}

/** 線下的三顆大按鈕：有厚度、按了會沉下去；星星快到線上時整顆亮起來 */
export function drawButtons(ctx: Ctx, g: Geometry, run: Run, fx: Fx, held: readonly boolean[]) {
  const { btnY, btnR } = g;
  // 還沒打中過任何一顆：提示加上字
  const beginner = run.state.counts.perfect + run.state.counts.good === 0;
  for (let lane = 0; lane < LANE_COUNT; lane++) {
    const x = laneX(g, lane);
    const cue = run.paused ? null : laneCue(run.state.notes, run.drawFrom, lane, run.songTime, CUE_LEAD, run.cueLimit);
    const down = held[lane] ? 5 : 0;
    const y = btnY - 3 + down;
    if (cue && !held[lane]) {
      ctx.fillStyle = `rgba(255,236,150,${cue.near * 0.6})`;
      ctx.beginPath();
      ctx.arc(x, btnY, btnR * (1.1 + cue.near * 0.12), 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.fillStyle = LANE_EDGES[lane];
    ctx.beginPath();
    ctx.arc(x, btnY + 4, btnR, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = LANE_COLORS[lane];
    ctx.beginPath();
    ctx.arc(x, y, btnR, 0, Math.PI * 2);
    ctx.fill();
    const light = Math.max(cue ? cue.near * 0.5 : 0, fx.laneFlash[lane] * 0.45);
    if (light > 0) {
      ctx.fillStyle = `rgba(255,255,255,${light})`;
      ctx.fill();
    }
    ctx.lineWidth = 4;
    ctx.strokeStyle = held[lane] || (cue && cue.near > 0.5) ? "#FFFFFF" : "rgba(255,255,255,0.55)";
    ctx.beginPath();
    ctx.arc(x, y, btnR - 2, 0, Math.PI * 2);
    ctx.stroke();
    drawInstrument(ctx, lane, x, y, btnR * 1.6, fx.members[lane].punch);

    if (cue && beginner && cue.near > 0.3) {
      const label = cue.hold ? "按住！" : "按！";
      const by = g.judgeY;
      ctx.font = `800 20px ${FONT}`;
      const bw = ctx.measureText(label).width + 22;
      ctx.fillStyle = "#FFFFFF";
      ctx.beginPath();
      ctx.roundRect(x - bw / 2, by - 15, bw, 30, 15);
      ctx.fill();
      ctx.fillStyle = "#24305E";
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillText(label, x, by + 1);
    }
  }
}

/** 判定字（線和按鈕中間，不會蓋住還沒按的星星）與倒數 */
export function drawCalls(ctx: Ctx, g: Geometry, run: Run, fx: Fx) {
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.lineJoin = "round";
  fx.texts.forEach((tx, lane) => {
    if (tx.age >= TEXT_LIFE) return;
    const k = tx.age / TEXT_LIFE;
    const info = JUDGE_TEXT[tx.j];
    const pop = 1 + 0.3 * Math.max(0, 1 - k * 5);
    ctx.globalAlpha = 1 - k * k * k;
    ctx.font = `800 ${Math.min(26, g.laneW * 0.2) * pop}px ${FONT}`;
    ctx.lineWidth = 6;
    ctx.strokeStyle = "rgba(20,12,50,0.75)";
    ctx.strokeText(info.text, laneX(g, lane), g.judgeY);
    ctx.fillStyle = info.color;
    ctx.fillText(info.text, laneX(g, lane), g.judgeY);
  });
  ctx.globalAlpha = 1;

  const label = countdownLabel(run.songTime, run.chart);
  if (!label) return;
  const cx = g.lanesLeft + g.lanesW / 2;
  const cy = (g.fieldTop + g.lineY) / 2;
  const k = (run.songTime - (run.chart.firstNoteTime - 4 * run.chart.secPerBeat)) / run.chart.secPerBeat;
  const frac = k - Math.floor(k);
  ctx.font = `800 ${(label === "開始！" ? 64 : 96) * (1.25 - 0.25 * Math.min(1, frac * 3))}px ${FONT}`;
  ctx.lineWidth = 10;
  ctx.strokeStyle = "rgba(20,12,50,0.7)";
  ctx.strokeText(label, cx, cy);
  ctx.fillStyle = label === "開始！" ? "#FFE082" : "#FFFFFF";
  ctx.fillText(label, cx, cy);
}

function flame(ctx: Ctx, x: number, y: number, s: number, on: boolean) {
  const drop = (k: number, color: string) => {
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.moveTo(x, y + s * 0.5 - s * k);
    ctx.quadraticCurveTo(x + s * 0.62 * k, y + s * 0.5 - s * 0.42 * k, x + s * 0.3 * k, y + s * 0.5);
    ctx.quadraticCurveTo(x, y + s * 0.62, x - s * 0.3 * k, y + s * 0.5);
    ctx.quadraticCurveTo(x - s * 0.62 * k, y + s * 0.5 - s * 0.42 * k, x, y + s * 0.5 - s * k);
    ctx.fill();
  };
  drop(1.15, on ? "#FF7A3D" : "rgba(255,255,255,0.22)");
  if (on) drop(0.6, "#FFE082");
}

/** 歌名、進度條、熱度與分數：排在返回鍵和暫停鍵中間 */
export function drawHud(ctx: Ctx, g: Geometry, run: Run, fx: Fx) {
  const { hudLeft, hudRight, hudTop } = g;
  const cx = (hudLeft + hudRight) / 2;
  const barW = Math.max(40, hudRight - hudLeft);
  ctx.fillStyle = "rgba(20,12,50,0.55)";
  ctx.beginPath();
  ctx.roundRect(hudLeft, hudTop, barW, HUD_H, 18);
  ctx.fill();
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.font = `800 17px ${FONT}`;
  ctx.fillStyle = "#FFFFFF";
  ctx.fillText(run.song.title, cx, hudTop + 16, barW - 20);
  ctx.fillStyle = "rgba(255,255,255,0.25)";
  ctx.beginPath();
  ctx.roundRect(hudLeft + 14, hudTop + 29, barW - 28, 7, 3.5);
  ctx.fill();
  ctx.fillStyle = "#FFCA3A";
  ctx.beginPath();
  ctx.roundRect(hudLeft + 14, hudTop + 29, Math.max(7, (barW - 28) * songProgress(run.songTime, run.chart)), 7, 3.5);
  ctx.fill();
  // 熱度：三把火，舞台越熱亮越多
  const level = heatLevel(fx.heat);
  for (let i = 0; i < 3; i++) flame(ctx, hudLeft + 23 + i * 18, hudTop + 49, 14, i < level);

  if (run.scoreShown !== run.state.score) {
    run.scoreShown = run.state.score;
    run.scoreText = run.state.score.toLocaleString();
  }
  ctx.textAlign = "right";
  ctx.font = `800 18px ${FONT}`;
  ctx.fillStyle = "#FFE9A8";
  ctx.fillText(run.scoreText, hudRight - 14, hudTop + 50);
  ctx.textAlign = "center";
}

/** 連擊里程碑的大字 */
export function drawBanner(ctx: Ctx, g: Geometry, fx: Fx) {
  if (!fx.banner) return;
  const k = fx.banner.age;
  const scale = k < 0.2 ? 0.6 + (k / 0.2) * 0.6 : 1.2 - Math.min(0.2, (k - 0.2) * 0.8);
  const x = g.stage.x + g.stage.w / 2;
  // 在 HUD 下面、樂手頭上
  const y = Math.max(g.hudTop + 88, g.animalY - g.animalSize * 0.75);
  ctx.globalAlpha = k > 0.8 ? Math.max(0, 1 - (k - 0.8) / 0.3) : 1;
  ctx.font = `800 ${Math.round(34 * scale)}px ${FONT}`;
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.lineJoin = "round";
  ctx.lineWidth = 8;
  ctx.strokeStyle = "#5E41BE";
  ctx.strokeText(fx.banner.text, x, y);
  ctx.fillStyle = "#FFE082";
  ctx.fillText(fx.banner.text, x, y);
  ctx.globalAlpha = 1;
}
