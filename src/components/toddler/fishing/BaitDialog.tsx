"use client";

import { Icon, Star } from "@/components/ui/icons";
import { Sheet } from "@/components/ui/kit";
import { toneVars } from "@/components/ui/tones";
import { BAITS, baitFans, isUnlocked, type Bait, type BaitId } from "@/lib/fishing/bait";
import type { CatchKind } from "@/lib/fishing/fishingLogic";
import { BaitIcon } from "./BaitIcon";
import { CatchIcon } from "./CatchIcon";

interface BaitDialogProps {
  current: BaitId;
  stars: number;
  /** 選了一種已經解鎖的餌 */
  onPick: (bait: Bait) => void;
  /** 點了還沒解鎖的餌 */
  onLocked: (bait: Bait) => void;
  onClose: () => void;
}

const LOCKED: React.CSSProperties = { filter: "grayscale(1)", opacity: 0.4 };

/** 餌盒：選要用哪一種餌，旁邊畫出誰喜歡吃；還沒解鎖的寫要幾顆星星 */
export default function BaitDialog({ current, stars, onPick, onLocked, onClose }: BaitDialogProps) {
  return (
    <Sheet title="要用什麼餌？" onClose={onClose} wide>
      <p className="flex items-center gap-1 font-black text-ink/65 mb-3">
        <Star on size={24} />
        <span className="text-ink text-lg">{stars}</span>
        <span className="ml-1 text-sm">完成任務就會拿到星星</span>
      </p>
      <div className="grid gap-2.5 sm:grid-cols-2">
        {BAITS.map((bait) => {
          const unlocked = isUnlocked(bait, stars);
          const selected = bait.id === current;
          // 磁鐵吸的是垃圾
          const fans: CatchKind[] = bait.id === "magnet" ? [...baitFans(bait).slice(0, 3), "tire", "can"] : baitFans(bait).slice(0, 5);
          return (
            <button
              key={bait.id}
              type="button"
              aria-pressed={selected}
              onClick={() => (unlocked ? onPick(bait) : onLocked(bait))}
              className="toy fishing-bait"
              style={toneVars(selected ? "green" : "white")}
            >
              <span className="fishing-bait-art">
                <BaitIcon id={bait.id} size={46} style={unlocked ? undefined : LOCKED} />
              </span>
              <span className="flex-1 min-w-0">
                <span className="block font-black text-lg leading-tight">{bait.label}</span>
                {bait.likes === null ? (
                  <span className="text-sm font-bold opacity-80">大家都愛吃</span>
                ) : (
                  <span className={`flex w-max rounded-full px-1 ${selected ? "bg-white" : ""}`}>
                    {fans.map((k) => (
                      <CatchIcon key={k} kind={k} size={28} style={unlocked ? undefined : LOCKED} />
                    ))}
                  </span>
                )}
              </span>
              {selected && <Icon name="check" size={28} />}
              {!unlocked && (
                <span className="flex items-center gap-1 font-black">
                  <Icon name="lock" size={20} />
                  <Star on size={20} />
                  {bait.stars}
                </span>
              )}
            </button>
          );
        })}
      </div>
    </Sheet>
  );
}
