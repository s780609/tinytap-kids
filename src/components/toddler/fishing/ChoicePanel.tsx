"use client";

import { Icon } from "@/components/ui/icons";
import { toneVars } from "@/components/ui/tones";
import { getCatchType, type CatchKind } from "@/lib/fishing/fishingLogic";
import { SIZE_RANGE, sizeClass, sizeText, sizeWord } from "@/lib/fishing/fishSize";
import type { PondLayout } from "@/lib/fishing/layout";
import { CatchIcon } from "./CatchIcon";
import { FishIcon } from "./fishIcons";

/** 釣上來、等小朋友決定要不要留下的那隻 */
export interface Choice {
  kind: CatchKind;
  /** 體長（公分）；寶箱沒有 */
  cm?: number;
  /** 比以前釣過的都大 */
  isRecord: boolean;
}

interface ChoicePanelProps {
  choice: Choice;
  layout: PondLayout;
  /** 沒選的話幾毫秒後自動收下（倒數條的長度） */
  autoMs: number;
  onDecide: (action: "keep" | "throw" | "open") => void;
}

/** 量魚的尺：魚躺在尺上，尺的長度是這種魚最大能長到多大，一看就知道這隻算大還是小 */
function Ruler({ kind, cm }: { kind: CatchKind; cm: number }) {
  const max = SIZE_RANGE[kind]?.[1] ?? cm;
  const share = Math.min(1, cm / max);
  return (
    <div className="fishing-ruler" aria-hidden>
      <span className="fishing-ruler-fill" style={{ width: `${share * 100}%` }} />
      <CatchIcon kind={kind} size={26} className="absolute top-1/2" style={{ left: `calc(${share * 100}% - 24px)`, transform: "translateY(-50%) scaleX(-1)" }} />
    </div>
  );
}

/** 釣上來了：量一量有多大，選收下或丟回去（寶箱是打開） */
export default function ChoicePanel({ choice, layout, autoMs, onDecide }: ChoicePanelProps) {
  const type = getCatchType(choice.kind);
  const isChest = choice.kind === "treasure";
  const word = sizeWord(sizeClass(choice.kind, choice.cm)).replace("的", "");
  const countdown = <span className="fishing-countdown" style={{ animationDuration: `${autoMs}ms` }} />;

  return (
    <div
      className="absolute z-30"
      style={{ left: layout.choice.x, bottom: layout.choice.bottom, transform: "translateX(-50%)" }}
    >
      <div className="fishing-choice animate-bounce-in">
        <div className="flex items-center justify-center gap-2 whitespace-nowrap">
          {choice.isRecord && (
            <span className="fishing-record">
              <Icon name="trophy" size={18} />
              新紀錄
            </span>
          )}
          <span className="text-xl font-black">{isChest ? "撿到寶箱了！" : `${word}${type.label}`}</span>
          {choice.cm !== undefined && <span className="text-base font-black text-ink/65">{sizeText(choice.cm)}</span>}
        </div>
        {choice.cm !== undefined && <Ruler kind={choice.kind} cm={choice.cm} />}
        <div className="flex gap-3 justify-center">
          {isChest ? (
            <button type="button" onClick={() => onDecide("open")} className="toy fishing-decide !w-60" style={toneVars("yellow")}>
              <FishIcon id="chest" size={36} />
              打開寶箱
              {countdown}
            </button>
          ) : (
            <>
              <button type="button" onClick={() => onDecide("throw")} className="toy fishing-decide" style={toneVars("blue")}>
                <FishIcon id="wave" size={26} />
                放回去
              </button>
              <button type="button" onClick={() => onDecide("keep")} className="toy fishing-decide" style={toneVars("green")}>
                <FishIcon id="bucket" size={32} />
                收下
                {countdown}
              </button>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
