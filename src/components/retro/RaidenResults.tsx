"use client";

import { Icon } from "@/components/ui/icons";
import { ResultCard, ToyButton } from "@/components/ui/kit";
import type { Difficulty } from "@/lib/raiden/constants";
import type { StageBonus } from "@/lib/raiden/sim";
import { STAGES } from "@/lib/raiden/stages";
import { MedalIcon } from "./RaidenHud";
import { diffLabel, hiStore } from "./RaidenMenu";
import { EndActions, ScoreLine, ScoreRow } from "./RetroOverlays";

const LOOP_NAMES = ["", "一", "二", "三", "四", "五", "六", "七", "八", "九"];
export const loopName = (n: number) => `第${LOOP_NAMES[n] ?? ` ${n} `}輪`;

export interface TallyInfo {
  stage: number;
  loop: number;
  name: string;
  score: number;
  medals: number;
  bonus: StageBonus | null;
  last: boolean;
}

export interface EndInfo {
  diff: Difficulty;
  stage: number;
  loop: number;
  score: number;
  newRecord: boolean;
}

export function RaidenTally({ info, onNext }: { info: TallyInfo; onNext: () => void }) {
  const b = info.bonus;
  return (
    <ResultCard
      title={`第 ${info.stage} 關突破！`}
      message={`${info.loop > 1 ? `${loopName(info.loop)}　` : ""}${info.name}`}
      dark
      actions={
        <ToyButton tone="yellow" size="lg" icon="next" onClick={onNext}>
          {info.last ? "看結局" : "下一關"}
        </ToyButton>
      }
    >
      {b && (
        <div className="grid gap-1.5 landscape:grid-cols-2">
          <ScoreRow
            label={
              <span className="flex items-center gap-1.5">
                <MedalIcon size={20} />
                勳章
              </span>
            }
            value={`${info.medals} 個`}
          />
          <ScoreRow label="沒被打中" value={b.noMiss > 0 ? `+${b.noMiss}` : "這次沒有"} dim={b.noMiss === 0} />
          <ScoreRow label="剩下的炸彈" value={`+${b.bombs}`} dim={b.bombs === 0} />
          <ScoreRow label={`打倒 ${b.ratePct}% 敵機`} value={`+${b.rate}`} />
        </div>
      )}
      <div className="mt-2.5 text-3xl font-black tabular-nums text-[#FFCA3A]">總分 {info.score.toLocaleString()}</div>
    </ResultCard>
  );
}

interface OverProps {
  info: EndInfo;
  onContinue: () => void;
  onFirst: () => void;
  onMenu: () => void;
}

export function RaidenOver({ info, onContinue, onFirst, onMenu }: OverProps) {
  return (
    <ResultCard
      title="遊戲結束"
      message={`${diffLabel(info.diff)}　${info.loop > 1 ? `${loopName(info.loop)} ` : ""}第 ${info.stage} 關 ${STAGES[info.stage - 1].name}`}
      dark
      actions={
        <EndActions
          main={{ label: "接關", note: "武器留著，分數從 0 算", icon: "restart", onClick: onContinue }}
          others={[
            { label: "從第 1 關", onClick: onFirst },
            { label: "回選單", icon: "menu", onClick: onMenu },
          ]}
        />
      }
    >
      <ScoreLine score={info.score} best={hiStore.get()[info.diff]} isNew={info.newRecord} />
    </ResultCard>
  );
}

export function RaidenEnding({ info, onNextLoop, onFirst, onMenu }: Omit<OverProps, "onContinue"> & { onNextLoop: () => void }) {
  return (
    <ResultCard
      title="五道防線全部突破！"
      message={`${diffLabel(info.diff)}${info.loop > 1 ? `　${loopName(info.loop)}` : ""}`}
      dark
      art={
        <span className="flex justify-center text-[#FFCA3A]">
          <Icon name="trophy" size={96} />
        </span>
      }
      actions={
        <EndActions
          main={{ label: `挑戰${loopName(info.loop + 1)}`, note: "帶著分數與武器，敵人更兇、分數加倍", icon: "next", onClick: onNextLoop }}
          others={[
            { label: "從第 1 關", onClick: onFirst },
            { label: "回選單", icon: "menu", onClick: onMenu },
          ]}
        />
      }
    >
      <ScoreLine score={info.score} best={hiStore.get()[info.diff]} isNew={info.newRecord} />
    </ResultCard>
  );
}
