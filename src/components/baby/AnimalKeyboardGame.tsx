"use client";

import { useEffect, useRef, useState } from "react";
import { audioManager } from "@/lib/audio/AudioManager";
import { useSettings } from "@/lib/settings/SettingsContext";
import { ANIMALS } from "@/components/svg/animals";
import { ALL_SONGS } from "@/lib/rhythm/songs";
import { animalRate, type DemoNote } from "@/lib/piano/keyboard";
import { ANIMAL_SETS, chorusNotes, type AnimalSet, type AnimalSetKey } from "@/lib/piano/animalSets";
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
const MAX_FLOATS = 12;
const NOTE_SYMBOLS = ["♪", "♫", "♩", "♬"];

/** 歌曲清單會變長：每一首的合唱譜先配好，旋律寫壞的跳過 */
const CHORUSES: DemoNote[][] = ALL_SONGS.flatMap((song) => {
  try {
    const notes = chorusNotes(song, CHORUS_BEATS);
    return notes.length > 0 ? [notes] : [];
  } catch {
    return [];
  }
});

const SAMPLES = [
  ...new Set(ANIMAL_SETS.flatMap((s) => s.keys.flatMap((k) => ("sample" in k.voice ? [k.voice.sample] : [])))),
];

const artOf = (name: string) => (ANIMALS.find((a) => a.name === name) ?? ANIMALS[0]).component;

export default function AnimalKeyboardGame() {
  const { settings } = useSettings();
  const [setId, setSetId] = useState(ANIMAL_SETS[0].id);
  const [singing, setSinging] = useState(false);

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
  const starRef = useRef<number | null>(null);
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
    stage.toggleAttribute("data-started", true);
    if (starRef.current !== null && starRef.current !== key.midi) {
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

  const pressKey = (midi: number) => {
    const key = setRef.current.keys.find((k) => k.midi === midi);
    if (!key) return;
    lights.fingerDown(midi);
    singWhileHeld(key);
  };

  const releaseKey = (midi: number) => {
    if (lights.fingerUp(midi) === 0) stopRepeat(midi);
  };

  const stopChorus = () => {
    timersRef.current.forEach(clearTimeout);
    timersRef.current = [];
    busRef.current?.stopAll();
    singingRef.current = false;
    setSinging(false);
  };

  /** 動物合唱：整組動物自己唱一小段兒歌，每按一次換一首 */
  const toggleChorus = () => {
    audioManager.pop();
    if (singingRef.current) {
      stopChorus();
      return;
    }
    if (CHORUSES.length === 0) return;
    const notes = CHORUSES[chorusIndexRef.current++ % CHORUSES.length];
    singingRef.current = true;
    setSinging(true);
    withAudio((ctx) => {
      if (!singingRef.current) return;
      const start = ctx.currentTime + CHORUS_LEAD;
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
    const keys = setRef.current.keys;
    stageTapRef.current = (stageTapRef.current + 3) % keys.length;
    const key = keys[stageTapRef.current];
    lights.flash(key.midi, 300);
    showStar(key);
    withAudio(() => sing(key, undefined, 1.2));
  };

  const chooseSet = (next: AnimalSet) => {
    audioManager.pop();
    if (next.id === setRef.current.id) return;
    stopChorus();
    repeatRef.current.forEach((timer) => clearTimeout(timer));
    repeatRef.current.clear();
    lights.clear();
    starRef.current = null;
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

    const silence = () => {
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

  return (
    <div
      className="fixed inset-0 flex flex-col select-none overflow-hidden transition-colors duration-300"
      style={{ touchAction: "none", background: `linear-gradient(${set.sky[0]}, ${set.sky[1]})` }}
      onContextMenu={(e) => e.preventDefault()}
    >
      {/* 換一組動物、動物合唱 */}
      <div className="flex items-center gap-3 pl-20 pr-4 pt-3 h-[76px] shrink-0">
        {ANIMAL_SETS.map((s) => {
          const Icon = artOf(s.icon);
          const on = s.id === set.id;
          return (
            <button
              key={s.id}
              type="button"
              aria-label={s.name}
              aria-pressed={on}
              onClick={() => chooseSet(s)}
              className={`w-14 h-14 rounded-full p-1.5 shadow-md active:scale-90 transition-transform [&>svg]:w-full [&>svg]:h-full ${
                on ? "scale-110 ring-4 ring-white" : "bg-white"
              }`}
              style={on ? { backgroundColor: s.body } : undefined}
            >
              <Icon />
            </button>
          );
        })}
        <span className="flex-1" />
        <button
          type="button"
          aria-label="動物合唱"
          aria-pressed={singing}
          onClick={toggleChorus}
          className={`w-14 h-14 rounded-full flex items-center justify-center text-3xl leading-none shadow-md active:scale-90 transition-transform ${
            singing ? "bg-[#FFD54F] ring-4 ring-white animate-pulse" : "bg-white"
          }`}
        >
          {singing ? "⏹" : "🎵"}
        </button>
      </div>

      {/* 舞台：剛剛叫的動物跳出來（直接切換屬性，不重畫） */}
      <div
        key={set.id}
        ref={stageRef}
        onPointerDown={tapStage}
        className="group relative flex-1 min-h-0 landscape:flex-none landscape:absolute landscape:top-1 landscape:left-[280px] landscape:right-[88px] landscape:h-[76px]"
      >
        <span className="absolute inset-0 flex items-center justify-center text-2xl font-black text-[#90A4AE] animate-pulse group-data-[started]:hidden">
          按按看！👇
        </span>
        {set.keys.map((k) => {
          const Art = artOf(k.art);
          return (
            <div
              key={k.midi}
              ref={(el) => {
                if (el) starEls.current.set(k.midi, el);
                else starEls.current.delete(k.midi);
              }}
              className="absolute inset-0 hidden data-[on]:flex flex-col landscape:flex-row items-center justify-center gap-1 landscape:gap-3 py-1"
            >
              <div className="flex-1 landscape:flex-none landscape:h-full min-h-0 max-h-44 aspect-square [&>svg]:w-full [&>svg]:h-full">
                <Art />
              </div>
              <span
                className="px-5 py-0.5 rounded-full text-xl font-black text-white shadow"
                style={{ backgroundColor: set.body }}
              >
                {k.name}
              </span>
            </div>
          );
        })}
      </div>

      {/* 鍵盤本體：直向兩排、橫向一排，由低到高剛好一個八度 */}
      <div
        className="mx-2 mb-1 rounded-[2rem] p-3 shadow-2xl h-[52%] landscape:h-auto landscape:flex-1 landscape:min-h-0 transition-colors duration-300"
        style={{ backgroundColor: set.body }}
      >
        <div className="h-full grid grid-cols-4 landscape:grid-cols-8 gap-[6px]" {...glissando}>
          {set.keys.map((k) => {
            const Art = artOf(k.art);
            return (
              <div
                key={k.midi}
                data-key={k.midi}
                ref={lights.register(k.midi)}
                className="group/key min-h-0 rounded-2xl flex items-center justify-center p-1.5 pb-3 transition-transform duration-75 shadow-[inset_0_-10px_0_rgba(0,0,0,0.2)] data-[down]:translate-y-[6px] data-[down]:brightness-110 data-[down]:shadow-[inset_0_-2px_0_rgba(0,0,0,0.2)]"
                style={{ backgroundColor: k.color }}
              >
                <div className="w-full max-w-24 max-h-full aspect-square pointer-events-none transition-transform duration-100 group-data-[down]/key:scale-125 group-data-[down]/key:-rotate-6 [&>svg]:w-full [&>svg]:h-full">
                  <Art />
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* ElevenLabs 免費方案要求註明來源 */}
      <p className="pb-2 text-center text-[10px] text-[#90A4AE]">部分音效：elevenlabs.io</p>
    </div>
  );
}
