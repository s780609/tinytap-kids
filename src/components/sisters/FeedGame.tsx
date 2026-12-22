"use client";

import { useEffect, useRef, useState } from "react";
import { audioManager } from "@/lib/audio/AudioManager";
import { useSettings } from "@/lib/settings/SettingsContext";
import { buzz } from "@/lib/utils/haptics";
import { eat, foodName, isFull, newGuest, type FeedState } from "@/lib/sisters/feed";
import { MOUTH, palName, type Pt } from "@/lib/sisters/pals";
import DragItem from "./DragItem";
import FoodArt from "./FoodArt";
import PalArt, { fromPal, type Mouth } from "./PalArt";
import { say, sisterSfx } from "./sisterSfx";

/** 走進來 → 吃 → 飽了揮手 → 走出去 */
type Phase = "in" | "eat" | "full" | "out";

const WALK_MS = 800;
const CHEW_MS = 900;
const FULL_MS = 3000;
const AHEAD: Pt = { x: 0, y: 0 };
/** 走出去的時候一邊換下一隻；第一隻固定是兔兔，每次打開都認得 */
const FIRST = newGuest(null, () => 0);

const FAV_LINES = ["這是我最愛吃的！", "哇，好好吃！", "我最喜歡這個了！"];

/** 餵動物（快 2 歲）：拿什麼、放哪裡都對，食物自己會飛進嘴巴 */
export default function FeedGame() {
  const { settings } = useSettings();
  const palRef = useRef<HTMLDivElement>(null);
  const [guest, setGuest] = useState<FeedState>(FIRST);
  const guestRef = useRef(guest);
  const [phase, setPhase] = useState<Phase>("in");
  const phaseRef = useRef<Phase>("in");
  const [held, setHeld] = useState<number[]>([]);
  const [chewing, setChewing] = useState(false);
  const [look, setLook] = useState<Pt>(AHEAD);
  const [tickled, setTickled] = useState(0);
  const [hearts, setHearts] = useState(0);
  const [crumbs, setCrumbs] = useState(0);
  const timers = useRef(new Set<ReturnType<typeof setTimeout>>());
  const chewTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const tickleTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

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
    return id;
  };
  const go = (p: Phase) => {
    phaseRef.current = p;
    setPhase(p);
  };
  const put = (g: FeedState) => {
    guestRef.current = g;
    setGuest(g);
  };

  useEffect(() => {
    const all = timers.current;
    const id = setTimeout(() => {
      phaseRef.current = "eat";
      setPhase("eat");
      say(`我是${palName(FIRST.pal)}，我肚子餓了`);
    }, WALK_MS);
    return () => {
      clearTimeout(id);
      all.forEach(clearTimeout);
      all.clear();
      if (typeof window !== "undefined") window.speechSynthesis?.cancel();
    };
  }, []);

  const mouthSpot = () => {
    const svg = palRef.current?.querySelector("svg");
    return svg ? fromPal(svg, MOUTH) : null;
  };

  const drop = (key: number) => setHeld((h) => h.filter((k) => k !== key));

  const watch = (x: number, y: number) => {
    const m = mouthSpot();
    const w = palRef.current?.clientWidth ?? 1;
    if (!m) return null;
    // 眼睛看著手上的食物（分成幾格，不用每個像素都重畫）
    const step = (v: number) => Math.round(Math.max(-1, Math.min(1, v / (w * 0.6))) * 4) / 4;
    const next = { x: step(x - m.x), y: step(y - m.y) };
    setLook((l) => (l.x === next.x && l.y === next.y ? l : next));
    // 拿到嘴邊就吃掉，不用放開
    return Math.hypot(x - m.x, y - m.y) < Math.min(110, w * 0.2) && phaseRef.current === "eat" ? m : null;
  };

  const leave = () => {
    go("out");
    later(() => {
      const next = newGuest(guestRef.current.pal, Math.random);
      put(next);
      setHearts(0);
      setCrumbs(0);
      go("in");
      later(() => {
        go("eat");
        say(`我是${palName(next.pal)}，我肚子餓了`);
      }, WALK_MS);
    }, WALK_MS);
  };

  const swallow = (key: number) => {
    drop(key);
    setLook(AHEAD);
    const r = eat(guestRef.current, key, Math.random);
    if (!r.food) return;
    put(r.state);
    sisterSfx.munch(r.food);
    buzz();
    setCrumbs((n) => n + 1);
    setChewing(true);
    if (chewTimer.current) clearTimeout(chewTimer.current);
    const food = r.food;
    chewTimer.current = later(() => {
      setChewing(false);
      if (isFull(guestRef.current)) {
        go("full");
        setHeld([]);
        sisterSfx.burp();
        buzz("success");
        later(() => {
          setHearts((n) => n + 1);
          sisterSfx.yum();
          say("吃飽了，謝謝你！");
        }, 500);
        later(leave, FULL_MS);
      } else if (r.favorite) {
        setHearts((n) => n + 1);
        sisterSfx.yum();
        say(FAV_LINES[guestRef.current.eaten % FAV_LINES.length]);
      } else {
        say(`${foodName(food)}，好吃！`);
      }
    }, CHEW_MS);
  };

  const tickle = () => {
    if (phase === "out") return;
    sisterSfx.giggle();
    buzz();
    setTickled((n) => n + 1);
    if (tickleTimer.current) clearTimeout(tickleTimer.current);
    tickleTimer.current = later(() => setTickled(0), 700);
  };

  const waiting = phase === "eat" && guest.slots.some((s) => held.includes(s.key));
  const mouth: Mouth = waiting ? "open" : chewing ? "chew" : phase === "full" || tickled ? "laugh" : "smile";
  const joy = phase === "full" || tickled > 0;

  return (
    <div className="feed" onContextMenu={(e) => e.preventDefault()}>
      <h1 className="sr-only">餵動物</h1>
      <svg viewBox="0 0 400 300" preserveAspectRatio="xMidYMid slice" className="absolute inset-0 h-full w-full" aria-hidden>
        <path d="M0 0h400v300H0z" fill="#FFE9C7" />
        <path d="M0 0h20v300H0zM60 0h20v300H60zM120 0h20v300h-20zM180 0h20v300h-20zM240 0h20v300h-20zM300 0h20v300h-20zM360 0h20v300h-20z" fill="#FFE0B0" />
        <path d="M0 226h400v74H0z" fill="#E9B784" />
        <path d="M0 220h400v10H0z" fill="#fff" />
      </svg>

      <div className="feed-stage">
        <div key={guest.pal} ref={palRef} className="feed-pal" data-phase={phase}>
          <button
            type="button"
            aria-label={`${palName(guest.pal)}，點一下搔癢`}
            className="feed-body"
            data-joy={joy || undefined}
            onPointerDown={tickle}
            onClick={(e) => e.detail === 0 && tickle()}
          >
            <PalArt
              id={guest.pal}
              mouth={mouth}
              eyes={joy || (chewing && !waiting) ? "happy" : "open"}
              look={look}
              belly={guest.eaten / 5}
              wave={phase === "full" || phase === "out"}
            />
          </button>
          {hearts > 0 && (
            <div key={`h${hearts}`} className="feed-hearts" aria-hidden>
              {[0, 1, 2, 3, 4].map((i) => (
                <svg key={i} viewBox="0 0 24 24" style={{ left: `${12 + i * 18}%`, animationDelay: `${i * 0.09}s` }}>
                  <path d="M12 21C-2 12 3 3 8 3q3 0 4 3 1-3 4-3c5 0 10 9-4 18z" fill="#F0629B" />
                </svg>
              ))}
            </div>
          )}
          {crumbs > 0 && (
            <div key={`c${crumbs}`} className="feed-crumbs" aria-hidden>
              {[0, 1, 2, 3, 4, 5].map((i) => (
                <i key={i} style={{ "--dx": `${(i - 2.5) * 22}px`, animationDelay: `${(i % 3) * 0.22}s` } as React.CSSProperties} />
              ))}
            </div>
          )}
        </div>
      </div>

      <div className="feed-table">
        {(phase === "eat" || phase === "in") && !isFull(guest) &&
          guest.slots.map((s) => (
            <DragItem
              key={`${guest.pal}${s.key}`}
              label={foodName(s.food)}
              className="feed-food"
              onGrab={() => {
                setHeld((h) => [...h, s.key]);
                say(foodName(s.food));
              }}
              onDrag={watch}
              onDrop={() => (phaseRef.current === "eat" ? mouthSpot() : null)}
              onArrive={() => swallow(s.key)}
              onHome={() => {
                drop(s.key);
                setLook(AHEAD);
              }}
            >
              <FoodArt id={s.food} />
            </DragItem>
          ))}
      </div>
    </div>
  );
}
