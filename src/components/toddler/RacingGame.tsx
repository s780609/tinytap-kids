"use client";

import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from "react";
import { audioManager } from "@/lib/audio/AudioManager";
import { useSettings } from "@/lib/settings/SettingsContext";
import { CARS, getCar, isCarUnlocked, nextLockedCar } from "@/lib/racing/cars";
import type { CarDef } from "@/lib/racing/cars";
import { MAX_HITS, TPS } from "@/lib/racing/constants";
import type { Outcome, RaceEvent, RaceInput, TrackDef } from "@/lib/racing/constants";
import {
  applyResult,
  emptySave,
  isTrackUnlocked,
  loadSave,
  selectCar,
  selectTrack,
  storeSave,
} from "@/lib/racing/progress";
import type { RacingSave } from "@/lib/racing/progress";
import { createRace, raceProgress, stepRace } from "@/lib/racing/sim";
import { TRACKS, getTrack, trackIndex } from "@/lib/racing/tracks";
import {
  computeView,
  createFx,
  createRenderer,
  drawFrame,
  fxCoin,
  fxConfetti,
  fxPuff,
  fxRing,
  fxStars,
  paintCarThumb,
  paintTrackThumb,
  stepFx,
} from "./racing/render";
import type { Renderer, View } from "./racing/render";
import {
  createRaceSound,
  disposeRaceSound,
  playBonk,
  playCoin,
  playFinish,
  playPower,
  playPowerEnd,
  playRest,
  playSlip,
  playSmash,
  playUnlock,
  setEngine,
} from "./racing/sound";

// ---------- 進度（localStorage + useSyncExternalStore） ----------

const EMPTY_SAVE = emptySave();
let saveCache: RacingSave | null = null;
const saveListeners = new Set<() => void>();

function getSaveSnapshot(): RacingSave {
  if (saveCache === null) saveCache = loadSave();
  return saveCache;
}

function subscribeSave(cb: () => void) {
  saveListeners.add(cb);
  return () => {
    saveListeners.delete(cb);
  };
}

function updateSave(next: RacingSave) {
  if (next === saveCache) return;
  saveCache = next;
  storeSave(next);
  saveListeners.forEach((l) => l());
}

// ---------- 小元件 ----------

const STEP_MS = 1000 / TPS;
/** 一格最多補幾個 tick（切回來或卡頓時不會一口氣快轉） */
const MAX_STEPS = 4;

/** 撞到、打滑時冒出來的煙的顏色 */
const PUFF_COLOR: Record<string, string> = {
  snowman: "#FFFFFF",
  ice: "#E1F5FE",
  castle: "#F2C97D",
  puddle: "#81D4FA",
  mud: "#8D6E63",
};
const POWER_COLOR = { magnet: "#EF5350", shield: "#29B6F6", boost: "#FFB300", heart: "#EC407A" } as const;

const vibrate = (ms: number) => {
  if (typeof navigator !== "undefined" && "vibrate" in navigator) navigator.vibrate(ms);
};

function TrackThumb({ track }: { track: TrackDef }) {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    if (ref.current) paintTrackThumb(ref.current, track);
  }, [track]);
  return <canvas ref={ref} className="block w-full h-full" />;
}

function CarThumb({ car, className = "" }: { car: CarDef; className?: string }) {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    if (ref.current) paintCarThumb(ref.current, car);
  }, [car]);
  return <canvas ref={ref} className={`block ${className}`} />;
}

function Stars({ count, className = "" }: { count: number; className?: string }) {
  return (
    <span className={className} aria-label={`${count} 顆星`}>
      {[0, 1, 2].map((i) => (
        <span key={i} className={i < count ? "text-[#FFC107]" : "text-black/15"}>
          ★
        </span>
      ))}
    </span>
  );
}

type Screen = "home" | "race";

interface Summary {
  outcome: Outcome;
  track: TrackDef;
  coins: number;
  stars: number;
  newBest: boolean;
  unlockedTrack: TrackDef | null;
  unlockedCars: CarDef[];
}

export default function RacingGame() {
  const { settings } = useSettings();
  const save = useSyncExternalStore(subscribeSave, getSaveSnapshot, () => EMPTY_SAVE);

  const [screen, setScreen] = useState<Screen>("home");
  const [raceKey, setRaceKey] = useState(0);
  const [coins, setCoins] = useState(0);
  const [hits, setHits] = useState(0);
  /** 倒數的數字；0 代表「出發！」，null 不顯示 */
  const [count, setCount] = useState<number | null>(null);
  const [paused, setPaused] = useState(false);
  const [summary, setSummary] = useState<Summary | null>(null);
  /** 選單上點到還沒解鎖的東西時的提示，以及要晃一下的那張卡片 */
  const [hint, setHint] = useState<{ text: string; id: string; n: number } | null>(null);

  const surfaceRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const markerRef = useRef<HTMLDivElement>(null);
  const viewRef = useRef<View | null>(null);
  const inputRef = useRef<RaceInput>({ steer: 0, targetX: null });
  /** 按著哪些左右鍵；tap 是剛按下去的方向（按得比一個 tick 還快也不會漏掉） */
  const holdRef = useRef({ left: false, right: false, keyLeft: false, keyRight: false, tap: 0 as -1 | 0 | 1 });
  const dragRef = useRef<number | null>(null);
  const pausedRef = useRef(false);
  /** 比賽進行中才有：讓按鈕和鍵盤可以暫停／繼續 */
  const pauseApiRef = useRef<((pause: boolean) => void) | null>(null);

  useEffect(() => {
    audioManager.setVolume(settings.volume);
  }, [settings.volume]);

  const syncSteer = useCallback(() => {
    const h = holdRef.current;
    const right = h.right || h.keyRight ? 1 : 0;
    const left = h.left || h.keyLeft ? 1 : 0;
    inputRef.current.steer = (right - left) as -1 | 0 | 1;
  }, []);

  const clearInput = useCallback(() => {
    const h = holdRef.current;
    h.left = h.right = h.keyLeft = h.keyRight = false;
    h.tap = 0;
    dragRef.current = null;
    inputRef.current.steer = 0;
    inputRef.current.targetX = null;
  }, []);

  // ---------- 比賽：模擬、畫面、聲音 ----------
  useEffect(() => {
    if (screen !== "race") return;
    const surface = surfaceRef.current;
    const canvas = canvasRef.current;
    const ctx = canvas?.getContext("2d");
    if (!surface || !canvas || !ctx) return;

    const chosen = getSaveSnapshot();
    const track = getTrack(chosen.track);
    const car = getCar(chosen.car);
    const s = createRace(track, (Date.now() ^ Math.imul(raceKey, 2654435761)) >>> 0);
    const fx = createFx();
    const input = inputRef.current;
    const snd = createRaceSound();
    const events: RaceEvent[] = [];
    let renderer: Renderer | null = null;
    let raf = 0;
    let last = 0;
    let acc = 0;
    let goTicks = 0;
    let afterDone = 0;
    let shownProgress = -1;

    const resize = () => {
      const w = surface.clientWidth;
      const h = surface.clientHeight;
      if (w === 0 || h === 0) return;
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      const view = computeView(w, h, dpr);
      canvas.width = Math.round(w * dpr);
      canvas.height = Math.round(h * dpr);
      renderer = createRenderer(view, track.id, car);
      viewRef.current = view;
      drawFrame(ctx, renderer, s, fx);
    };

    const finish = () => {
      const outcome = s.outcome ?? "rest";
      const result = applyResult(getSaveSnapshot(), track, s.coins, outcome);
      updateSave(result.save);
      setSummary({
        outcome,
        track,
        coins: s.coins,
        stars: result.stars,
        newBest: result.newBest,
        unlockedTrack: result.unlockedTrack,
        unlockedCars: result.unlockedCars,
      });
      if (result.unlockedTrack || result.unlockedCars.length > 0) playUnlock(snd);
      audioManager.speak(outcome === "finish" ? "到終點了，好棒！" : "休息一下，再試一次！");
    };

    const handle = (e: RaceEvent, view: View) => {
      const { k } = view;
      const carX = view.roadLeft + s.carX * view.roadW;
      switch (e.type) {
        case "count":
          setCount(e.n);
          audioManager.pop();
          break;
        case "go":
          setCount(0);
          goTicks = 40;
          audioManager.chime();
          break;
        case "coin":
          playCoin(snd);
          fxCoin(fx, view.roadLeft + e.x * view.roadW, view.carY - e.y * k, view.w - 96, 40, 34 * k);
          setCoins(s.coins);
          break;
        case "hit": {
          const x = view.roadLeft + e.x * view.roadW;
          const y = view.carY - e.y * k;
          playBonk(snd);
          vibrate(40);
          fxStars(fx, x, y, 7, "#FFD54F", k);
          for (let i = 0; i < 3; i++) fxPuff(fx, x, y, PUFF_COLOR[e.kind] ?? "#BDBDBD", 9 * k);
          setHits(s.hits);
          break;
        }
        case "shieldPop":
          audioManager.bubble();
          fxRing(fx, carX, view.carY, "#81D4FA", 44 * k);
          fxStars(fx, view.roadLeft + e.x * view.roadW, view.carY - e.y * k, 5, "#B3E5FC", k);
          break;
        case "smash":
          playSmash(snd);
          fxStars(fx, view.roadLeft + e.x * view.roadW, view.carY - e.y * k, 6, "#FFB300", k);
          break;
        case "slip":
          playSlip(snd);
          for (let i = 0; i < 4; i++) fxPuff(fx, carX, view.carY + 10 * k, PUFF_COLOR[e.kind] ?? "#FFFFFF", 8 * k);
          break;
        case "power":
          playPower(snd, e.kind);
          fxRing(fx, carX, view.carY, POWER_COLOR[e.kind], 40 * k);
          if (e.kind === "heart") setHits(s.hits);
          break;
        case "powerEnd":
          playPowerEnd(snd);
          break;
        case "finish":
          playFinish(snd);
          fxConfetti(fx, view.w, 70);
          break;
        case "rest":
          playRest(snd);
          break;
        case "done":
          finish();
          break;
      }
    };

    const tick = (view: View) => {
      events.length = 0;
      const tap = holdRef.current.tap;
      if (tap !== 0) {
        holdRef.current.tap = 0;
        if (input.steer === 0) input.steer = tap;
      }
      stepRace(s, input, events);
      if (tap !== 0) syncSteer();
      stepFx(fx);
      if (s.phase === "done") afterDone++;
      if (goTicks > 0 && --goTicks === 0) setCount(null);
      for (const e of events) handle(e, view);
      // 車尾揚起一點點灰塵
      if (s.phase === "racing" && fx.tick % 6 === 0) {
        fxPuff(fx, view.roadLeft + s.carX * view.roadW, view.carY + 32 * view.k, "#FFFFFF", 4 * view.k);
      }
    };

    const frame = (now: number) => {
      raf = 0;
      if (pausedRef.current || !renderer) return;
      acc += Math.min(100, now - last);
      last = now;
      let steps = 0;
      while (acc >= STEP_MS && steps < MAX_STEPS) {
        acc -= STEP_MS;
        steps++;
        tick(renderer.view);
      }
      if (steps === MAX_STEPS) acc = 0;
      if (steps > 0) {
        drawFrame(ctx, renderer, s, fx);
        setEngine(snd, s.speed / 6, s.phase === "racing" || s.phase === "countdown");
        const p = raceProgress(s);
        if (Math.abs(p - shownProgress) > 0.004 && markerRef.current) {
          shownProgress = p;
          markerRef.current.style.bottom = `${p * 100}%`;
        }
      }
      // 結算出來後再演三秒（彩帶飄完）就停
      if (afterDone < TPS * 3) raf = requestAnimationFrame(frame);
    };

    const setPause = (pause: boolean) => {
      if (pause === pausedRef.current) return;
      if (pause && s.phase !== "racing" && s.phase !== "countdown") return;
      pausedRef.current = pause;
      setPaused(pause);
      if (pause) {
        clearInput();
        setEngine(snd, 0, false);
      } else {
        last = performance.now();
        acc = 0;
        if (!raf) raf = requestAnimationFrame(frame);
      }
    };
    pauseApiRef.current = setPause;
    (window as unknown as { __debug: unknown }).__debug = { s, fx };

    const onKeyDown = (e: KeyboardEvent) => {
      const h = holdRef.current;
      if (e.key === "ArrowLeft" || e.key === "a" || e.key === "A") {
        h.keyLeft = true;
        if (!e.repeat) h.tap = -1;
      } else if (e.key === "ArrowRight" || e.key === "d" || e.key === "D") {
        h.keyRight = true;
        if (!e.repeat) h.tap = 1;
      } else if (e.key === "p" || e.key === "P" || e.key === "Escape") {
        if (!e.repeat) setPause(!pausedRef.current);
        return;
      } else return;
      e.preventDefault();
      syncSteer();
    };
    const onKeyUp = (e: KeyboardEvent) => {
      const h = holdRef.current;
      if (e.key === "ArrowLeft" || e.key === "a" || e.key === "A") h.keyLeft = false;
      else if (e.key === "ArrowRight" || e.key === "d" || e.key === "D") h.keyRight = false;
      else return;
      syncSteer();
    };
    const onHide = () => {
      if (document.hidden) setPause(true);
    };
    const onBlur = () => setPause(true);

    clearInput();
    resize();
    const ro = new ResizeObserver(resize);
    ro.observe(surface);
    window.addEventListener("keydown", onKeyDown);
    window.addEventListener("keyup", onKeyUp);
    window.addEventListener("blur", onBlur);
    document.addEventListener("visibilitychange", onHide);
    last = performance.now();
    raf = requestAnimationFrame(frame);

    return () => {
      if (raf) cancelAnimationFrame(raf);
      ro.disconnect();
      window.removeEventListener("keydown", onKeyDown);
      window.removeEventListener("keyup", onKeyUp);
      window.removeEventListener("blur", onBlur);
      document.removeEventListener("visibilitychange", onHide);
      disposeRaceSound(snd);
      pauseApiRef.current = null;
      pausedRef.current = false;
    };
  }, [screen, raceKey, clearInput, syncSteer]);

  // ---------- 操作 ----------

  const startRace = useCallback(() => {
    audioManager.init();
    audioManager.pop();
    pausedRef.current = false;
    setPaused(false);
    setSummary(null);
    setCoins(0);
    setHits(0);
    setCount(null);
    setHint(null);
    setScreen("race");
    setRaceKey((k) => k + 1);
  }, []);

  const goHome = useCallback(() => {
    pausedRef.current = false;
    setPaused(false);
    setSummary(null);
    setCount(null);
    setScreen("home");
  }, []);

  const pickTrack = (track: TrackDef, index: number) => {
    audioManager.init();
    if (!isTrackUnlocked(save, index)) {
      audioManager.bubble();
      setHint((h) => ({
        text: `先開到「${TRACKS[index - 1].name}」的終點，就能來「${track.name}」玩`,
        id: track.id,
        n: (h?.n ?? 0) + 1,
      }));
      return;
    }
    audioManager.pop();
    audioManager.speak(track.name);
    setHint(null);
    updateSave(selectTrack(save, track.id));
  };

  const pickCar = (car: CarDef) => {
    audioManager.init();
    if (!isCarUnlocked(car, save.bank)) {
      audioManager.bubble();
      setHint((h) => ({
        text: `再收集 ${car.unlockAt - save.bank} 個金幣，就能開「${car.name}」`,
        id: car.id,
        n: (h?.n ?? 0) + 1,
      }));
      return;
    }
    audioManager.pop();
    audioManager.speak(car.name);
    setHint(null);
    updateSave(selectCar(save, car.id));
  };

  /** 手指點在哪、拖到哪，車子就開到哪 */
  const steerTo = (clientX: number) => {
    const view = viewRef.current;
    if (view) inputRef.current.targetX = (clientX - view.roadLeft) / view.roadW;
  };
  const onSurfaceDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (dragRef.current !== null) return;
    dragRef.current = e.pointerId;
    e.currentTarget.setPointerCapture(e.pointerId);
    steerTo(e.clientX);
  };
  const onSurfaceMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (dragRef.current === e.pointerId) steerTo(e.clientX);
  };
  const onSurfaceUp = (e: React.PointerEvent<HTMLDivElement>) => {
    if (dragRef.current !== e.pointerId) return;
    dragRef.current = null;
    inputRef.current.targetX = null;
  };

  const holdProps = (side: "left" | "right") => ({
    onPointerDown: (e: React.PointerEvent<HTMLButtonElement>) => {
      e.currentTarget.setPointerCapture(e.pointerId);
      holdRef.current[side] = true;
      holdRef.current.tap = side === "left" ? -1 : 1;
      syncSteer();
    },
    onPointerUp: () => {
      holdRef.current[side] = false;
      syncSteer();
    },
    onPointerCancel: () => {
      holdRef.current[side] = false;
      syncSteer();
    },
    onLostPointerCapture: () => {
      holdRef.current[side] = false;
      syncSteer();
    },
    onContextMenu: (e: React.MouseEvent) => e.preventDefault(),
  });

  // ---------- 選單 ----------

  if (screen === "home") {
    const nextCar = nextLockedCar(save.bank);
    const prevAt = nextCar ? (CARS[CARS.indexOf(nextCar) - 1]?.unlockAt ?? 0) : 0;
    return (
      <div className="fixed inset-0 overflow-y-auto select-none bg-gradient-to-b from-[#B3E5FC] via-[#E1F5FE] to-[#C8E6C9]">
        <div className="mx-auto flex min-h-full max-w-4xl flex-col gap-3 px-4 pt-4 pb-6 landscape:flex-row landscape:gap-5">
          <div className="flex min-w-0 flex-col gap-3 landscape:flex-1">
            <header className="flex h-14 items-center justify-between pl-16">
              <h1 className="text-2xl font-black text-[#EF5350]">賽車</h1>
              <div
                className="rounded-2xl bg-white/90 px-3 py-1 text-right shadow-md"
                aria-label={`存錢筒有 ${save.bank} 個金幣`}
              >
                <span className="text-lg font-black text-[#FFB74D]">🪙 {save.bank}</span>
                <span className="-mt-1 block text-[10px] font-bold text-gray-400">存錢筒</span>
              </div>
            </header>
            <section>
              <h2 className="mb-1.5 text-sm font-black text-[#4A4A4A]">選賽道</h2>
              <div className="grid grid-cols-5 gap-2">
                {TRACKS.map((track, i) => {
                  const open = isTrackUnlocked(save, i);
                  const selected = save.track === track.id;
                  return (
                    <button
                      key={hint?.id === track.id ? `${track.id}-${hint.n}` : track.id}
                      type="button"
                      onClick={() => pickTrack(track, i)}
                      aria-pressed={selected}
                      aria-label={`${track.name}${open ? "" : "（還沒解鎖）"}`}
                      className={`relative overflow-hidden rounded-2xl bg-white shadow-md transition-transform active:scale-95 ${
                        selected ? "ring-4 ring-[#FF69B4]" : ""
                      } ${hint?.id === track.id ? "animate-wobble" : ""}`}
                    >
                      <div className={`aspect-[3/4] w-full ${open ? "" : "opacity-55"}`}>
                        <TrackThumb track={track} />
                      </div>
                      {!open && (
                        <div className="absolute inset-x-0 top-0 flex aspect-[3/4] items-center justify-center text-3xl">
                          🔒
                        </div>
                      )}
                      <div className="px-0.5 pt-0.5 pb-1 text-center leading-tight">
                        <div className="truncate text-xs font-black text-[#4A4A4A]">{track.name}</div>
                        <Stars count={save.stars[track.id] ?? 0} className="text-xs" />
                      </div>
                    </button>
                  );
                })}
              </div>
            </section>
          </div>

          <div className="flex min-w-0 flex-col gap-3 landscape:flex-1">
            <section>
              <h2 className="mb-1.5 text-sm font-black text-[#4A4A4A]">選車車</h2>
              <div className="grid grid-cols-3 gap-2">
                {CARS.map((car) => {
                  const open = isCarUnlocked(car, save.bank);
                  const selected = save.car === car.id;
                  return (
                    <button
                      key={hint?.id === car.id ? `${car.id}-${hint.n}` : car.id}
                      type="button"
                      onClick={() => pickCar(car)}
                      aria-pressed={selected}
                      aria-label={`${car.name}${open ? "" : `（要 ${car.unlockAt} 個金幣）`}`}
                      className={`relative rounded-2xl bg-white px-1 pt-1.5 pb-1 shadow-md transition-transform active:scale-95 ${
                        selected ? "ring-4 ring-[#FF69B4]" : ""
                      } ${hint?.id === car.id ? "animate-wobble" : ""}`}
                    >
                      <CarThumb
                        car={car}
                        className={`mx-auto h-14 w-14 landscape:h-11 landscape:w-11 ${open ? "" : "opacity-35"}`}
                      />
                      {!open && (
                        <div className="absolute top-1 right-1 rounded-full bg-[#FFF8E1] px-1.5 py-0.5 text-xs font-black text-[#F57F17] shadow">
                          🔒 {car.unlockAt}
                        </div>
                      )}
                      <div className="truncate text-center text-xs font-black text-[#4A4A4A]">{car.name}</div>
                    </button>
                  );
                })}
              </div>
            </section>

            <div className="min-h-9 text-center text-sm font-bold text-[#4A4A4A]" aria-live="polite">
              {hint ? (
                hint.text
              ) : nextCar ? (
                <>
                  再 {nextCar.unlockAt - save.bank} 個金幣就有新車車
                  <span className="mx-auto mt-1 block h-2 w-40 overflow-hidden rounded-full bg-white/80">
                    <span
                      className="block h-full rounded-full bg-[#FFCA28]"
                      style={{ width: `${((save.bank - prevAt) / (nextCar.unlockAt - prevAt)) * 100}%` }}
                    />
                  </span>
                </>
              ) : (
                "所有車車都到齊了！"
              )}
            </div>

            <button
              type="button"
              autoFocus
              onClick={startRace}
              className="mx-auto flex w-full max-w-xs items-center justify-center gap-3 rounded-3xl bg-[#66BB6A] px-6 py-3 text-3xl font-black text-white shadow-xl transition-transform active:scale-95 landscape:py-2"
            >
              <CarThumb car={getCar(save.car)} className="h-12 w-12" />
              出發！
            </button>
          </div>
        </div>
      </div>
    );
  }

  // ---------- 比賽畫面 ----------

  const track = getTrack(save.track);
  const [twoStar, threeStar] = track.starCoins;
  const summaryIndex = summary ? trackIndex(summary.track.id) : -1;
  const nextTrack = summary?.outcome === "finish" ? TRACKS[summaryIndex + 1] : undefined;
  const canNext = nextTrack !== undefined && isTrackUnlocked(save, summaryIndex + 1);
  const nextCar = nextLockedCar(save.bank);
  const steerButton =
    "w-24 h-24 rounded-full bg-[#4FC3F7] text-white text-5xl font-black shadow-xl active:scale-90 active:bg-[#039BE5] transition-transform flex items-center justify-center";

  return (
    <div className="fixed inset-0 select-none overflow-hidden" style={{ touchAction: "none" }}>
      <div
        ref={surfaceRef}
        className="absolute inset-0"
        onPointerDown={onSurfaceDown}
        onPointerMove={onSurfaceMove}
        onPointerUp={onSurfaceUp}
        onPointerCancel={onSurfaceUp}
      >
        <canvas ref={canvasRef} className="block h-full w-full" />
      </div>

      {/* 上方：愛心、金幣、暫停 */}
      <div className="pointer-events-none fixed top-4 right-4 left-20 z-20 flex items-start justify-between gap-2">
        <div
          className="rounded-2xl bg-white/80 px-2.5 py-2 text-lg leading-none tracking-wider shadow-md backdrop-blur"
          aria-label={`剩下 ${MAX_HITS - hits} 顆愛心`}
        >
          {[0, 1, 2].map((i) => (
            <span key={i} className={i < MAX_HITS - hits ? "" : "opacity-25 grayscale"}>
              ❤️
            </span>
          ))}
        </div>
        <div className="flex items-start gap-2">
          <div className="rounded-2xl bg-white/80 px-3 py-1.5 text-right shadow-md backdrop-blur">
            <span className="text-lg font-black text-[#FFB74D]">🪙 {coins}</span>
            <span className="-mt-0.5 block text-xs font-bold text-gray-400">
              {coins >= threeStar ? "★★★" : `目標 ${coins >= twoStar ? threeStar : twoStar}`}
            </span>
          </div>
          <button
            type="button"
            aria-label="暫停"
            onClick={() => pauseApiRef.current?.(true)}
            className="pointer-events-auto flex h-12 w-12 items-center justify-center gap-1.5 rounded-full bg-white/80 shadow-md backdrop-blur active:scale-90"
          >
            <span className="h-4 w-1.5 rounded bg-[#4A4A4A]" />
            <span className="h-4 w-1.5 rounded bg-[#4A4A4A]" />
          </button>
        </div>
      </div>

      {/* 左邊：離終點還有多遠 */}
      <div
        className="pointer-events-none fixed top-24 bottom-44 left-3 z-20 w-3 rounded-full bg-white/70 shadow landscape:bottom-36"
        aria-hidden
      >
        <div className="absolute -top-6 -left-1.5 text-lg leading-none">🏁</div>
        <div
          ref={markerRef}
          className="absolute -left-1 h-5 w-5 translate-y-1/2 rounded-full border-2 border-white shadow"
          style={{ bottom: "0%", background: getCar(save.car).body }}
        />
      </div>

      {/* 左右鍵：按住移動 */}
      <div
        className="pointer-events-none fixed right-0 bottom-8 left-0 z-20 flex justify-between px-6"
        style={{ touchAction: "none" }}
      >
        <button type="button" aria-label="左" {...holdProps("left")} className={`pointer-events-auto ${steerButton}`}>
          ◀
        </button>
        <button type="button" aria-label="右" {...holdProps("right")} className={`pointer-events-auto ${steerButton}`}>
          ▶
        </button>
      </div>

      {/* 倒數 */}
      {count !== null && !summary && (
        <div className="pointer-events-none fixed inset-0 z-30 flex items-center justify-center">
          <div
            key={count}
            className={`animate-bounce-in font-black text-white drop-shadow-[0_4px_0_rgba(0,0,0,0.35)] ${
              count === 0 ? "text-7xl" : "text-[120px]"
            }`}
          >
            {count === 0 ? "出發！" : count}
          </div>
        </div>
      )}

      {/* 暫停 */}
      {paused && !summary && (
        <div className="fixed inset-0 z-40 flex items-center justify-center bg-black/40 backdrop-blur-sm">
          <div className="mx-4 rounded-3xl bg-white p-6 text-center shadow-2xl">
            <h2 className="mb-4 text-2xl font-black text-[#4A4A4A]">暫停</h2>
            <button
              type="button"
              autoFocus
              onClick={() => pauseApiRef.current?.(false)}
              className="mb-3 block w-56 rounded-2xl bg-[#66BB6A] px-8 py-4 text-2xl font-black text-white active:scale-95"
            >
              ▶ 繼續
            </button>
            <button
              type="button"
              onClick={goHome}
              className="block w-56 rounded-2xl bg-[#E0E0E0] px-8 py-3 text-lg font-bold text-[#4A4A4A] active:scale-95"
            >
              選賽道和車車
            </button>
          </div>
        </div>
      )}

      {/* 結算 */}
      {summary && (
        <div className="fixed inset-0 z-40 flex items-center justify-center overflow-y-auto bg-black/40 py-3 backdrop-blur-sm">
          <div className="mx-4 my-auto w-full max-w-sm animate-celebrate rounded-3xl bg-white p-5 text-center shadow-2xl landscape:max-w-xl landscape:p-4">
            <div className="landscape:flex landscape:items-center landscape:gap-4 landscape:text-left">
              <div className="landscape:flex-1">
                <div className="text-5xl landscape:text-4xl">
                  {summary.outcome === "rest" ? "🚗💤" : summary.stars >= 3 ? "🏆" : "🏁"}
                </div>
                <h2 className="mt-1 text-3xl font-black text-[#FF69B4] landscape:text-2xl">
                  {summary.outcome === "rest" ? "休息一下！" : summary.stars >= 3 ? "太厲害了！" : "到終點了！"}
                </h2>
                {summary.outcome === "finish" && <Stars count={summary.stars} className="text-5xl landscape:text-4xl" />}
                <p className="mt-1 text-lg text-gray-500">
                  收集了 <span className="font-black text-[#FFB74D]">{summary.coins}</span> 個金幣
                  {summary.newBest && <span className="ml-1 font-black text-[#EF5350]">新紀錄！</span>}
                </p>
                <p className="text-sm text-gray-400">
                  {summary.outcome === "rest"
                    ? `車車碰了三下要休息囉${summary.coins > 0 ? "。金幣都存進存錢筒了" : ""}，再試一次！`
                    : summary.stars >= 3
                      ? "三顆星星全部拿到了！"
                      : `收集 ${summary.stars >= 2 ? summary.track.starCoins[1] : summary.track.starCoins[0]} 個金幣就多一顆星星`}
                </p>
              </div>

              <div className="landscape:flex-1">
                <div className="mt-2 space-y-1.5 landscape:mt-0">
                  {summary.unlockedTrack && (
                    <div className="rounded-2xl bg-[#FFF8E1] px-3 py-1.5 text-sm font-black text-[#F57F17]">
                      🎉 新賽道：{summary.unlockedTrack.icon} {summary.unlockedTrack.name}
                    </div>
                  )}
                  {summary.unlockedCars.map((car) => (
                    <button
                      key={car.id}
                      type="button"
                      onClick={() => {
                        audioManager.pop();
                        audioManager.speak(car.name);
                        updateSave(selectCar(save, car.id));
                      }}
                      className={`flex w-full items-center justify-center gap-2 rounded-2xl bg-[#FFF8E1] px-3 py-1 text-sm font-black text-[#F57F17] active:scale-95 ${
                        save.car === car.id ? "ring-4 ring-[#FF69B4]" : ""
                      }`}
                    >
                      <CarThumb car={car} className="h-10 w-10" />
                      <span>
                        🎉 新車車：{car.name}
                        <span className="block text-xs font-bold text-gray-500">
                          {save.car === car.id ? "下一趟就開這台！" : "點一下換這台"}
                        </span>
                      </span>
                    </button>
                  ))}
                  {summary.unlockedCars.length === 0 && nextCar && (
                    <div className="text-xs font-bold text-gray-400">
                      存錢筒 🪙 {save.bank}，再 {nextCar.unlockAt - save.bank} 個就有新車車
                    </div>
                  )}
                </div>

                <div className="mt-3 flex flex-col gap-2">
                  <button
                    type="button"
                    autoFocus
                    onClick={() => {
                      if (canNext && nextTrack) updateSave(selectTrack(save, nextTrack.id));
                      startRace();
                    }}
                    className="rounded-2xl bg-[#4FC3F7] px-6 py-3 text-xl font-black text-white transition-transform active:scale-95"
                  >
                    {canNext && nextTrack
                      ? `下一條賽道：${nextTrack.name} ▶`
                      : summary.outcome === "rest"
                        ? "再試一次"
                        : "再玩一次"}
                  </button>
                  <div className="flex gap-2">
                    {canNext && (
                      <button
                        type="button"
                        onClick={startRace}
                        className="flex-1 rounded-2xl bg-[#E0E0E0] px-3 py-2 text-base font-bold text-[#4A4A4A] active:scale-95"
                      >
                        再玩一次
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={goHome}
                      className="flex-1 rounded-2xl bg-[#E0E0E0] px-3 py-2 text-base font-bold text-[#4A4A4A] active:scale-95"
                    >
                      選賽道和車車
                    </button>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
