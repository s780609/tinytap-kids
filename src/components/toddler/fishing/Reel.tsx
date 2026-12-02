"use client";

import { useRef } from "react";
import { angleDelta } from "@/lib/fishing/fishingLogic";

interface ReelProps {
  /** 輪子中心（px）與直徑 */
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

const FACE =
  "conic-gradient(#FFD54F 0 30deg, #F9A825 30deg 60deg, #FFD54F 60deg 90deg, #F9A825 90deg 120deg, #FFD54F 120deg 150deg, #F9A825 150deg 180deg, #FFD54F 180deg 210deg, #F9A825 210deg 240deg, #FFD54F 240deg 270deg, #F9A825 270deg 300deg, #FFD54F 300deg 330deg, #F9A825 330deg 360deg)";

/**
 * 捲線輪：上鉤時出現，手指在上面畫圈收線。
 * 手指每動一下只改輪子自己的 transform，不讓整個遊戲重新 render。
 */
export default function Reel({ x, y, size, needed, turns, tapMode, onSpin }: ReelProps) {
  const drag = useRef({ pointer: -1, lastAngle: 0 });

  const angleAt = (e: React.PointerEvent<HTMLButtonElement>) => {
    const r = e.currentTarget.getBoundingClientRect();
    return (Math.atan2(e.clientY - (r.top + r.height / 2), e.clientX - (r.left + r.width / 2)) * 180) / Math.PI;
  };

  const turnTo = (el: HTMLButtonElement, accum: number) => {
    el.style.transform = `rotate(${accum}deg)`;
  };

  const onDown = (e: React.PointerEvent<HTMLButtonElement>) => {
    // 已經有一根手指在轉了，其他手指不搶
    if (drag.current.pointer !== -1) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    drag.current.pointer = e.pointerId;
    drag.current.lastAngle = angleAt(e);
    if (tapMode) turnTo(e.currentTarget, onSpin("tap"));
  };

  const onMove = (e: React.PointerEvent<HTMLButtonElement>) => {
    const d = drag.current;
    if (d.pointer !== e.pointerId) return;
    const a = angleAt(e);
    const delta = angleDelta(d.lastAngle, a);
    d.lastAngle = a;
    if (delta !== 0) turnTo(e.currentTarget, onSpin(delta));
  };

  const onUp = (e: React.PointerEvent<HTMLButtonElement>) => {
    if (drag.current.pointer === e.pointerId) drag.current.pointer = -1;
  };

  return (
    <div
      className="fixed z-20 flex flex-col items-center animate-bounce-in"
      style={{ left: x - size / 2, top: y - size / 2, width: size }}
    >
      <button
        type="button"
        aria-label="手指在捲線輪上畫圈"
        onPointerDown={onDown}
        onPointerMove={onMove}
        onPointerUp={onUp}
        onPointerCancel={onUp}
        className="rounded-full shadow-xl border-[6px] border-[#5D4037] relative select-none shrink-0"
        style={{ width: size, height: size, touchAction: "none", background: FACE }}
      >
        <span className="absolute inset-0 flex items-center justify-center">
          <span className="w-10 h-10 rounded-full bg-[#5D4037] block" />
        </span>
        <span className="absolute top-2 left-1/2 -translate-x-1/2 w-6 h-6 rounded-full bg-[#EF5350] border-2 border-white block" />
      </button>
      <div className="flex gap-1.5 mt-2">
        {Array.from({ length: needed }).map((_, i) => (
          <span
            key={i}
            className={`w-4 h-4 rounded-full block border-2 border-white shadow ${
              i < turns ? "bg-[#81C784]" : "bg-gray-300"
            }`}
          />
        ))}
      </div>
      {tapMode && (
        <span className="mt-1 text-xs font-black text-white bg-black/25 rounded-full px-2 whitespace-nowrap">
          點點也可以 👆
        </span>
      )}
    </div>
  );
}
