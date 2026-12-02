"use client";

import { useEffect, useRef, useState } from "react";
import { audioManager } from "@/lib/audio/AudioManager";
import { useSettings } from "@/lib/settings/SettingsContext";
import { ANIMALS } from "@/components/svg/animals";
import { ALL_SONGS } from "@/lib/rhythm/songs";
import {
  KEYBOARD_HIGH,
  KEYBOARD_LOW,
  animalRate,
  buildKeys,
  playableSongs,
  type PlayableSong,
} from "@/lib/piano/keyboard";
import { createGuide, guidePress, guideProgress, guideTarget, type GuideState } from "@/lib/piano/guide";
import { TIMBRES, type Timbre } from "@/lib/piano/voices";
import { VoiceBus, withAudio, type VoiceHandle } from "./babyAudio";
import { useGlissando } from "./useGlissando";
import { useKeyLights } from "./useKeyLights";

const KEYS = buildKeys(KEYBOARD_LOW, KEYBOARD_HIGH);
const WHITE_COUNT = KEYS.filter((k) => !k.black).length;
const WHITE_PCT = 100 / WHITE_COUNT;
const BLACK_PCT = WHITE_PCT * 0.6;
/** 歌曲清單會變長：每一首都先配好鍵盤彈得到的音（只用一顆「唱歌」鈕輪流換，不會多出一堆按鈕） */
const PLAYABLE = playableSongs(ALL_SONGS, KEYBOARD_LOW, KEYBOARD_HIGH);
const NOTE_SYMBOLS = ["♪", "♫", "♩", "♬"];
/** 自動彈奏比排程時間晚一點開始，讓第一個音也排得進去 */
const DEMO_LEAD = 0.15;
/** 同時最多幾個音（整隻手拍下去也不會爆音） */
const MAX_VOICES = 8;
/** 畫面上同時最多幾個飄起來的音符 */
const MAX_FLOATS = 18;
/** 拍舞台上的伴舞動物：左邊那隻唱低音、中間中音、右邊高音（每拍一下換一個音） */
const STAGE_NOTES = [
  [60, 64, 62],
  [65, 67, 65],
  [72, 69, 71],
];
/** 每種音色有自己的三隻伴舞動物 */
const DANCERS: Record<string, string[]> = {
  piano: ["rabbit", "cat", "panda"],
  xylophone: ["monkey", "giraffe", "zebra"],
  musicbox: ["sheep", "mouse", "koala"],
  cat: ["tiger", "cat", "lion"],
  bird: ["chicken", "duck", "turkey"],
};

type Mode = { kind: "idle" } | { kind: "demo"; songId: string } | { kind: "guide"; songId: string };

/** 鍵的水平中心（佔鍵盤寬度的百分比） */
const keyCenter = (midi: number) => {
  const key = KEYS.find((k) => k.midi === midi);
  if (!key) return 50;
  return key.black ? (key.whiteIndex + 1) * WHITE_PCT : (key.whiteIndex + 0.5) * WHITE_PCT;
};

const keyColor = (midi: number) => KEYS.find((k) => k.midi === midi)?.color ?? "#546E7A";

function XylophoneIcon() {
  return (
    <svg viewBox="0 0 32 32" width="30" height="30" aria-hidden>
      {["#EF5350", "#FFB300", "#66BB6A", "#29B6F6"].map((c, i) => (
        <rect key={c} x={3 + i * 7} y={5 + i * 2} width="5" height={22 - i * 4} rx="2" fill={c} />
      ))}
      <line x1="6" y1="29" x2="27" y2="4" stroke="#6D4C41" strokeWidth="2" strokeLinecap="round" />
      <circle cx="27" cy="4" r="3" fill="#6D4C41" />
    </svg>
  );
}

export default function PianoGame() {
  const { settings } = useSettings();
  const [timbreId, setTimbreId] = useState(TIMBRES[0].id);
  const [mode, setMode] = useState<Mode>({ kind: "idle" });
  /** 跟著彈：現在亮哪個鍵、彈到哪裡了 */
  const [target, setTarget] = useState<number | null>(null);
  const [progress, setProgress] = useState(0);
  /** 「唱歌」鈕上現在是哪一首（PLAYABLE 的索引） */
  const [songIndex, setSongIndex] = useState(0);

  const timbre = TIMBRES.find((t) => t.id === timbreId) ?? TIMBRES[0];
  const timbreRef = useRef<Timbre>(timbre);
  const modeRef = useRef<Mode>(mode);
  const guideRef = useRef<GuideState | null>(null);
  const songIndexRef = useRef(0);

  const keyBusRef = useRef<VoiceBus | null>(null);
  const demoBusRef = useRef<VoiceBus | null>(null);
  const timersRef = useRef<ReturnType<typeof setTimeout>[]>([]);
  const dancerEls = useRef<(HTMLDivElement | null)[]>([]);
  const floatLayerRef = useRef<HTMLDivElement>(null);
  /** 每個鍵正在響的聲音（放開琴鍵時收音用） */
  const heldRef = useRef(new Map<number, VoiceHandle>());
  const lights = useKeyLights();
  const floatCountRef = useRef(0);
  const stageTapRef = useRef(0);

  useEffect(() => {
    audioManager.init();
    audioManager.setVolume(settings.volume);
  }, [settings.volume]);

  /** 鍵上方飄出一個音符（或星星） */
  const spawnFloat = (midi: number, symbol?: string) => {
    const layer = floatLayerRef.current;
    if (!layer || layer.childElementCount >= MAX_FLOATS) return;
    const el = document.createElement("span");
    el.textContent = symbol ?? NOTE_SYMBOLS[floatCountRef.current++ % NOTE_SYMBOLS.length];
    el.style.cssText = `position:absolute;top:0;left:${keyCenter(midi)}%;color:${keyColor(midi)};font-size:3rem;font-weight:900;text-shadow:0 2px 0 #fff;`;
    layer.appendChild(el);
    el.animate(
      [
        { transform: "translate(-50%,-50%) scale(0.6)", opacity: 0 },
        { transform: "translate(-50%,-60%) scale(1.2)", opacity: 1, offset: 0.2 },
        { transform: "translate(-50%,-190%) scale(0.9)", opacity: 0 },
      ],
      { duration: 900, easing: "ease-out" }
    ).onfinish = () => el.remove();
  };

  /** 伴舞動物跳一下：低音左邊那隻、中音中間、高音右邊；big = 三隻一起大跳 */
  const dance = (midi: number, big = false) => {
    const third = Math.min(2, Math.floor(((midi - KEYBOARD_LOW) / (KEYBOARD_HIGH - KEYBOARD_LOW + 1)) * 3));
    dancerEls.current.forEach((el, i) => {
      if (!el || (!big && i !== third)) return;
      el.animate(
        [
          { transform: "translateY(0) rotate(0deg)" },
          { transform: `translateY(${big ? -55 : -32}%) rotate(${i === 1 ? 0 : i === 0 ? -10 : 10}deg)` },
          { transform: "translateY(0) rotate(0deg)" },
        ],
        { duration: big ? 520 : 300, easing: "ease-out", delay: big ? i * 90 : 0 }
      );
    });
  };

  /** 用目前的音色發一個音 */
  const sound = (bus: VoiceBus | null, midi: number, when?: number, maxDur?: number): VoiceHandle | null => {
    const t = timbreRef.current;
    if (!bus) return null;
    if (t.sample) {
      return (
        bus.playSample(t.sample, animalRate(midi), { when, maxDur: maxDur ?? 1.2 }) ??
        // 錄音還沒載好：先用鋼琴的聲音頂著
        (TIMBRES[0].recipe ? bus.play(TIMBRES[0].recipe, midi, { when, maxDur }) : null)
      );
    }
    return t.recipe ? bus.play(t.recipe, midi, { when, maxDur }) : null;
  };

  const clearTimers = () => {
    timersRef.current.forEach(clearTimeout);
    timersRef.current = [];
  };

  const goIdle = () => {
    clearTimers();
    demoBusRef.current?.stopAll();
    guideRef.current = null;
    modeRef.current = { kind: "idle" };
    setMode(modeRef.current);
    setTarget(null);
    setProgress(0);
  };

  const startDemo = (entry: PlayableSong) => {
    clearTimers();
    demoBusRef.current?.stopAll();
    guideRef.current = null;
    setTarget(null);
    modeRef.current = { kind: "demo", songId: entry.song.id };
    setMode(modeRef.current);
    setProgress(0);

    withAudio((ctx) => {
      if (modeRef.current.kind !== "demo" || modeRef.current.songId !== entry.song.id) return;
      const start = ctx.currentTime + DEMO_LEAD;
      for (const n of entry.notes) {
        sound(demoBusRef.current, n.midi, start + n.time, n.duration * 0.95);
        timersRef.current.push(
          setTimeout(() => {
            lights.flash(n.midi, n.duration * 800);
            spawnFloat(n.midi);
            dance(n.midi);
          }, (n.time + DEMO_LEAD) * 1000)
        );
      }
      const last = entry.notes[entry.notes.length - 1];
      timersRef.current.push(
        setTimeout(() => {
          goIdle();
          // 唱完了：鈕上換成下一首，再按就是新的歌
          pickSong(songIndexRef.current + 1);
        }, (last.time + last.duration + DEMO_LEAD) * 1000 + 300)
      );
    });
  };

  const startGuide = (entry: PlayableSong) => {
    clearTimers();
    demoBusRef.current?.stopAll();
    guideRef.current = createGuide(entry.notes.map((n) => n.midi));
    modeRef.current = { kind: "guide", songId: entry.song.id };
    setMode(modeRef.current);
    setTarget(guideTarget(guideRef.current));
    setProgress(0);
  };

  /** 跟著彈：這一下有沒有彈對；整首彈完就慶祝，然後換下一首繼續 */
  const guideStep = (midi: number) => {
    const guide = guideRef.current;
    const current = modeRef.current;
    if (!guide || current.kind !== "guide") return;
    const result = guidePress(guide, midi);
    guideRef.current = result.state;
    if (result.hit) spawnFloat(midi, "★");
    if (result.assist !== null) {
      // 彈錯好幾次了：鋼琴自己把那個音彈出來，歌繼續往下走
      const helped = result.assist;
      timersRef.current.push(
        setTimeout(() => {
          sound(keyBusRef.current, helped, undefined, 0.5);
          lights.flash(helped, 260);
          spawnFloat(helped, "★");
        }, 140)
      );
    }
    if (result.hit || result.assist !== null) {
      setTarget(guideTarget(result.state));
      setProgress(guideProgress(result.state));
    }
    if (result.finished) {
      guideRef.current = null;
      audioManager.success();
      dance(KEYBOARD_LOW, true);
      KEYS.filter((k) => !k.black).forEach((k, i) => {
        timersRef.current.push(setTimeout(() => spawnFloat(k.midi, "★"), 150 + i * 70));
      });
      timersRef.current.push(setTimeout(() => startGuide(pickSong(songIndexRef.current + 1)), 1800));
    }
  };

  const pressKey = (midi: number) => {
    lights.fingerDown(midi);
    spawnFloat(midi);
    dance(midi);
    withAudio(() => {
      heldRef.current.get(midi)?.stop(0.05);
      const handle = sound(keyBusRef.current, midi);
      if (handle) heldRef.current.set(midi, handle);
    });
    guideStep(midi);
  };

  const releaseKey = (midi: number) => {
    if (lights.fingerUp(midi) > 0) return;
    // 鋼琴放開就收音，木琴、音樂盒這些讓它自己響完
    if (timbreRef.current.recipe?.damp) heldRef.current.get(midi)?.stop(0.18);
    heldRef.current.delete(midi);
  };

  const chooseTimbre = (next: Timbre) => {
    timbreRef.current = next;
    setTimbreId(next.id);
    if (next.sample) keyBusRef.current?.load(next.sample);
    const playing = modeRef.current;
    const entry = playing.kind === "demo" ? PLAYABLE.find((p) => p.song.id === playing.songId) : undefined;
    if (entry) {
      // 正在自動彈：換成新音色從頭再彈
      startDemo(entry);
      return;
    }
    // 換音色時彈三個音讓寶寶聽聽看
    withAudio((ctx) => {
      [60, 64, 67].forEach((midi, i) => {
        sound(keyBusRef.current, midi, ctx.currentTime + i * 0.13, 0.5);
        timersRef.current.push(
          setTimeout(() => {
            lights.flash(midi, 160);
            dance(midi);
          }, i * 130)
        );
      });
    });
  };

  /** 把「唱歌」鈕換到第 index 首（超過就從頭） */
  const pickSong = (index: number): PlayableSong => {
    const wrapped = ((index % PLAYABLE.length) + PLAYABLE.length) % PLAYABLE.length;
    songIndexRef.current = wrapped;
    setSongIndex(wrapped);
    return PLAYABLE[wrapped];
  };

  /** 「唱歌」鈕：沒在唱就唱鈕上這首；正在唱或正在跟著彈，就換下一首 */
  const nextSong = () => {
    audioManager.pop();
    if (PLAYABLE.length === 0) return;
    const current = modeRef.current;
    if (current.kind === "idle") {
      startDemo(pickSong(songIndexRef.current));
    } else if (current.kind === "guide") {
      startGuide(pickSong(songIndexRef.current + 1));
    } else {
      startDemo(pickSong(songIndexRef.current + 1));
    }
  };

  const stopSong = () => {
    audioManager.pop();
    goIdle();
  };

  /** 拍舞台（伴舞動物那一區）也有聲音：拍到哪隻動物，牠就跳起來唱一個音 */
  const tapStage = (e: React.PointerEvent<HTMLDivElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    const third = Math.max(0, Math.min(2, Math.floor(((e.clientX - rect.left) / rect.width) * 3)));
    const notes = STAGE_NOTES[third];
    const midi = notes[stageTapRef.current++ % notes.length];
    dance(midi);
    spawnFloat(midi);
    lights.flash(midi, 220);
    withAudio(() => sound(keyBusRef.current, midi, undefined, 0.6));
  };

  const toggleGuide = () => {
    audioManager.pop();
    if (modeRef.current.kind === "guide") {
      goIdle();
      return;
    }
    if (PLAYABLE.length > 0) startGuide(pickSong(songIndexRef.current));
  };

  // 發聲匯流排、伴舞動物的搖擺；離開頁面或切到背景時全部停下來
  useEffect(() => {
    const keyBus = new VoiceBus(MAX_VOICES);
    const demoBus = new VoiceBus(MAX_VOICES);
    keyBusRef.current = keyBus;
    demoBusRef.current = demoBus;
    const timers = timersRef;
    const held = heldRef.current;

    const onHide = () => {
      if (!document.hidden) return;
      timers.current.forEach(clearTimeout);
      timers.current = [];
      demoBus.stopAll();
      keyBus.stopAll();
      held.clear();
      lights.clear();
      if (modeRef.current.kind === "demo") {
        modeRef.current = { kind: "idle" };
        setMode(modeRef.current);
      }
    };
    document.addEventListener("visibilitychange", onHide);

    return () => {
      document.removeEventListener("visibilitychange", onHide);
      timers.current.forEach(clearTimeout);
      timers.current = [];
      keyBus.stopAll();
      demoBus.stopAll();
      keyBusRef.current = null;
      demoBusRef.current = null;
    };
  }, [lights]);

  const glissando = useGlissando(
    (key) => pressKey(Number(key)),
    (key) => releaseKey(Number(key))
  );

  const dancers = (DANCERS[timbre.id] ?? DANCERS.piano).map((name) => ANIMALS.find((a) => a.name === name) ?? ANIMALS[0]);
  const activeSong = mode.kind === "idle" ? null : mode.songId;
  const guiding = mode.kind === "guide";
  const playing = mode.kind === "demo";
  const shownSong = PLAYABLE[songIndex] ?? null;

  return (
    <div
      className="fixed inset-0 flex flex-col bg-gradient-to-b from-[#FFF8E1] to-[#FCE4EC] select-none overflow-hidden"
      style={{ touchAction: "none" }}
      onContextMenu={(e) => e.preventDefault()}
    >
      <div className="flex flex-col landscape:flex-row landscape:items-center landscape:pl-20 gap-2 landscape:gap-3 pt-3 landscape:pt-2">
        {/* 換音色 */}
        <div className="flex items-center gap-2 pl-20 landscape:pl-0 h-14 shrink-0">
          {TIMBRES.map((t) => {
            const on = t.id === timbre.id;
            return (
              <button
                key={t.id}
                type="button"
                aria-label={t.name}
                aria-pressed={on}
                onClick={() => chooseTimbre(t)}
                className={`w-12 h-12 rounded-full flex items-center justify-center text-2xl leading-none shadow-md active:scale-90 transition-transform ${
                  on ? "scale-110 ring-4 ring-white" : "bg-white"
                }`}
                style={on ? { backgroundColor: t.body } : undefined}
              >
                {t.icon === "xylophone" ? <XylophoneIcon /> : t.icon}
              </button>
            );
          })}
        </div>

        {/* 跟著彈的開關、唱歌（每按一次換一首）、正在唱時的停止鈕 */}
        <div className="flex items-center gap-2 px-3 landscape:px-1 py-1 h-14 shrink-0">
          <button
            type="button"
            aria-label="跟著亮起來的鍵彈"
            aria-pressed={guiding}
            onClick={toggleGuide}
            className={`relative shrink-0 w-12 h-12 rounded-full flex items-center justify-center text-2xl leading-none shadow-md active:scale-90 transition-transform ${
              guiding ? "bg-[#66BB6A] ring-4 ring-white" : "bg-white"
            }`}
          >
            <span>👆</span>
            <span className={`absolute -top-1 -right-1 text-base ${guiding ? "animate-bounce" : ""}`}>⭐</span>
          </button>
          <span className="shrink-0 w-px h-8 bg-[#F8BBD0]" />
          {shownSong && (
            <button
              type="button"
              aria-label={playing || guiding ? "換下一首" : `唱歌：${shownSong.song.title}`}
              onClick={nextSong}
              className={`relative shrink-0 w-[4.5rem] h-12 rounded-2xl flex flex-col items-center justify-center shadow-md active:scale-90 transition-transform ${
                activeSong ? "bg-[#FFD54F] ring-4 ring-white" : "bg-white"
              }`}
            >
              <span key={shownSong.song.id} className={`text-2xl leading-none ${playing ? "animate-pulse" : "animate-bounce-in"}`}>
                {shownSong.song.emoji}
              </span>
              <span className="mt-0.5 w-full px-1 text-[9px] leading-none font-black text-[#5D4037] truncate text-center">
                {shownSong.song.title}
              </span>
              <span className="absolute -top-1.5 -right-1.5 w-6 h-6 rounded-full bg-[#EC407A] text-white text-sm font-black flex items-center justify-center shadow">
                {playing || guiding ? "»" : "♪"}
              </span>
            </button>
          )}
          {playing && (
            <button
              type="button"
              aria-label="停止"
              onClick={stopSong}
              className="shrink-0 w-12 h-12 rounded-full bg-white flex items-center justify-center text-2xl leading-none shadow-md active:scale-90 transition-transform animate-bounce-in"
            >
              ⏹
            </button>
          )}
        </div>
      </div>

      {/* 舞台：伴舞的小動物，彈琴牠們就跳 */}
      <div className="flex-1 min-h-0 flex items-end justify-center gap-[6%] px-6 pt-1" onPointerDown={tapStage}>
        {dancers.map((animal, i) => {
          const Animal = animal.component;
          return (
            <div
              key={`${timbre.id}-${animal.name}`}
              ref={(el) => {
                dancerEls.current[i] = el;
              }}
              className="h-full max-h-28 aspect-square origin-bottom animate-bounce-in [&>svg]:w-full [&>svg]:h-full"
            >
              <Animal />
            </div>
          );
        })}
      </div>

      {/* 玩具鋼琴本體 */}
      <div
        className="mx-2 mb-3 rounded-[2rem] p-3 pt-2 shadow-2xl h-[50%] landscape:h-[56%] flex flex-col transition-colors duration-300"
        style={{ backgroundColor: timbre.body }}
      >
        <div className="flex items-center justify-between px-3 pb-2 h-7">
          <span className="flex gap-1.5">
            {[0, 1, 2].map((i) => (
              <span key={i} className="w-3 h-3 rounded-full block" style={{ backgroundColor: timbre.trim }} />
            ))}
          </span>
          {guiding ? (
            // 跟著彈的進度：星星走到最右邊就彈完一首
            <span className="relative flex-1 mx-4 h-3 rounded-full" style={{ backgroundColor: timbre.trim }}>
              <span
                className="absolute inset-y-0 left-0 rounded-full bg-[#FFD54F] transition-[width] duration-200"
                style={{ width: `${Math.max(4, progress * 100)}%` }}
              />
            </span>
          ) : (
            <span className="text-white font-black text-base tracking-widest">♪ {timbre.name} ♪</span>
          )}
          <span className="flex gap-1.5">
            {[0, 1, 2].map((i) => (
              <span key={i} className="w-3 h-3 rounded-full block" style={{ backgroundColor: timbre.trim }} />
            ))}
          </span>
        </div>

        <div className="relative flex-1 flex" {...glissando}>
          {KEYS.filter((k) => !k.black).map((k) => (
            <div
              key={k.midi}
              data-key={k.midi}
              ref={lights.register(k.midi)}
              className={`flex-1 mx-[2px] rounded-b-2xl rounded-t-md flex items-end justify-center pb-3 transition-transform duration-75 shadow-[inset_0_-10px_0_rgba(0,0,0,0.18)] data-[down]:translate-y-[6px] data-[down]:brightness-125 data-[down]:shadow-[inset_0_-2px_0_rgba(0,0,0,0.2)] ${
                target === k.midi ? "outline outline-[5px] outline-offset-[-5px] outline-white" : ""
              }`}
              style={{ backgroundColor: k.color }}
            >
              <span className="w-9 h-9 max-w-full rounded-full bg-white/90 flex items-center justify-center text-xs font-black text-[#5D4037] pointer-events-none">
                {k.label}
              </span>
            </div>
          ))}

          {KEYS.filter((k) => k.black).map((k) => (
            <div
              key={k.midi}
              data-key={k.midi}
              ref={lights.register(k.midi)}
              className={`absolute top-0 h-[58%] rounded-b-xl z-10 transition-transform duration-75 shadow-[inset_0_-8px_0_rgba(255,255,255,0.12)] data-[down]:translate-y-[4px] data-[down]:bg-[#546E7A] ${
                target === k.midi ? "bg-[#78909C] outline outline-4 outline-offset-[-4px] outline-white" : "bg-[#263238]"
              }`}
              style={{ left: `${(k.whiteIndex + 1) * WHITE_PCT - BLACK_PCT / 2}%`, width: `${BLACK_PCT}%` }}
            />
          ))}

          {/* 跟著彈：星星在該按的鍵上面跳 */}
          {target !== null && (
            <span
              className={`absolute z-20 -translate-x-1/2 pointer-events-none text-4xl landscape:text-3xl leading-none animate-bounce ${
                KEYS.find((k) => k.midi === target)?.black ? "top-[18%]" : "top-[62%] landscape:top-[32%]"
              }`}
              style={{ left: `${keyCenter(target)}%` }}
            >
              ⭐
            </span>
          )}

          {/* 飄出來的音符（直接加減 DOM，不經過 React） */}
          <div ref={floatLayerRef} className="absolute inset-0 z-20 pointer-events-none" />
        </div>
      </div>
    </div>
  );
}
