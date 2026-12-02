"use client";

import { CATCH_TYPES, type CatchKind } from "@/lib/fishing/fishingLogic";
import { sizeScale } from "@/lib/fishing/fishSize";
import { CatchIcon } from "./CatchIcon";

/** 水桶裡的一隻魚 */
export interface BucketFish {
  id: number;
  kind: CatchKind;
  /** 體長（公分） */
  cm?: number;
}

interface BucketDialogProps {
  bucket: BucketFish[];
  onRelease: (kind: CatchKind) => void;
  onAquarium: () => void;
  onClose: () => void;
}

/** 水桶清單：可以把魚放回池塘，或打開水族箱看牠們游 */
export default function BucketDialog({ bucket, onRelease, onAquarium, onClose }: BucketDialogProps) {
  const summary = CATCH_TYPES.map((c) => ({
    type: c,
    fish: bucket.filter((f) => f.kind === c.kind),
  })).filter((x) => x.fish.length > 0);

  return (
    <div
      className="fixed inset-0 z-40 flex items-center justify-center bg-black/40 backdrop-blur-sm"
      onClick={onClose}
    >
      <div
        className="bg-white rounded-3xl p-6 shadow-2xl animate-bounce-in w-[340px] max-w-[92vw] max-h-[85vh] overflow-y-auto"
        onClick={(e) => e.stopPropagation()}
      >
        <h2 className="text-2xl font-black text-[#4FC3F7] text-center mb-3">🪣 水桶裡有什麼？</h2>
        {summary.length === 0 ? (
          <p className="text-center text-gray-400 font-bold py-6">水桶還是空的，快去釣魚吧！</p>
        ) : (
          <div className="flex flex-col gap-2">
            {summary.map(({ type, fish }) => (
              <div
                key={type.kind}
                className={`rounded-2xl p-2 pl-3 flex items-center gap-3 ${
                  type.isRare ? "bg-[#FFF8E1]" : "bg-[#E1F5FE]"
                }`}
              >
                <div className="flex-1 min-w-0">
                  <div className="font-black text-gray-700">{type.label}</div>
                  {/* 有幾隻就排幾隻，小朋友數得出來；大的畫大一點 */}
                  <div
                    className="flex flex-wrap items-end gap-0.5 mt-0.5"
                    aria-label={`${fish.length} ${type.unit}`}
                  >
                    {fish.map((f) => (
                      <CatchIcon key={f.id} kind={f.kind} size={Math.round(30 * sizeScale(f.kind, f.cm))} />
                    ))}
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => onRelease(type.kind)}
                  className="px-3 py-2 rounded-xl bg-white text-[#0288D1] font-black shadow active:scale-95 transition-transform"
                >
                  🌊 放生
                </button>
              </div>
            ))}
          </div>
        )}
        <button
          type="button"
          disabled={bucket.length === 0}
          onClick={onAquarium}
          className="mt-4 w-full py-3 rounded-2xl bg-[#81C784] text-white font-bold text-lg active:scale-95 transition-transform disabled:opacity-40"
        >
          🐠 去水族箱看看
        </button>
        <button
          type="button"
          onClick={onClose}
          className="mt-2 w-full py-3 rounded-2xl bg-[#4FC3F7] text-white font-bold text-lg active:scale-95 transition-transform"
        >
          好
        </button>
      </div>
    </div>
  );
}
