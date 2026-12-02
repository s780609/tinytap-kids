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
import { beginWater, drawEffects, drawRod, drawTint, drawWeather, endWater, paintBackdrop } from "./drawPond";

/** 畫面這一格需要、但不屬於模擬的東西 */
export interface PondView {
  scene: Scene;
  effects: Effect[];
  weather: WeatherParticle[];
  /** 釣上來的東西要飛去哪（水桶或草地，px） */
  flyX: number;
  flyY: number;
  bait: BaitId;
}

// 背景（草地、池水、石頭）不會動，畫一次存起來
let backdrop: HTMLCanvasElement | null = null;
let backdropKey = "";

function getBackdrop(layout: PondLayout, dpr: number, scene: Scene): HTMLCanvasElement {
  const key = `${layout.w}x${layout.h}@${dpr}:${scene.id}:${layout.landscape}`;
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

// 每一格共用的暫存點，不另外配置物件
const tip = { x: 0, y: 0 };

export function drawScene(
  ctx: CanvasRenderingContext2D,
  layout: PondLayout,
  dpr: number,
  sim: PondSim,
  view: PondView
) {
  const { w, h, pond } = layout;
  const { scene } = view;
  const time = sim.time;
  const shake = sim.shake;
  const sx = shake ? (Math.random() - 0.5) * 2 * shake : 0;
  const sy = shake ? (Math.random() - 0.5) * 2 * shake : 0;
  ctx.setTransform(dpr, 0, 0, dpr, sx * dpr, sy * dpr);
  if (shake) {
    // 晃動時邊緣會露出上一幀，先整片蓋掉
    ctx.fillStyle = scene.grass;
    ctx.fillRect(-20, -20, w + 40, h + 40);
  }
  ctx.drawImage(getBackdrop(layout, dpr, scene), 0, 0, w, h);

  const p = sim.phase;
  const hooked = sim.hooked;

  beginWater(ctx, pond, scene, time);
  // 魚與雜物（上鉤的那隻另外畫在鉤子上）；大小跟著體長
  for (const s of sim.swimmers) {
    if (s === hooked) continue;
    const type = getCatchType(s.kind);
    const x = pond.x + s.x * pond.w;
    const y = pond.y + s.y * pond.h;
    const flip = s.dir === 1 && !type.isJunk;
    if (s.jumpT !== undefined) {
      // 跳的時候轉一圈
      ctx.save();
      ctx.translate(x, y);
      ctx.rotate(Math.sin(s.jumpT * Math.PI) * (flip ? 0.6 : -0.6));
      drawCatch(ctx, type.kind, 0, 0, drawSize(s), flip, type.glow);
      ctx.restore();
    } else {
      drawCatch(ctx, type.kind, x, y, drawSize(s), flip, type.glow);
    }
  }
  drawEffects(ctx, view.effects, "water");
  endWater(ctx, pond, scene);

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
    hx = tip.x;
    hy = tip.y + 26;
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
  // 咬餌時浮標被拉下去、抖動
  const dip = sim.dip;
  const bobY = hy - 12 + dip * 10 + Math.sin(time * 22) * dip * 4;
  ctx.strokeStyle = "rgba(255,255,255,0.85)";
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.moveTo(tip.x, tip.y);
  ctx.lineTo(hx, bobY);
  ctx.stroke();
  // 浮標
  ctx.fillStyle = "#EF5350";
  ctx.beginPath();
  ctx.arc(hx, bobY, 6, Math.PI, 0);
  ctx.fill();
  ctx.fillStyle = "#FFFFFF";
  ctx.beginPath();
  ctx.arc(hx, bobY, 6, 0, Math.PI);
  ctx.fill();
  // 鉤子
  ctx.strokeStyle = "#9E9E9E";
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(hx, hy - 6);
  ctx.lineTo(hx, hy + 4);
  ctx.arc(hx - 4, hy + 4, 4, 0, Math.PI);
  ctx.stroke();
  // 魚還沒咬之前，餌掛在鉤子上
  if (p === "idle" || p === "casting" || p === "waiting") drawBait(ctx, view.bait, hx - 3, hy + 13, 22);

  // 上鉤 / 收線中的魚跟著鉤子
  if (hooked && p !== "idle") {
    const type = getCatchType(hooked.kind);
    const size = drawSize(hooked) * (1 + sim.puff * 0.7);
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
      drawCatch(ctx, type.kind, x, y, size * (1 - ease * (toPond ? 0.15 : 0.4)), false, type.glow);
    } else if (p === "landing" && l.stage === "show") {
      // 掛在竿尖扭來扭去，放大一點讓小朋友看清楚
      ctx.save();
      ctx.translate(hx, hy + 20);
      ctx.rotate(Math.sin(time * 6) * 0.25);
      drawCatch(ctx, type.kind, 0, 0, size * 1.3, false, type.glow);
      ctx.restore();
    } else if (p === "landing") {
      drawCatch(ctx, type.kind, hx, hy + 14, size, false, type.glow);
    } else {
      drawCatch(ctx, type.kind, pond.x + hooked.x * pond.w, pond.y + hooked.y * pond.h + 10, size, false, type.glow);
    }
  }

  drawTint(ctx, w, h, scene);
  drawWeather(ctx, scene, view.weather);
  drawEffects(ctx, view.effects, "air");
}
