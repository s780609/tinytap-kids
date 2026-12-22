"use client";

import { useState } from "react";
import { Star } from "@/components/ui/icons";
import { Sheet } from "@/components/ui/kit";
import { DEX_TYPES, SIZED_TYPES, bigMedalCount, dexCount, hasBigMedal, isDexComplete, type FishDex } from "@/lib/fishing/fishDex";
import type { CatchType } from "@/lib/fishing/fishingLogic";
import { sizeText } from "@/lib/fishing/fishSize";
import { scenesWith } from "@/lib/fishing/scenes";
import { CatchIcon } from "./CatchIcon";
import { FishIcon } from "./fishIcons";

interface FishDexDialogProps {
  dex: FishDex;
  onPick: (type: CatchType) => void;
  onClose: () => void;
}

/** 還沒釣到的只看得到影子 */
const SHADOW: React.CSSProperties = { filter: "brightness(0)", opacity: 0.22 };

/** 點了哪一種，就在上面的水裡放大看：最大釣過多長、在哪種天氣出現 */
function Stage({ type, dex }: { type: CatchType; dex: FishDex }) {
  const found = (dex.caught[type.kind] ?? 0) > 0;
  const best = dex.best[type.kind];
  const scenes = scenesWith(type.kind);
  return (
    <div className="fishing-stage">
      <CatchIcon key={type.kind} kind={type.kind} size={104} className="fishing-stage-fish" style={found ? undefined : { ...SHADOW, opacity: 0.4 }} />
      <div className="flex-1 min-w-0">
        <h3 className="flex items-center gap-1 text-2xl font-black leading-tight">
          {found ? type.label : "這是誰呢？"}
          {hasBigMedal(dex, type.kind) && <FishIcon id="medal" size={30} />}
        </h3>
        {found && (
          <p className="text-base font-bold">
            釣到 {dex.caught[type.kind]} 次{best !== undefined && `，最大 ${sizeText(best)}`}
          </p>
        )}
        <p className="flex flex-wrap items-center gap-1 mt-1 text-sm font-bold">
          {scenes.length > 0 ? (
            <>
              常出現在
              {scenes.map((s) => (
                <span key={s.id} className="fishing-weather" role="img" aria-label={s.label}>
                  <FishIcon id={s.id} size={24} />
                </span>
              ))}
            </>
          ) : (
            "很稀有，什麼天氣都可能遇到"
          )}
        </p>
      </div>
    </div>
  );
}

/** 魚類圖鑑：沒釣過的是影子，釣到了才亮起來；記著每一種釣過最大的一隻，夠大的有獎章 */
export default function FishDexDialog({ dex, onPick, onClose }: FishDexDialogProps) {
  const count = dexCount(dex);
  const [picked, setPicked] = useState<CatchType>(() => DEX_TYPES.find((t) => (dex.caught[t.kind] ?? 0) > 0) ?? DEX_TYPES[0]);

  return (
    <Sheet title={isDexComplete(dex) ? "圖鑑收集完成！" : "魚類圖鑑"} onClose={onClose} wide>
      <Stage type={picked} dex={dex} />
      <div className="flex items-center gap-3 my-3 font-black">
        <span className="fishing-progress" aria-hidden>
          <span style={{ width: `${(count / DEX_TYPES.length) * 100}%` }} />
        </span>
        <span>
          {count}/{DEX_TYPES.length}
        </span>
        <span className="flex items-center gap-0.5" aria-label={`大魚獎章 ${bigMedalCount(dex)} 個`}>
          <FishIcon id="medal" size={24} />
          {bigMedalCount(dex)}/{SIZED_TYPES.length}
        </span>
      </div>
      <div className="fishing-dex">
        {DEX_TYPES.map((type) => {
          const n = dex.caught[type.kind] ?? 0;
          return (
            <button
              key={type.kind}
              type="button"
              aria-pressed={type === picked}
              aria-label={n > 0 ? type.label : "還沒釣到"}
              onClick={() => {
                setPicked(type);
                if (n > 0) onPick(type);
              }}
              className="fishing-dex-card"
              data-found={n > 0 || undefined}
              data-rare={type.isRare || undefined}
            >
              {type.isRare && (
                <span className="absolute top-1 right-1">
                  <Star on={n > 0} size={18} />
                </span>
              )}
              {hasBigMedal(dex, type.kind) && <FishIcon id="medal" size={24} className="absolute top-1 left-1" />}
              <CatchIcon kind={type.kind} size={58} style={n > 0 ? undefined : SHADOW} />
              <span className="text-sm font-black">{n > 0 ? type.label : "？"}</span>
            </button>
          );
        })}
      </div>
    </Sheet>
  );
}
