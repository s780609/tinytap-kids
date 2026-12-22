"use client";

import { useState } from "react";
import ArtCanvas from "@/components/toddler/ArtCanvas";
import { Star, Stars } from "@/components/ui/icons";
import { MenuShell, Segmented } from "@/components/ui/kit";
import { toneVars } from "@/components/ui/tones";
import { audioManager } from "@/lib/audio/AudioManager";
import { DIFFICULTIES, type Difficulty } from "@/lib/rhythm/chart";
import { nextUnlock, unlockProgress } from "@/lib/rhythm/progress";
import { ALL_SONGS, type Song } from "@/lib/rhythm/songs";
import { drawMember } from "./band";
import StageSheet from "./StageSheet";
import { DIFFICULTY_ORDER, bestKey, type BestMap } from "./stores";

const CALM = { punch: 0, sad: false, blink: false };
const BAND = [0, 1, 2].map((lane) => (ctx: CanvasRenderingContext2D) => drawMember(ctx, lane, 0, 0, 96, 0, CALM, 0));

/** 選歌：歌在最前面，換佈景、看朋友收在「佈置舞台」裡 */
export default function RhythmMenu({ best, stars, scene, difficulty, onDifficulty, onStart, onPoke }: {
  best: BestMap;
  stars: number;
  scene: string;
  difficulty: Difficulty;
  onDifficulty: (d: Difficulty) => void;
  onStart: (song: Song) => void;
  onPoke: (lane: number) => void;
}) {
  const [stageOpen, setStageOpen] = useState(false);
  const next = nextUnlock(stars);
  return (
    <>
      <MenuShell
        title="動物樂團"
        scene="night"
        right={
          <span className="flex items-center gap-1 rounded-full bg-white/15 px-3 py-1.5 text-lg font-black tabular-nums" aria-label={`一共 ${stars} 顆星星`}>
            <Star size={20} />
            {stars}
          </span>
        }
        aside={
          <>
            <Segmented
              label="難度"
              dark
              tone="teal"
              value={difficulty}
              onChange={(d) => {
                audioManager.pop();
                onDifficulty(d);
              }}
              options={DIFFICULTY_ORDER.map((d) => ({ value: d, label: DIFFICULTIES[d].label }))}
            />
            <p className="text-sm font-bold leading-snug text-pretty opacity-80">{DIFFICULTIES[difficulty].hint}</p>
            <button
              type="button"
              className="toy flex items-center gap-2 rounded-2xl px-3 py-2 text-left"
              style={toneVars("purple")}
              onClick={() => {
                audioManager.pop();
                setStageOpen(true);
              }}
            >
              <span className="flex -space-x-2">
                {BAND.map((draw, i) => (
                  <ArtCanvas key={i} draw={draw} size={42} />
                ))}
              </span>
              <span className="min-w-0 flex-1">
                <span className="block text-lg font-black leading-tight">佈置舞台</span>
                <span className="mt-1 block h-2 overflow-hidden rounded-full bg-black/25">
                  <span className="block h-full rounded-full bg-[#FFCA3A]" style={{ width: `${Math.round(unlockProgress(stars) * 100)}%` }} />
                </span>
                <span className="mt-1 block text-xs font-bold leading-tight">
                  {next ? `再 ${next.stars - stars} 顆星星：${next.name}` : "全部收集到了！"}
                </span>
              </span>
            </button>
          </>
        }
      >
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
          {ALL_SONGS.map((song) => (
            <button
              key={song.id}
              type="button"
              onClick={() => onStart(song)}
              className="toy flex min-h-32 flex-col items-center justify-center gap-1.5 rounded-3xl p-3"
              style={toneVars("white")}
            >
              <span className="text-5xl leading-none" aria-hidden>
                {song.emoji}
              </span>
              <span className="text-center text-lg font-black leading-tight text-balance">{song.title}</span>
              <Stars n={best[bestKey(song.id, difficulty)]?.stars ?? 0} size={20} className="text-ink/15" />
            </button>
          ))}
        </div>
      </MenuShell>
      {stageOpen && <StageSheet stars={stars} scene={scene} onPoke={onPoke} onClose={() => setStageOpen(false)} />}
    </>
  );
}
