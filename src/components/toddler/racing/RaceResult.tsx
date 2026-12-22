"use client";

import { ResultCard, ToyButton } from "@/components/ui/kit";
import { toneVars } from "@/components/ui/tones";
import { audioManager } from "@/lib/audio/AudioManager";
import { getCar, nextLockedCar, type CarDef } from "@/lib/racing/cars";
import type { Outcome, TrackDef } from "@/lib/racing/constants";
import { isTrackUnlocked, selectCar, selectTrack, type RacingSave } from "@/lib/racing/progress";
import { TRACKS, trackIndex } from "@/lib/racing/tracks";
import { buzz } from "@/lib/utils/haptics";
import { CarThumb, Coin } from "./parts";
import { saveStore } from "./store";

export interface Summary {
  outcome: Outcome;
  track: TrackDef;
  coins: number;
  stars: number;
  newBest: boolean;
  unlockedTrack: TrackDef | null;
  unlockedCars: CarDef[];
}

/** 一趟結束：幾顆星、幾個金幣、有沒有新車，再來要去哪裡 */
export default function RaceResult({
  summary,
  save,
  onStart,
  onHome,
}: {
  summary: Summary;
  save: RacingSave;
  onStart: () => void;
  onHome: () => void;
}) {
  const { outcome, track, coins, stars, newBest, unlockedCars } = summary;
  const rest = outcome === "rest";
  const index = trackIndex(track.id);
  const nextTrack = !rest && isTrackUnlocked(save, index + 1) ? TRACKS[index + 1] : undefined;
  const nextCar = nextLockedCar(save.bank);

  let message: string;
  if (rest) message = coins > 0 ? "金幣都存起來了，再試一次吧" : "車子休息好了，再試一次吧";
  else if (stars >= 3) message = "三顆星星全部拿到了！";
  else message = `收集 ${track.starCoins[stars - 1]} 個金幣，就多一顆星星`;

  return (
    // 自己一層蓋過返回鍵，橫拿時卡片才不會跟返回鍵疊在一起
    <div className="fixed inset-0 z-50">
      <ResultCard
        title={rest ? "休息一下！" : stars >= 3 ? "太厲害了！" : "到終點了！"}
        message={message}
        stars={rest ? undefined : stars}
        art={<CarThumb car={getCar(save.car)} className={`mx-auto w-20 h-24 ${rest ? "race-nap" : "race-hop"}`} />}
        actions={
          <>
            {nextTrack && (
              <ToyButton
                tone="green"
                size="lg"
                icon="next"
                onClick={() => {
                  saveStore.set(selectTrack(save, nextTrack.id));
                  onStart();
                }}
              >
                去{nextTrack.name}
              </ToyButton>
            )}
            <ToyButton tone={nextTrack ? "white" : "green"} size={nextTrack ? "md" : "lg"} icon="restart" onClick={onStart}>
              再開一次
            </ToyButton>
            <ToyButton icon="menu" onClick={onHome}>
              選車和賽道
            </ToyButton>
          </>
        }
      >
        <p className="flex items-center justify-center gap-2 text-2xl font-black">
          <Coin size={34} />
          {coins}
          {newBest && <span className="race-best">新紀錄</span>}
        </p>
        {unlockedCars.map((car) => (
          <button
            key={car.id}
            type="button"
            aria-pressed={save.car === car.id}
            onClick={() => {
              audioManager.pop();
              audioManager.speak(car.name);
              buzz();
              saveStore.set(selectCar(save, car.id));
            }}
            className="toy race-gift"
            style={toneVars("yellow")}
          >
            <CarThumb car={car} className="w-10 h-12" />
            {save.car === car.id ? `下一趟開${car.name}！` : `新車！開開看${car.name}`}
          </button>
        ))}
        {unlockedCars.length === 0 && nextCar && (
          <p className="mt-1 text-sm font-bold opacity-70">再 {nextCar.unlockAt - save.bank} 個金幣就有新車</p>
        )}
      </ResultCard>
    </div>
  );
}
