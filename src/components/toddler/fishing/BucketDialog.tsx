"use client";

import { Sheet, ToyButton } from "@/components/ui/kit";
import { CATCH_TYPES, type CatchKind } from "@/lib/fishing/fishingLogic";
import { sizeScale } from "@/lib/fishing/fishSize";
import { CatchIcon } from "./CatchIcon";
import { FishIcon } from "./fishIcons";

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
    <Sheet title="我的水桶" onClose={onClose}>
      {summary.length === 0 ? (
        <div className="flex flex-col items-center gap-2 py-6">
          <FishIcon id="bucket" size={96} />
          <p className="text-lg font-black text-ink/65">水桶還是空的，快去釣魚吧！</p>
        </div>
      ) : (
        <>
          <ToyButton tone="blue" size="lg" className="w-full mb-3" onClick={onAquarium}>
            <CatchIcon kind="koi" size={36} />
            倒進水族箱
          </ToyButton>
          <ul className="flex flex-col gap-2">
            {summary.map(({ type, fish }) => (
              <li key={type.kind} className={`fishing-row ${type.isRare ? "bg-[#FFF3CC]" : "bg-[#DFECFF]"}`}>
                <div className="flex-1 min-w-0">
                  <div className="font-black">
                    {type.label}
                    <span className="ml-2 text-ink/65">
                      {fish.length} {type.unit}
                    </span>
                  </div>
                  {/* 有幾隻就排幾隻，小朋友數得出來；大的畫大一點 */}
                  <div className="flex flex-wrap items-end gap-0.5 mt-0.5" aria-hidden>
                    {fish.map((f) => (
                      <CatchIcon key={f.id} kind={f.kind} size={Math.round(32 * sizeScale(f.kind, f.cm))} />
                    ))}
                  </div>
                </div>
                <ToyButton onClick={() => onRelease(type.kind)}>放回去</ToyButton>
              </li>
            ))}
          </ul>
        </>
      )}
    </Sheet>
  );
}
