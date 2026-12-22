"use client";

import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import { audioManager } from "@/lib/audio/AudioManager";
import { babySfx } from "@/components/baby/babySfx";
import { Icon } from "@/components/ui/icons";
import { ToyButton } from "@/components/ui/kit";
import { toneVars } from "@/components/ui/tones";
import { useSettings } from "@/lib/settings/SettingsContext";
import { buzz } from "@/lib/utils/haptics";
import { createStore } from "@/lib/utils/localStore";
import { PALS, palName, pick, type PalId, type Pt } from "@/lib/sisters/pals";
import {
  CLOSET_KEY,
  CLOTHS,
  DECOS,
  HOLE_AT,
  MAX_DECOS,
  OUTLINE,
  STYLES,
  cutTo,
  decorate,
  hang,
  isCut,
  isSewn,
  newJob,
  parseCloset,
  putOn,
  scissorsAt,
  sewAt,
  snip,
  styleOf,
  type Garment,
  type Job,
  type StyleId,
} from "@/lib/sisters/tailor";
import DragItem, { type Spot } from "./DragItem";
import PalArt, { PalBody, fromPal, toPal } from "./PalArt";
import { say, sisterSfx } from "./sisterSfx";
import { BOARD, ClothDefs, ClothIcon, DecoArt, GarmentIcon, HangerIcon, Needle, Scissors, StepIcon, toPath, wearTailored } from "./TailorArt";

/** 選款式 → 選布 → 剪 → 縫 → 裝飾 → 穿上（也是衣櫃） */
type Phase = "style" | "cloth" | "cut" | "sew" | "deco" | "closet";

const STEPS = [
  { id: "cut", name: "剪" },
  { id: "sew", name: "縫" },
  { id: "deco", name: "裝飾" },
] as const;

const TITLES: Record<Phase, string> = {
  style: "要做什麼呢？",
  cloth: "選一塊布",
  cut: "沿著線剪一剪",
  sew: "一針一針縫",
  deco: "貼上裝飾",
  closet: "我的衣櫃",
};

const PAUSE_MS = 1100;
/** 每一針往上一個音 */
const SCALE = [60, 62, 64, 67, 69, 72, 74, 76, 79, 81, 84, 86];

const closetStore = createStore<Garment[]>(CLOSET_KEY, parseCloset, []);

/** 小小裁縫（快 4 歲）：自己選布、剪、縫、裝飾，做好給動物穿，還會收進衣櫃 */
export default function TailorGame() {
  const { settings } = useSettings();
  const closet = useSyncExternalStore(closetStore.subscribe, closetStore.get, closetStore.getServer);
  const [phase, setPhase] = useState<Phase>("style");
  const [pal, setPal] = useState<PalId>("rabbit");
  const [style, setStyle] = useState<StyleId>("dress");
  const [job, setJob] = useState<Job>(() => newJob("dress", 0));
  const jobRef = useRef(job);
  /** 這一步做完了，停一下再換下一步 */
  const [resting, setResting] = useState(false);
  const restingRef = useRef(false);
  const [snipping, setSnipping] = useState(false);
  const snipTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  /** 身上穿衣櫃裡的哪幾件 */
  const [on, setOn] = useState<number[]>([]);
  /** 剛做好，揮手冒愛心 */
  const [proud, setProud] = useState(false);
  const boardRef = useRef<SVGSVGElement>(null);
  const palRef = useRef<HTMLDivElement>(null);
  const trayRef = useRef<HTMLDivElement>(null);
  const fingers = useRef(new Map<number, Pt>());
  const drops = useRef(new Map<number, Pt | null>());
  const timers = useRef(new Set<ReturnType<typeof setTimeout>>());

  useEffect(() => {
    audioManager.init();
    audioManager.setVolume(settings.volume);
  }, [settings.volume]);

  useEffect(() => {
    const all = timers.current;
    const id = setTimeout(() => say("兔兔想要新衣服，要做什麼呢？"), 600);
    return () => {
      clearTimeout(id);
      if (snipTimer.current) clearTimeout(snipTimer.current);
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
  const put = (j: Job) => {
    jobRef.current = j;
    setJob(j);
  };
  const rest = (v: boolean) => {
    restingRef.current = v;
    setResting(v);
  };

  /** 這一步做完：叮一聲、停一下、換下一步 */
  const advance = (next: Phase, praise: string, ask: string) => {
    rest(true);
    fingers.current.clear();
    sisterSfx.yum();
    buzz("success");
    say(praise);
    later(() => {
      rest(false);
      setPhase(next);
      say(ask);
    }, PAUSE_MS);
  };

  const chooseStyle = (id: StyleId) => {
    setStyle(id);
    setPhase("cloth");
    audioManager.pop();
    buzz();
    say(`做${styleOf(id).name}，選一塊布`);
  };
  const chooseCloth = (cloth: number) => {
    put(newJob(style, cloth));
    setPhase("cut");
    audioManager.pop();
    buzz();
    say(`${CLOTHS[cloth]}，沿著線剪一剪`);
  };

  const work = (from: Pt, to: Pt, down: boolean) => {
    if (restingRef.current) return;
    const before = jobRef.current;
    let j = before;
    // 手指滑得快的時候，中間每一小段都算到
    const n = Math.max(1, Math.ceil(Math.hypot(to.x - from.x, to.y - from.y) / 6));
    if (phase === "cut") {
      if (down) j = snip(j, to);
      for (let i = 1; i <= n; i++) j = cutTo(j, { x: from.x + ((to.x - from.x) * i) / n, y: from.y + ((to.y - from.y) * i) / n });
    } else {
      for (let i = 1; i <= n; i++) j = sewAt(j, { x: from.x + ((to.x - from.x) * i) / n, y: from.y + ((to.y - from.y) * i) / n });
    }
    commit(before, j);
  };

  const commit = (before: Job, j: Job) => {
    if (j === before) return;
    put(j);
    if (j.cut !== before.cut) {
      sisterSfx.snip();
      setSnipping(true);
      if (snipTimer.current) clearTimeout(snipTimer.current);
      snipTimer.current = setTimeout(() => setSnipping(false), 200);
      if (isCut(j)) advance("sew", "剪好了！", "點亮亮的洞，一針一針縫起來");
      return;
    }
    sisterSfx.chime(SCALE[(j.sewn - 1) % SCALE.length], 0.25);
    buzz();
    if (isSewn(j)) advance("deco", "縫好了！", "貼上漂亮的裝飾");
  };

  const toBoard = (e: React.PointerEvent): Pt => {
    const r = boardRef.current?.getBoundingClientRect();
    const b = BOARD[jobRef.current.style];
    if (!r) return { x: -999, y: -999 };
    return { x: b.x + ((e.clientX - r.left) / r.width) * b.w, y: b.y + ((e.clientY - r.top) / r.height) * b.h };
  };
  const down = (e: React.PointerEvent) => {
    try {
      e.currentTarget.setPointerCapture(e.pointerId);
    } catch {
      // 指標已失效時略過
    }
    const q = toBoard(e);
    fingers.current.set(e.pointerId, q);
    work(q, q, true);
  };
  const move = (e: React.PointerEvent) => {
    const from = fingers.current.get(e.pointerId);
    if (!from) return;
    const q = toBoard(e);
    fingers.current.set(e.pointerId, q);
    work(from, q, false);
  };
  const up = (e: React.PointerEvent) => fingers.current.delete(e.pointerId);

  // ---------- 裝飾 ----------

  const target = (kind: number, at: Spot | null): Spot | null => {
    const el = palRef.current?.querySelector("svg.pal");
    const tray = trayRef.current?.getBoundingClientRect();
    if (!el || !tray || jobRef.current.decos.length >= MAX_DECOS) return null;
    if (at && at.x > tray.left && at.x < tray.right && at.y > tray.top && at.y < tray.bottom) return null;
    const q = at ? toPal(el, at.x, at.y) : null;
    drops.current.set(kind, q);
    const spot = decorate(jobRef.current, kind, q).decos.at(-1);
    return spot ? fromPal(el, spot) : null;
  };
  const stick = (kind: number) => {
    const before = jobRef.current;
    const j = decorate(before, kind, drops.current.get(kind) ?? null);
    if (j === before) return;
    put(j);
    sisterSfx.stick();
    buzz();
    if (j.decos.length >= MAX_DECOS) say("貼滿滿了，好漂亮！");
  };

  // ---------- 衣櫃 ----------

  const finish = () => {
    const j = jobRef.current;
    closetStore.update((c) => hang(c, j));
    setOn([0]);
    setPhase("closet");
    setProud(true);
    babySfx.fanfare();
    buzz("success");
    later(() => say("哇，好漂亮！謝謝你幫我做的新衣服！"), 300);
    later(() => void audioManager.playFile("/sounds/feedback/clap.mp3"), 900);
    later(() => setProud(false), 4200);
  };
  const again = () => {
    const next = pick(
      PALS.filter((x) => x.id !== pal),
      Math.random()
    ).id;
    setPal(next);
    setOn([]);
    setProud(false);
    setPhase("style");
    audioManager.pop();
    say(`${palName(next)}想要新衣服，要做什麼呢？`);
  };
  const tryOn = (i: number) => {
    setOn((x) => putOn(closet, x, i));
    sisterSfx.stick();
    buzz();
  };

  const nextPal = PALS[(PALS.findIndex((x) => x.id === pal) + 1) % PALS.length];
  const making = phase === "cut" || phase === "sew";
  const at = STEPS.findIndex((s) => s.id === phase);
  const wearing = phase === "deco" ? [job] : phase === "closet" ? on.flatMap((i) => closet[i] ?? []) : [];

  return (
    <div className="clinic clinic-exam tailor" data-making={making || undefined} data-well={proud || undefined}>
      <svg width="0" height="0" className="absolute" aria-hidden>
        <ClothDefs />
      </svg>
      <div className="tailor-wall" aria-hidden />
      <header className="clinic-head">
        {at >= 0 && (
          <ol className="clinic-steps" aria-label="步驟">
            {STEPS.map((s, i) => (
              <li key={s.id} className="clinic-step" data-on={i === at || undefined} aria-label={`${s.name}${i < at ? "，做好了" : ""}`}>
                <StepIcon step={s.id} />
                {(i < at || (i === at && resting)) && (
                  <span className="clinic-check">
                    <Icon name="check" size={16} />
                  </span>
                )}
              </li>
            ))}
          </ol>
        )}
        <h1 className="clinic-title" aria-live="polite">
          {TITLES[phase]}
        </h1>
        {phase === "deco" && (
          <ToyButton tone="green" icon="check" className="tailor-done" onClick={finish}>
            做好了
          </ToyButton>
        )}
      </header>

      <div className="clinic-stage">
        {making && (
          <svg viewBox="22 -50 156 190" className="tailor-watch" aria-hidden>
            <PalBody id={pal} mouth={resting ? "laugh" : "smile"} eyes={resting ? "happy" : "open"} look={{ x: 0, y: 0.9 }} />
          </svg>
        )}
        {making ? (
          <Board ref={boardRef} job={job} phase={phase} resting={resting} snipping={snipping} onDown={down} onMove={move} onUp={up} onKey={() => !restingRef.current && commit(job, phase === "cut" ? snip(job, null) : sewAt(job, null))} />
        ) : (
          <div ref={palRef} className="clinic-pal">
            <button
              type="button"
              className="clinic-body"
              aria-label={palName(pal)}
              onClick={() => {
                sisterSfx.giggle();
                buzz();
              }}
            >
              <PalArt id={pal} mouth={proud ? "laugh" : "smile"} eyes={proud ? "happy" : "open"} wave={proud} wear={wearTailored(wearing)} />
            </button>
            {proud && (
              <div className="feed-hearts" aria-hidden>
                {[0, 1, 2, 3, 4].map((i) => (
                  <svg key={i} viewBox="0 0 24 24" style={{ left: `${12 + i * 18}%`, animationDelay: `${i * 0.12}s` }}>
                    <path d="M12 21C-2 12 3 3 8 3q3 0 4 3 1-3 4-3c5 0 10 9-4 18z" fill="#F0629B" />
                  </svg>
                ))}
              </div>
            )}
          </div>
        )}
        {(phase === "closet" || (phase === "style" && closet.length > 0)) && (
          <div className="dress-side">
            {phase === "style" ? (
              <button
                type="button"
                className="toy dress-swap tailor-hanger"
                style={toneVars("white")}
                aria-label="我的衣櫃"
                onClick={() => {
                  setPhase("closet");
                  audioManager.pop();
                  say("這些都是你做的衣服");
                }}
              >
                <HangerIcon />
              </button>
            ) : (
              <button
                type="button"
                className="toy dress-swap"
                style={toneVars("white")}
                aria-label={`換成${nextPal.name}`}
                onClick={() => {
                  setPal(nextPal.id);
                  audioManager.pop();
                  say(nextPal.name);
                }}
              >
                <svg viewBox="28 -18 144 156" aria-hidden>
                  <PalBody id={nextPal.id} />
                </svg>
              </button>
            )}
          </div>
        )}
      </div>

      {phase === "style" && (
        <div className="clinic-tray" data-bandaid>
          {STYLES.map((s, i) => (
            <button key={s.id} type="button" className="clinic-tool tailor-pick" aria-label={s.name} onClick={() => chooseStyle(s.id)}>
              <GarmentIcon g={{ style: s.id, cloth: [0, 1, 4, 2][i], decos: [] }} />
            </button>
          ))}
        </div>
      )}
      {phase === "cloth" && (
        <div className="clinic-tray">
          {CLOTHS.map((name, i) => (
            <button key={name} type="button" className="clinic-tool tailor-pick" aria-label={name} onClick={() => chooseCloth(i)}>
              <ClothIcon cloth={i} />
            </button>
          ))}
        </div>
      )}
      {phase === "deco" && (
        <div ref={trayRef} className="clinic-tray" data-off={job.decos.length >= MAX_DECOS || undefined}>
          {DECOS.map((name, i) => (
            <DragItem key={name} label={name} className="clinic-tool" onGrab={() => say(name)} onDrop={(spot) => target(i, spot)} onArrive={() => stick(i)}>
              <svg viewBox="-18 -18 36 36" aria-hidden>
                <DecoArt kind={i} />
              </svg>
            </DragItem>
          ))}
        </div>
      )}
      {phase === "closet" && (
        <div className="clinic-tray tailor-rack">
          <button type="button" className="clinic-tool tailor-new" aria-label="再做一件" onClick={again}>
            <Icon name="plus" size={44} />
            再做一件
          </button>
          {closet.map((g, i) => (
            <button key={closet.length - i} type="button" className={`clinic-tool tailor-pick ${on.includes(i) ? "dress-worn" : ""}`} aria-pressed={on.includes(i)} aria-label={`${CLOTHS[g.cloth]}${styleOf(g.style).name}`} onClick={() => tryOn(i)}>
              <GarmentIcon g={g} />
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

function Board({
  ref,
  job,
  phase,
  resting,
  snipping,
  onDown,
  onMove,
  onUp,
  onKey,
}: {
  ref: React.Ref<SVGSVGElement>;
  job: Job;
  phase: "cut" | "sew";
  resting: boolean;
  snipping: boolean;
  onDown: (e: React.PointerEvent) => void;
  onMove: (e: React.PointerEvent) => void;
  onUp: (e: React.PointerEvent) => void;
  onKey: () => void;
}) {
  const b = BOARD[job.style];
  const o = OUTLINE[job.style];
  const n = o.length;
  const cut = isCut(job);
  const dir = job.dir || 1;
  const done = Array.from({ length: Math.min(job.cut, n) + 1 }, (_, k) => o[(((k * dir) % n) + n) % n]);
  const tip = scissorsAt(job);
  const holes = HOLE_AT[job.style];
  const next = holes[Math.min(job.sewn, holes.length - 1)];
  const last = job.sewn > 0 ? holes[job.sewn - 1] : null;
  const shape = toPath(o, true);
  return (
    <button
      type="button"
      className="tailor-mat"
      style={{ "--ratio": b.w / b.h } as React.CSSProperties}
      aria-label={phase === "cut" ? "剪一刀" : "縫一針"}
      onPointerDown={onDown}
      onPointerMove={onMove}
      onPointerUp={onUp}
      onPointerCancel={onUp}
      onContextMenu={(e) => e.preventDefault()}
      onClick={(e) => e.detail === 0 && onKey()}
    >
      <svg ref={ref} viewBox={`${b.x} ${b.y} ${b.w} ${b.h}`} aria-hidden>
        {phase === "cut" && (
          <g className="tailor-scrap" data-off={cut || undefined}>
            <rect x={b.x + 4} y={b.y + 4} width={b.w - 8} height={b.h - 8} rx="8" fill={`url(#cloth-${job.cloth})`} />
            <rect x={b.x + 4} y={b.y + 4} width={b.w - 8} height={b.h - 8} rx="8" fill="#fff" opacity="0.35" />
          </g>
        )}
        {cut ? (
          <GarmentShape cloth={job.cloth} d={shape} />
        ) : (
          <>
            <path d={shape} fill={`url(#cloth-${job.cloth})`} />
            <path d={shape} fill="none" stroke="#fff" strokeWidth="6" strokeLinejoin="round" />
            <path className="tailor-line" data-back={job.dir === -1 || undefined} d={shape} fill="none" stroke="#24305E" strokeWidth="3" strokeDasharray="7 6" strokeLinejoin="round" />
            {job.cut > 0 && <path d={toPath(done)} fill="none" stroke="#1F7F78" strokeWidth="6" strokeLinecap="round" strokeLinejoin="round" />}
            <g transform={`translate(${tip.x} ${tip.y}) rotate(${tip.angle}) scale(0.8)`}>
              <circle className="tailor-glow" r="17" fill="#FFCA3A" opacity="0.55" />
              <Scissors snipping={snipping} />
            </g>
          </>
        )}
        {phase === "sew" && (
          <>
            {job.sewn > 1 && <path d={toPath(holes.slice(0, job.sewn))} fill="none" stroke="#24305E" strokeWidth="4" strokeLinecap="round" strokeLinejoin="round" strokeDasharray="9 5" />}
            {holes.map((q, i) => (
              <circle key={i} cx={q.x} cy={q.y} r={i < job.sewn ? 3 : 4.5} fill={i < job.sewn ? "#24305E" : "#fff"} stroke="#24305E" strokeWidth="2" />
            ))}
            {!resting && (
              <>
                {last && <path d={`M${last.x} ${last.y}Q${(last.x + next.x) / 2 + 12} ${(last.y + next.y) / 2 + 12} ${next.x + 20} ${next.y - 33}`} fill="none" stroke="#24305E" strokeWidth="2.5" />}
                <circle className="tailor-glow" cx={next.x} cy={next.y} r="12" fill="#FFCA3A" stroke="#fff" strokeWidth="3" />
                <g transform={`translate(${next.x} ${next.y}) scale(0.85)`}>
                  <g className="tailor-needle">
                    <Needle />
                  </g>
                </g>
              </>
            )}
          </>
        )}
      </svg>
    </button>
  );
}

function GarmentShape({ cloth, d }: { cloth: number; d: string }) {
  return <path className="tailor-piece" d={d} fill={`url(#cloth-${cloth})`} stroke="#24305E" strokeOpacity="0.35" strokeWidth="2.5" strokeLinejoin="round" />;
}
