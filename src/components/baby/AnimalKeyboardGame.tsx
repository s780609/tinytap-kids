"use client";

import { createElement, useEffect, useEffectEvent, useRef, useState } from "react";
import { audioManager } from "@/lib/audio/AudioManager";
import { useSettings } from "@/lib/settings/SettingsContext";
import { ANIMALS } from "@/components/svg/animals";
import { ALL_SONGS } from "@/lib/rhythm/songs";
import { animalRate, type DemoNote } from "@/lib/piano/keyboard";
import { ANIMAL_SETS, chorusNotes, type AnimalSet, type AnimalSetKey } from "@/lib/piano/animalSets";
import { BEAT_BPM, beatSteps } from "@/lib/piano/beat";
import { Icon } from "@/components/ui/icons";
import { toneVars } from "@/components/ui/tones";
import { PressButton } from "./BabyBar";
import { VoiceBus, withAudio, type VoiceHandle } from "./babyAudio";
import { useGlissando } from "./useGlissando";
import { useKeyLights } from "./useKeyLights";

/** 同時最多幾隻動物在叫 */
const MAX_VOICES = 6;
/** 按著不放：叫完之後隔多久再叫一次（秒） */
const REPEAT_GAP = 0.12;
/** 合唱只唱開頭這幾拍 */
const CHORUS_BEATS = 16;
const CHORUS_LEAD = 0.15;
/** 沒人玩多久，就有一隻動物探頭出來叫一聲；探頭多久縮回去 */
const IDLE_MS = 4500;
const PEEK_MS = 2600;
/** 一直沒人理，叫幾次就好，之後只探頭不出聲（寶寶可能已經走開了） */
const MAX_CALLS = 3;
/** 鼓點提早多久排進去（秒）、多久檢查一次 */
const BEAT_AHEAD = 0.3;
const BEAT_TICK_MS = 100;
const MAX_FLOATS = 12;
const NOTE_SYMBOLS = ["♪", "♫", "♩", "♬"];

/** 歌曲清單會變長：每一首的合唱譜先配好，旋律寫壞的跳過 */
const CHORUSES: { notes: DemoNote[]; bpm: number }[] = ALL_SONGS.flatMap((song) => {
  try {
    const notes = chorusNotes(song, CHORUS_BEATS);
    return notes.length > 0 ? [{ notes, bpm: song.bpm }] : [];
  } catch {
    return [];
  }
});

const SAMPLES = [
  ...new Set(ANIMAL_SETS.flatMap((s) => s.keys.flatMap((k) => ("sample" in k.voice ? [k.voice.sample] : [])))),
];

const artOf = (name: string) => (ANIMALS.find((a) => a.name === name) ?? ANIMALS[0]).component;

/** 每一組一開始就站在舞台上的那隻（跟換組按鈕上畫的是同一隻） */
const homeStar = (set: AnimalSet) => set.keys.find((k) => k.art === set.icon) ?? set.keys[0];

const nowMs = () => performance.now();
const pick = <T,>(list: readonly T[]) => list[Math.floor(Math.random() * list.length)];

function DrumIcon() {
  return (
    <svg viewBox="0 0 32 32" width={34} height={34} aria-hidden>
      <path d="M4 13v11c0 3 5.4 5 12 5s12-2 12-5V13z" fill="#F2545B" />
      <path d="M4 14l6 14 6-13 6 13 6-14" fill="none" stroke="#fff" strokeWidth={1.8} strokeLinejoin="round" />
      <ellipse cx={16} cy={13} rx={12} ry={5} fill="#FFF3CC" stroke="#DB9E10" strokeWidth={2} />
      <path d="M12 12L5 3M20 12l7-9" stroke="#A0714F" strokeWidth={2.4} strokeLinecap="round" />
      <circle cx={12.5} cy={12.5} r={2.2} fill="#A0714F" />
      <circle cx={19.5} cy={12.5} r={2.2} fill="#A0714F" />
    </svg>
  );
}

export default function AnimalKeyboardGame() {
  const { settings } = useSettings();
  const [setId, setSetId] = useState(ANIMAL_SETS[0].id);
  const [singing, setSinging] = useState(false);
  const [beating, setBeating] = useState(false);
  /** 正在探頭的動物，和牠從哪一邊出來 */
  const [peek, setPeek] = useState<{ key: AnimalSetKey; side: "left" | "right"; id: number } | null>(null);

  const set = ANIMAL_SETS.find((s) => s.id === setId) ?? ANIMAL_SETS[0];
  const setRef = useRef<AnimalSet>(set);
  const busRef = useRef<VoiceBus | null>(null);
  const timersRef = useRef<ReturnType<typeof setTimeout>[]>([]);
  /** 按著不放時，每個鍵下一次再叫的計時器 */
  const repeatRef = useRef(new Map<number, ReturnType<typeof setTimeout>>());
  const chorusIndexRef = useRef(0);
  const singingRef = useRef(false);
  const stageRef = useRef<HTMLDivElement>(null);
  const starEls = useRef(new Map<number, HTMLElement>());
  const starRef = useRef<number>(homeStar(ANIMAL_SETS[0]).midi);
  const lastTouchRef = useRef(0);
  const callsRef = useRef(0);
  const beatRef = useRef<{ bus: GainNode; start: number; bpm: number; next: number } | null>(null);
  const floatCountRef = useRef(0);
  const stageTapRef = useRef(0);
  const lights = useKeyLights();

  useEffect(() => {
    audioManager.init();
    audioManager.setVolume(settings.volume);
  }, [settings.volume]);

  /** 舞台上換成這隻動物跳出來；還在叫的時候再按就再跳一次 */
  const showStar = (key: AnimalSetKey) => {
    const stage = stageRef.current;
    if (!stage) return;
    if (starRef.current !== key.midi) {
      starEls.current.get(starRef.current)?.removeAttribute("data-on");
    }
    starRef.current = key.midi;
    const el = starEls.current.get(key.midi);
    if (!el) return;
    el.toggleAttribute("data-on", true);
    el.animate([{ transform: "scale(0.4)" }, { transform: "scale(1.12)", offset: 0.6 }, { transform: "scale(1)" }], {
      duration: 360,
      easing: "ease-out",
    });

    if (stage.querySelectorAll("[data-float]").length >= MAX_FLOATS) return;
    const note = document.createElement("span");
    const n = floatCountRef.current++;
    note.dataset.float = "";
    note.textContent = NOTE_SYMBOLS[n % NOTE_SYMBOLS.length];
    note.style.cssText = `position:absolute;left:${n % 2 === 0 ? 22 : 78}%;top:55%;color:${key.color};font-size:2.6rem;font-weight:900;text-shadow:0 2px 0 #fff;pointer-events:none;`;
    stage.appendChild(note);
    note.animate(
      [
        { transform: "translate(-50%,0) scale(0.6)", opacity: 0 },
        { transform: "translate(-50%,-40%) scale(1.2)", opacity: 1, offset: 0.2 },
        { transform: `translate(${n % 2 === 0 ? -90 : -10}%,-170%) scale(0.9)`, opacity: 0 },
      ],
      { duration: 900, easing: "ease-out" }
    ).onfinish = () => note.remove();
  };

  /** 這個鍵的動物叫一聲：有錄音就變調播放，沒有就合成 */
  const sing = (key: AnimalSetKey, when?: number, maxDur?: number): VoiceHandle | null => {
    const bus = busRef.current;
    if (!bus) return null;
    if ("recipe" in key.voice) return bus.play(key.voice.recipe, key.midi, { when, maxDur });
    const rate = animalRate(key.midi);
    const handle = bus.playSample(key.voice.sample, rate, { when, maxDur });
    // 錄音還沒載好：交給共用的播放器（它會自己載完再播）
    if (!handle && when === undefined) audioManager.playFile(key.voice.sample, rate);
    return handle;
  };

  const stopRepeat = (midi: number) => {
    const timer = repeatRef.current.get(midi);
    if (timer !== undefined) clearTimeout(timer);
    repeatRef.current.delete(midi);
  };

  /** 叫一聲；手指還按著的話，叫完再叫（動物一直唱） */
  const singWhileHeld = (key: AnimalSetKey) => {
    stopRepeat(key.midi);
    // 畫面先跳出來，不等聲音（聲音還沒解鎖也有反應）
    showStar(key);
    withAudio((ctx) => {
      const handle = sing(key);
      const wait = handle ? Math.max(0.25, handle.end - ctx.currentTime) : 1;
      repeatRef.current.set(
        key.midi,
        setTimeout(() => {
          repeatRef.current.delete(key.midi);
          if (lights.isHeld(key.midi) && setRef.current.keys.includes(key)) singWhileHeld(key);
        }, (wait + REPEAT_GAP) * 1000)
      );
    });
  };

  /** 有人在玩：探頭的動物縮回去，重新計時 */
  const awake = () => {
    lastTouchRef.current = nowMs();
    callsRef.current = 0;
    setPeek(null);
  };

  const pressKey = (midi: number) => {
    awake();
    const key = setRef.current.keys.find((k) => k.midi === midi);
    if (!key) return;
    lights.fingerDown(midi);
    singWhileHeld(key);
  };

  const releaseKey = (midi: number) => {
    if (lights.fingerUp(midi) === 0) stopRepeat(midi);
  };

  const stopBeat = () => {
    beatRef.current?.bus.disconnect();
    beatRef.current = null;
  };

  const startBeat = (start: number, bpm: number) => {
    stopBeat();
    const bus = audioManager.createMusicBus();
    if (!bus) return;
    // 比動物小聲，不要蓋過叫聲
    bus.gain.value = 0.55;
    beatRef.current = { bus, start, bpm, next: 0 };
  };

  const toggleBeat = () => {
    awake();
    if (beating) {
      stopBeat();
      setBeating(false);
      return;
    }
    setBeating(true);
    withAudio((ctx) => startBeat(ctx.currentTime + 0.05, BEAT_BPM));
  };

  /** 把接下來一小段的鼓點排好；咚的時候台上的動物跟著點頭 */
  const beatTick = useEffectEvent(() => {
    const beat = beatRef.current;
    const ctx = audioManager.context;
    if (!beat || !ctx) return;
    const now = ctx.currentTime;
    for (const step of beatSteps(beat.start, beat.bpm, beat.next, now, now + BEAT_AHEAD)) {
      beat.next = step.step + 1;
      const at = Math.max(now, step.time);
      for (const hit of step.hits) {
        if (hit === "clap") audioManager.scheduleCount(beat.bus, at, false);
        else audioManager.scheduleBeat(beat.bus, at, hit);
      }
      if (!step.hits.includes("kick") && !step.hits.includes("clap")) continue;
      setTimeout(() => {
        if (beatRef.current !== beat) return;
        starEls.current.get(starRef.current)?.animate(
          [{ transform: "none" }, { transform: "scale(1.04, 0.93)", offset: 0.35 }, { transform: "none" }],
          { duration: 220, easing: "ease-out", composite: "add" }
        );
      }, (at - now) * 1000);
    }
  });
  useEffect(() => {
    if (!beating) return;
    const id = setInterval(() => beatTick(), BEAT_TICK_MS);
    return () => clearInterval(id);
  }, [beating]);

  /** 太久沒人按：另一隻動物從旁邊探頭叫一聲，牠的鍵跟著亮起來 */
  const callOut = useEffectEvent(() => {
    if (document.hidden || singingRef.current || nowMs() - lastTouchRef.current < IDLE_MS) return;
    const key = pick(setRef.current.keys.filter((k) => k.midi !== starRef.current));
    setPeek({ key, side: pick(["left", "right"] as const), id: nowMs() });
    // 聲音還沒解鎖（還沒有人碰過）就安靜地探頭
    if (audioManager.context?.state === "running" && callsRef.current++ < MAX_CALLS) sing(key, undefined, 1.2);
  });
  useEffect(() => {
    const id = setInterval(() => callOut(), IDLE_MS);
    return () => clearInterval(id);
  }, []);
  const peekId = peek?.id;
  useEffect(() => {
    if (peekId === undefined) return;
    const id = setTimeout(() => setPeek(null), PEEK_MS);
    return () => clearTimeout(id);
  }, [peekId]);

  const stopChorus = () => {
    timersRef.current.forEach(clearTimeout);
    timersRef.current = [];
    busRef.current?.stopAll();
    singingRef.current = false;
    setSinging(false);
    // 唱完了，鼓回到平常的速度
    const ctx = audioManager.context;
    if (beatRef.current && ctx) startBeat(ctx.currentTime + 0.1, BEAT_BPM);
    lastTouchRef.current = nowMs();
  };

  /** 動物合唱：整組動物自己唱一小段兒歌，每按一次換一首 */
  const toggleChorus = () => {
    audioManager.pop();
    awake();
    if (singingRef.current) {
      stopChorus();
      return;
    }
    if (CHORUSES.length === 0) return;
    const { notes, bpm } = CHORUSES[chorusIndexRef.current++ % CHORUSES.length];
    singingRef.current = true;
    setSinging(true);
    withAudio((ctx) => {
      if (!singingRef.current) return;
      const start = ctx.currentTime + CHORUS_LEAD;
      // 鼓開著的話，跟這首歌一起重新起拍
      if (beatRef.current) startBeat(start, bpm);
      for (const n of notes) {
        const key = setRef.current.keys.find((k) => k.midi === n.midi);
        if (!key) continue;
        sing(key, start + n.time, n.duration * 0.95);
        timersRef.current.push(
          setTimeout(() => {
            lights.flash(n.midi, n.duration * 800);
            showStar(key);
          }, (n.time + CHORUS_LEAD) * 1000)
        );
      }
      const last = notes[notes.length - 1];
      timersRef.current.push(setTimeout(stopChorus, (last.time + last.duration + CHORUS_LEAD) * 1000 + 300));
    });
  };

  /** 拍舞台也有反應：組裡的動物輪流跳出來叫一聲（跳著換，每次都不一樣） */
  const tapStage = () => {
    awake();
    const keys = setRef.current.keys;
    stageTapRef.current = (stageTapRef.current + 3) % keys.length;
    const key = keys[stageTapRef.current];
    lights.flash(key.midi, 300);
    showStar(key);
    withAudio(() => sing(key, undefined, 1.2));
  };

  /** 摸到探頭的那隻：牠就跳到台上 */
  const tapPeek = (key: AnimalSetKey) => {
    awake();
    lights.flash(key.midi, 300);
    showStar(key);
    withAudio(() => sing(key, undefined, 1.2));
  };

  const chooseSet = (next: AnimalSet) => {
    audioManager.pop();
    awake();
    if (next.id === setRef.current.id) return;
    stopChorus();
    repeatRef.current.forEach((timer) => clearTimeout(timer));
    repeatRef.current.clear();
    lights.clear();
    starRef.current = homeStar(next).midi;
    setRef.current = next;
    setSetId(next.id);
  };

  // 發聲匯流排與錄音；離開頁面或切到背景時全部停下來
  useEffect(() => {
    const bus = new VoiceBus(MAX_VOICES);
    busRef.current = bus;
    SAMPLES.forEach((path) => bus.load(path));
    const timers = timersRef;
    const repeats = repeatRef.current;

    const beat = beatRef;
    const silence = () => {
      beat.current?.bus.disconnect();
      beat.current = null;
      timers.current.forEach(clearTimeout);
      timers.current = [];
      repeats.forEach((timer) => clearTimeout(timer));
      repeats.clear();
      bus.stopAll();
      singingRef.current = false;
    };
    const onHide = () => {
      if (!document.hidden) return;
      silence();
      lights.clear();
      setSinging(false);
      setBeating(false);
    };
    document.addEventListener("visibilitychange", onHide);

    return () => {
      document.removeEventListener("visibilitychange", onHide);
      silence();
      busRef.current = null;
    };
  }, [lights]);

  const glissando = useGlissando(
    (key) => pressKey(Number(key)),
    (key) => releaseKey(Number(key))
  );

  const home = homeStar(set);

  return (
    <div
      className="zoo-layout select-none"
      style={{ background: `linear-gradient(${set.sky[0]}, ${set.sky[1]})` }}
      onContextMenu={(e) => e.preventDefault()}
    >
      {/* 換一組動物、打拍子、動物合唱 */}
      <div className="zoo-tools">
        {ANIMAL_SETS.map((s) => {
          const Art = artOf(s.icon);
          const on = s.id === set.id;
          return (
            <PressButton
              key={s.id}
              aria-label={s.name}
              aria-pressed={on}
              onPress={() => chooseSet(s)}
              className="toy zoo-tool p-1 [&>svg]:w-full [&>svg]:h-full"
              style={toneVars(on ? "yellow" : "white")}
            >
              <Art />
            </PressButton>
          );
        })}
        <PressButton
          aria-label="打拍子"
          aria-pressed={beating}
          onPress={toggleBeat}
          className="toy zoo-tool"
          style={toneVars(beating ? "green" : "white")}
        >
          <DrumIcon />
        </PressButton>
        <PressButton
          aria-label={singing ? "停" : "動物合唱"}
          aria-pressed={singing}
          onPress={toggleChorus}
          className="toy zoo-tool"
          style={toneVars(singing ? "red" : "blue")}
        >
          <Icon name={singing ? "pause" : "music"} size={28} />
        </PressButton>
      </div>

      {/* 舞台：一開始就有一隻站著，剛剛叫的動物跳出來（直接切換屬性，不重畫） */}
      <div key={set.id} ref={stageRef} onPointerDown={tapStage} className="zoo-stage">
        <span className="zoo-floor" aria-hidden />
        {peek && (
          <span
            key={peek.id}
            className="zoo-peek"
            data-side={peek.side}
            style={{ animationDuration: `${PEEK_MS}ms` }}
            onPointerDown={(e) => {
              e.stopPropagation();
              tapPeek(peek.key);
            }}
          >
            {createElement(artOf(peek.key.art))}
          </span>
        )}
        {set.keys.map((k) => {
          const Art = artOf(k.art);
          return (
            <div
              key={k.midi}
              ref={(el) => {
                if (el) starEls.current.set(k.midi, el);
                else starEls.current.delete(k.midi);
              }}
              data-on={k === home ? "" : undefined}
              className="zoo-star"
            >
              <div className="zoo-star-art">
                <Art />
              </div>
              <span className="zoo-name" style={{ backgroundColor: set.body }}>
                {k.name}
              </span>
            </div>
          );
        })}
      </div>

      {/* 鍵盤本體：四個一排、兩排，由低到高剛好一個八度 */}
      <div className="zoo-keys" style={{ backgroundColor: set.body }} {...glissando}>
        {set.keys.map((k) => {
          const Art = artOf(k.art);
          return (
            <div
              key={k.midi}
              data-key={k.midi}
              data-hint={peek?.key === k ? "" : undefined}
              ref={lights.register(k.midi)}
              className="zoo-key group/key"
              style={{ backgroundColor: k.color }}
            >
              <div className="w-full h-full pointer-events-none transition-transform duration-100 group-data-[down]/key:scale-115 group-data-[down]/key:-rotate-6 [&>svg]:w-full [&>svg]:h-full">
                <Art />
              </div>
            </div>
          );
        })}
      </div>

      {/* ElevenLabs 免費方案要求註明來源 */}
      <p className="zoo-credit">部分音效：elevenlabs.io</p>
    </div>
  );
}
