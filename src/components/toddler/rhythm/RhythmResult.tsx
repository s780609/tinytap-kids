"use client";

import ArtCanvas from "@/components/toddler/ArtCanvas";
import { Star } from "@/components/ui/icons";
import { ResultCard, ToyButton } from "@/components/ui/kit";
import { DIFFICULTIES, type Difficulty } from "@/lib/rhythm/chart";
import { rankFor, type Judgement, type SongResult } from "@/lib/rhythm/judge";
import { nextUnlock, type Unlock } from "@/lib/rhythm/progress";
import type { Song } from "@/lib/rhythm/songs";
import { guestDrawer } from "./band";

export interface ResultInfo {
  song: Song;
  difficulty: Difficulty;
  res: SongResult;
  newBest: boolean;
  totalStars: number;
  unlocks: Unlock[];
}

const COUNTS: [Judgement, string, string][] = [
  ["perfect", "超棒", "#FFE082"],
  ["good", "不錯", "#C5E1A5"],
  ["miss", "差一點", "#D5DCEB"],
];

export default function RhythmResult({ info, onAgain, onMenu }: { info: ResultInfo; onAgain: () => void; onMenu: () => void }) {
  const { res, unlocks, totalStars } = info;
  // 橫拿手機高度不夠，少列幾行，按鈕才不用捲動就看得到
  const next = nextUnlock(totalStars);
  return (
    <ResultCard
      dark
      title={rankFor(res.accuracy).title}
      message={`${info.song.title}・${DIFFICULTIES[info.difficulty].label}`}
      stars={res.stars}
      actions={
        <>
          <ToyButton tone="white" size="lg" icon="music" onClick={onMenu}>
            換一首
          </ToyButton>
          <ToyButton tone="yellow" size="lg" icon="restart" onClick={onAgain}>
            再一次
          </ToyButton>
        </>
      }
    >
      <div className="flex items-center justify-center gap-3">
        <span className="text-4xl font-black leading-none text-[#FFE082] tabular-nums">{res.score.toLocaleString()}</span>
        {info.newBest && <span className="rounded-full bg-[#F0629B] px-3 text-sm font-black leading-7">新紀錄！</span>}
      </div>
      <p className={`mt-2 text-base font-bold ${unlocks.length > 0 ? "landscape:max-lg:hidden" : ""}`}>
        {res.fullCombo ? "一顆都沒漏掉！" : `最多連續打中 ${res.maxCombo} 顆`}
      </p>
      <div className={`mt-2 grid grid-cols-3 gap-2 ${unlocks.length > 0 ? "landscape:max-lg:hidden" : ""}`}>
        {COUNTS.map(([j, label, color]) => (
          <div key={j} className="rounded-2xl bg-white/10 py-1.5 text-sm font-bold" style={{ color }}>
            {label}
            <span className="block text-xl font-black leading-tight tabular-nums">{res.counts[j]}</span>
          </div>
        ))}
      </div>
      {unlocks.length > 0 ? (
        <div
          className="mt-3 flex flex-wrap items-center justify-center gap-x-4 gap-y-2 rounded-2xl bg-[#8465E8] px-3 py-2 text-base font-black animate-bounce-in"
          style={{ animationDelay: "1.7s", animationFillMode: "both" }}
        >
          {unlocks.map((u) => (
            <span key={u.id} className="flex items-center gap-2">
              {u.kind === "guest" && <ArtCanvas draw={guestDrawer(u.id)} size={48} />}
              {u.kind === "scene" ? `新佈景「${u.name}」換上了` : `${u.name}來幫忙了！`}
            </span>
          ))}
        </div>
      ) : (
        next && (
          <p className="mt-3 flex items-center justify-center gap-1 text-sm font-bold opacity-80 landscape:max-lg:hidden">
            再收集 {next.stars - totalStars} 顆
            <Star size={16} />
            就有{next.kind === "scene" ? `「${next.name}」佈景` : `${next.name}來幫忙`}
          </p>
        )
      )}
    </ResultCard>
  );
}
