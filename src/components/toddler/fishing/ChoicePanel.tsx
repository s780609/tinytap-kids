"use client";

import { getCatchType, type CatchKind } from "@/lib/fishing/fishingLogic";
import { sizeClass, sizeText, sizeWord } from "@/lib/fishing/fishSize";
import { CatchIcon } from "./CatchIcon";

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
  /** 面板的水平中心與離畫面底部的距離（px） */
  centerX: number;
  bottom: number;
  /** 手機橫放時畫面很矮：按鈕做扁一點，不要把池塘整個蓋住 */
  compact: boolean;
  /** 沒選的話幾毫秒後自動收下（倒數條的長度） */
  autoMs: number;
  onDecide: (action: "keep" | "throw" | "open") => void;
}

/** 釣上來了：量一量有多大，選收下或丟回去（寶箱是打開） */
export default function ChoicePanel({ choice, centerX, bottom, compact, autoMs, onDecide }: ChoicePanelProps) {
  const type = getCatchType(choice.kind);
  const isChest = choice.kind === "treasure";
  const cls = sizeClass(choice.kind, choice.cm);
  const word = sizeWord(cls);
  const tall = compact ? "h-12" : "h-16";
  const countdown = (
    <span
      className="absolute left-0 bottom-0 h-1.5 w-full bg-white/70 origin-left animate-auto-keep"
      style={{ animationDuration: `${autoMs}ms` }}
    />
  );

  return (
    <div
      className="fixed z-30 pointer-events-none"
      style={{ left: centerX, bottom, transform: "translateX(-50%)" }}
    >
      <div
        className={`pointer-events-auto bg-white/90 backdrop-blur rounded-3xl shadow-xl px-4 flex flex-col items-center animate-bounce-in w-max max-w-[92vw] ${
          compact ? "py-2" : "py-3"
        }`}
      >
        <div className={`text-base font-black text-[#0288D1] whitespace-nowrap ${compact ? "mb-1" : "mb-1.5"}`}>
          <CatchIcon kind={choice.kind} size={30} className="align-middle mr-1" />
          {isChest ? "撿到寶箱！裡面有什麼呢？" : `要留下${type.label}嗎？`}
        </div>
        {choice.cm !== undefined && (
          <div className={`flex items-center gap-1.5 text-sm font-black whitespace-nowrap ${compact ? "mb-1.5" : "mb-2"}`}>
            <span className="rounded-full bg-[#E1F5FE] text-[#0277BD] px-2.5 py-0.5">📏 {sizeText(choice.cm)}</span>
            {word && (
              <span
                className={`rounded-full px-2.5 py-0.5 ${
                  cls === "small" ? "bg-[#F1F8E9] text-[#558B2F]" : "bg-[#FFF3E0] text-[#EF6C00]"
                }`}
              >
                {cls === "giant" ? "👑 " : ""}
                {word.replace("的", "")}！
              </span>
            )}
            {choice.isRecord && (
              <span className="rounded-full bg-[#FFF8E1] text-[#F9A825] px-2.5 py-0.5 animate-bounce-in">🏆 新紀錄</span>
            )}
          </div>
        )}
        {isChest ? (
          <button
            type="button"
            onClick={() => onDecide("open")}
            className={`relative overflow-hidden w-56 ${tall} rounded-2xl bg-[#FFB300] text-white font-black text-xl shadow active:scale-95 transition-transform select-none`}
          >
            🔓 打開寶箱
            {countdown}
          </button>
        ) : (
          <div className="flex gap-3">
            <button
              type="button"
              onClick={() => onDecide("keep")}
              className={`relative overflow-hidden w-28 ${tall} rounded-2xl bg-[#81C784] text-white font-black text-lg shadow active:scale-95 transition-transform select-none`}
            >
              🪣 收下
              {countdown}
            </button>
            <button
              type="button"
              onClick={() => onDecide("throw")}
              className={`w-28 ${tall} rounded-2xl bg-[#4FC3F7] text-white font-black text-lg shadow active:scale-95 transition-transform select-none`}
            >
              🌊 丟回去
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
