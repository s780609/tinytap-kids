"use client";

import { useEffect, useRef } from "react";
import type { CarDef } from "@/lib/racing/cars";
import type { TrackDef } from "@/lib/racing/constants";
import { paintCarThumb, paintTrackThumb } from "./render";

/** 用畫比賽畫面的同一套圖畫小圖，大小變了（轉方向）就重畫 */
function Thumb<T>({ item, paint, className }: { item: T; paint: (c: HTMLCanvasElement, item: T) => void; className: string }) {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const canvas = ref.current;
    if (!canvas) return;
    const ro = new ResizeObserver(() => paint(canvas, item));
    ro.observe(canvas);
    return () => ro.disconnect();
  }, [item, paint]);
  return <canvas ref={ref} className={`block ${className}`} aria-hidden />;
}

export function TrackThumb({ track }: { track: TrackDef }) {
  return <Thumb item={track} paint={paintTrackThumb} className="w-full h-full" />;
}

export function CarThumb({ car, className = "" }: { car: CarDef; className?: string }) {
  return <Thumb item={car} paint={paintCarThumb} className={className} />;
}

export function Coin({ size = 24 }: { size?: number }) {
  return (
    <svg viewBox="0 0 48 48" width={size} height={size} aria-hidden className="shrink-0">
      <circle cx="24" cy="26" r="20" fill="#DB9E10" />
      <circle cx="24" cy="23" r="20" fill="#FFCA3A" />
      <circle cx="24" cy="23" r="14" fill="none" stroke="#DB9E10" strokeWidth="3" />
      <path d="M24 14l2.7 5.5 6 .9-4.3 4.2 1 6-5.4-2.8-5.4 2.8 1-6-4.3-4.2 6-.9z" fill="#DB9E10" />
    </svg>
  );
}

export function Heart({ on, size = 26 }: { on: boolean; size?: number }) {
  return (
    <svg viewBox="0 0 48 48" width={size} height={size} aria-hidden className="shrink-0">
      <path
        d="M24 42C10 32 4 24 4 16.5 4 10 9 6 14.5 6c4 0 7.5 2.3 9.5 6 2-3.7 5.5-6 9.5-6C39 6 44 10 44 16.5 44 24 38 32 24 42z"
        fill={on ? "#F2545B" : "#D5DBE8"}
      />
      {on && <path d="M12 17c0-3 2-5 4.5-5" stroke="#FFF" strokeWidth="4" strokeLinecap="round" fill="none" opacity="0.7" />}
    </svg>
  );
}

export function Flag({ size = 26 }: { size?: number }) {
  return (
    <svg viewBox="0 0 48 48" width={size} height={size} aria-hidden className="shrink-0">
      <path d="M10 5v39" stroke="#24305E" strokeWidth="5" strokeLinecap="round" />
      <path d="M12 7h30v22H12z" fill="#FFF" stroke="#24305E" strokeWidth="2.5" />
      <path d="M12 7h10v7.3H12zM32 7h10v7.3H32zM22 14.3h10v7.3H22zM12 21.6h10V29H12zM32 21.6h10V29H32z" fill="#24305E" />
    </svg>
  );
}
