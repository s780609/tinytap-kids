"use client";

import { Icon, Star } from "@/components/ui/icons";
import { toneVars } from "@/components/ui/tones";
import { isTaskDone, taskText, type FishingTask } from "@/lib/fishing/fishingTasks";
import type { PondLayout } from "@/lib/fishing/layout";
import type { Scene } from "@/lib/fishing/scenes";
import { CatchIcon } from "./CatchIcon";
import { FishIcon } from "./fishIcons";

const DIM: React.CSSProperties = { filter: "grayscale(1)", opacity: 0.3 };

/** 任務要的東西排成一排，釣到一個亮一個 */
function TaskPips({ task }: { task: FishingTask }) {
  return Array.from({ length: task.need }, (_, i) => {
    const got = i < task.got;
    if (task.target === "junk") return <CatchIcon key={i} kind="can" size={26} style={got ? undefined : DIM} />;
    if (task.target === "big") return <CatchIcon key={i} kind="koi" size={30} style={got ? undefined : DIM} />;
    if (task.target === "variety") {
      // 不同的魚：釣到哪一種就亮哪一種，還沒釣到的是空格子
      const seen = task.seen?.[i];
      return seen ? <CatchIcon key={i} kind={seen} size={26} /> : <span key={i} className="fishing-slot" />;
    }
    return <CatchIcon key={i} kind={task.target} size={26} style={got ? undefined : DIM} />;
  });
}

/** 最上面一排：任務卡（點一下再唸一次）和換天氣 */
export default function TopBar({
  layout,
  task,
  taskKey,
  stars,
  scene,
  onSpeak,
  onScene,
}: {
  layout: PondLayout;
  task: FishingTask | null;
  /** 任務有進展就換一個值，卡片會跳一下 */
  taskKey: number;
  stars: number;
  scene: Scene;
  onSpeak: () => void;
  onScene: () => void;
}) {
  const { x, y, w } = layout.top;
  const done = !!task && isTaskDone(task);
  return (
    <div className="absolute z-30 flex justify-end gap-2" style={{ left: x, top: y, width: w }}>
      {task && (
        <button
          key={taskKey}
          type="button"
          aria-label={`任務：${taskText(task)}`}
          onClick={onSpeak}
          className="toy fishing-task animate-bounce-in"
          style={toneVars(done ? "yellow" : "white")}
        >
          <span className="fishing-task-text">{done ? "完成了！" : taskText(task)}</span>
          <span className="flex items-center justify-center gap-0.5 h-7">
            {done ? <Icon name="check" size={26} /> : <TaskPips task={task} />}
          </span>
          {stars > 0 && (
            <span className="fishing-badge fishing-stars" aria-label={`${stars} 顆星星`}>
              <Star on size={16} />
              {stars}
            </span>
          )}
        </button>
      )}
      <button
        type="button"
        aria-label={`換天氣，現在是${scene.label}`}
        onClick={onScene}
        className="toy shrink-0 w-14 h-14 rounded-full flex items-center justify-center"
        style={toneVars("white")}
      >
        <FishIcon id={scene.id} size={36} />
      </button>
    </div>
  );
}
