/**
 * 夜市彈珠台的繪圖。不會變的東西（夜空、機身、釘子、格子）先畫成底圖，每一格只貼上去。
 */

import type { TableView } from "@/lib/pinball/camera";
import {
  BALL_R,
  DROP_X,
  DROP_Y,
  FIELD_LEFT,
  FLOOR_Y,
  LANE_X,
  PIN_R,
  PLUNGER_REST_Y,
  SLOT_COUNT,
  SLOT_SCORES,
  SLOT_TOP_Y,
  SLOT_W,
  STAR_PINS,
  TABLE_H,
  TABLE_W,
  type NightMarketTable,
} from "@/lib/pinball/nightMarketPhysics";
import { SLOT_STICKERS, type RoundState } from "@/lib/pinball/nightMarketRewards";
import { makeLayer, putLayer, starPath, type Layer } from "./spaceKit";
import { drawSticker } from "./stickerArt";

export interface NightView extends TableView {
  w: number;
  h: number;
  dpr: number;
  /** 鏡頭上緣的檯面 y（整台看得到時是 0） */
  cam: number;
}

export interface NightPopup {
  x: number;
  y: number;
  text: string;
  t: number;
  /** 大一點、黃色的字（連發、彩虹） */
  big: boolean;
}

/** 每一格會變的畫面效果（不影響物理） */
export interface NightFx {
  time: number;
  /** 剛進球的格子（格子編號 → 時間） */
  slotFlash: Map<number, number>;
  /** 金星釘剛被點亮的時間（索引 → 時間） */
  starFlash: Map<number, number>;
  /** 剛被撞到的釘子：亮一下、彈一圈 */
  pinHits: { x: number; y: number; t: number }[];
  popups: NightPopup[];
  visPull: number;
}

export const createNightFx = (): NightFx => ({
  time: 0,
  slotFlash: new Map(),
  starFlash: new Map(),
  pinHits: [],
  popups: [],
  visPull: 0,
});

export interface NightSprites {
  sky: HTMLCanvasElement;
  table: Layer;
  ball: Layer;
}

const PIN_GLOW = 0.3;
/** 最高分的格子：分數牌用紅字 */
const TOP_SCORE = Math.max(...SLOT_SCORES);
const RAINBOW = ["#F2545B", "#FFCA3A", "#38B36A", "#3D8BFD", "#8465E8"];
/** 檯面上淡淡的圖案：[貼紙, x, y, 大小] */
const DECORATIONS: [string, number, number, number][] = [
  ["balloon", 108, 150, 62],
  ["lantern", 262, 140, 60],
  ["bear", 185, 330, 108],
  ["tanghulu", 78, 446, 62],
  ["lollipop", 292, 446, 62],
];

/** 跑馬燈燈泡的位置（檯面座標）：左邊由下往上、沿頂弧、右邊由上往下 */
const BULBS: [number, number][] = (() => {
  const side: number[] = [];
  for (let y = 245; y < TABLE_H; y += 45) side.push(y);
  const bulbs: [number, number][] = side.map((y) => [5, y]);
  bulbs.reverse();
  for (let i = 0; i <= 20; i++) {
    const a = Math.PI + (Math.PI * i) / 20;
    bulbs.push([200 + 195 * Math.cos(a), 200 + 195 * Math.sin(a)]);
  }
  for (const y of side) bulbs.push([395, y]);
  return bulbs;
})();

/** 夜市的夜空：遠處的燈火，和一串串燈籠 */
function buildSky(view: NightView): HTMLCanvasElement {
  const off = document.createElement("canvas");
  off.width = Math.round(view.w * view.dpr);
  off.height = Math.round(view.h * view.dpr);
  const ctx = off.getContext("2d");
  if (!ctx) return off;
  ctx.setTransform(view.dpr, 0, 0, view.dpr, 0, 0);
  const bg = ctx.createLinearGradient(0, 0, 0, view.h);
  bg.addColorStop(0, "#1A1035");
  bg.addColorStop(1, "#4A2348");
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, view.w, view.h);
  let seed = 11;
  const rand = () => {
    seed = (seed * 1664525 + 1013904223) % 4294967296;
    return seed / 4294967296;
  };
  for (let i = 0; i < 26; i++) {
    const x = rand() * view.w;
    const y = view.h * (0.25 + rand() * 0.75);
    const r = 18 + rand() * 36;
    const g = ctx.createRadialGradient(x, y, 0, x, y, r);
    g.addColorStop(0, i % 2 === 0 ? "rgba(255,183,77,0.2)" : "rgba(255,112,67,0.16)");
    g.addColorStop(1, "rgba(255,183,77,0)");
    ctx.fillStyle = g;
    ctx.fillRect(x - r, y - r, r * 2, r * 2);
  }
  // 橫拿時兩側空著：從檯面往兩邊拉一串燈籠
  if (view.wide) {
    for (const [x0, x1] of [
      [-20, view.ox],
      [view.ox + TABLE_W * view.scale, view.w + 20],
    ]) {
      const sag = view.h * 0.14;
      const y0 = view.h * 0.5;
      ctx.strokeStyle = "rgba(255,226,150,0.35)";
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(x0, y0);
      ctx.quadraticCurveTo((x0 + x1) / 2, y0 + sag * 2, x1, y0);
      ctx.stroke();
      ctx.globalAlpha = 0.5;
      for (const k of [0.3, 0.5, 0.7]) {
        drawSticker(ctx, "lantern", x0 + (x1 - x0) * k, y0 + sag * 4 * k * (1 - k) + 18, 40);
      }
      ctx.globalAlpha = 1;
    }
  }
  return off;
}

/** 機身、檯面、格子、牆與釘子（檯面座標） */
function drawTable(ctx: CanvasRenderingContext2D, table: NightMarketTable) {
  // 黃色機身
  const body = ctx.createLinearGradient(0, 0, 0, TABLE_H);
  body.addColorStop(0, "#FFD54F");
  body.addColorStop(1, "#F9A825");
  ctx.fillStyle = "#B9720E";
  ctx.beginPath();
  ctx.roundRect(-6, -2, TABLE_W + 12, TABLE_H + 12, 20);
  ctx.fill();
  ctx.fillStyle = body;
  ctx.beginPath();
  ctx.roundRect(-6, -8, TABLE_W + 12, TABLE_H + 12, 20);
  ctx.fill();

  // 彩虹邊框：沿著檯面外緣的五條色帶
  ctx.lineWidth = 2.2;
  ctx.lineCap = "butt";
  RAINBOW.forEach((color, k) => {
    const r = 199 - k * 2;
    ctx.strokeStyle = color;
    ctx.beginPath();
    ctx.moveTo(200 - r, TABLE_H);
    ctx.lineTo(200 - r, 200);
    ctx.arc(200, 200, r, Math.PI, Math.PI * 2);
    ctx.lineTo(200 + r, TABLE_H);
    ctx.stroke();
  });

  drawSticker(ctx, "lantern", 34, 42, 54);
  drawSticker(ctx, "lantern", 366, 42, 54);

  // 粉紫色檯面
  ctx.beginPath();
  ctx.moveTo(FIELD_LEFT, TABLE_H);
  ctx.lineTo(FIELD_LEFT, 200);
  ctx.arc(200, 200, 190, Math.PI, Math.PI * 2);
  ctx.lineTo(390, TABLE_H);
  ctx.closePath();
  const field = ctx.createLinearGradient(0, 0, 0, TABLE_H);
  field.addColorStop(0, "#FFC9DC");
  field.addColorStop(1, "#C99BE0");
  ctx.fillStyle = field;
  ctx.fill();

  ctx.save();
  ctx.clip();
  ctx.globalAlpha = 0.28;
  for (const [id, x, y, size] of DECORATIONS) drawSticker(ctx, id, x, y, size);
  ctx.globalAlpha = 1;
  // 發射軌道
  ctx.fillStyle = "rgba(74,20,140,0.3)";
  ctx.fillRect(LANE_X, 170, 390 - LANE_X, TABLE_H - 170);
  // 格子：一格一個顏色，上面擺那一格的獎品
  for (let i = 0; i < SLOT_COUNT; i++) {
    ctx.fillStyle = SLOT_SCORES[i] === TOP_SCORE ? "rgba(255,226,120,0.6)" : i % 2 ? "rgba(255,255,255,0.18)" : "rgba(255,255,255,0.38)";
    ctx.fillRect(FIELD_LEFT + SLOT_W * i, SLOT_TOP_Y, SLOT_W, FLOOR_Y - SLOT_TOP_Y);
    drawSticker(ctx, SLOT_STICKERS[i].id, FIELD_LEFT + SLOT_W * (i + 0.5), SLOT_TOP_Y + 26, 40);
  }
  // 分數牌
  ctx.fillStyle = "#FFF3B8";
  ctx.fillRect(FIELD_LEFT, FLOOR_Y, LANE_X - FIELD_LEFT, TABLE_H - FLOOR_Y);
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.font = '800 20px "TinyTap", sans-serif';
  for (let i = 0; i < SLOT_COUNT; i++) {
    ctx.fillStyle = SLOT_SCORES[i] === TOP_SCORE ? "#C62035" : "#5D3A24";
    ctx.fillText(`${SLOT_SCORES[i]}`, FIELD_LEFT + SLOT_W * (i + 0.5), (FLOOR_Y + TABLE_H) / 2 + 1);
  }
  ctx.restore();

  // 牆
  ctx.lineCap = "round";
  ctx.lineJoin = "round";
  ctx.strokeStyle = "#FFF8E1";
  ctx.lineWidth = 3;
  ctx.beginPath();
  for (const w of table.walls) {
    ctx.moveTo(w.ax, w.ay);
    ctx.lineTo(w.bx, w.by);
  }
  ctx.stroke();

  // 橘色的格子隔板
  ctx.strokeStyle = "#F07F1E";
  ctx.lineWidth = 5;
  ctx.beginPath();
  for (let i = 1; i < SLOT_COUNT; i++) {
    const x = FIELD_LEFT + SLOT_W * i;
    ctx.moveTo(x, SLOT_TOP_Y);
    ctx.lineTo(x, FLOOR_Y);
  }
  ctx.stroke();

  // 金屬釘子（金星釘每一格另外畫，會亮）
  for (const p of table.pins) {
    ctx.fillStyle = "rgba(74,20,140,0.3)";
    ctx.beginPath();
    ctx.arc(p.x + 1.5, p.y + 2.5, PIN_R, 0, Math.PI * 2);
    ctx.fill();
    if (p.star !== undefined) continue;
    const g = ctx.createRadialGradient(p.x - 1.2, p.y - 1.2, 0.4, p.x, p.y, PIN_R);
    g.addColorStop(0, "#FFFFFF");
    g.addColorStop(0.5, "#B0BEC5");
    g.addColorStop(1, "#546E7A");
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(p.x, p.y, PIN_R, 0, Math.PI * 2);
    ctx.fill();
  }
}

/** 尺寸改變時重畫底圖與彈珠的小圖 */
export function buildNightSprites(view: NightView, table: NightMarketTable): NightSprites {
  const pad = 14;
  return {
    sky: buildSky(view),
    table: makeLayer(view, -pad, -pad, TABLE_W + pad * 2, TABLE_H + pad * 2, (ctx) => drawTable(ctx, table)),
    ball: makeLayer(view, -BALL_R - 1, -BALL_R - 1, BALL_R * 2 + 2, BALL_R * 2 + 2, (ctx) => {
      const g = ctx.createRadialGradient(-3, -3, 1, 0, 0, BALL_R);
      g.addColorStop(0, "#FFFFFF");
      g.addColorStop(0.6, "#CFD8DC");
      g.addColorStop(1, "#607D8B");
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(0, 0, BALL_R, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = "rgba(55,71,79,0.6)";
      ctx.lineWidth = 1;
      ctx.stroke();
    }),
  };
}

/** 彩虹彈珠：七彩的球加上一圈閃光 */
function drawRainbowBall(ctx: CanvasRenderingContext2D, x: number, y: number, time: number) {
  ctx.fillStyle = `rgba(255,255,255,${0.35 + Math.sin(time * 10) * 0.15})`;
  ctx.beginPath();
  ctx.arc(x, y, BALL_R + 5, 0, Math.PI * 2);
  ctx.fill();
  for (let i = 0; i < RAINBOW.length; i++) {
    const a0 = time * 6 + (i * Math.PI * 2) / RAINBOW.length;
    ctx.fillStyle = RAINBOW[i];
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.arc(x, y, BALL_R, a0, a0 + (Math.PI * 2) / RAINBOW.length);
    ctx.closePath();
    ctx.fill();
  }
  ctx.fillStyle = "rgba(255,255,255,0.8)";
  ctx.beginPath();
  ctx.arc(x - 3, y - 3, 2.5, 0, Math.PI * 2);
  ctx.fill();
}

export function drawNightFrame(
  ctx: CanvasRenderingContext2D,
  view: NightView,
  table: NightMarketTable,
  round: RoundState,
  fx: NightFx,
  s: NightSprites
) {
  const time = fx.time;
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.drawImage(s.sky, 0, 0);
  const k = view.dpr * view.scale;
  ctx.setTransform(k, 0, 0, k, view.dpr * view.ox, view.dpr * (view.oy - view.cam * view.scale));
  putLayer(ctx, s.table);

  // 跑馬燈：每三顆亮一顆，一直往前跑；彩虹彈珠在跑的時候全部一起閃
  const phase = Math.floor(time * 6);
  const party = table.lucky && Math.floor(time * 8) % 2 === 0;
  for (let i = 0; i < BULBS.length; i++) {
    const [x, y] = BULBS[i];
    const lit = party || (((i - phase) % 3) + 3) % 3 === 0;
    if (lit) {
      ctx.fillStyle = party ? "rgba(255,241,118,0.55)" : "rgba(255,255,255,0.35)";
      ctx.beginPath();
      ctx.arc(x, y, 6.5, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.fillStyle = lit ? (party ? RAINBOW[i % RAINBOW.length] : "#FFFDE7") : "#8D6E63";
    ctx.beginPath();
    ctx.arc(x, y, 3.2, 0, Math.PI * 2);
    ctx.fill();
  }

  // 剛進球的格子閃一下
  for (const [slot, at] of fx.slotFlash) {
    const flash = 1 - (time - at) / 0.5;
    if (flash <= 0) continue;
    ctx.fillStyle = `rgba(255,255,255,${flash * 0.8})`;
    ctx.fillRect(FIELD_LEFT + SLOT_W * slot, SLOT_TOP_Y, SLOT_W, FLOOR_Y - SLOT_TOP_Y);
  }

  // 剛剛那一格外面有一圈框，提醒「再進這一格會更多分」；連發中跳得更明顯
  if (round.lastSlot !== null) {
    const p = (Math.sin(time * 6) + 1) / 2;
    const hot = round.streak >= 2;
    ctx.strokeStyle = hot ? `rgba(242,84,91,${0.6 + p * 0.4})` : `rgba(255,255,255,${0.4 + p * 0.4})`;
    ctx.lineWidth = hot ? 4 : 3;
    ctx.beginPath();
    ctx.roundRect(FIELD_LEFT + SLOT_W * round.lastSlot + 4, SLOT_TOP_Y + 3, SLOT_W - 8, FLOOR_Y - SLOT_TOP_Y - 6, 8);
    ctx.stroke();
  }

  // 被撞到的釘子亮一下
  for (const hit of fx.pinHits) {
    const a = 1 - (time - hit.t) / PIN_GLOW;
    if (a <= 0) continue;
    ctx.globalAlpha = a;
    ctx.fillStyle = "#FFF3B8";
    ctx.beginPath();
    ctx.arc(hit.x, hit.y, PIN_R + 2, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = "#FFFFFF";
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.arc(hit.x, hit.y, PIN_R + 4 + (1 - a) * 12, 0, Math.PI * 2);
    ctx.stroke();
  }
  ctx.globalAlpha = 1;

  // 金星釘：沒亮是淡淡的金星，亮了是會轉的大金星
  for (let i = 0; i < STAR_PINS.length; i++) {
    const [x, y] = STAR_PINS[i];
    const lit = table.starLit[i];
    const at = fx.starFlash.get(i);
    const pop = at !== undefined ? Math.max(0, 1 - (time - at) / 0.5) : 0;
    if (lit) {
      ctx.fillStyle = `rgba(255,235,59,${0.35 + pop * 0.4})`;
      ctx.beginPath();
      ctx.arc(x, y, 16 + pop * 12, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(lit ? time * 2 : 0);
    starPath(ctx, 0, 0, (lit ? 13 : 11) + pop * 7);
    ctx.fillStyle = lit ? "#FFD600" : "rgba(255,214,0,0.5)";
    ctx.fill();
    ctx.strokeStyle = lit ? "#E07A00" : "rgba(230,81,0,0.6)";
    ctx.lineWidth = 1.5;
    ctx.stroke();
    ctx.restore();
    ctx.fillStyle = lit ? "#FFFDE7" : "#FFF59D";
    ctx.beginPath();
    ctx.arc(x, y, PIN_R, 0, Math.PI * 2);
    ctx.fill();
  }

  // 單向門（彈珠進檯面後關上）
  if (table.ball && !table.ball.inLane) {
    const g = table.gate;
    ctx.strokeStyle = "#FFF8E1";
    ctx.lineWidth = 3;
    ctx.lineCap = "round";
    ctx.beginPath();
    ctx.moveTo(g.ax, g.ay);
    ctx.lineTo(g.bx, g.by);
    ctx.stroke();
  }

  // 拉桿：頂板與彈簧（拉越深壓得越扁）；手指拉的那支大把手是 Launcher
  {
    const px = (LANE_X + 390) / 2;
    const tipY = PLUNGER_REST_Y + fx.visPull;
    const baseY = TABLE_H - 4;
    ctx.strokeStyle = "#ECEFF1";
    ctx.lineWidth = 2.5;
    ctx.lineJoin = "round";
    ctx.beginPath();
    ctx.moveTo(px, tipY + 5);
    for (let i = 1; i <= 14; i++) ctx.lineTo(px + (i % 2 === 0 ? -8 : 8), tipY + 5 + ((baseY - tipY - 5) * i) / 14);
    ctx.stroke();
    ctx.fillStyle = "#6D4C41";
    ctx.fillRect(LANE_X + 2, baseY, 390 - LANE_X - 4, 5);
    ctx.fillStyle = "#FFFFFF";
    ctx.beginPath();
    ctx.roundRect(px - 12, tipY, 24, 6, 3);
    ctx.fill();
  }

  // 投珠口：發射軌道上方的小洞，彈珠從這裡掉到拉桿上
  ctx.fillStyle = "#4A148C";
  ctx.beginPath();
  ctx.arc(DROP_X, DROP_Y, BALL_R + 3, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = "#FFD54F";
  ctx.lineWidth = 2.5;
  ctx.stroke();

  // 彈珠：格子裡的和正在跑的
  for (const b of table.settled) putLayer(ctx, s.ball, b.x, b.y);
  if (table.ball) {
    if (table.lucky) drawRainbowBall(ctx, table.ball.x, table.ball.y, time);
    else putLayer(ctx, s.ball, table.ball.x, table.ball.y);
  }

  // 分數跳字
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.lineWidth = 5;
  ctx.lineJoin = "round";
  for (const p of fx.popups) {
    const age = time - p.t;
    ctx.globalAlpha = Math.max(0, 1 - age * age);
    ctx.font = `800 ${p.big ? 34 : 26}px "TinyTap", sans-serif`;
    ctx.strokeStyle = "#6A1B9A";
    ctx.fillStyle = p.big ? "#FFEA00" : "#FFFFFF";
    // 最旁邊的格子也不要被切掉
    const x = Math.max(40, Math.min(350, p.x));
    ctx.strokeText(p.text, x, p.y - age * 30);
    ctx.fillText(p.text, x, p.y - age * 30);
  }
  ctx.globalAlpha = 1;
}

/** 過期的效果拿掉 */
export function pruneNightFx(fx: NightFx) {
  if (fx.popups.length > 0 && fx.time - fx.popups[0].t >= 1) fx.popups = fx.popups.filter((p) => fx.time - p.t < 1);
  if (fx.pinHits.length > 0 && fx.time - fx.pinHits[0].t >= PIN_GLOW) {
    fx.pinHits = fx.pinHits.filter((p) => fx.time - p.t < PIN_GLOW);
  }
}
