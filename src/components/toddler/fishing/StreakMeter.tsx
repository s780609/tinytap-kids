"use client";

import { STREAK_GOAL, streakPips } from "@/lib/fishing/streak";
import { CatchIcon } from "./CatchIcon";

interface StreakMeterProps {
  streak: number;
  /** 中心位置（px） */
  x: number;
  y: number;
  hidden: boolean;
}

const DIM: React.CSSProperties = { filter: "grayscale(1)", opacity: 0.35 };

/** 連續釣到的格子：每釣到一次亮一條金色小魚，湊滿就有稀有朋友游進來 */
export default function StreakMeter({ streak, x, y, hidden }: StreakMeterProps) {
  if (streak <= 0) return null;
  const lit = streakPips(streak);
  const full = lit === STREAK_GOAL;
  return (
    <div
      aria-label={`連續釣到 ${streak} 次`}
      className={`fixed z-20 w-max pointer-events-none transition-opacity ${hidden ? "opacity-0" : ""}`}
      style={{ left: x, top: y, transform: "translate(-50%, -50%)" }}
    >
      {/* 每多一次就重新彈一下 */}
      <div
        key={streak}
        className={`flex items-center gap-0.5 rounded-full px-2 py-0.5 shadow-md animate-bounce-in ${
          full ? "bg-[#FFF8E1] ring-2 ring-[#FFD54F]" : "bg-white/85"
        }`}
      >
        {Array.from({ length: STREAK_GOAL }).map((_, i) => (
          <CatchIcon key={i} kind="goldfish" size={20} style={i < lit ? undefined : DIM} />
        ))}
      </div>
    </div>
  );
}
