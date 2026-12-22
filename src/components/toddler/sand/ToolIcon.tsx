"use client";

import { useEffect, useRef } from "react";
import { TOOL_PROFILES } from "@/lib/sand/sandGrid";
import { TOY_SIZES, type ToyKind } from "@/lib/sand/sandToys";
import {
  drawCloud,
  drawCrab,
  drawMold,
  drawPail,
  drawShovel,
  drawSun,
  drawToy,
  drawWateringCan,
} from "./sandSprites";

/** 圖都畫在 48 × 48 的格子裡 */
const BOX = 48;

function drawWaveIcon(ctx: CanvasRenderingContext2D) {
  ctx.lineCap = "round";
  ctx.fillStyle = "#3D8BFD";
  ctx.beginPath();
  ctx.moveTo(2, 42);
  ctx.lineTo(2, 34);
  ctx.bezierCurveTo(6, 12, 24, 4, 38, 12);
  ctx.bezierCurveTo(46, 17, 45, 28, 37, 28);
  ctx.bezierCurveTo(31, 28, 30, 21, 35, 19);
  ctx.bezierCurveTo(26, 17, 21, 28, 30, 35);
  ctx.quadraticCurveTo(38, 39, 46, 36);
  ctx.lineTo(46, 42);
  ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = "#fff";
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(8, 32);
  ctx.bezierCurveTo(12, 18, 23, 11, 34, 13);
  ctx.stroke();
}

function drawIcon(ctx: CanvasRenderingContext2D, id: string) {
  if (id === "hand") drawShovel(ctx, 17, 31, 11.5);
  else if (id === "pour" || id === "dye") drawPail(ctx, 24, 25, 38, id === "dye");
  else if (id === "water") {
    ctx.save();
    ctx.translate(48, 31);
    ctx.scale(0.62, 0.62);
    ctx.rotate(-0.25);
    drawWateringCan(ctx, 0, 0);
    ctx.restore();
  } else if (id === "wave") drawWaveIcon(ctx);
  else if (id === "sun") {
    ctx.save();
    ctx.translate(24, 24);
    ctx.scale(0.33, 0.33);
    drawSun(ctx, 0, 0, 0, 0.8);
    ctx.restore();
  } else if (id === "rain") {
    drawCloud(ctx, 10, 22, 0.7, 0.45);
    ctx.strokeStyle = "#3D8BFD";
    ctx.lineWidth = 3.5;
    ctx.lineCap = "round";
    ctx.beginPath();
    for (const [x, y] of [[13, 37], [24, 40], [35, 37]]) {
      ctx.moveTo(x + 1, y - 2);
      ctx.lineTo(x - 1, y + 4);
    }
    ctx.stroke();
  } else if (id === "crab") drawCrab(ctx, 24, 38, 28, 0.6, 0);
  else {
    const mold = TOOL_PROFILES.find((t) => t.id === id);
    if (mold) {
      const w = mold.halfWidth * 2 + 16;
      const h = mold.bodyHeight + 18;
      const k = Math.min(44 / w, 42 / h);
      ctx.save();
      ctx.translate(24, 24 + (h * k) / 2 - 1);
      ctx.scale(k, k);
      // 凹槽裡放沙，才看得出倒出來會是什麼形狀
      ctx.fillStyle = "#E9CB96";
      ctx.fillRect(-mold.halfWidth, -mold.bodyHeight + 4, mold.halfWidth * 2, mold.bodyHeight - 4 + mold.profile(0) * (mold.id === "flat" ? 1 : 0));
      drawMold(ctx, mold, 0, 0, 8);
      ctx.restore();
    } else {
      const kind = id as ToyKind;
      const { halfW, height } = TOY_SIZES[kind];
      const k = Math.min(38 / (halfW * 2 + 1), 38 / height);
      drawToy(ctx, kind, 24, 24 + (height * k) / 2, (halfW * 2 + 1) * k, height * k, 0);
    }
  }
}

/** 工具的圖：跟沙盤裡拿出來的長得一樣 */
export default function ToolIcon({ id, size = 40 }: { id: string; size?: number }) {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const ctx = ref.current?.getContext("2d");
    if (!ctx) return;
    ctx.setTransform(2, 0, 0, 2, 0, 0);
    ctx.clearRect(0, 0, BOX, BOX);
    drawIcon(ctx, id);
  }, [id]);
  return <canvas ref={ref} width={BOX * 2} height={BOX * 2} style={{ width: size, height: size }} aria-hidden />;
}
