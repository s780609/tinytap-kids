/**
 * 把釣魚池的模擬狀態畫到 Canvas：背景、魚、釣竿與釣線、掛在鉤子上的魚、天氣和特效。
 */

import type { BaitId } from "@/lib/fishing/bait";
import type { Effect, WeatherParticle } from "@/lib/fishing/effects";
import { drawSize } from "@/lib/fishing/fishSize";
import { getCatchType } from "@/lib/fishing/fishingLogic";
import type { PondLayout } from "@/lib/fishing/layout";
import type { PondSim } from "@/lib/fishing/pondSim";
import type { Scene } from "@/lib/fishing/scenes";
import { drawBait } from "./BaitIcon";
import { drawCatch } from "./CatchIcon";
import { clipWater, drawEffects, drawRod, drawSurface, drawTint, drawWater, drawWeather, paintBackdrop } from "./drawPond";

/** 畫面這一格需要、但不屬於模擬的東西 */
export interface PondView {
  scene: Scene;
  effects: Effect[];
  weather: WeatherParticle[];
  /** 釣上來的東西要飛去哪（水桶或草地，px） */
  flyX: number;
  flyY: number;
  bait: BaitId;
  /** 收線時畫面往上移了多少（px），魚才不會被捲線輪蓋住 */
  lift: number;
  /** 多久沒丟竿了（秒）：太久就在水面上畫一圈圈，提示點這裡 */
  idleFor: number;
}

/** 幾秒沒丟竿就提示 */
const HINT_AFTER = 5;

// 背景（草地、池水、石頭）不會動，畫一次存起來
let backdrop: HTMLCanvasElement | null = null;
let backdropKey = "";

function getBackdrop(layout: PondLayout, dpr: number, scene: Scene): HTMLCanvasElement {
  const key = `${layout.w}x${layout.h}@${dpr}:${scene.id}:${layout.grass.x},${layout.grass.y}`;
  if (!backdrop) backdrop = document.createElement("canvas");
  if (backdropKey !== key) {
    backdrop.width = Math.round(layout.w * dpr);
    backdrop.height = Math.round(layout.h * dpr);
    const bctx = backdrop.getContext("2d");
    if (bctx) {
      bctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      paintBackdrop(bctx, layout, scene);
    }
    backdropKey = key;
  }
  return backdrop;
}

/** 一圈一圈往外擴的圓（提示點這裡、魚上鉤的地方） */
function drawPulse(ctx: CanvasRenderingContext2D, x: number, y: number, r: number, time: number, color: string) {
  ctx.save();
  ctx.strokeStyle = color;
  ctx.lineWidth = 4;
  for (let i = 0; i < 2; i++) {
    const t = (time * 0.9 + i * 0.5) % 1;
    ctx.globalAlpha = 1 - t;
    ctx.beginPath();
    ctx.ellipse(x, y, r * (0.35 + t * 0.9), r * (0.35 + t * 0.9) * 0.62, 0, 0, Math.PI * 2);
    ctx.stroke();
  }
  ctx.restore();
}

/** 水裡的影子，魚看起來才是浮在池底上面 */
function drawShadow(ctx: CanvasRenderingContext2D, x: number, y: number, size: number) {
  ctx.fillStyle = "rgba(0,24,60,0.16)";
  ctx.beginPath();
  ctx.ellipse(x, y + size * 0.62, size * 0.42, size * 0.13, 0, 0, Math.PI * 2);
  ctx.fill();
}

// 每一格共用的暫存點，不另外配置物件
const tip = { x: 0, y: 0 };

export function drawScene(
  ctx: CanvasRenderingContext2D,
  layout: PondLayout,
  dpr: number,
  sim: PondSim,
  view: PondView
) {
  const { w, h, pond, fishScale: k } = layout;
  const { scene } = view;
  const time = sim.time;
  const shake = sim.shake;
  const sx = shake ? (Math.random() - 0.5) * 2 * shake : 0;
  const sy = shake ? (Math.random() - 0.5) * 2 * shake : 0;
  ctx.setTransform(dpr, 0, 0, dpr, sx * dpr, (sy - view.lift) * dpr);
  if (shake || view.lift > 0) {
    // 晃動、往上移的時候邊緣會露出上一幀，先整片蓋掉
    ctx.fillStyle = scene.grass;
    ctx.fillRect(-20, -20, w + 40, h + view.lift + 40);
  }
  ctx.drawImage(getBackdrop(layout, dpr, scene), 0, 0, w, h);

  const p = sim.phase;
  const hooked = sim.hooked;

  // 水裡的東西不會游到岸上
  ctx.save();
  clipWater(ctx, layout);
  drawWater(ctx, layout, scene, time);
  // 魚與雜物（上鉤的那隻另外畫在鉤子上）；大小跟著體長
  for (const s of sim.swimmers) {
    if (s === hooked) continue;
    const type = getCatchType(s.kind);
    const x = pond.x + s.x * pond.w;
    const y = pond.y + s.y * pond.h;
    const size = drawSize(s) * k;
    const flip = s.dir === 1 && !type.isJunk;
    drawShadow(ctx, x, y, size);
    ctx.save();
    ctx.translate(x, y);
    // 平常身體輕輕擺，被點到跳起來時轉一圈
    if (s.jumpT !== undefined) ctx.rotate(Math.sin(s.jumpT * Math.PI) * (flip ? 0.6 : -0.6));
    else if (!type.isJunk) ctx.rotate(Math.sin(time * 5 + s.baseY * 40) * 0.05);
    drawCatch(ctx, type.kind, 0, 0, size, flip, type.glow);
    ctx.restore();
  }
  drawEffects(ctx, view.effects, "water");
  ctx.restore();
  drawSurface(ctx, layout, scene, time);

  if (p === "idle" && view.idleFor > HINT_AFTER) {
    drawPulse(ctx, pond.x + pond.w * 0.45, pond.y + pond.h * 0.45, 46 * k, time, "#FFFFFF");
  }

  // 釣竿（上鉤時往鉤子的方向彎）
  const hookX = pond.x + sim.hook.x * pond.w;
  const hookY = pond.y + sim.hook.y * pond.h;
  const pulling = p === "hooked" || p === "landing";
  drawRod(
    ctx,
    layout.rodBase,
    layout.rodTip,
    pulling ? hookX : layout.rodTip.x,
    pulling ? hookY : layout.rodTip.y + 50,
    sim.bend,
    tip
  );

  // 釣線與鉤子
  let hx: number;
  let hy: number;
  if (p === "idle") {
    hx = tip.x + Math.sin(time * 1.6) * 5;
    hy = tip.y + 34 * k;
  } else if (p === "casting") {
    const t = sim.hook.t;
    const ease = 1 - (1 - t) ** 2;
    const fx = pond.x + sim.hook.fromX * pond.w;
    const fy = pond.y + sim.hook.fromY * pond.h;
    hx = fx + (hookX - fx) * ease;
    hy = fy + (hookY - fy) * ease - Math.sin(t * Math.PI) * Math.min(120, pond.h * 0.35);
  } else {
    hx = hookX;
    hy = hookY;
    if (p === "waiting") hy += Math.sin(time * 4) * 3;
  }
  if (p === "hooked") drawPulse(ctx, hx, hy, 60 * k, time * 1.6, "#FFF3C0");
  // 咬餌時浮標被拉下去、抖動
  const dip = sim.dip;
  const r = 7 * k;
  const bobY = hy - 14 * k + dip * 12 * k + Math.sin(time * 22) * dip * 4;
  ctx.strokeStyle = "rgba(255,255,255,0.95)";
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(tip.x, tip.y);
  if (pulling) {
    ctx.lineTo(hx, bobY);
  } else {
    // 沒拉緊的時候線垂一點
    ctx.quadraticCurveTo((tip.x + hx) / 2, Math.max(tip.y, bobY) + (p === "waiting" ? 24 : 0), hx, bobY);
  }
  ctx.stroke();
  // 浮標
  ctx.lineWidth = 1.5;
  ctx.strokeStyle = "rgba(36,48,94,0.35)";
  ctx.fillStyle = "#FFFFFF";
  ctx.beginPath();
  ctx.arc(hx, bobY, r, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = "#F2545B";
  ctx.beginPath();
  ctx.arc(hx, bobY, r, Math.PI, 0);
  ctx.fill();
  // 魚還沒咬之前，鉤子和餌看得見
  if (!pulling) {
    ctx.strokeStyle = "#7C89A8";
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.moveTo(hx, hy - 6);
    ctx.lineTo(hx, hy + 4);
    ctx.arc(hx - 4, hy + 4, 4, 0, Math.PI);
    ctx.stroke();
    drawBait(ctx, view.bait, hx - 3, hy + 13 * k, 24 * k);
  }

  // 上鉤 / 收線中的魚跟著鉤子
  if (hooked && pulling) {
    const type = getCatchType(hooked.kind);
    const size = drawSize(hooked) * k * (1 + sim.puff * 0.7);
    const l = sim.landing;
    if (p === "landing" && (l.stage === "toTarget" || l.stage === "toPond")) {
      // 沿弧線飛向水桶（垃圾飛到回收桶旁），或飛回池塘
      const toPond = l.stage === "toPond";
      const tx = toPond ? pond.x + l.nx * pond.w : view.flyX;
      const ty = toPond ? pond.y + l.ny * pond.h : view.flyY;
      const ease = 1 - (1 - l.t) ** 3;
      const fx = layout.rodTip.x;
      const fy = layout.rodTip.y;
      const cx = (fx + tx) / 2;
      const cy = Math.min(fy, ty) - 120;
      const a = (1 - ease) * (1 - ease);
      const b = 2 * (1 - ease) * ease;
      const c = ease * ease;
      const x = a * fx + b * cx + c * tx;
      const y = a * fy + b * cy + c * ty;
      ctx.save();
      ctx.translate(x, y);
      ctx.rotate(ease * Math.PI * 2 * (tx < fx ? -1 : 1));
      drawCatch(ctx, type.kind, 0, 0, size * (1 - ease * (toPond ? 0.15 : 0.55)), false, type.glow);
      ctx.restore();
    } else if (p === "landing" && l.stage === "show") {
      // 掛在竿尖扭來扭去，放大一點讓小朋友看清楚
      ctx.save();
      ctx.translate(hx, hy + 20);
      ctx.rotate(Math.sin(time * 6) * 0.25);
      drawCatch(ctx, type.kind, 0, 0, size * 1.3, false, type.glow);
      ctx.restore();
    } else {
      // 被拉著走：頭朝竿尖，尾巴一直甩（垃圾只會晃）
      const x = p === "landing" ? hx : pond.x + hooked.x * pond.w;
      const y = p === "landing" ? hy + 14 : pond.y + hooked.y * pond.h + 10;
      const right = layout.rodTip.x > x;
      const lean = Math.atan2(layout.rodTip.y - y, Math.abs(layout.rodTip.x - x)) * 0.5;
      const wag = Math.sin(time * (type.reaction === "strong" ? 20 : 14)) * 0.16;
      ctx.save();
      ctx.translate(x, y);
      ctx.rotate(type.isJunk ? wag : (right ? lean : -lean) + wag);
      drawCatch(ctx, type.kind, 0, 0, size, right && !type.isJunk, type.glow);
      ctx.restore();
    }
  }

  drawEffects(ctx, view.effects, "air");
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  drawTint(ctx, w, h, scene);
  drawWeather(ctx, scene, view.weather);
}
