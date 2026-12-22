"use client";

import { useEffect, useRef, useState } from "react";
import { audioManager } from "@/lib/audio/AudioManager";
import { babySfx } from "@/components/baby/babySfx";
import { useSettings } from "@/lib/settings/SettingsContext";
import { buzz } from "@/lib/utils/haptics";
import { palName } from "@/lib/sisters/pals";
import {
  CHOICES,
  FLAGS,
  LANES,
  SONG,
  addToCake,
  allOut,
  allReady,
  blow,
  cakeStep,
  candleX,
  guestsOf,
  light,
  nearestLit,
  newBalloon,
  newParty,
  popBalloon,
  type Balloon,
  type CakeStep,
  type PartyState,
} from "@/lib/sisters/party";
import DragItem, { type Spot } from "./DragItem";
import PalArt from "./PalArt";
import { BalloonArt, CAKE_H, CAKE_MID, CAKE_W, Cake, ChoiceArt, Confetti, Flags, PartyHat, fruitAt } from "./PartyArt";
import { say, sisterSfx } from "./sisterSfx";

/** 準備（氣球＋蛋糕）→ 關燈唱歌 → 吹蠟燭 → 灑彩帶 */
type Phase = "make" | "sing" | "blow" | "yay";

const BEAT_MS = 360;
const DARK_MS = 1400;
const YAY_MS = 6500;
const NUMBERS = ["一", "二", "三", "四", "五"];

/** 第一場固定，之後亂數 */
const FIRST: PartyState = newParty(null, () => 0.4);
const FIRST_BALLOONS: (Balloon & { delay: number })[] = Array.from({ length: LANES }, (_, i) => ({
  ...newBalloon(i, i, () => 0.5),
  color: i,
  delay: -1.2 - ((i * 1.7) % 4),
}));

const askFor = (s: PartyState, step: CakeStep) =>
  ({
    sponge: "選一個喜歡的蛋糕",
    cream: "擠上奶油",
    fruit: "放上五個水果",
    candle: `${palName(s.pal)}${NUMBERS[s.age - 1].replace("二", "兩")}歲，插${NUMBERS[s.age - 1].replace("二", "兩")}根蠟燭`,
  })[step];

/** 生日派對（兩個人一起）：妹妹戳氣球掛彩旗，姊姊做蛋糕，都好了一起唱歌吹蠟燭 */
export default function PartyGame() {
  const { settings } = useSettings();
  const [party, setParty] = useState<PartyState>(FIRST);
  const partyRef = useRef(FIRST);
  const [phase, setPhase] = useState<Phase>("make");
  const phaseRef = useRef<Phase>("make");
  const [balloons, setBalloons] = useState<(Balloon & { delay?: number; popped?: boolean })[]>(FIRST_BALLOONS);
  const nextKey = useRef(LANES);
  const popped = useRef(new Set<number>());
  const cakeRef = useRef<HTMLDivElement>(null);
  const trayRef = useRef<HTMLDivElement>(null);
  const timers = useRef(new Set<ReturnType<typeof setTimeout>>());

  useEffect(() => {
    audioManager.init();
    audioManager.setVolume(settings.volume);
  }, [settings.volume]);

  useEffect(() => {
    const all = timers.current;
    const id = setTimeout(() => say(`今天是${palName(FIRST.pal)}的生日！戳氣球，做蛋糕`), 600);
    return () => {
      clearTimeout(id);
      all.forEach(clearTimeout);
      all.clear();
      window.speechSynthesis?.cancel();
    };
  }, []);

  const later = (fn: () => void, ms: number) => {
    const id = setTimeout(() => {
      timers.current.delete(id);
      fn();
    }, ms);
    timers.current.add(id);
  };
  const go = (p: Phase) => {
    phaseRef.current = p;
    setPhase(p);
  };
  const put = (s: PartyState) => {
    partyRef.current = s;
    setParty(s);
  };

  const freshBalloon = (lane: number) => newBalloon(nextKey.current++, lane, Math.random);

  const nextParty = () => {
    const s = newParty(partyRef.current.pal, Math.random);
    put(s);
    popped.current.clear();
    setBalloons(Array.from({ length: LANES }, (_, i) => ({ ...freshBalloon(i), delay: i * 0.5 })));
    go("make");
    say(`換${palName(s.pal)}過生日！`);
  };

  /** 兩邊都好了：關燈、點蠟燭、唱歌 */
  const startSong = () => {
    if (phaseRef.current !== "make") return;
    go("sing");
    put(light(partyRef.current));
    later(() => say("一起唱生日快樂歌"), 200);
    for (const [at, dur, midi] of SONG) later(() => sisterSfx.chime(midi, (dur * BEAT_MS) / 1000), DARK_MS + at * BEAT_MS);
    const [at, dur] = SONG[SONG.length - 1];
    later(
      () => {
        go("blow");
        say("一起吹蠟燭，呼！");
      },
      DARK_MS + (at + dur) * BEAT_MS + 300
    );
  };

  const respawn = (b: Balloon) => {
    popped.current.delete(b.key);
    const fresh = freshBalloon(b.lane);
    setBalloons((all) => all.map((x) => (x.key === b.key ? fresh : x)));
  };

  const pop = (b: Balloon) => {
    if (phaseRef.current !== "make" || popped.current.has(b.key)) return;
    popped.current.add(b.key);
    sisterSfx.pop();
    buzz();
    setBalloons((all) => all.map((x) => (x.key === b.key ? { ...x, popped: true } : x)));
    later(() => respawn(b), 380);
    const before = partyRef.current;
    const s = popBalloon(before);
    if (s === before) return;
    put(s);
    later(() => babySfx.plink(s.flags - 1), 90);
    if (s.flags < FLAGS) return;
    if (allReady(s)) {
      later(startSong, 900);
      return;
    }
    later(() => say("彩旗掛好了！一起做蛋糕"), 300);
  };

  /** 東西要飛到蛋糕的哪裡；放回盤子上就不算 */
  const target = (step: CakeStep, at: Spot | null): Spot | null => {
    const s = partyRef.current;
    const cake = cakeRef.current?.getBoundingClientRect();
    const tray = trayRef.current?.getBoundingClientRect();
    if (!cake || !tray || cakeStep(s) !== step) return null;
    if (at && at.x > tray.left && at.x < tray.right && at.y > tray.top && at.y < tray.bottom) return null;
    const p =
      step === "fruit"
        ? fruitAt(s.fruits.length)
        : step === "candle"
          ? { x: CAKE_MID + candleX(s.candles.length, s.age), y: 82 }
          : { x: CAKE_MID, y: step === "sponge" ? 144 : 100 };
    return { x: cake.left + (p.x / CAKE_W) * cake.width, y: cake.top + (p.y / CAKE_H) * cake.height };
  };

  const place = (step: CakeStep, choice: number) => {
    const before = partyRef.current;
    const s = addToCake(before, step, choice);
    if (s === before) return;
    put(s);
    buzz();
    sisterSfx.stick();
    const next = cakeStep(s);
    if (step === "fruit") say(NUMBERS[s.fruits.length - 1]);
    if (step === "candle") say(NUMBERS[s.candles.length - 1]);
    if (next === step) return;
    sisterSfx.yum();
    if (next) {
      later(() => {
        // 手快的已經放下一樣了，就不用再說
        const now = partyRef.current;
        if (cakeStep(now) === next && now.fruits.length === s.fruits.length && now.candles.length === s.candles.length) say(askFor(s, next));
      }, step === "fruit" ? 800 : 250);
      return;
    }
    if (allReady(s)) later(startSong, 1100);
    else later(() => say("蛋糕做好了！一起戳氣球"), 800);
  };

  const puff = (clientX: number | null) => {
    const s = partyRef.current;
    const cake = cakeRef.current?.getBoundingClientRect();
    if (phaseRef.current === "sing") {
      babySfx.plink(Math.floor((clientX ?? 0) / 40));
      return;
    }
    if (phaseRef.current === "yay") {
      sisterSfx.giggle();
      buzz();
      return;
    }
    if (phaseRef.current !== "blow" || !cake) return;
    const x = clientX === null ? 0 : ((clientX - cake.left) / cake.width) * CAKE_W - CAKE_MID;
    const next = blow(s, nearestLit(s, x));
    if (next === s) return;
    put(next);
    sisterSfx.puff();
    buzz();
    if (!allOut(next)) return;
    go("yay");
    buzz("success");
    babySfx.fanfare();
    later(() => say(`${palName(next.pal)}，生日快樂！`), 400);
    later(() => void audioManager.playFile("/sounds/feedback/clap.mp3"), 900);
    later(nextParty, YAY_MS);
  };

  const step = cakeStep(party);
  const guests = guestsOf(party.pal);
  const dark = phase === "sing" || phase === "blow";
  const happy = phase === "yay" || phase === "sing";
  const title = phase === "make" ? `${palName(party.pal)} ${party.age} 歲生日` : phase === "sing" ? "一起唱歌" : phase === "blow" ? "吹蠟燭，呼！" : "生日快樂！";

  const friend = (id: PartyState["pal"], tone: number) => (
    <div key={id}>
      <PalArt
        id={id}
        mouth={phase === "blow" ? "open" : happy ? "laugh" : "smile"}
        eyes={happy ? "happy" : "open"}
        wave={phase === "yay"}
        wear={{ top: <PartyHat tone={tone} /> }}
      />
    </div>
  );

  return (
    <div className="party" data-phase={phase} data-dark={dark || undefined} onContextMenu={(e) => e.preventDefault()}>
      <div className="party-room">
        <div className="party-wall" />
        <Flags count={party.flags} />
        <div className="party-pals">
          {friend(guests[0], 1)}
          {friend(party.pal, 0)}
          {friend(guests[1], 2)}
        </div>
        <div className="party-table" />
        {phase === "make" &&
          balloons.map((b) => (
            <button
              key={b.key}
              type="button"
              aria-label="氣球"
              className="party-balloon"
              data-popped={b.popped || undefined}
              style={{ left: `${b.x}%`, animationDuration: `${b.dur}s`, animationDelay: `${b.delay ?? 0}s` }}
              onPointerDown={() => pop(b)}
              onClick={(e) => e.detail === 0 && pop(b)}
              onAnimationEnd={(e) => e.target === e.currentTarget && respawn(b)}
            >
              <BalloonArt color={b.color} popped={b.popped} />
            </button>
          ))}
        <div className="party-night" />
        <h1 className="party-head" aria-live="polite">
          {title}
        </h1>
        <div ref={cakeRef} className="party-cake">
          <svg viewBox={`0 0 ${CAKE_W} ${CAKE_H}`} aria-hidden>
            <Cake {...party} hint={phase === "make" ? step : null} />
          </svg>
        </div>
      </div>

      <div ref={trayRef} className="party-tray">
        {phase === "make" && step
          ? CHOICES[step].map((name, i) => (
              <DragItem
                key={`${party.pal}${step}${i}`}
                label={name}
                className="party-choice"
                onGrab={() => step !== "fruit" && step !== "candle" && say(name)}
                onDrop={(at) => target(step, at)}
                onArrive={() => place(step, i)}
              >
                <ChoiceArt step={step} kind={i} />
              </DragItem>
            ))
          : phase === "make" &&
            party.flags < FLAGS && (
              <p className="party-wait">
                <BalloonArt color={0} />
                一起戳氣球
              </p>
            )}
      </div>

      {phase !== "make" && (
        <button
          type="button"
          className="party-tap"
          aria-label={phase === "blow" ? "吹蠟燭" : title}
          onPointerDown={(e) => puff(e.clientX)}
          onClick={(e) => e.detail === 0 && puff(null)}
        />
      )}
      {phase === "yay" && <Confetti />}
    </div>
  );
}
