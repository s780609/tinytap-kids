"use client";

import { useEffect, useRef, useState } from "react";
import { audioManager } from "@/lib/audio/AudioManager";
import { babySfx, playCall } from "@/components/baby/babySfx";
import { useSettings } from "@/lib/settings/SettingsContext";
import { buzz } from "@/lib/utils/haptics";
import { SPOTS, bathStep, newBath, rub, type BathState, type BathStep } from "@/lib/sisters/bath";
import { palName, type Pt } from "@/lib/sisters/pals";
import { BathTool, Duck, SpotArt, TubFront } from "./BathArt";
import { PalBody } from "./PalArt";
import { say, sisterSfx } from "./sisterSfx";

/** 浴缸這張圖的範圍（角色圖的座標） */
const BOX = { x: -36, y: -50, w: 272, h: 342 };
/** 換工具時停一下，看得出來做完一步了 */
const PAUSE_MS = 1000;
const HAPPY_MS = 3400;
const HOP_MS = 600;
const MAX_FINGERS = 4;

const SAYS: Record<BathStep, string> = {
  soap: "抹泡泡，搓搓搓",
  rinse: "沖沖水，嘩啦啦",
  dry: "用毛巾擦乾乾",
};

/** 第一隻固定是小熊 */
const FIRST: BathState = newBath(null, () => 0.13);

/** 洗澎澎（快 2 歲）：手指摸到哪，工具就跟到哪；一次只有一樣工具，摸過大半就自動好 */
export default function BathGame() {
  const { settings } = useSettings();
  const svgRef = useRef<SVGSVGElement>(null);
  const [bath, setBath] = useState<BathState>(FIRST);
  const bathRef = useRef(FIRST);
  /** in：從浴缸冒出來、wash、happy：洗好了、out：跳下去 */
  const [phase, setPhase] = useState<"in" | "wash" | "happy" | "out">("in");
  const paused = useRef(true);
  /** 換工具中：工具先收起來 */
  const [resting, setResting] = useState(true);
  /** 每根手指現在的位置（畫面座標） */
  const fingers = useRef(new Map<number, Pt>());
  const [touches, setTouches] = useState<number[]>([]);
  const toolEls = useRef(new Map<number, HTMLDivElement>());
  const timers = useRef(new Set<ReturnType<typeof setTimeout>>());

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
    const id = setTimeout(() => {
      setPhase("wash");
      setResting(false);
      paused.current = false;
      say(`${palName(FIRST.pal)}髒髒的，${SAYS.soap}`);
    }, HOP_MS + 200);
    return () => {
      clearTimeout(id);
      all.forEach(clearTimeout);
      all.clear();
      window.speechSynthesis?.cancel();
    };
  }, []);

  const toArt = (p: Pt): Pt => {
    const r = svgRef.current?.getBoundingClientRect();
    if (!r) return { x: -999, y: -999 };
    return { x: BOX.x + ((p.x - r.left) / r.width) * BOX.w, y: BOX.y + ((p.y - r.top) / r.height) * BOX.h };
  };

  const nextGuest = () => {
    setPhase("out");
    later(() => {
      const next = newBath(bathRef.current.pal, Math.random);
      bathRef.current = next;
      setBath(next);
      setPhase("in");
      later(() => {
        setPhase("wash");
        setResting(false);
        paused.current = false;
        say(`${palName(next.pal)}髒髒的，${SAYS.soap}`);
      }, HOP_MS);
    }, HOP_MS);
  };

  const sound = (step: BathStep) => {
    if (step === "soap") sisterSfx.scrub();
    else if (step === "rinse") sisterSfx.shower();
    else sisterSfx.towel();
  };

  const wash = (from: Pt, to: Pt) => {
    if (paused.current) return;
    const before = bathRef.current;
    const step = bathStep(before);
    if (!step) return;
    sound(step);
    const next = rub(before, toArt(from), toArt(to));
    if (next === before) return;
    bathRef.current = next;
    setBath(next);
    buzz();
    const after = bathStep(next);
    if (after === step) return;
    // 這一步做完了
    paused.current = true;
    setResting(true);
    buzz("success");
    if (after) {
      audioManager.ding();
      later(() => {
        paused.current = false;
        setResting(false);
        say(SAYS[after]);
      }, PAUSE_MS);
      return;
    }
    setPhase("happy");
    babySfx.fanfare();
    later(() => say("好香喔！洗澎澎好舒服！"), 300);
    later(() => void audioManager.playFile("/sounds/feedback/clap.mp3"), 800);
    later(nextGuest, HAPPY_MS);
  };

  const put = (id: number, p: Pt) => {
    const el = toolEls.current.get(id);
    if (el) el.style.transform = `translate(${p.x}px, ${p.y}px)`;
  };

  const down = (e: React.PointerEvent) => {
    if (fingers.current.size >= MAX_FINGERS) return;
    try {
      e.currentTarget.setPointerCapture(e.pointerId);
    } catch {
      // 指標已失效時略過
    }
    const p = { x: e.clientX, y: e.clientY };
    fingers.current.set(e.pointerId, p);
    setTouches([...fingers.current.keys()]);
    wash(p, p);
  };
  const move = (e: React.PointerEvent) => {
    const from = fingers.current.get(e.pointerId);
    if (!from) return;
    const p = { x: e.clientX, y: e.clientY };
    fingers.current.set(e.pointerId, p);
    put(e.pointerId, p);
    wash(from, p);
  };
  const up = (e: React.PointerEvent) => {
    if (!fingers.current.delete(e.pointerId)) return;
    setTouches([...fingers.current.keys()]);
  };

  const step = bathStep(bath);
  const rubbing = touches.length > 0 && !resting;

  return (
    <div className="bath" onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerCancel={up} onContextMenu={(e) => e.preventDefault()}>
      <h1 className="sr-only">洗澎澎</h1>
      <svg viewBox="0 0 400 300" preserveAspectRatio="xMidYMid slice" className="absolute inset-0 h-full w-full" aria-hidden>
        <path d="M0 0h400v300H0z" fill="#BFE6F7" />
        <path d="M0 30h400M0 70h400M0 110h400M0 150h400M0 190h400M20 0v220M60 0v220M100 0v220M140 0v220M180 0v220M220 0v220M260 0v220M300 0v220M340 0v220M380 0v220" stroke="#D9F1FC" strokeWidth="4" />
        <path d="M0 222h400v78H0z" fill="#7FC4DE" />
        <path d="M0 218h400v8H0z" fill="#fff" />
      </svg>

      <div className="bath-stage">
        <svg ref={svgRef} viewBox={`${BOX.x} ${BOX.y} ${BOX.w} ${BOX.h}`} className="bath-art" aria-hidden>
          <defs>
            <clipPath id="bath-above">
              <path d="M-400-400h1000v600H-400z" />
            </clipPath>
          </defs>
          <g clipPath="url(#bath-above)">
            <g className="bath-pal" data-phase={phase} key={bath.pal}>
              <PalBody
                id={bath.pal}
                mouth={phase === "happy" ? "laugh" : rubbing ? "laugh" : step === "soap" ? "sad" : "smile"}
                eyes={phase === "happy" || rubbing ? "happy" : "open"}
                wave={phase === "happy"}
              />
              {SPOTS.map((p, i) => (
                <SpotArt key={i} i={i} x={p.x} y={p.y} level={bath.spots[i]} />
              ))}
            </g>
          </g>
          <TubFront />
        </svg>

        <button
          type="button"
          aria-label="黃色小鴨"
          className="bath-duck"
          onPointerDown={(e) => {
            e.stopPropagation();
            playCall("/sounds/animals/duck.mp3");
            buzz();
          }}
          onClick={(e) => e.detail === 0 && playCall("/sounds/animals/duck.mp3")}
        >
          <Duck />
        </button>

        {/* 沒人碰的時候，工具在身上來回示範 */}
        {step && !resting && touches.length === 0 && (
          <div key={step} className="bath-demo">
            <div className="bath-tool" data-step={step}>
              <BathTool step={step} />
              {step === "rinse" && <Water />}
            </div>
          </div>
        )}
        {phase === "happy" && (
          <div className="feed-hearts" aria-hidden>
            {[0, 1, 2, 3, 4].map((i) => (
              <svg key={i} viewBox="-12 -12 24 24" style={{ left: `${12 + i * 17}%`, animationDelay: `${i * 0.12}s` }}>
                <path d="M0-11l3 8 8 3-8 3-3 8-3-8-8-3 8-3z" fill="#fff" />
              </svg>
            ))}
          </div>
        )}
      </div>

      {step &&
        !resting &&
        touches.map((id) => (
          <div
            key={id}
            ref={(el) => {
              if (!el) {
                toolEls.current.delete(id);
                return;
              }
              toolEls.current.set(id, el);
              const p = fingers.current.get(id);
              if (p) put(id, p);
            }}
            className="bath-finger"
          >
            <div className="bath-tool" data-step={step} data-on>
              <BathTool step={step} />
              {step === "rinse" && <Water />}
            </div>
          </div>
        ))}
    </div>
  );
}

function Water() {
  return (
    <span className="bath-water" aria-hidden>
      {[0, 1, 2, 3, 4, 5, 6, 7].map((i) => (
        <i key={i} style={{ left: `${10 + ((i * 3) % 8) * 12}%`, animationDelay: `${-i * 0.07}s` }} />
      ))}
    </span>
  );
}
