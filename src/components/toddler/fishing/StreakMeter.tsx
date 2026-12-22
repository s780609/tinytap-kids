"use client";

import { STREAK_GOAL, streakPips } from "@/lib/fishing/streak";
import { CatchIcon } from "./CatchIcon";

const DIM: React.CSSProperties = { filter: "grayscale(1)", opacity: 0.35 };

/** 連續釣到的格子：每釣到一次亮一條金色小魚，湊滿就有稀有朋友游進來 */
export default function StreakMeter({ streak, x, y, hidden }: { streak: number; x: number; y: number; hidden: boolean }) {
  if (streak <= 0 || hidden) return null;
  const lit = streakPips(streak);
  return (
    // 每多一次就重新彈一下
    <div
      key={streak}
      role="img"
      aria-label={`連續釣到 ${streak} 次`}
      className="absolute z-20 pointer-events-none"
      style={{ left: x, top: y, transform: "translate(-50%, -50%)" }}
    >
      <div className={`fishing-streak animate-bounce-in ${lit === STREAK_GOAL ? "bg-[#FFCA3A]" : "bg-white"}`}>
        {Array.from({ length: STREAK_GOAL }, (_, i) => (
          <CatchIcon key={i} kind="goldfish" size={22} style={i < lit ? undefined : DIM} />
        ))}
      </div>
    </div>
  );
}
