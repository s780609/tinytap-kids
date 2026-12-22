"use client";

import type { ReactNode } from "react";
import { ResultCard, RoundButton, ToyButton } from "@/components/ui/kit";
import type { IconName } from "@/components/ui/icons";
import VolumeSlider from "@/components/ui/VolumeSlider";

/** 遊戲中的共用畫面：暫停鈕、暫停卡、進關字幕、結算的數字表 */

export function PauseButton({ onPause }: { onPause: () => void }) {
  return (
    <RoundButton
      label="暫停"
      icon="pause"
      // 雷電整個畫面都能拖曳，按暫停不要算成拖曳
      onPointerDown={(e) => e.stopPropagation()}
      onClick={onPause}
      className="!absolute top-[calc(12px+var(--sat))] right-[calc(12px+var(--sar))] z-30"
    />
  );
}

export function PauseCard({ onResume, onMenu, children }: { onResume: () => void; onMenu: () => void; children?: ReactNode }) {
  return (
    <ResultCard
      title="暫停"
      dark
      actions={
        <>
          <ToyButton tone="yellow" size="lg" icon="play" onClick={onResume}>
            繼續玩
          </ToyButton>
          <ToyButton tone="night" size="lg" icon="menu" onClick={onMenu}>
            回選單
          </ToyButton>
        </>
      }
    >
      <div className="mx-auto max-w-xs">
        <VolumeSlider />
      </div>
      {children}
    </ResultCard>
  );
}

/** 「第 N 關」：開場蓋住畫面一下子 */
export function IntroCard({ above, title, name, badge, hint }: { above?: string; title: string; name?: string; badge?: string; hint?: string }) {
  return (
    <div className="retro-intro absolute inset-0 z-20 flex flex-col items-center justify-center gap-3 p-6 text-center font-black">
      {above && <div className="text-2xl text-[#FFCA3A]">{above}</div>}
      <div className="text-6xl animate-bounce-in">{title}</div>
      {name && <div className="text-2xl text-white/85">{name}</div>}
      {badge && <div className="rounded-xl bg-[#C23540] px-4 py-1.5 text-lg">{badge}</div>}
      {hint && <div className="max-w-sm text-lg font-bold leading-snug text-white/90 text-pretty">{hint}</div>}
    </div>
  );
}

/** 分數大字，破紀錄時多一條彩帶 */
export function ScoreLine({ score, best, isNew }: { score: number; best: number; isNew: boolean }) {
  return (
    <div className="font-black tabular-nums">
      <div className="text-4xl leading-none text-[#FFCA3A]">{score.toLocaleString()} 分</div>
      {isNew ? (
        <div className="mt-2 inline-block rounded-full bg-[#F2545B] px-4 py-1 text-lg animate-bounce-in">新紀錄！</div>
      ) : (
        <div className="mt-1.5 text-base text-white/70">最高分 {best.toLocaleString()}</div>
      )}
    </div>
  );
}

export interface EndAction {
  label: string;
  note?: string;
  icon?: IconName;
  onClick: () => void;
}

/** 結束畫面的按鈕：第一顆最大，其他的排在下面 */
export function EndActions({ main, others }: { main: EndAction; others: readonly EndAction[] }) {
  return (
    <div className="flex w-full flex-col gap-2.5">
      <ToyButton tone="yellow" size="lg" icon={main.icon} onClick={main.onClick} className="w-full py-1.5">
        <span className="flex flex-col items-start leading-tight">
          {main.label}
          {main.note && <span className="text-sm font-bold opacity-80">{main.note}</span>}
        </span>
      </ToyButton>
      <div className="flex gap-2.5">
        {others.map((a) => (
          <ToyButton key={a.label} tone="night" icon={a.icon} onClick={a.onClick} className="flex-1 !px-2">
            {a.label}
          </ToyButton>
        ))}
      </div>
    </div>
  );
}

/** 一行成績：左邊是什麼、右邊加幾分 */
export function ScoreRow({ label, value, dim = false, hidden = false }: { label: ReactNode; value: ReactNode; dim?: boolean; hidden?: boolean }) {
  return (
    <div
      className={`flex items-center justify-between gap-3 rounded-xl bg-white/8 px-3 py-1.5 text-base font-bold tabular-nums transition-opacity ${
        hidden ? "opacity-0" : dim ? "opacity-55" : ""
      }`}
    >
      <span className="text-left">{label}</span>
      <span className="font-black text-[#FFCA3A]">{value}</span>
    </div>
  );
}
