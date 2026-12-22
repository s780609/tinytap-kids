"use client";

import { useEffect, useRef } from "react";

/**
 * 把畫在遊戲畫布上的圖（貼紙、樂團的朋友…）也放進介面裡：
 * draw 以圖的中心為原點、邊長 100 作畫，跟遊戲裡用的是同一支函式。
 */
export default function ArtCanvas({
  draw,
  size,
  className = "",
}: {
  /** 請傳固定的函式或用 useCallback，換了才會重畫 */
  draw: (ctx: CanvasRenderingContext2D) => void;
  size: number;
  className?: string;
}) {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const c = ref.current;
    const ctx = c?.getContext("2d");
    if (!c || !ctx) return;
    const px = Math.round(size * Math.min(2, window.devicePixelRatio || 1));
    c.width = px;
    c.height = px;
    ctx.setTransform(px / 100, 0, 0, px / 100, px / 2, px / 2);
    draw(ctx);
  }, [draw, size]);
  return <canvas ref={ref} style={{ width: size, height: size }} className={`shrink-0 ${className}`} aria-hidden />;
}
