"use client";

import { useEffect, useRef, useState } from "react";
import { audioManager } from "@/lib/audio/AudioManager";
import { babySfx } from "@/components/baby/babySfx";
import { useSettings } from "@/lib/settings/SettingsContext";
import { palName } from "@/lib/sisters/pals";
import { GROUND, MID, PAL_X, PIECES, STACK_H, STACK_W, fallTo, isFull, newStack, passes, put, setOf, yOf, type StackState } from "@/lib/sisters/stack";
import { buzz } from "@/lib/utils/haptics";
import DragItem, { type Spot } from "./DragItem";
import { PalBody } from "./PalArt";
import { Piece, PieceIcon, StackBase } from "./StackArt";
import { say, sisterSfx } from "./sisterSfx";
import { useAnimalCalls } from "./useAnimalCalls";

/** 疊 → 疊好了（推一下）→ 嘩啦倒下來 → 收走，換下一種 */
type Phase = "play" | "full" | "fall" | "out";

const FALL_MS = 2600;
const OUT_MS = 500;
/** 滿了一直沒推就自己倒 */
const WAIT_MS = 10000;
/** 手指橫著滑這麼遠就算推（px） */
const PUSH = 36;
const NUMBERS = ["一", "二", "三", "四", "五", "六"];
const ANIMALS: readonly string[] = [...setOf("animals").ids, "duck"];

/** 第一輪固定 */
const FIRST: StackState = newStack(null, () => 0.3);

/** 疊高高（快 2 歲）：放哪裡都會飛到最上面，歪了自己扶正；疊好推一下就倒 */
export default function StackGame() {
  const { settings } = useSettings();
  const call = useAnimalCalls(ANIMALS);
  const svgRef = useRef<SVGSVGElement>(null);
  const [stack, setStack] = useState(FIRST);
  const stackRef = useRef(FIRST);
  const [round, setRound] = useState(0);
  const [phase, setPhase] = useState<Phase>("play");
  const phaseRef = useRef<Phase>("play");
  const [dir, setDir] = useState<1 | -1>(1);
  /** 晃一下：每次加一，重新播動畫 */
  const [sway, setSway] = useState(0);
  const flying = useRef(0);
  /** 每一塊放手時離塔中間多遠，落下時先歪那麼多 */
  const tilt = useRef(new Map<number, number>());
  const finger = useRef<{ id: number; x: number } | null>(null);
  const timers = useRef(new Set<ReturnType<typeof setTimeout>>());

  useEffect(() => {
    audioManager.init();
    audioManager.setVolume(settings.volume);
  }, [settings.volume]);

  useEffect(() => {
    const all = timers.current;
    const id = setTimeout(() => say(setOf(FIRST.set).says), 700);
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
  const update = (s: StackState) => {
    stackRef.current = s;
    setStack(s);
  };

  /** 塔頂在畫面上的位置（有東西正在飛過去就再往上一層） */
  const topSpot = (): Spot | null => {
    const m = svgRef.current?.getScreenCTM();
    const s = stackRef.current;
    if (!m || phaseRef.current !== "play") return null;
    const p = new DOMPoint(MID, yOf(s.set, s.tower.length + flying.current) - 24).matrixTransform(m);
    return { x: p.x, y: p.y };
  };
  const send = (slot: number, x: number | null): Spot | null => {
    const to = topSpot();
    if (!to) return null;
    flying.current += 1;
    tilt.current.set(slot, x === null ? (slot - 1) * 24 : (x - to.x) * 0.6);
    return to;
  };
  /** 拿到塔附近就自己飛過去，不用放手 */
  const near = (slot: number, x: number, y: number): Spot | null => {
    const to = topSpot();
    const w = svgRef.current?.clientWidth ?? 0;
    return to && Math.hypot(x - to.x, y - to.y) < Math.min(110, w * 0.24) ? send(slot, x) : null;
  };

  const nextRound = () => {
    go("out");
    later(() => {
      const s = newStack(stackRef.current, Math.random);
      flying.current = 0;
      update(s);
      setRound((n) => n + 1);
      setSway(0);
      go("play");
      later(() => say(setOf(s.set).says), 300);
    }, OUT_MS);
  };

  const topple = (to: 1 | -1) => {
    if (phaseRef.current === "fall" || phaseRef.current === "out") return;
    go("fall");
    setDir(to);
    sisterSfx.tumble();
    buzz("success");
    later(() => {
      sisterSfx.giggle();
      say("嘩啦！倒下來了！");
    }, 650);
    later(nextRound, FALL_MS);
  };

  const land = (slot: number) => {
    flying.current = Math.max(0, flying.current - 1);
    if (phaseRef.current !== "play") return;
    const s = put(stackRef.current, slot, tilt.current.get(slot) ?? 0);
    if (s === stackRef.current) return;
    update(s);
    setSway((n) => n + 1);
    const { sound } = setOf(s.set);
    const last = s.tower[s.tower.length - 1].id;
    sisterSfx.drop(sound);
    if (s.set === "animals") call(last);
    buzz();
    const n = NUMBERS[s.tower.length - 1];
    say(passes(s) ? `${n}，比${palName(s.pal)}還高了！` : n);
    if (!isFull(s)) return;
    go("full");
    later(() => {
      babySfx.fanfare();
      say("好高喔！推一下！");
    }, 900);
    later(() => stackRef.current === s && topple(1), WAIT_MS);
  };

  const down = (e: React.PointerEvent) => {
    if (finger.current) return;
    finger.current = { id: e.pointerId, x: e.clientX };
    try {
      e.currentTarget.setPointerCapture(e.pointerId);
    } catch {
      // 指標已失效時略過
    }
  };
  const move = (e: React.PointerEvent) => {
    const f = finger.current;
    if (!f || f.id !== e.pointerId || Math.abs(e.clientX - f.x) < PUSH) return;
    finger.current = null;
    // 才疊一個就倒不好玩，兩個以上才推得倒
    if (stackRef.current.tower.length >= 2 && flying.current === 0) topple(e.clientX > f.x ? 1 : -1);
  };
  const tap = (right: boolean) => {
    if (phaseRef.current === "full") topple(right ? 1 : -1);
    else if (phaseRef.current === "play") {
      setSway((n) => n + 1);
      sisterSfx.giggle();
      buzz();
    }
  };
  const up = (e: React.PointerEvent) => {
    const f = finger.current;
    if (!f || f.id !== e.pointerId) return;
    finger.current = null;
    const to = svgRef.current?.getScreenCTM();
    // 點塔的左邊就往右倒，像真的推
    tap(!to || e.clientX < new DOMPoint(MID, 0).matrixTransform(to).x);
  };

  const n = stack.tower.length;
  const fallen = phase === "fall" || phase === "out";
  const high = n > 0 && yOf(stack.set, n) < GROUND - 143;

  return (
    <div className="stack" data-set={stack.set} data-phase={phase} onContextMenu={(e) => e.preventDefault()}>
      <h1 className="sr-only">疊高高</h1>
      <div className="put-wall" aria-hidden />
      <button
        type="button"
        className="stack-stage"
        aria-label={phase === "full" ? "推倒" : "疊好的塔"}
        onPointerDown={down}
        onPointerMove={move}
        onPointerUp={up}
        onPointerCancel={() => {
          finger.current = null;
        }}
        onClick={(e) => e.detail === 0 && tap(true)}
      >
        <svg ref={svgRef} viewBox={`0 0 ${STACK_W} ${STACK_H}`} preserveAspectRatio="xMidYMax meet" aria-hidden>
          <path d={`M-900 ${GROUND - 14}h2200v300H-900z`} className="stack-floor" />
          <g transform={`translate(${MID} ${GROUND})`}>
            <StackBase id={stack.set} />
          </g>
          {stack.tower.map((t, i) => {
            const f = fallTo(stack.set, i, dir);
            return (
              <g key={`${round}-${i}`} transform={`translate(${MID} ${yOf(stack.set, i)})`}>
                <g
                  className={fallen ? "stack-roll" : undefined}
                  style={{ "--dx": `${f.dx}px`, "--turn": `${f.turn}deg`, "--t": `${0.55 + i * 0.08}s` } as React.CSSProperties}
                >
                  <g className={fallen ? "stack-drop" : undefined} style={{ "--dy": `${f.dy}px`, "--up": `${-18 - i * 5}px` } as React.CSSProperties}>
                    <g className={fallen ? "stack-turn" : undefined}>
                      <g className="stack-land" style={{ "--tilt": `${t.dx}px`, "--r": `${t.dx * 0.3}deg` } as React.CSSProperties}>
                        <g key={sway} className={!fallen && sway ? "stack-sway" : undefined} style={{ "--a": `${(i + 1) * (i + 1) * 0.45 + 1}px` } as React.CSSProperties}>
                          <Piece id={t.id} />
                        </g>
                      </g>
                    </g>
                  </g>
                </g>
              </g>
            );
          })}
          <g transform={`translate(${PAL_X} ${GROUND - 122}) scale(.5)`}>
            <g key={`${round}-${stack.pal}`} className={phase === "full" || fallen ? "stack-pal stack-cheer" : "stack-pal"}>
              <PalBody
                id={stack.pal}
                mouth={fallen || phase === "full" ? "laugh" : high ? "open" : "smile"}
                eyes={fallen ? "happy" : "open"}
                look={{ x: -0.8, y: Math.max(-1, 0.5 - n * 0.35) }}
                wave={phase === "full" || fallen}
              />
            </g>
          </g>
          {phase === "full" && (
            <g transform={`translate(${MID} ${GROUND - 150})`}>
              <g className="stack-push">
                <path d="M-112-8h28v-14l24 22-24 22V8h-28z" fill="#FFCA3A" stroke="#fff" strokeWidth="6" strokeLinejoin="round" />
              </g>
            </g>
          )}
        </svg>
      </button>

      <div className="clinic-tray stack-tray">
        {stack.slots.map((id, slot) =>
          id && phase === "play" ? (
            <DragItem
              key={`${round}-${id}`}
              label={PIECES[id]}
              className="stack-item"
              onGrab={() => say(PIECES[id])}
              onDrag={(x, y) => near(slot, x, y)}
              onDrop={(at) => send(slot, at?.x ?? null)}
              onArrive={() => land(slot)}
            >
              <PieceIcon id={id} />
            </DragItem>
          ) : (
            <span key={`${round}-empty-${slot}`} className="stack-item" />
          )
        )}
      </div>
    </div>
  );
}
