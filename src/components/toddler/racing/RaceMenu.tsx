"use client";

import { useState } from "react";
import { Icon, Stars } from "@/components/ui/icons";
import { MenuShell, ToyButton } from "@/components/ui/kit";
import { toneVars } from "@/components/ui/tones";
import { audioManager } from "@/lib/audio/AudioManager";
import { CARS, getCar, isCarUnlocked, nextLockedCar, type CarDef } from "@/lib/racing/cars";
import type { TrackDef } from "@/lib/racing/constants";
import { isTrackUnlocked, selectCar, selectTrack, type RacingSave } from "@/lib/racing/progress";
import { TRACKS } from "@/lib/racing/tracks";
import { buzz } from "@/lib/utils/haptics";
import { CarThumb, Coin, TrackThumb } from "./parts";
import { saveStore } from "./store";

/** 點到還沒解鎖的東西：說要怎麼拿到，那張卡片晃一下 */
interface Hint {
  text: string;
  id: string;
  n: number;
}

/** 存錢筒：再幾個金幣就有新車 */
function Piggy({ bank }: { bank: number }) {
  const next = nextLockedCar(bank);
  if (!next) return <div className="race-piggy justify-center font-black">車子都到齊了！</div>;
  const from = CARS[CARS.indexOf(next) - 1]?.unlockAt ?? 0;
  return (
    <div className="race-piggy">
      <CarThumb car={next} className="w-10 h-12 shrink-0 race-shadow" />
      <div className="flex-1 min-w-0">
        <p className="font-black leading-tight">再 {next.unlockAt - bank} 個金幣</p>
        <p className="text-sm font-bold opacity-70 leading-tight">就有新車</p>
        <div className="race-piggy-bar" aria-hidden>
          <span style={{ width: `${((bank - from) / (next.unlockAt - from)) * 100}%` }} />
        </div>
      </div>
    </div>
  );
}

/** 選賽道和車子 */
export default function RaceMenu({ save, onStart }: { save: RacingSave; onStart: () => void }) {
  const [hint, setHint] = useState<Hint | null>(null);

  const refuse = (id: string, text: string) => {
    audioManager.bubble();
    audioManager.speak(text);
    setHint((h) => ({ id, text, n: (h?.n ?? 0) + 1 }));
  };
  const accept = (name: string, next: RacingSave) => {
    audioManager.pop();
    audioManager.speak(name);
    buzz();
    setHint(null);
    saveStore.set(next);
  };

  const pickTrack = (track: TrackDef, index: number) => {
    audioManager.init();
    if (isTrackUnlocked(save, index)) accept(track.name, selectTrack(save, track.id));
    else refuse(track.id, `先開到${TRACKS[index - 1].name}的終點`);
  };
  const pickCar = (car: CarDef) => {
    audioManager.init();
    if (isCarUnlocked(car, save.bank)) accept(car.name, selectCar(save, car.id));
    else refuse(car.id, `再收集 ${car.unlockAt - save.bank} 個金幣就能開`);
  };
  /** 換 key 讓動畫重播 */
  const keyOf = (id: string) => (hint?.id === id ? `${id}-${hint.n}` : id);
  const wobble = (id: string) => (hint?.id === id ? "animate-wobble" : "");

  return (
    <MenuShell
      title="賽車"
      scene="meadow"
      right={
        <div className="race-bank" aria-label={`存錢筒有 ${save.bank} 個金幣`}>
          <Coin size={28} />
          {save.bank}
        </div>
      }
      aside={
        <>
          <div className="race-garage" role="group" aria-label="選車子">
            {CARS.map((car) => {
              const open = isCarUnlocked(car, save.bank);
              return (
                <button
                  key={keyOf(car.id)}
                  type="button"
                  onClick={() => pickCar(car)}
                  aria-pressed={save.car === car.id}
                  aria-label={open ? car.name : `${car.name}，要 ${car.unlockAt} 個金幣`}
                  className={`race-car ${wobble(car.id)}`}
                >
                  <CarThumb car={car} className={`race-car-art ${open ? "" : "race-shadow"}`} />
                  {!open && (
                    <span className="race-price">
                      <Coin size={14} />
                      {car.unlockAt}
                    </span>
                  )}
                </button>
              );
            })}
          </div>
          <ToyButton tone="green" size="lg" className="w-full" onClick={onStart}>
            <CarThumb car={getCar(save.car)} className="w-11 h-12" />
            出發！
          </ToyButton>
          {hint && (
            <p key={hint.n} className="race-hint animate-bounce-in" role="status">
              {hint.text}
            </p>
          )}
        </>
      }
    >
      <div className="race-tracks">
        {TRACKS.map((track, i) => {
          const open = isTrackUnlocked(save, i);
          return (
            <button
              key={keyOf(track.id)}
              type="button"
              onClick={() => pickTrack(track, i)}
              aria-pressed={save.track === track.id}
              aria-label={open ? track.name : `${track.name}，還沒解鎖`}
              className={`toy race-track ${wobble(track.id)}`}
              style={toneVars(save.track === track.id ? "green" : "white")}
            >
              <span className={`race-track-art ${open ? "" : "race-track-locked"}`}>
                <TrackThumb track={track} />
              </span>
              {!open && (
                <span className="race-lock">
                  <Icon name="lock" size={26} />
                </span>
              )}
              <span className="race-track-name">
                {track.name}
                {open && <Stars n={save.stars[track.id] ?? 0} size={20} />}
              </span>
            </button>
          );
        })}
        <Piggy bank={save.bank} />
      </div>
    </MenuShell>
  );
}
