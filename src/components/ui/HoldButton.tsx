"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";

/** 要按住多久才算數：寶寶亂拍不會觸發，大人按住就可以 */
const HOLD_MS = 800;
/** 進度環的周長（半徑 25） */
const RING = 2 * Math.PI * 25;

interface HoldButtonProps {
  onHold: () => void;
  /** 給螢幕報讀的說明 */
  label: string;
  /** 太早放開時跳出來的提示 */
  hint: string;
  /** 提示出現在按鈕的哪一邊 */
  hintSide?: "left" | "right";
  children: ReactNode;
  className?: string;
}

/** 按住才有反應的圓鈕（返回、家長設定共用）：外圈慢慢填滿，太早放開會提示要按住 */
export default function HoldButton({ onHold, label, hint, hintSide = "right", children, className = "" }: HoldButtonProps) {
  const [holding, setHolding] = useState(false);
  const [showHint, setShowHint] = useState(false);
  const holdTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const hintTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(
    () => () => {
      if (holdTimer.current) clearTimeout(holdTimer.current);
      if (hintTimer.current) clearTimeout(hintTimer.current);
    },
    []
  );

  const start = () => {
    if (holdTimer.current) clearTimeout(holdTimer.current);
    setHolding(true);
    setShowHint(false);
    holdTimer.current = setTimeout(() => {
      holdTimer.current = null;
      setHolding(false);
      onHold();
    }, HOLD_MS);
  };

  /** 還沒按滿就放開：取消，順便提示要按住 */
  const cancel = (withHint: boolean) => {
    if (!holdTimer.current) return;
    clearTimeout(holdTimer.current);
    holdTimer.current = null;
    setHolding(false);
    if (!withHint) return;
    setShowHint(true);
    if (hintTimer.current) clearTimeout(hintTimer.current);
    hintTimer.current = setTimeout(() => setShowHint(false), 1500);
  };

  return (
    <div className={`relative w-14 h-14 ${className}`}>
      <button
        type="button"
        onPointerDown={start}
        onPointerUp={() => cancel(true)}
        onPointerLeave={() => cancel(false)}
        onPointerCancel={() => cancel(false)}
        // 鍵盤（Enter / 空白鍵）觸發的 click：detail 為 0，直接執行
        onClick={(e) => {
          if (e.detail === 0) onHold();
        }}
        onContextMenu={(e) => e.preventDefault()}
        className={`absolute inset-0 rounded-full bg-white text-ink hold-face flex items-center justify-center select-none cursor-pointer transition-transform ${
          holding ? "scale-90" : ""
        }`}
        style={{ touchAction: "none", WebkitTouchCallout: "none" }}
        aria-label={label}
      >
        <svg className="absolute inset-0 -rotate-90 pointer-events-none" viewBox="0 0 56 56" aria-hidden>
          <circle
            cx="28"
            cy="28"
            r="25"
            fill="none"
            stroke="#FF8A3D"
            strokeWidth="5"
            strokeLinecap="round"
            strokeDasharray={RING}
            strokeDashoffset={holding ? 0 : RING}
            style={{ transition: holding ? `stroke-dashoffset ${HOLD_MS}ms linear` : "none" }}
          />
        </svg>
        {children}
      </button>
      {showHint && (
        <div
          className={`absolute top-1/2 -translate-y-1/2 pointer-events-none ${hintSide === "right" ? "left-16" : "right-16"}`}
        >
          <div className="px-3 py-1.5 rounded-full bg-ink text-white text-sm font-bold whitespace-nowrap animate-bounce-in">{hint}</div>
        </div>
      )}
    </div>
  );
}
