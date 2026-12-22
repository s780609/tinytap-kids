"use client";

import { useEffect, useRef } from "react";
import { BOARD_COLS, BOARD_ROWS, type MachineParts } from "@/lib/sand/machine";
import { BOARD_COLOR, drawBoard, drawPartsBack, drawPartsFront, drawPlank, restingLook } from "./machineSprites";
import type { BuildTool } from "./machineView";

/** 關卡縮圖：直接用真正的盤面縮小 */
export function BoardThumb({ parts }: { parts: MachineParts }) {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const ctx = ref.current?.getContext("2d");
    if (!ctx) return;
    ctx.setTransform(2, 0, 0, 2, 0, 0);
    ctx.clearRect(0, 0, BOARD_COLS, BOARD_ROWS);
    drawBoard(ctx);
    drawPartsBack(ctx, parts);
    drawPartsFront(ctx, parts, restingLook(parts));
  }, [parts]);
  return <canvas ref={ref} width={BOARD_COLS * 2} height={BOARD_ROWS * 2} className="block w-full h-auto rounded-xl" aria-hidden />;
}

const ICON_PARTS: Record<Exclude<BuildTool, "erase" | "plank">, MachineParts> = {
  wheel: { hoppers: [], buckets: [], wheels: [{ x: 20, y: 20, r: 14 }] },
  bucket: { hoppers: [], buckets: [{ x: 20, y: 33, w: 30, h: 25 }] },
  dyer: { hoppers: [], buckets: [], dyers: [{ x: 20, y: 20, w: 28, dye: 1 }] },
};

/** 自己蓋的零件圖示：跟放到盤面上的長得一樣 */
export function PartIcon({ id, size = 40 }: { id: Exclude<BuildTool, "erase">; size?: number }) {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const ctx = ref.current?.getContext("2d");
    if (!ctx) return;
    ctx.setTransform(2.4, 0, 0, 2.4, 0, 0);
    ctx.clearRect(0, 0, 40, 40);
    if (id === "plank") {
      ctx.setTransform(4, 0, 0, 4, 0, 0);
      drawPlank(ctx, { x1: 4, y1: 7, x2: 20, y2: 17 });
      return;
    }
    if (id === "wheel") {
      ctx.fillStyle = BOARD_COLOR;
      ctx.beginPath();
      ctx.arc(20, 20, 18, 0, Math.PI * 2);
      ctx.fill();
    }
    const parts = ICON_PARTS[id];
    drawPartsBack(ctx, parts);
    drawPartsFront(ctx, parts, restingLook(parts));
  }, [id]);
  return <canvas ref={ref} width={96} height={96} style={{ width: size, height: size }} aria-hidden />;
}
