"use client";

import { useEffect, useRef, useState } from "react";
import { audioManager } from "@/lib/audio/AudioManager";
import { VoiceBus } from "@/components/baby/babyAudio";
import { allowSound, babySfx } from "@/components/baby/babySfx";
import { useSettings } from "@/lib/settings/SettingsContext";
import { ANIMAL_SETS, voiceForAnimal } from "@/lib/piano/animalSets";
import { BUBBLE_SETS, TEAM, blow, hit, nearestFree, newWorld, pop, resize, step, type Bubble, type BubbleWorld } from "@/lib/sisters/bubbles";
import { buzz } from "@/lib/utils/haptics";
import { Animal, BubbleArt, BubbleBack, BubbleFront, BubbleSky, Splash, groundOf } from "./BubbleArt";
import { Confetti } from "./PartyArt";
import { say, sisterSfx } from "./sisterSfx";

/** 戳泡泡 → 六隻到齊唱歌跳舞 → 泡泡接牠們回去 → 換一組 */
type Phase = "play" | "party" | "away";

const FALL_MS = 620;
/** 掉下來之後先叫，再唸名字 */
const NAME_MS = 900;
const PARTY_MS = 6800;
const SING_GAP_MS = 460;
const AWAY_MS = 3400;
/** 按著空的地方，多久吹一顆 */
const BLOW_S = 0.16;
/** 太久沒玩再提醒一次，最多三次 */
const IDLE_S = 10;
const MAX_HINTS = 3;
const VOICE_MIDI = 67;

interface Rider {
  animal: string;
  /** 從哪裡掉下來（離位子多遠） */
  dx: number;
  dy: number;
}
interface Drop {
  key: number;
  x: number;
  y: number;
  r: number;
}

const nameOf = (art: string) => {
  for (const s of ANIMAL_SETS) {
    const k = s.keys.find((x) => x.art === art);
    if (k) return k.name;
  }
  return "";
};
/** 泡泡的位置和大小直接寫到元素上，不經過 React */
const place = (el: HTMLElement | undefined, b: Bubble) => {
  if (!el) return;
  el.style.width = el.style.height = `${b.r * 2}px`;
  el.style.transform = `translate(${b.x - b.r}px, ${b.y - b.r}px)`;
};
const NONE: (Rider | null)[] = Array<null>(TEAM).fill(null);

/** 泡泡動物（快 2 歲）：戳到就破，沒戳到會一直飄著等；點空的地方也會吹出小泡泡 */
export default function BubbleGame() {
  const { settings } = useSettings();
  const rootRef = useRef<HTMLDivElement>(null);
  const groundRef = useRef<HTMLDivElement>(null);
  const seatEls = useRef<(HTMLButtonElement | null)[]>([]);
  const world = useRef<BubbleWorld | null>(null);
  const els = useRef(new Map<number, HTMLElement>());
  /** 每根手指；blowing：按在空的地方，一直吹 */
  const fingers = useRef(new Map<number, { x: number; y: number; blowing: boolean; wait: number }>());
  const [bubbles, setBubbles] = useState<{ id: number; animal: string | null }[]>([]);
  const [setIndex, setSetIndex] = useState(0);
  const setIndexRef = useRef(0);
  const [seats, setSeats] = useState(NONE);
  const seatsRef = useRef(NONE);
  const [hops, setHops] = useState<Record<number, number>>({});
  const [splashes, setSplashes] = useState<Drop[]>([]);
  const [phase, setPhase] = useState<Phase>("play");
  const phaseRef = useRef<Phase>("play");
  const bus = useRef<VoiceBus | null>(null);
  const timers = useRef(new Set<ReturnType<typeof setTimeout>>());
  const idle = useRef({ at: 0, hints: 0 });

  useEffect(() => {
    audioManager.init();
    audioManager.setVolume(settings.volume);
  }, [settings.volume]);

  const later = (fn: () => void, ms: number) => {
    const id = setTimeout(() => {
      timers.current.delete(id);
      fn();
    }, ms);
    timers.current.add(id);
  };

  useEffect(() => {
    const all = timers.current;
    const voices = new VoiceBus(5);
    bus.current = voices;
    for (const a of BUBBLE_SETS.flatMap((s) => s.animals)) {
      const v = voiceForAnimal(a);
      if (v && "sample" in v) void voices.load(v.sample);
    }
    const id = setTimeout(() => say("戳破泡泡！"), 700);
    return () => {
      clearTimeout(id);
      all.forEach(clearTimeout);
      all.clear();
      voices.stopAll();
      window.speechSynthesis?.cancel();
    };
  }, []);

  // 每一格畫面往前走，位置直接寫到元素上，不經過 React
  useEffect(() => {
    let raf = 0;
    let last = 0;
    const size = () => {
      const w = rootRef.current?.clientWidth ?? 0;
      return { w, h: groundRef.current?.offsetTop ?? 0 };
    };
    // 返回鍵在瀏海下面，外框的 padding-top 就是瀏海的高度
    const roof = () => 76 + (rootRef.current ? parseFloat(getComputedStyle(rootRef.current).paddingTop) || 0 : 0);
    const frame = (now: number) => {
      raf = requestAnimationFrame(frame);
      const dt = Math.min(0.05, last ? (now - last) / 1000 : 0);
      last = now;
      const { w, h } = size();
      if (w < 10 || h < 10) return;
      let changed = false;
      if (!world.current) {
        world.current = newWorld(w, h, BUBBLE_SETS[setIndexRef.current], Math.random, roof());
        changed = true;
      }
      const s = world.current;
      if (w !== s.w || h !== s.h) {
        resize(s, w, h);
        s.roof = roof();
      }
      if (step(s, dt, Math.random)) changed = true;
      for (const f of fingers.current.values()) {
        if (!f.blowing) continue;
        f.wait -= dt;
        if (f.wait > 0) continue;
        f.wait = BLOW_S;
        if (blow(s, f.x, f.y, Math.random)) {
          changed = true;
          babySfx.bubblePop();
        }
      }
      for (const b of s.bubbles) place(els.current.get(b.id), b);
      if (changed) setBubbles(s.bubbles.map((b) => ({ id: b.id, animal: b.animal })));
      if (phaseRef.current !== "play" || fingers.current.size > 0) idle.current.at = s.t;
      if (s.t < idle.current.at) idle.current.at = s.t;
      if (s.t - idle.current.at > IDLE_S && idle.current.hints < MAX_HINTS) {
        idle.current = { at: s.t, hints: idle.current.hints + 1 };
        say("戳破泡泡！");
      }
    };
    raf = requestAnimationFrame(frame);
    return () => cancelAnimationFrame(raf);
  }, []);

  const sing = (animal: string) => {
    const v = voiceForAnimal(animal);
    if (!v) return;
    if ("recipe" in v) bus.current?.play(v.recipe, VOICE_MIDI, { maxDur: 1.4 });
    else if (bus.current?.hasSample(v.sample)) bus.current.playSample(v.sample, 1, { maxDur: 1.8 });
    else void audioManager.playFile(v.sample);
  };
  const hop = (i: number) => setHops((x) => ({ ...x, [i]: (x[i] ?? 0) + 1 }));
  const go = (p: Phase) => {
    phaseRef.current = p;
    setPhase(p);
  };

  const nextSet = () => {
    setIndexRef.current = (setIndexRef.current + 1) % BUBBLE_SETS.length;
    seatsRef.current = NONE;
    world.current = null;
    setSetIndex(setIndexRef.current);
    setSeats(NONE);
    setHops({});
    go("play");
    say(`${BUBBLE_SETS[setIndexRef.current].name}的動物來了！`);
  };

  const party = () => {
    go("party");
    babySfx.fanfare();
    say("全部到齊了！");
    const team = seatsRef.current.map((r) => r?.animal);
    // 一隻一隻輪流叫兩輪
    for (let i = 0; i < TEAM * 2; i++) {
      later(() => {
        const a = team[i % TEAM];
        if (a) sing(a);
        hop(i % TEAM);
      }, 1100 + i * SING_GAP_MS);
    }
    later(() => {
      go("away");
      say("泡泡來接大家了，掰掰！");
      sisterSfx.puff();
    }, PARTY_MS);
    later(nextSet, PARTY_MS + AWAY_MS);
  };

  const burst = (b: Bubble) => {
    const s = world.current;
    if (!s || !pop(s, b.id)) return;
    setBubbles(s.bubbles.map((x) => ({ id: x.id, animal: x.animal })));
    sisterSfx.pop();
    buzz();
    const drop = { key: b.id, x: b.x, y: b.y, r: b.r };
    setSplashes((l) => [...l.slice(-11), drop]);
    later(() => setSplashes((l) => l.filter((x) => x !== drop)), 500);
    const { animal } = b;
    if (!animal) return;
    const centers = seatEls.current.map((el) => {
      const r = el?.getBoundingClientRect();
      return r ? { x: r.left + r.width / 2, y: r.top + r.height / 2 } : { x: 0, y: 0 };
    });
    const i = nearestFree(seatsRef.current.map(Boolean), centers, b.x);
    if (i < 0) return;
    const next = seatsRef.current.map((x, k) => (k === i ? { animal, dx: b.x - centers[i].x, dy: b.y - centers[i].y } : x));
    seatsRef.current = next;
    setSeats(next);
    later(() => {
      sisterSfx.drop("soft");
      sing(animal);
    }, FALL_MS);
    const last = next.every(Boolean);
    later(() => say(nameOf(animal)), FALL_MS + NAME_MS);
    if (last) later(party, FALL_MS + NAME_MS + 900);
  };

  const down = (e: React.PointerEvent) => {
    const s = world.current;
    if (!s) return;
    try {
      e.currentTarget.setPointerCapture(e.pointerId);
    } catch {
      // 指標已失效時略過
    }
    const b = hit(s, e.clientX, e.clientY);
    // 空的地方先吹一顆，按著會一直吹
    fingers.current.set(e.pointerId, { x: e.clientX, y: e.clientY, blowing: !b, wait: 0 });
    if (b) burst(b);
  };
  const move = (e: React.PointerEvent) => {
    const f = fingers.current.get(e.pointerId);
    const s = world.current;
    if (!f || !s) return;
    f.x = e.clientX;
    f.y = e.clientY;
    // 手指滑過去也會破
    const b = hit(s, f.x, f.y, true);
    if (b) burst(b);
  };
  const up = (e: React.PointerEvent) => fingers.current.delete(e.pointerId);

  /** 摸草地上的動物，再叫一次 */
  const greet = (i: number) => {
    const r = seatsRef.current[i];
    if (!r || phaseRef.current === "away" || !allowSound(`greet${i}`, 350)) return;
    sing(r.animal);
    hop(i);
    buzz();
  };

  const set = BUBBLE_SETS[setIndex];

  return (
    <div
      ref={rootRef}
      className="bub"
      data-phase={phase}
      onPointerDown={down}
      onPointerMove={move}
      onPointerUp={up}
      onPointerCancel={up}
      onLostPointerCapture={up}
      onContextMenu={(e) => e.preventDefault()}
    >
      <BubbleSky id={set.id} />
      <h1 className="sr-only">泡泡動物</h1>
      {bubbles.map((b) => (
        <button
          key={b.id}
          ref={(el) => {
            if (!el) {
              els.current.delete(b.id);
              return;
            }
            els.current.set(b.id, el);
            const now = world.current?.bubbles.find((x) => x.id === b.id);
            if (now) place(el, now);
          }}
          type="button"
          tabIndex={b.animal ? 0 : -1}
          aria-label={b.animal ? `泡泡裡的${nameOf(b.animal)}` : "小泡泡"}
          className="bub-ball"
          data-animal={b.animal ?? undefined}
          onClick={(e) => {
            const now = world.current?.bubbles.find((x) => x.id === b.id);
            if (e.detail === 0 && now) burst(now);
          }}
        >
          <BubbleArt animal={b.animal} tint={b.id} />
        </button>
      ))}
      {splashes.map((d) => (
        <span key={d.key} className="bub-splash" style={{ left: d.x - d.r * 1.3, top: d.y - d.r * 1.3, width: d.r * 2.6 }}>
          <Splash />
        </span>
      ))}

      <div ref={groundRef} className="bub-ground" style={{ background: groundOf(set.id) }}>
        {seats.map((r, i) => (
          <button
            key={i}
            ref={(el) => {
              seatEls.current[i] = el;
            }}
            type="button"
            className="bub-seat"
            disabled={!r}
            aria-label={r ? nameOf(r.animal) : "空位"}
            onPointerDown={(e) => {
              if (!r) return;
              e.stopPropagation();
              greet(i);
            }}
            onClick={(e) => e.detail === 0 && greet(i)}
          >
            {r && (
              <span className="bub-lander" style={{ "--dx": `${r.dx}px`, "--dy": `${r.dy}px`, "--i": i } as React.CSSProperties}>
                {phase === "away" && (
                  <span className="bub-lift">
                    <BubbleBack tint={i} />
                  </span>
                )}
                <span key={hops[i] ?? 0} className={hops[i] ? "bub-hop" : "bub-still"}>
                  <Animal name={r.animal} />
                </span>
                {phase === "away" && (
                  <span className="bub-lift">
                    <BubbleFront tint={i} />
                  </span>
                )}
              </span>
            )}
          </button>
        ))}
      </div>
      {phase === "party" && <Confetti />}
    </div>
  );
}
