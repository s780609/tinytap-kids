"use client";

import { useRef } from "react";
import { angleDelta } from "@/lib/fishing/fishingLogic";

interface ReelProps {
  /** 輪子中心（px）與直徑（含外面那圈進度） */
  x: number;
  y: number;
  size: number;
  needed: number;
  turns: number;
  /** 連點模式：點一下也算轉半圈 */
  tapMode: boolean;
  /** 手指轉了 delta 度（或連點了一下）；回傳累積的角度，輪子跟著轉到那裡 */
  onSpin: (delta: number | "tap") => number;
}

/** 進度圈的半徑（圖是 200×200） */
const R = 91;
const LENGTH = 2 * Math.PI * R;
/** 手指離圓心太近時角度會亂跳，這個範圍內不算（px） */
const DEAD_ZONE = 14;

/**
 * 捲線輪：上鉤時出現，手指在上面畫圈收線，外圈的顏色會跟著補滿。
 * 手指每動一下只改輪子和進度圈的 style，不讓整個遊戲重新 render。
 */
export default function Reel({ x, y, size, needed, turns, tapMode, onSpin }: ReelProps) {
  const drag = useRef({ pointer: -1, lastAngle: 0 });
  const wheelRef = useRef<SVGGElement>(null);
  const barRef = useRef<SVGCircleElement>(null);
  const hintRef = useRef<SVGGElement>(null);

  /** 手指相對圓心的角度；太靠近圓心回傳 null */
  const angleAt = (e: React.PointerEvent<HTMLButtonElement>): number | null => {
    const r = e.currentTarget.getBoundingClientRect();
    const dx = e.clientX - (r.left + r.width / 2);
    const dy = e.clientY - (r.top + r.height / 2);
    return Math.hypot(dx, dy) < DEAD_ZONE ? null : (Math.atan2(dy, dx) * 180) / Math.PI;
  };

  const show = (accum: number) => {
    wheelRef.current?.setAttribute("transform", `rotate(${accum} 100 100)`);
    const k = Math.min(1, Math.abs(accum) / (needed * 360));
    barRef.current?.style.setProperty("stroke-dashoffset", String(LENGTH * (1 - k)));
    // 開始轉了就把示範的手收起來
    if (k > 0.08 && hintRef.current) hintRef.current.style.display = "none";
  };

  const onDown = (e: React.PointerEvent<HTMLButtonElement>) => {
    // 已經有一根手指在轉了，其他手指不搶
    if (drag.current.pointer !== -1) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    drag.current.pointer = e.pointerId;
    drag.current.lastAngle = angleAt(e) ?? 0;
    if (tapMode) show(onSpin("tap"));
  };

  const onMove = (e: React.PointerEvent<HTMLButtonElement>) => {
    const d = drag.current;
    if (d.pointer !== e.pointerId) return;
    const a = angleAt(e);
    if (a === null) return;
    const delta = angleDelta(d.lastAngle, a);
    d.lastAngle = a;
    if (delta !== 0) show(onSpin(delta));
  };

  const onUp = (e: React.PointerEvent<HTMLButtonElement>) => {
    if (drag.current.pointer === e.pointerId) drag.current.pointer = -1;
  };

  return (
    <button
      type="button"
      aria-label={`手指在捲線輪上畫圈，還要 ${Math.max(0, needed - turns)} 圈`}
      onPointerDown={onDown}
      onPointerMove={onMove}
      onPointerUp={onUp}
      onPointerCancel={onUp}
      className="fishing-reel animate-bounce-in"
      style={{ left: x - size / 2, top: y - size / 2, width: size, height: size }}
    >
      <svg viewBox="0 0 200 200" className="block w-full h-full overflow-visible" aria-hidden>
        <circle cx="100" cy="104" r="98" fill="#24305E" opacity="0.28" />
        <circle cx="100" cy="100" r="99" fill="#FFFFFF" />
        <circle cx="100" cy="100" r={R} fill="none" stroke="#DCE4F2" strokeWidth="13" />
        <circle
          ref={barRef}
          cx="100"
          cy="100"
          r={R}
          fill="none"
          stroke="#38B36A"
          strokeWidth="13"
          strokeDasharray={LENGTH}
          style={{ strokeDashoffset: LENGTH }}
          transform="rotate(-90 100 100)"
        />
        {/* 一圈一格，看得出來還要轉幾圈 */}
        {Array.from({ length: needed }, (_, i) => (
          <rect key={i} x="98" y="1" width="4" height="16" fill="#FFFFFF" transform={`rotate(${(i * 360) / needed} 100 100)`} />
        ))}
        <g ref={wheelRef}>
          <circle cx="100" cy="103" r="80" fill="#C2801F" />
          <circle cx="100" cy="100" r="80" fill="#FFCA3A" />
          <circle cx="100" cy="100" r="66" fill="none" stroke="#DB9E10" strokeWidth="6" />
          {[0, 60, 120, 180, 240, 300].map((a) => (
            <circle key={a} cx="100" cy="66" r="12" fill="#DB9E10" transform={`rotate(${a + 30} 100 100)`} />
          ))}
          {/* 曲柄和握把：手指抓著紅色的球轉 */}
          <path d="M100 100V45" stroke="#24305E" strokeWidth="14" strokeLinecap="round" />
          <circle cx="100" cy="100" r="17" fill="#24305E" />
          <circle cx="100" cy="100" r="7" fill="#7C89C9" />
          <circle cx="100" cy="47" r="24" fill="#C23540" />
          <circle cx="100" cy="44" r="24" fill="#F2545B" />
          <circle cx="92" cy="36" r="7" fill="#FFFFFF" opacity="0.6" />
        </g>
        <g ref={hintRef} className="fishing-reel-hint">
          <path d="M100 26a74 74 0 0 1 70 51" fill="none" stroke="#24305E" strokeWidth="7" strokeLinecap="round" strokeDasharray="1 13" />
          <path d="M160 68l12 13 6-17z" fill="#24305E" stroke="#24305E" strokeWidth="4" strokeLinejoin="round" />
        </g>
      </svg>
      {tapMode && <span className="fishing-reel-tap">點點也可以</span>}
    </button>
  );
}
