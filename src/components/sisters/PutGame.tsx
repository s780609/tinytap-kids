"use client";

import { useEffect, useRef, useState } from "react";
import { audioManager } from "@/lib/audio/AudioManager";
import { babySfx } from "@/components/baby/babySfx";
import { useSettings } from "@/lib/settings/SettingsContext";
import { buzz } from "@/lib/utils/haptics";
import { PUT_H, PUT_W, THINGS, allIn, boxOf, goesTo, newPut, putIn, type PutState, type ThingId } from "@/lib/sisters/put";
import DragItem, { type Spot } from "./DragItem";
import { PutScene, Thing } from "./PutArt";
import { say, sisterSfx } from "./sisterSfx";

/** 滑進來 → 放 → 滿了（點一下）→ 嘩啦倒出來 → 滑出去 */
type Phase = "in" | "play" | "full" | "dump" | "out";

const SLIDE_MS = 700;
const DUMP_MS = 1500;
/** 滿了一直沒點就自己倒 */
const WAIT_MS = 7000;
const NUMBERS = ["一", "二", "三", "四", "五"];

/** 第一輪固定 */
const FIRST: PutState = newPut(null, () => 0.2);

/** 放進去（快 2 歲）：放哪裡都會自己飛進去，裝滿了再全部倒出來 */
export default function PutGame() {
  const { settings } = useSettings();
  const svgRef = useRef<SVGSVGElement>(null);
  const [put, setPut] = useState<PutState>(FIRST);
  const putRef = useRef(FIRST);
  const [round, setRound] = useState(0);
  const [phase, setPhase] = useState<Phase>("in");
  const phaseRef = useRef<Phase>("in");
  const [held, setHeld] = useState(0);
  const timers = useRef(new Set<ReturnType<typeof setTimeout>>());

  useEffect(() => {
    audioManager.init();
    audioManager.setVolume(settings.volume);
  }, [settings.volume]);

  useEffect(() => {
    const all = timers.current;
    const id = setTimeout(() => {
      phaseRef.current = "play";
      setPhase("play");
      say(boxOf(FIRST.box).says);
    }, SLIDE_MS);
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
  const update = (s: PutState) => {
    putRef.current = s;
    setPut(s);
  };

  const spotOf = (id: ThingId): Spot | null => {
    const r = svgRef.current?.getBoundingClientRect();
    if (!r || phaseRef.current !== "play") return null;
    const p = goesTo(putRef.current, id);
    return { x: r.left + (p.x / PUT_W) * r.width, y: r.top + (p.y / PUT_H) * r.height };
  };
  /** 拿到附近就自己吸進去，不用放手 */
  const near = (id: ThingId, x: number, y: number) => {
    const to = spotOf(id);
    const w = svgRef.current?.clientWidth ?? 0;
    return to && Math.hypot(x - to.x, y - to.y) < w * 0.24 ? to : null;
  };

  const nextRound = () => {
    go("out");
    later(() => {
      const s = newPut(putRef.current, Math.random);
      update(s);
      setRound((n) => n + 1);
      setHeld(0);
      go("in");
      later(() => {
        go("play");
        say(boxOf(s.box).says);
      }, SLIDE_MS);
    }, SLIDE_MS);
  };

  const dump = () => {
    if (phaseRef.current !== "full") return;
    go("dump");
    sisterSfx.tumble();
    buzz("success");
    say("嘩啦！倒出來了");
    later(nextRound, DUMP_MS);
  };

  const land = (key: number) => {
    setHeld((n) => Math.max(0, n - 1));
    const before = putRef.current;
    const s = putIn(before, key);
    if (s === before) return;
    update(s);
    sisterSfx.drop(s.box === "bank" ? "coin" : s.box === "basket" ? "soft" : "wood");
    buzz();
    say(NUMBERS[s.order.length - 1]);
    if (!allIn(s)) return;
    go("full");
    later(() => {
      babySfx.fanfare();
      say("全部放進去了！點一下，倒出來");
    }, 700);
    later(() => putRef.current === s && dump(), WAIT_MS);
  };

  const tap = () => {
    if (phaseRef.current === "full") dump();
    else if (phaseRef.current === "play") {
      sisterSfx.giggle();
      buzz();
    }
  };

  const box = boxOf(put.box);
  const empty: PutState = { ...put, order: [], things: put.things.map((t) => ({ ...t, done: false })) };
  const poured = phase === "dump" || phase === "out";

  return (
    <div className="put" data-box={put.box} data-phase={phase} onContextMenu={(e) => e.preventDefault()}>
      <h1 className="sr-only">放進去</h1>
      <div className="put-wall" aria-hidden />
      <div className="feed-stage">
        <button
          key={round}
          type="button"
          className="put-art"
          data-phase={phase}
          aria-label={phase === "full" ? "倒出來" : box.title}
          onPointerDown={tap}
          onClick={(e) => e.detail === 0 && tap()}
        >
          <svg ref={svgRef} viewBox={`0 0 ${PUT_W} ${PUT_H}`} aria-hidden>
            <PutScene s={poured ? empty : put} mood={phase === "full" || poured ? "laugh" : held > 0 ? "wow" : "smile"} />
            {phase === "dump" &&
              put.things.map((t, i) => {
                const p = goesTo(put, t.id);
                const side = i - (put.things.length - 1) / 2;
                return (
                  <g key={t.key} transform={`translate(${p.x} ${p.y})`}>
                    <g className="put-fly" style={{ "--dx": `${side * 62 + (150 - p.x) * 0.6}px`, "--r": `${side * 150 + 60}deg`, animationDelay: `${i * 0.07}s` } as React.CSSProperties}>
                      <g transform="scale(.7) translate(-50 -50)">
                        <Thing id={t.id} />
                      </g>
                    </g>
                  </g>
                );
              })}
          </svg>
        </button>
        {phase === "full" && (
          <div className="feed-hearts" aria-hidden>
            {[0, 1, 2, 3, 4].map((i) => (
              <svg key={i} viewBox="-12 -12 24 24" style={{ left: `${12 + i * 17}%`, animationDelay: `${i * 0.12 + 0.6}s` }}>
                <path d="M0-11l3 8 8 3-8 3-3 8-3-8-8-3 8-3z" fill="#FFCA3A" />
              </svg>
            ))}
          </div>
        )}
      </div>

      <div className="put-floor" data-n={put.things.length}>
        {put.things.map((t) =>
          t.done || phase === "in" ? (
            <span key={`${round}-${t.key}`} className="put-thing" />
          ) : (
            <DragItem
              key={`${round}-${t.key}`}
              label={THINGS[t.id]}
              className="put-thing put-ready"
              onGrab={() => {
                setHeld((n) => n + 1);
                say(THINGS[t.id]);
              }}
              onDrag={(x, y) => near(t.id, x, y)}
              onDrop={() => spotOf(t.id)}
              onArrive={() => land(t.key)}
              onHome={() => setHeld((n) => Math.max(0, n - 1))}
            >
              <svg viewBox="0 0 100 100" aria-hidden>
                <Thing id={t.id} />
              </svg>
            </DragItem>
          )
        )}
      </div>
    </div>
  );
}
