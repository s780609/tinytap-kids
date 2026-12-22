"use client";

import { Icon, Star, type IconName } from "@/components/ui/icons";
import { ResultCard, ToyButton } from "@/components/ui/kit";
import type { BonusId, Difficulty, EnemyKind, StageResult } from "@/lib/tank/constants";
import { STAGES } from "@/lib/tank/stages";
import { totalStars } from "@/lib/tank/score";
import { EndActions, ScoreLine, ScoreRow } from "./RetroOverlays";
import { TankIcon, diffLabel, hiStore, starsStore } from "./TankMenu";

export interface TallyInfo {
  stage: number;
  rows: { kind: EnemyKind; count: number; points: number }[];
  total: number;
  result: StageResult;
  score: number;
  last: boolean;
}

export interface EndInfo {
  diff: Difficulty;
  stage: number;
  score: number;
  newRecord: boolean;
}

const BONUS_LABEL: Record<BonusId, string> = {
  noDeath: "沒被打爆",
  base: "基地外牆完好",
  time: "快速過關",
  streak: "連續沒被打爆",
};

const clock = (sec: number) => `${Math.floor(sec / 60)}:${String(sec % 60).padStart(2, "0")}`;

/** 過關結算：星星、打倒的車、獎勵分；step 是已經亮出來幾項 */
export function TankTally({ info, step, onNext }: { info: TallyInfo; step: number; onNext: () => void }) {
  const r = info.result;
  const goals: [string, boolean][] = [
    ["過關", true],
    ["沒被打爆", r.noDeath],
    [`${clock(r.parSeconds)} 內過關（這次 ${clock(r.seconds)}）`, r.fast],
  ];
  const total = <span className="font-black tabular-nums whitespace-nowrap text-[#FFCA3A]">總分 {info.score.toLocaleString()}</span>;
  return (
    <ResultCard
      title={`第 ${info.stage} 關過關！`}
      dark
      stars={r.stars}
      actions={
        <ToyButton tone="yellow" size="lg" icon="next" onClick={onNext}>
          {info.last ? "看結局" : "下一關"}
        </ToyButton>
      }
    >
      <ul className="flex flex-wrap justify-center gap-x-4 gap-y-0.5 text-base font-bold">
        {goals.map(([label, ok]) => (
          <li key={label} className={`flex items-center gap-1 ${ok ? "" : "opacity-60"}`}>
            <Star on={ok} size={18} />
            {label}
          </li>
        ))}
      </ul>
      {/* 橫拿不夠高：總分跟打倒的車排同一行 */}
      <div className="mt-2.5 flex items-center gap-4">
        <div className="flex flex-1 flex-wrap justify-center gap-x-4 gap-y-1 rounded-xl bg-white/8 px-3 py-2 text-lg font-black tabular-nums">
          {info.rows.map((row) => (
            <span key={row.kind} className="flex items-center gap-1.5">
              <TankIcon kind={row.kind} size={26} />
              {row.count}
            </span>
          ))}
        </div>
        <span className="hidden text-2xl landscape:block">{total}</span>
      </div>
      <div className="mt-1.5 grid gap-1.5 landscape:grid-cols-2">
        {r.bonuses.map((b, i) => (
          <ScoreRow
            key={b.id}
            label={b.id === "streak" ? `${BONUS_LABEL.streak} ${r.streak} 關` : BONUS_LABEL[b.id]}
            value={`+${b.points}`}
            hidden={step <= i}
          />
        ))}
      </div>
      <div className="mt-2 text-3xl landscape:hidden">{total}</div>
    </ResultCard>
  );
}

interface EndProps {
  info: EndInfo;
  onContinue: () => void;
  onFirst: () => void;
  onMenu: () => void;
}

const MENU: { label: string; icon: IconName } = { label: "回選單", icon: "menu" };

export function TankOver({ info, onContinue, onFirst, onMenu }: EndProps) {
  return (
    <ResultCard
      title="遊戲結束"
      message={`${diffLabel(info.diff)}　打到第 ${info.stage} 關 ${STAGES[info.stage - 1].name}`}
      dark
      actions={
        <EndActions
          main={{ label: `從第 ${info.stage} 關接著打`, note: "子彈等級留著，分數從 0 算", icon: "restart", onClick: onContinue }}
          others={[{ label: "從第 1 關", onClick: onFirst }, { ...MENU, onClick: onMenu }]}
        />
      }
    >
      <ScoreLine score={info.score} best={hiStore.get()[info.diff]} isNew={info.newRecord} />
    </ResultCard>
  );
}

export function TankEnding({ info, onFirst, onMenu }: Omit<EndProps, "onContinue">) {
  const got = totalStars(starsStore.get()[info.diff]);
  return (
    <ResultCard
      title="20 關全部守住了！"
      message={`${diffLabel(info.diff)}　收集到 ${got} / ${STAGES.length * 3} 顆星`}
      dark
      art={
        <span className="flex justify-center text-[#FFCA3A]">
          <Icon name="trophy" size={96} />
        </span>
      }
      actions={
        <EndActions main={{ label: "從第 1 關再玩一次", icon: "restart", onClick: onFirst }} others={[{ ...MENU, onClick: onMenu }]} />
      }
    >
      <ScoreLine score={info.score} best={hiStore.get()[info.diff]} isNew={info.newRecord} />
    </ResultCard>
  );
}
