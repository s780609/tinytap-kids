"use client";

import { useEffect, useRef, useState } from "react";
import { audioManager } from "@/lib/audio/AudioManager";
import { allowSound } from "@/components/baby/babySfx";
import { Icon } from "@/components/ui/icons";
import { useSettings } from "@/lib/settings/SettingsContext";
import { buzz } from "@/lib/utils/haptics";
import { PALS, palName, type PalId, type Pt } from "@/lib/sisters/pals";
import {
  BOOKS,
  DARK,
  LOUD,
  LULLABY,
  NEW_SLEEP,
  PAJAMAS,
  PATS,
  SLEEP_STEPS,
  TEETH,
  TOYS,
  bookOf,
  brush,
  hugToy,
  lightOff,
  openBook,
  pat,
  stepOf,
  tuckIn,
  turnPage,
  wearPajama,
  type BookId,
  type SleepState,
  type SleepStep,
} from "@/lib/sisters/sleep";
import DragItem, { type Spot } from "./DragItem";
import PalArt from "./PalArt";
import { BED_H, BED_W, BODY_AT, Bed, BookCover, BrushFace, Hand, Lamp, NightWindow, PajamaIcon, SleepStepIcon, StoryPicture, TOY_AT, Toothbrush, ToyIcon } from "./SleepArt";
import { say, sisterSfx } from "./sisterSfx";

const PAUSE_MS = 1500;
/** 翻頁最快多久一次：讓故事唸得完一點 */
const PAGE_MS = 1100;
/** 太快的連拍只算一下 */
const PAT_MS = 220;
const BEAT_MS = 520;
/** 點到旁邊幾次，燈就自己關 */
const MISSES = 3;

const STEP_NAMES: Record<(typeof SLEEP_STEPS)[number], string> = { brush: "刷牙", dress: "換睡衣", book: "聽故事", tuck: "蓋被子", light: "關燈", pat: "拍拍" };

const says = (step: SleepStep, pal: PalId) =>
  ({
    pick: "",
    brush: `幫${palName(pal)}刷刷牙`,
    dress: "換睡衣，再挑一個娃娃",
    book: "睡前故事，要聽哪一本？",
    tuck: `幫${palName(pal)}蓋被子`,
    light: "把燈關掉",
    pat: "輕輕拍，拍拍睡",
    night: `晚安，${palName(pal)}`,
  })[step];

const PRAISE: Partial<Record<SleepStep, string>> = { brush: "牙齒亮晶晶！", dress: "好舒服喔", tuck: "好暖和" };

/** 哄睡覺（一起玩）：越玩越暗、越小聲，最後停在晚安，不會有下一輪 */
export default function SleepGame() {
  const { settings } = useSettings();
  const [sleep, setSleep] = useState<SleepState>(NEW_SLEEP);
  const sleepRef = useRef(NEW_SLEEP);
  /** 畫面上的步驟；規則已經到下一步時，畫面會停一下才換 */
  const [step, setStep] = useState<SleepStep>("pick");
  const stepRef = useRef<SleepStep>("pick");
  const timers = useRef(new Set<ReturnType<typeof setTimeout>>());
  const svgRef = useRef<SVGSVGElement>(null);
  /** 牙刷：每根手指在哪裡（角色圖的座標） */
  const [brushes, setBrushes] = useState<Record<number, Pt>>({});
  /** 拉被子 */
  const pull = useRef<{ id: number; y: number } | null>(null);
  const [lift, setLift] = useState(0);
  const misses = useRef(0);
  const [swing, setSwing] = useState(0);

  useEffect(() => {
    audioManager.init();
    audioManager.setVolume(settings.volume * LOUD[step]);
  }, [settings.volume, step]);

  // 離開時把音量還回去
  useEffect(() => () => audioManager.setVolume(settings.volume), [settings.volume]);

  useEffect(() => {
    const all = timers.current;
    const id = setTimeout(() => say("今天誰要睡覺？"), 500);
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
  const put = (s: SleepState) => {
    sleepRef.current = s;
    setSleep(s);
  };
  /** 規則和畫面在同一步才收手勢（換步驟的空檔不收） */
  const on = (s: SleepStep) => stepRef.current === s && stepOf(sleepRef.current) === s;

  const goodNight = (pal: PalId) => {
    later(() => say(says("night", pal)), 700);
    // 搖籃曲剩下的自己放完
    let at = 2600;
    for (const [midi, beats] of LULLABY.slice(PATS)) {
      later(() => sisterSfx.chime(midi, (beats * BEAT_MS) / 1000), at);
      at += beats * BEAT_MS;
    }
  };

  /** 這一步做完就停一下，換下一步 */
  const advance = (pause = PAUSE_MS) => {
    const s = sleepRef.current;
    const from = stepRef.current;
    const next = stepOf(s);
    const { pal } = s;
    if (next === from || !pal) return;
    const praise = PRAISE[from];
    if (praise) {
      later(() => {
        audioManager.ding();
        say(praise);
      }, 250);
    }
    later(() => {
      stepRef.current = next;
      setStep(next);
      setBrushes({});
      if (next === "night") goodNight(pal);
      else say(says(next, pal));
    }, pause);
  };

  const choose = (pal: PalId) => {
    if (!on("pick")) return;
    put({ ...sleepRef.current, pal });
    buzz();
    sisterSfx.yum();
    say(palName(pal));
    advance(900);
  };

  // ---------- 刷牙 ----------

  const toArt = (e: React.PointerEvent): Pt | null => {
    const m = svgRef.current?.getScreenCTM();
    return m ? { x: (e.clientX - m.e) / m.a, y: (e.clientY - m.f) / m.d } : null;
  };
  const scrub = (a: Pt, b: Pt) => {
    const s = brush(sleepRef.current, a, b);
    if (s === sleepRef.current) return;
    put(s);
    sisterSfx.scrub();
    buzz();
    if (stepOf(s) !== "brush") advance(1900);
  };
  const brushDown = (e: React.PointerEvent) => {
    const p = toArt(e);
    if (!p || !on("brush")) return;
    try {
      e.currentTarget.setPointerCapture(e.pointerId);
    } catch {
      // 指標已失效時略過
    }
    setBrushes((b) => ({ ...b, [e.pointerId]: p }));
    scrub(p, p);
  };
  const brushMove = (e: React.PointerEvent) => {
    const from = brushes[e.pointerId];
    const p = toArt(e);
    if (!from || !p) return;
    // 走夠遠才算一段，不然每一小格都會被當成點一下
    if (Math.hypot(p.x - from.x, p.y - from.y) < 5) return;
    setBrushes((b) => ({ ...b, [e.pointerId]: p }));
    scrub(from, p);
  };
  const brushUp = (e: React.PointerEvent) =>
    setBrushes((b) => {
      const rest = { ...b };
      delete rest[e.pointerId];
      return rest;
    });

  // ---------- 換睡衣 ----------

  const target = (p: Pt) => (): Spot | null => {
    const m = svgRef.current?.getScreenCTM();
    if (!m || !on("dress")) return null;
    return { x: p.x * m.a + m.e, y: p.y * m.d + m.f };
  };
  const dressed = (s: SleepState) => {
    if (s === sleepRef.current) return;
    put(s);
    sisterSfx.towel();
    buzz();
    advance();
  };

  // ---------- 故事 ----------

  const open = (id: BookId) => {
    const s = openBook(sleepRef.current, id);
    if (s === sleepRef.current || !on("book")) return;
    put(s);
    allowSound("page", PAGE_MS);
    buzz();
    sisterSfx.wipe();
    say(bookOf(id).pages[0]);
  };
  const turn = () => {
    if (!on("book") || !allowSound("page", PAGE_MS)) return;
    const s = turnPage(sleepRef.current);
    const text = s.book && bookOf(s.book).pages[s.page];
    put(s);
    buzz();
    sisterSfx.wipe();
    if (text) say(text);
    else advance(500);
  };

  // ---------- 蓋被子、關燈、拍拍 ----------

  const cover = () => {
    pull.current = null;
    if (!on("tuck")) return;
    put(tuckIn(sleepRef.current));
    setLift(1);
    sisterSfx.towel();
    buzz();
    advance(2000);
  };
  const off = () => {
    if (!on("light")) return;
    put(lightOff(sleepRef.current));
    sisterSfx.click();
    buzz();
    advance(1100);
  };
  const missed = () => {
    if (!on("light")) return;
    misses.current += 1;
    if (misses.current >= MISSES) off();
    else setSwing((n) => n + 1);
  };
  const softPat = () => {
    if (!on("pat") || !allowSound("softPat", PAT_MS)) return;
    const [midi, beats] = LULLABY[sleepRef.current.pats];
    put(pat(sleepRef.current));
    sisterSfx.pat();
    sisterSfx.chime(midi, Math.min(1, beats) * 0.6);
    buzz();
    advance(1400);
  };

  const bedDown = (e: React.PointerEvent) => {
    if (on("tuck") && !pull.current) {
      try {
        e.currentTarget.setPointerCapture(e.pointerId);
      } catch {
        // 指標已失效時略過
      }
      pull.current = { id: e.pointerId, y: e.clientY };
    } else softPat();
  };
  const bedMove = (e: React.PointerEvent) => {
    const p = pull.current;
    if (!p || p.id !== e.pointerId) return;
    const up = (p.y - e.clientY) / ((svgRef.current?.clientHeight ?? 300) * 0.25);
    setLift(Math.max(0, Math.min(1, up)));
    if (up > 0.7) cover();
  };

  const at = SLEEP_STEPS.findIndex((s) => s === step);
  const { pal, pats, book } = sleep;
  const night = step === "night";
  const lit = !sleep.dark;
  const yawn = step === "pat" && pats >= 4 && pats <= 6;
  const eyes = pats >= 10 ? "closed" : pats >= 4 ? "sleepy" : step === "tuck" && sleep.tucked ? "happy" : "open";
  const page = book && sleep.page < bookOf(book).pages.length ? sleep.page : null;

  return (
    <div className="clinic clinic-exam sleep" data-step={step} onContextMenu={(e) => e.preventDefault()} onPointerDown={missed}>
      <div className="sleep-wall" aria-hidden />
      {step !== "pick" && (
        <header className="clinic-head">
          <h1 className="sr-only">哄睡覺</h1>
          {!night && (
            <ol className="clinic-steps" aria-label="步驟">
              {SLEEP_STEPS.map((s, i) => (
                <li key={s} className="clinic-step" data-on={i === at || undefined} aria-label={`${STEP_NAMES[s]}${i < at ? "，做好了" : ""}`}>
                  <SleepStepIcon step={s} />
                  {i < at && (
                    <span className="clinic-check">
                      <Icon name="check" size={13} />
                    </span>
                  )}
                </li>
              ))}
            </ol>
          )}
        </header>
      )}

      {(step === "pick" || !pal) && (
        <>
          <header className="clinic-head">
            <h1 className="clinic-title">今天誰要睡覺？</h1>
          </header>
          <div className="sleep-pals">
            {PALS.map((p) => (
              <button key={p.id} type="button" className="sleep-friend" data-on={pal === p.id || undefined} aria-label={p.name} onClick={() => choose(p.id)}>
                <PalArt id={p.id} eyes={pal === p.id ? "happy" : "open"} mouth={pal === p.id ? "laugh" : "smile"} />
              </button>
            ))}
          </div>
        </>
      )}

      {pal && step === "brush" && (
        <div className="clinic-stage">
          <button
            type="button"
            className="sleep-brush"
            aria-label="刷牙"
            onPointerDown={brushDown}
            onPointerMove={brushMove}
            onPointerUp={brushUp}
            onPointerCancel={brushUp}
            onLostPointerCapture={brushUp}
            onClick={(e) => {
              if (e.detail !== 0) return;
              const p = TEETH[sleepRef.current.teeth.findIndex((t) => t < 1)];
              if (p) scrub(p, p);
            }}
          >
            <svg ref={svgRef} viewBox="24 4 152 136" aria-hidden>
              <BrushFace pal={pal} teeth={sleep.teeth} happy={stepOf(sleep) !== "brush"} />
              {Object.entries(brushes).map(([id, p]) => (
                <g key={id} transform={`translate(${p.x} ${p.y})`}>
                  <Toothbrush />
                </g>
              ))}
              {Object.keys(brushes).length === 0 && stepOf(sleep) === "brush" && (
                <g className="sleep-demo">
                  <Toothbrush />
                </g>
              )}
            </svg>
          </button>
        </div>
      )}

      {pal && step !== "pick" && step !== "brush" && (
        <div className="clinic-stage">
          <div className="sleep-window" aria-hidden>
            <NightWindow />
          </div>
          <button
            key={`lamp${swing}`}
            type="button"
            className="sleep-lamp"
            data-now={(step === "light" && lit) || undefined}
            data-swing={swing > 0 || undefined}
            disabled={step !== "light"}
            aria-label="關燈"
            onPointerDown={(e) => {
              e.stopPropagation();
              off();
            }}
            onClick={(e) => e.detail === 0 && off()}
          >
            <Lamp on={lit} />
          </button>
          <button
            type="button"
            className="sleep-bed"
            aria-label={step === "tuck" ? "蓋被子" : step === "pat" ? "拍拍" : palName(pal)}
            onPointerDown={bedDown}
            onPointerMove={bedMove}
            onPointerUp={(e) => pull.current?.id === e.pointerId && cover()}
            onPointerCancel={(e) => {
              if (pull.current?.id !== e.pointerId) return;
              pull.current = null;
              setLift(0);
            }}
            onClick={(e) => {
              if (e.detail !== 0) return;
              if (on("tuck")) cover();
              else softPat();
            }}
          >
            <svg ref={svgRef} viewBox={`0 0 ${BED_W} ${BED_H}`} aria-hidden>
              <Bed
                pal={pal}
                pajama={sleep.pajama}
                toy={sleep.toy}
                eyes={eyes}
                mouth={yawn ? "open" : "smile"}
                look={{ x: 0, y: page === null ? 0 : 0.9 }}
                lift={lift}
                asleep={night}
                hint={step === "tuck" && !sleep.tucked && lift === 0}
              />
              {step === "pat" && pats < PATS && (
                <g transform="translate(150 252)">
                  <g key={pats} className="sleep-hand" data-hint={pats === 0 || undefined}>
                    <Hand />
                  </g>
                </g>
              )}
            </svg>
          </button>
        </div>
      )}

      {step === "dress" && (
        <div className="clinic-tray">
          {PAJAMAS.map((p) => (
            <DragItem key={p.id} label={p.name} className="clinic-tool" onGrab={() => say(p.name)} onDrop={target(BODY_AT)} onArrive={() => dressed(wearPajama(sleepRef.current, p.id))}>
              <PajamaIcon id={p.id} />
            </DragItem>
          ))}
          {TOYS.map((t) => (
            <DragItem key={t.id} label={t.name} className="clinic-tool" onGrab={() => say(t.name)} onDrop={target(TOY_AT)} onArrive={() => dressed(hugToy(sleepRef.current, t.id))}>
              <ToyIcon id={t.id} />
            </DragItem>
          ))}
        </div>
      )}

      {step === "book" && !book && (
        <div className="clinic-tray sleep-books">
          {BOOKS.map((b) => (
            <button key={b.id} type="button" className="sleep-book" aria-label={b.name} onClick={() => open(b.id)}>
              <BookCover id={b.id} />
              <span>{b.name}</span>
            </button>
          ))}
        </div>
      )}
      {step === "book" && book && (
        <button type="button" className="clinic-tray sleep-story" aria-label="翻頁" onPointerDown={turn} onClick={(e) => e.detail === 0 && turn()}>
          <span key={sleep.page} className="sleep-page">
            <StoryPicture book={book} page={sleep.page} />
            <span aria-live="polite">{bookOf(book).pages[Math.min(sleep.page, 3)]}</span>
          </span>
          <svg key={`next${sleep.page}`} className="sleep-next" viewBox="0 0 60 60" aria-hidden>
            <circle cx="30" cy="30" r="28" fill="#FFCA3A" />
            <path d="M25 17l13 13-13 13" stroke="#fff" strokeWidth="8" strokeLinecap="round" strokeLinejoin="round" fill="none" />
          </svg>
        </button>
      )}

      <div className="sleep-dark" style={{ opacity: sleep.dark ? Math.max(DARK.pat, DARK[step]) : DARK[step] }} aria-hidden />
      {night && pal && (
        <div className="sleep-night">
          <div className="sleep-stars" aria-hidden>
            {Array.from({ length: 14 }, (_, i) => (
              <i key={i} style={{ left: `${(i * 37 + 9) % 97}%`, top: `${(i * 23 + 6) % 52}%`, animationDelay: `${-((i * 0.7) % 4)}s` }} />
            ))}
          </div>
          <p role="status">
            <svg viewBox="0 0 100 100" aria-hidden>
              <path d="M62 8A44 44 0 1 0 92 62 36 36 0 0 1 62 8z" fill="#FFE48A" />
            </svg>
            晚安
          </p>
        </div>
      )}
    </div>
  );
}
