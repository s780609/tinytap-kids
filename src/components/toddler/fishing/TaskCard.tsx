"use client";

import { isTaskDone, taskText, type FishingTask } from "@/lib/fishing/fishingTasks";
import { CatchIcon } from "./CatchIcon";

interface TaskCardProps {
  task: FishingTask;
  /** 已經完成幾個任務 */
  stars: number;
  /** 卡片最寬可以多寬（px），窄螢幕才不會蓋到旁邊的圖鑑按鈕 */
  maxWidth: number;
  onSpeak: () => void;
}

const DIM: React.CSSProperties = { filter: "grayscale(1)", opacity: 0.3 };

/** 任務卡：要釣的東西排成一排，釣到一個亮一個；點一下再唸一次 */
export default function TaskCard({ task, stars, maxWidth, onSpeak }: TaskCardProps) {
  const done = isTaskDone(task);
  return (
    <button
      type="button"
      aria-label={`任務：${taskText(task)}`}
      onClick={onSpeak}
      className={`fixed top-3 right-20 z-30 rounded-2xl py-1.5 shadow-md backdrop-blur select-none animate-bounce-in ${
        maxWidth < 150 ? "px-2" : "px-3"
      } ${done ? "bg-[#FFF8E1]" : "bg-white/85"}`}
      style={{ maxWidth }}
    >
      <div className={`font-black text-[#FF8A65] whitespace-nowrap ${maxWidth < 150 ? "text-xs" : "text-sm"}`}>
        {done ? "✅ 完成！" : `${maxWidth < 125 ? "" : "🎯 "}${taskText(task)}`}
      </div>
      <div className="flex justify-center items-center gap-0.5 mt-0.5 h-8">
        {Array.from({ length: task.need }).map((_, i) => {
          const got = i < task.got;
          if (task.target === "junk") {
            return (
              <span key={i} className="text-2xl leading-none" style={got ? undefined : DIM}>
                🗑️
              </span>
            );
          }
          if (task.target === "big") {
            // 大魚：畫大一點的魚
            return <CatchIcon key={i} kind="koi" size={34} style={got ? undefined : DIM} />;
          }
          if (task.target === "variety") {
            // 不同的魚：釣到哪一種就亮哪一種，還沒釣到的是問號
            const seen = task.seen?.[i];
            return seen ? (
              <CatchIcon key={i} kind={seen} size={28} />
            ) : (
              <span
                key={i}
                className="w-7 h-7 rounded-full bg-gray-200 text-gray-400 font-black text-base flex items-center justify-center"
              >
                ？
              </span>
            );
          }
          return <CatchIcon key={i} kind={task.target} size={28} style={got ? undefined : DIM} />;
        })}
      </div>
      {stars > 0 && (
        <span
          className="absolute -bottom-2 -left-2 min-w-7 h-6 px-1.5 rounded-full bg-white text-[#EF6C00] text-xs font-black flex items-center justify-center shadow"
          aria-label={`${stars} 顆星星`}
        >
          ⭐{stars}
        </span>
      )}
    </button>
  );
}
