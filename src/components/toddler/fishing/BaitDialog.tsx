"use client";

import { BAITS, baitFans, isUnlocked, type Bait, type BaitId } from "@/lib/fishing/bait";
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

/** 餌盒：選要用哪一種餌，旁邊畫出誰喜歡吃；還沒解鎖的寫要幾顆星星 */
export default function BaitDialog({ current, stars, onPick, onLocked, onClose }: BaitDialogProps) {
  return (
    <div
      className="fixed inset-0 z-40 flex items-center justify-center bg-black/40 backdrop-blur-sm"
      onClick={onClose}
    >
      <div
        className="bg-white rounded-3xl p-5 shadow-2xl animate-bounce-in w-[380px] max-w-[94vw] max-h-[92vh] overflow-y-auto"
        onClick={(e) => e.stopPropagation()}
      >
        <h2 className="text-2xl font-black text-[#4FC3F7] text-center">🎣 要用什麼餌？</h2>
        <p className="text-center font-bold text-[#FFB74D] mb-3">⭐ {stars} 顆星星（完成任務就有）</p>
        <div className="flex flex-col gap-2">
          {BAITS.map((bait) => {
            const unlocked = isUnlocked(bait, stars);
            const selected = bait.id === current;
            const fans = baitFans(bait).slice(0, 5);
            return (
              <button
                key={bait.id}
                type="button"
                aria-pressed={selected}
                onClick={() => (unlocked ? onPick(bait) : onLocked(bait))}
                className={`rounded-2xl p-2 flex items-center gap-3 text-left active:scale-[0.98] transition-transform border-4 ${
                  selected ? "border-[#81C784] bg-[#F1F8E9]" : unlocked ? "border-transparent bg-[#E1F5FE]" : "border-transparent bg-gray-100"
                }`}
              >
                <BaitIcon
                  id={bait.id}
                  size={52}
                  style={unlocked ? undefined : { filter: "grayscale(1)", opacity: 0.35 }}
                />
                <span className="flex-1 min-w-0">
                  <span className={`block font-black text-lg ${unlocked ? "text-gray-700" : "text-gray-400"}`}>
                    {bait.label}
                    {selected && <span className="ml-2 text-sm text-[#388E3C]">✔ 用這個</span>}
                  </span>
                  <span className="flex items-center gap-0.5 min-h-7">
                    {bait.likes === null ? (
                      <span className="text-sm font-bold text-gray-500">大家都愛吃</span>
                    ) : (
                      <>
                        {fans.map((k) => (
                          <CatchIcon
                            key={k}
                            kind={k}
                            size={28}
                            style={unlocked ? undefined : { filter: "grayscale(1)", opacity: 0.4 }}
                          />
                        ))}
                        {bait.id === "magnet" && (
                          <>
                            <CatchIcon kind="tire" size={28} style={unlocked ? undefined : { filter: "grayscale(1)", opacity: 0.4 }} />
                            <CatchIcon kind="can" size={28} style={unlocked ? undefined : { filter: "grayscale(1)", opacity: 0.4 }} />
                          </>
                        )}
                      </>
                    )}
                  </span>
                </span>
                {!unlocked && (
                  <span className="shrink-0 rounded-full bg-white px-2.5 py-1 text-sm font-black text-[#F9A825] shadow whitespace-nowrap">
                    🔒 ⭐{bait.stars}
                  </span>
                )}
              </button>
            );
          })}
        </div>
        <button
          type="button"
          onClick={onClose}
          className="mt-4 w-full py-3 rounded-2xl bg-[#4FC3F7] text-white font-bold text-lg active:scale-95 transition-transform"
        >
          好
        </button>
      </div>
    </div>
  );
}
