"use client";

import { useEffect, useEffectEvent, useRef, useState } from "react";
import { audioManager } from "@/lib/audio/AudioManager";
import { useSettings } from "@/lib/settings/SettingsContext";
import { buzz } from "@/lib/utils/haptics";
import { ANIMALS } from "@/components/svg/animals";
import {
  TICKS_PER_SEC,
  createWorld,
  pointerDown,
  pointerMove,
  pointerUp,
  resizeWorld,
  stepWorld,
  type BalloonEvent,
  type World,
} from "@/lib/balloons/sim";
import { skyAt, type Sky } from "@/lib/balloons/sky";
import { voiceForAnimal } from "@/lib/piano/animalSets";
import { TIMBRES, type VoiceRecipe } from "@/lib/piano/voices";
import { VoiceBus, withAudio } from "./babyAudio";
import { critterTransform, drawScene } from "./balloonArt";

const STEP_MS = 1000 / TICKS_PER_SEC;
/** 一格最多補幾個 tick（切回來時不會一口氣快轉） */
const MAX_STEPS = 5;
/** 天空的顏色每隔幾 tick 重算一次就夠了 */
const SKY_EVERY = 6;

/** 禮物氣球裡會掉出來的小動物：有叫聲的才放進來 */
const CRITTER_ANIMALS = ANIMALS.filter((a) => voiceForAnimal(a.name) !== null);

/** 戳破氣球的音高：五聲音階，怎麼亂戳都好聽；小氣球音比較高 */
const POP_SCALE = [60, 62, 64, 67, 69, 72, 74, 76, 79, 81];

const BOOP: VoiceRecipe = {
  octave: 0,
  syllables: [{ at: 0, dur: 0.16, wave: "sine", pitch: [1, 1.5], gain: 0.2, attack: 0.004, shape: "exp" }],
};
const PUFF: VoiceRecipe = {
  octave: 0,
  syllables: [{ at: 0, dur: 0.1, wave: "triangle", pitch: [1, 1.08], gain: 0.1, attack: 0.02, shape: "hold" }],
};
const BOOM: VoiceRecipe = {
  octave: -2,
  syllables: [
    { at: 0, dur: 0.3, wave: "sine", pitch: [1.6, 0.6], gain: 0.28, attack: 0.004, shape: "exp" },
    { at: 0, dur: 0.12, wave: "noise", pitch: [1, 1], gain: 0.12, attack: 0.002, shape: "exp", filter: { type: "lowpass", freq: 900, q: 0.7 } },
  ],
};
/** 氣球破掉的「啵」：短短一下雜訊 */
const SNAP: VoiceRecipe = {
  octave: 0,
  syllables: [
    { at: 0, dur: 0.06, wave: "noise", pitch: [1, 1], gain: 0.3, attack: 0.001, shape: "exp", filter: { type: "bandpass", freq: 800, q: 1 } },
  ],
};
const TWINKLE = TIMBRES.find((t) => t.id === "musicbox")?.recipe ?? BOOP;
/** 同時最多幾個聲音：所有音效都走同一條有壓縮器的匯流排，亂拍也不會破音 */
const MAX_VOICES = 10;

const CHEERS = ["/sounds/voices/wow.mp3", "/sounds/voices/great-job.mp3"];
const LAUGH = "/sounds/feedback/laugh.mp3";
const CLAP = "/sounds/feedback/clap.mp3";
const CLIPS = [
  ...CHEERS,
  LAUGH,
  CLAP,
  ...CRITTER_ANIMALS.flatMap((a) => {
    const voice = voiceForAnimal(a.name);
    return voice && "sample" in voice ? [voice.sample] : [];
  }),
];

interface CritterView {
  id: number;
  animal: number;
  size: number;
}

export default function BabyGame() {
  const { settings } = useSettings();
  const rootRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const worldRef = useRef<World | null>(null);
  const critterEls = useRef(new Map<number, HTMLDivElement>());
  const busRef = useRef<VoiceBus | null>(null);
  const timersRef = useRef<ReturnType<typeof setTimeout>[]>([]);
  /** 聲音的節流：上一次爆破聲、笑聲的時間，還有連環爆彈到第幾個音 */
  const soundRef = useRef({ lastPop: 0, lastLaugh: 0, chain: 0 });
  /** 草地上的小動物（只有來、走的時候才更新，位置每一格直接改 transform） */
  const [critters, setCritters] = useState<CritterView[]>([]);

  useEffect(() => {
    audioManager.init();
    audioManager.setVolume(settings.volume);
  }, [settings.volume]);

  /** 播一段錄音（走自己的匯流排）；還沒載好就交給共用的播放器 */
  const playClip = (path: string) => {
    if (!busRef.current?.playSample(path, 1, { gain: 0.8, keep: true })) audioManager.playFile(path);
  };

  /** 小動物叫一聲：有錄音播錄音，沒有就用合成的叫聲 */
  const critterCall = (animal: number) => {
    const info = CRITTER_ANIMALS[animal % CRITTER_ANIMALS.length];
    const voice = voiceForAnimal(info.name);
    if (voice && "sample" in voice) playClip(voice.sample);
    else if (voice) busRef.current?.play(voice.recipe, 64);
  };

  /** 把模擬裡發生的事變成聲音與畫面上的小動物 */
  const handleEvents = (world: World) => {
    if (world.events.length === 0) return;
    const events: BalloonEvent[] = world.events.splice(0, world.events.length);
    withAudio((ctx) => {
      const bus = busRef.current;
      if (!bus) return;
      const sound = soundRef.current;
      const now = performance.now();
      for (const e of events) {
        switch (e.type) {
          case "pop": {
            let midi: number;
            // 連環爆不要每顆都震
            if (!e.chain) buzz("tap");
            if (e.chain) {
              midi = POP_SCALE[sound.chain++ % POP_SCALE.length];
            } else {
              const small = 1 - Math.min(1, Math.max(0, (e.r / world.base - 0.6) / 1.2));
              midi = POP_SCALE[Math.round(small * (POP_SCALE.length - 1))];
            }
            bus.play(BOOP, midi);
            if (now - sound.lastPop > 45) {
              sound.lastPop = now;
              bus.play(SNAP, 60);
            }
            if (!e.chain && world.pops % 4 === 0 && world.party === 0 && now - sound.lastLaugh > 2500) {
              sound.lastLaugh = now;
              playClip(LAUGH);
            }
            break;
          }
          case "spark":
            bus.play(TWINKLE, POP_SCALE[Math.floor((e.x / world.w) * POP_SCALE.length) % POP_SCALE.length] + 12, { gain: 0.6 });
            break;
          case "puff":
            bus.play(PUFF, 55 + e.level * 24);
            break;
          case "burst":
            buzz("bump");
            bus.play(BOOM, 60);
            audioManager.whoosh();
            break;
          case "split":
            audioManager.bubble();
            break;
          case "starRain":
            for (let i = 0; i < 8; i++) {
              bus.play(TWINKLE, POP_SCALE[POP_SCALE.length - 1 - i] + 12, { when: ctx.currentTime + 0.05 + i * 0.11, gain: 0.7 });
            }
            break;
          case "rainbow":
            sound.chain = 0;
            audioManager.whoosh();
            break;
          case "celebrate":
            buzz("success");
            [72, 76, 79, 84].forEach((midi, i) => bus.play(TWINKLE, midi, { when: ctx.currentTime + i * 0.1 }));
            timersRef.current.push(setTimeout(() => playClip(CLAP), 250));
            timersRef.current.push(setTimeout(() => playClip(CHEERS[e.count % CHEERS.length]), 700));
            break;
          case "critterOut":
            audioManager.whoosh();
            break;
          case "critterLand":
          case "critterTap":
            critterCall(e.animal);
            break;
        }
      }
    });

    if (events.some((e) => e.type === "critterOut" || e.type === "critterGone")) {
      setCritters(world.critters.map((c) => ({ id: c.id, animal: c.animal, size: c.size })));
    }
  };

  /** 遊戲迴圈裡用的版本：迴圈只在掛載時建立一次，但永遠呼叫到最新的處理函式 */
  const onWorldEvents = useEffectEvent(handleEvents);

  useEffect(() => {
    const root = rootRef.current;
    const canvas = canvasRef.current;
    const ctx = canvas?.getContext("2d");
    if (!root || !canvas || !ctx) return;

    const bus = new VoiceBus(MAX_VOICES);
    busRef.current = bus;
    CLIPS.forEach((path) => bus.load(path));
    const timers = timersRef;
    const els = critterEls.current;

    let dpr = 1;
    const fit = () => {
      const w = window.innerWidth;
      const h = window.innerHeight;
      dpr = Math.min(2, window.devicePixelRatio || 1);
      canvas.width = Math.round(w * dpr);
      canvas.height = Math.round(h * dpr);
      // 手勢列的高度：外框的 padding-bottom 就是 --sab
      const bottom = parseFloat(getComputedStyle(root).paddingBottom) || 0;
      if (worldRef.current) resizeWorld(worldRef.current, w, h, bottom);
      else worldRef.current = createWorld(w, h, Date.now() >>> 0, CRITTER_ANIMALS.length, bottom);
    };
    fit();
    window.addEventListener("resize", fit);

    let raf = 0;
    let last = performance.now();
    let acc = 0;
    let sky: Sky = skyAt(0);
    const frame = (now: number) => {
      raf = requestAnimationFrame(frame);
      const world = worldRef.current;
      if (!world) return;
      acc += Math.min(now - last, STEP_MS * MAX_STEPS);
      last = now;
      let steps = 0;
      while (acc >= STEP_MS && steps < MAX_STEPS) {
        stepWorld(world);
        acc -= STEP_MS;
        steps++;
      }
      if (world.tick % SKY_EVERY < steps) sky = skyAt(world.tick);
      onWorldEvents(world);

      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      drawScene(ctx, world, sky);
      for (const [id, el] of els) {
        const transform = critterTransform(world, id);
        if (transform) el.style.transform = transform;
      }
    };
    raf = requestAnimationFrame(frame);

    return () => {
      cancelAnimationFrame(raf);
      window.removeEventListener("resize", fit);
      timers.current.forEach(clearTimeout);
      timers.current = [];
      bus.stopAll();
      busRef.current = null;
      worldRef.current = null;
    };
  }, []);

  const downPointers = useRef(new Set<number>());

  const onDown = (e: React.PointerEvent<HTMLDivElement>) => {
    const world = worldRef.current;
    if (!world) return;
    e.currentTarget.setPointerCapture?.(e.pointerId);
    downPointers.current.add(e.pointerId);
    pointerDown(world, e.pointerId, e.clientX, e.clientY);
    // 不等下一格，按下去馬上出聲
    handleEvents(world);
  };

  const onMove = (e: React.PointerEvent<HTMLDivElement>) => {
    const world = worldRef.current;
    if (!world || !downPointers.current.has(e.pointerId)) return;
    pointerMove(world, e.pointerId, e.clientX, e.clientY);
    handleEvents(world);
  };

  const onUp = (e: React.PointerEvent<HTMLDivElement>) => {
    downPointers.current.delete(e.pointerId);
    if (worldRef.current) pointerUp(worldRef.current, e.pointerId);
  };

  return (
    <div
      ref={rootRef}
      className="fixed inset-0 overflow-hidden select-none bg-[#BFE4FF] pb-[var(--sab)]"
      style={{ touchAction: "none" }}
      onPointerDown={onDown}
      onPointerMove={onMove}
      onPointerUp={onUp}
      onPointerCancel={onUp}
      onContextMenu={(e) => e.preventDefault()}
    >
      <canvas ref={canvasRef} className="absolute inset-0 w-full h-full" />

      {/* 禮物氣球掉出來的小動物（位置由遊戲迴圈直接改 transform） */}
      {critters.map((c) => {
        const Animal = CRITTER_ANIMALS[c.animal % CRITTER_ANIMALS.length].component;
        return (
          <div
            key={c.id}
            ref={(el) => {
              if (el) critterEls.current.set(c.id, el);
              else critterEls.current.delete(c.id);
            }}
            className="absolute left-0 top-0 pointer-events-none will-change-transform"
            style={{ width: c.size, height: c.size, transform: "translate(-200px, -200px)" }}
          >
            <Animal size={c.size} />
          </div>
        );
      })}
    </div>
  );
}
