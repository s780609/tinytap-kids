"use client";

import type { ReactNode, RefObject } from "react";
import { toneVars, type Tone } from "@/components/ui/tones";
import { getBait, type BaitId } from "@/lib/fishing/bait";
import type { PondLayout, Point } from "@/lib/fishing/layout";
import { BaitIcon } from "./BaitIcon";
import type { BucketFish } from "./BucketDialog";
import { CatchIcon } from "./CatchIcon";
import { FishIcon } from "./fishIcons";

/** 岸上的一顆方按鈕，中心放在版面算好的位置 */
function ShoreButton({
  at,
  size,
  label,
  tone,
  badge,
  badgeTone = "orange",
  bounce,
  onClick,
  children,
}: {
  at: Point;
  size: number;
  label: string;
  tone: Tone;
  badge?: ReactNode;
  badgeTone?: Tone;
  bounce: boolean;
  onClick: () => void;
  children: ReactNode;
}) {
  return (
    <button
      type="button"
      aria-label={label}
      onClick={onClick}
      className={`toy fishing-shore-button ${bounce ? "animate-bounce-in" : ""}`}
      style={{ ...toneVars(tone), left: at.x - size / 2, top: at.y - size / 2 - 3, width: size, height: size }}
    >
      {children}
      {badge !== undefined && (
        <span className="fishing-badge" style={toneVars(badgeTone)}>
          {badge}
        </span>
      )}
    </button>
  );
}

/** 岸上那一排：水桶、餌盒、圖鑑，和右邊的回收桶。收線時整排讓給捲線輪 */
export default function Shore({
  layout,
  hidden,
  bucket,
  bait,
  baitBounce,
  dexText,
  dexBounce,
  binRef,
  binBounce,
  recycled,
  onBucket,
  onBait,
  onDex,
}: {
  layout: PondLayout;
  hidden: boolean;
  bucket: BucketFish[];
  bait: BaitId;
  /** 有新東西就加一，那顆按鈕會跳一下 */
  baitBounce: number;
  dexText: string;
  dexBounce: number;
  binRef: RefObject<HTMLDivElement | null>;
  binBounce: number;
  recycled: number;
  onBucket: () => void;
  onBait: () => void;
  onDex: () => void;
}) {
  const size = layout.button;
  return (
    <div className="fishing-shore" data-hidden={hidden || undefined} inert={hidden}>
      <ShoreButton
        key={`bucket-${bucket.length}`}
        at={layout.bucket}
        size={size}
        label={`看看水桶，裡面有 ${bucket.length} 隻`}
        tone="white"
        badge={bucket.length || undefined}
        bounce={bucket.length > 0}
        onClick={onBucket}
      >
        {/* 最近釣到的兩隻從桶口探出頭 */}
        {bucket.slice(-2).map((f, i) => (
          <CatchIcon
            key={f.id}
            kind={f.kind}
            size={size * 0.46}
            className="absolute"
            style={{ left: size * (0.14 + i * 0.28), top: size * 0.02, transform: `rotate(${i ? 24 : -20}deg)` }}
          />
        ))}
        <FishIcon id="bucket" size={size * 0.72} className={bucket.length ? "relative translate-y-1.5" : ""} />
      </ShoreButton>
      <ShoreButton
        key={`bait-${baitBounce}`}
        at={layout.bait}
        size={size}
        label={`換魚餌，現在是${getBait(bait).label}`}
        tone="white"
        bounce={baitBounce > 0}
        onClick={onBait}
      >
        <BaitIcon id={bait} size={Math.round(size * 0.72)} />
      </ShoreButton>
      <ShoreButton
        key={`dex-${dexBounce}`}
        at={layout.dex}
        size={size}
        label={`打開魚類圖鑑，收集了 ${dexText}`}
        tone="white"
        badge={dexText}
        badgeTone="teal"
        bounce={dexBounce > 0}
        onClick={onDex}
      >
        <FishIcon id="book" size={size * 0.72} />
      </ShoreButton>
      {/* 回收桶不是按鈕，是垃圾要拖進去的地方，所以畫成站在草地上的桶子 */}
      <div
        ref={binRef}
        key={`bin-${binBounce}`}
        role="img"
        aria-label={`回收桶，回收了 ${recycled} 個`}
        className={`fishing-bin ${binBounce > 0 ? "animate-bounce-in" : ""}`}
        style={{ left: layout.bin.x - size / 2, top: layout.bin.y - size / 2, width: size, height: size }}
      >
        <FishIcon id="bin" size={size} />
        {recycled > 0 && (
          <span className="fishing-badge" style={toneVars("orange")}>
            {recycled}
          </span>
        )}
      </div>
    </div>
  );
}
