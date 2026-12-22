"use client";

import { useEffect, useRef } from "react";
import type { Rgb } from "@/lib/drawing/color";
import { rgbCss } from "@/lib/drawing/color";
import {
  drawBubble,
  drawCrayon,
  drawCurve,
  inkRgb,
  RAINBOW,
  sprayGlitter,
  type BrushKind,
  type Ink,
} from "./brushes";
import { SIZES, STAMPS } from "./palette";

const BRUSHES: { kind: BrushKind; label: string }[] = [
  { kind: "pen", label: "彩色筆" },
  { kind: "crayon", label: "蠟筆" },
  { kind: "spray", label: "亮粉" },
  { kind: "bubble", label: "泡泡" },
];

const PREVIEW_W = 68;
const PREVIEW_H = 34;

/** 用真的筆刷畫一小撇，看圖就知道這枝筆畫起來長什麼樣 */
function BrushPreview({ kind, ink }: { kind: BrushKind; ink: Ink }) {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const ctx = ref.current?.getContext("2d");
    if (!ctx) return;
    ctx.setTransform(2, 0, 0, 2, 0, 0);
    ctx.clearRect(0, 0, PREVIEW_W, PREVIEW_H);
    const at = (t: number) => ({ x: 9 + t * (PREVIEW_W - 18), y: PREVIEW_H / 2 - Math.sin(t * Math.PI * 2) * 8 });
    const N = 24;
    for (let i = 0; i < N; i++) {
      const rgb: Rgb = inkRgb(ink, (i / N) * 330);
      const [a, b] = [at(i / N), at((i + 1) / N)];
      if (kind === "pen") drawCurve(ctx, a, a, b, 9, rgbCss(rgb), false);
      else if (kind === "crayon") drawCrayon(ctx, a, a, b, 11, rgb);
      else if (kind === "spray") sprayGlitter(ctx, a, 8, ink === RAINBOW ? RAINBOW : ink, i * 14, 7);
      else if (i % 5 === 2) drawBubble(ctx, a, 4 + (i % 3) * 2, rgb);
    }
  }, [kind, ink]);
  return <canvas ref={ref} width={PREVIEW_W * 2} height={PREVIEW_H * 2} style={{ width: PREVIEW_W, height: PREVIEW_H }} />;
}

function SizeRow({ size, onSize }: { size: number; onSize: (px: number) => void }) {
  return (
    <div className="flex gap-1.5" role="radiogroup" aria-label="粗細">
      {SIZES.map((s) => (
        <button
          key={s.px}
          type="button"
          role="radio"
          aria-checked={size === s.px}
          aria-label={s.name}
          className="draw-option flex-1 h-14"
          onClick={() => onSize(s.px)}
        >
          <span className="rounded-full bg-ink" style={{ width: Math.min(40, s.px + 2), height: Math.min(40, s.px + 2) }} />
        </button>
      ))}
    </div>
  );
}

/** 工具列上面跳出來的小托盤：這個工具有哪些選擇 */
export default function ToolTray({
  tool,
  ink,
  size,
  stamp,
  onBrush,
  onSize,
  onStamp,
}: {
  tool: "brush" | "eraser" | "stamp";
  /** 現在拿的是哪一枝筆 */
  ink: { kind: BrushKind; color: Ink };
  size: number;
  stamp: string;
  onBrush: (kind: BrushKind) => void;
  onSize: (px: number) => void;
  onStamp: (emoji: string) => void;
}) {
  return (
    <div className="draw-tray">
      {tool === "brush" && (
        <div className="grid grid-cols-4 gap-1.5" role="radiogroup" aria-label="哪一種筆">
          {BRUSHES.map((b) => (
            <button
              key={b.kind}
              type="button"
              role="radio"
              aria-checked={ink.kind === b.kind}
              className="draw-option flex-col gap-0.5 py-1.5 overflow-hidden"
              onClick={() => onBrush(b.kind)}
            >
              <BrushPreview kind={b.kind} ink={ink.color} />
              <span className="text-sm font-black">{b.label}</span>
            </button>
          ))}
        </div>
      )}
      {tool === "stamp" && (
        <div className="grid grid-cols-6 gap-1.5" role="radiogroup" aria-label="哪一個印章">
          {STAMPS.map((s) => (
            <button
              key={s.emoji}
              type="button"
              role="radio"
              aria-checked={stamp === s.emoji}
              aria-label={s.label}
              className="draw-option h-12 text-3xl leading-none"
              onClick={() => onStamp(s.emoji)}
            >
              {s.emoji}
            </button>
          ))}
        </div>
      )}
      <SizeRow size={size} onSize={onSize} />
    </div>
  );
}
