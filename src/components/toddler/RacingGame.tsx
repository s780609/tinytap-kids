"use client";

import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import { Star } from "@/components/ui/icons";
import { RoundButton, Sheet, ToyButton } from "@/components/ui/kit";
import { toneVars } from "@/components/ui/tones";
import { audioManager } from "@/lib/audio/AudioManager";
import { getCar } from "@/lib/racing/cars";
import { MAX_HITS } from "@/lib/racing/constants";
import { applyResult } from "@/lib/racing/progress";
import { getTrack } from "@/lib/racing/tracks";
import { useSettings } from "@/lib/settings/SettingsContext";
import { RaceEngine } from "./racing/engine";
import { CarThumb, Coin, Flag, Heart } from "./racing/parts";
import RaceMenu from "./racing/RaceMenu";
import RaceResult, { type Summary } from "./racing/RaceResult";
import { saveStore } from "./racing/store";

/** 「磁鐵！」「多一顆星星！」這種話停留多久（毫秒） */
const CHEER_MS = 1100;

const KEYS: Record<string, "left" | "right" | "pause"> = {
  ArrowLeft: "left",
  a: "left",
  A: "left",
  ArrowRight: "right",
  d: "right",
  D: "right",
  p: "pause",
  P: "pause",
  Escape: "pause",
};

export default function RacingGame() {
  const { settings } = useSettings();
  const save = useSyncExternalStore(saveStore.subscribe, saveStore.get, saveStore.getServer);
  /** 第幾趟；0 是還在選單。每次出發都加一，比賽就整個重來 */
  const [round, setRound] = useState(0);

  useEffect(() => {
    audioManager.setVolume(settings.volume);
  }, [settings.volume]);

  const start = () => {
    audioManager.init();
    audioManager.pop();
    setRound((n) => n + 1);
  };

  if (round === 0) return <RaceMenu save={save} onStart={start} />;
  return <Race key={round} seed={round} onStart={start} onHome={() => setRound(0)} />;
}

/** 一趟比賽 */
function Race({ seed, onStart, onHome }: { seed: number; onStart: () => void; onHome: () => void }) {
  const save = useSyncExternalStore(saveStore.subscribe, saveStore.get, saveStore.getServer);
  const surfaceRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const coinRef = useRef<HTMLDivElement>(null);
  const progressRef = useRef<HTMLDivElement>(null);
  const engineRef = useRef<RaceEngine | null>(null);

  const [coins, setCoins] = useState(0);
  const [hits, setHits] = useState(0);
  /** 倒數的數字；0 代表「出發！」，null 不顯示 */
  const [count, setCount] = useState<number | null>(null);
  const [cheer, setCheer] = useState<{ text: string; n: number } | null>(null);
  const [paused, setPaused] = useState(false);
  const [summary, setSummary] = useState<Summary | null>(null);
  /** 這一趟開的賽道和車（結算時換車、換賽道不影響畫面） */
  const [track] = useState(() => getTrack(saveStore.get().track));
  const [car] = useState(() => getCar(saveStore.get().car));

  useEffect(() => {
    const surface = surfaceRef.current;
    const canvas = canvasRef.current;
    if (!surface || !canvas) return;
    const engine = new RaceEngine(canvas, track, car, (Date.now() ^ Math.imul(seed, 2654435761)) >>> 0, {
      onCount: setCount,
      onCoins: setCoins,
      onHits: setHits,
      onPause: setPaused,
      onCheer: (text) => setCheer((c) => ({ text, n: (c?.n ?? 0) + 1 })),
      onProgress: (p) => progressRef.current?.style.setProperty("--p", String(p)),
      onDone: (outcome, total) => {
        const result = applyResult(saveStore.get(), track, total, outcome);
        saveStore.set(result.save);
        setSummary({ ...result, outcome, track, coins: total });
        if (result.unlockedTrack || result.unlockedCars.length > 0) engine.playUnlock();
        audioManager.speak(outcome === "finish" ? "到終點了，好棒！" : "休息一下，再試一次！");
      },
    });
    engineRef.current = engine;

    const measure = () => {
      // 瀏海和手勢列的寬度用 padding 量（canvas 是絕對定位，不受影響）
      const pad = getComputedStyle(surface);
      engine.resize(surface.clientWidth, surface.clientHeight, {
        top: parseFloat(pad.paddingTop) || 0,
        right: parseFloat(pad.paddingRight) || 0,
        bottom: parseFloat(pad.paddingBottom) || 0,
        left: parseFloat(pad.paddingLeft) || 0,
      });
      const coin = coinRef.current?.getBoundingClientRect();
      if (coin) engine.coinTarget = { x: coin.left + 22, y: coin.top + coin.height / 2 };
    };
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(surface);

    const onKeyDown = (e: KeyboardEvent) => {
      const key = KEYS[e.key];
      if (!key) return;
      if (key === "pause") {
        if (!e.repeat) engine.togglePause();
        return;
      }
      e.preventDefault();
      if (!e.repeat) engine.steer(key, true);
    };
    const onKeyUp = (e: KeyboardEvent) => {
      const key = KEYS[e.key];
      if (key && key !== "pause") engine.steer(key, false);
    };
    const pause = () => engine.setPause(true);
    const onHide = () => {
      if (document.hidden) pause();
    };
    window.addEventListener("keydown", onKeyDown);
    window.addEventListener("keyup", onKeyUp);
    window.addEventListener("blur", pause);
    document.addEventListener("visibilitychange", onHide);
    engine.start();

    return () => {
      ro.disconnect();
      window.removeEventListener("keydown", onKeyDown);
      window.removeEventListener("keyup", onKeyUp);
      window.removeEventListener("blur", pause);
      document.removeEventListener("visibilitychange", onHide);
      engine.dispose();
      engineRef.current = null;
    };
  }, [track, car, seed]);

  // 跳出來的話過一下就收掉
  useEffect(() => {
    if (!cheer) return;
    const id = setTimeout(() => setCheer((c) => (c === cheer ? null : c)), CHEER_MS);
    return () => clearTimeout(id);
  }, [cheer]);

  const steerProps = (side: "left" | "right") => {
    const release = () => engineRef.current?.steer(side, false);
    return {
      onPointerDown: (e: React.PointerEvent<HTMLButtonElement>) => {
        e.currentTarget.setPointerCapture(e.pointerId);
        engineRef.current?.steer(side, true);
      },
      onPointerUp: release,
      onPointerCancel: release,
      onLostPointerCapture: release,
      onContextMenu: (e: React.MouseEvent) => e.preventDefault(),
    };
  };

  const left = MAX_HITS - hits;
  const [two, three] = track.starCoins;
  const earned = 1 + (coins >= two ? 1 : 0) + (coins >= three ? 1 : 0);

  return (
    <>
      <div className="race">
        <div
          ref={surfaceRef}
          className="race-surface"
          onPointerDown={(e) => {
            if (engineRef.current?.fingerDown(e.pointerId, e.clientX, e.clientY)) e.currentTarget.setPointerCapture(e.pointerId);
          }}
          onPointerMove={(e) => engineRef.current?.fingerMove(e.pointerId, e.clientX, e.clientY)}
          onPointerUp={(e) => engineRef.current?.fingerUp(e.pointerId)}
          onPointerCancel={(e) => engineRef.current?.fingerUp(e.pointerId)}
          onContextMenu={(e) => e.preventDefault()}
        >
          <canvas ref={canvasRef} className="absolute inset-0 w-full h-full" />
        </div>

        <div className="race-hud">
          <div key={`h${hits}`} className={`race-chip ${hits > 0 ? "animate-wobble" : ""}`} role="img" aria-label={`剩下 ${left} 顆心`}>
            {Array.from({ length: MAX_HITS }, (_, i) => (
              <Heart key={i} on={i < left} />
            ))}
          </div>
          <div ref={progressRef} className="race-progress" aria-hidden>
            <span className="race-progress-car">
              <CarThumb car={car} className="w-8 h-9 rotate-90" />
            </span>
            <span className="race-progress-flag">
              <Flag />
            </span>
          </div>
          <div ref={coinRef} className="race-chip race-coins" aria-label={`${coins} 個金幣`}>
            <span key={coins} className={coins > 0 ? "race-coin-pop" : ""}>
              <Coin size={26} />
            </span>
            <span className="race-coin-count">{coins}</span>
            {/* 到終點本來就有一顆，另外兩顆看金幣夠不夠 */}
            <span className="flex" aria-hidden>
              <Star on={earned >= 2} size={20} />
              <Star on={earned >= 3} size={20} />
            </span>
          </div>
          <RoundButton label="暫停" icon="pause" onClick={() => engineRef.current?.setPause(true)} />
        </div>

        {(["left", "right"] as const).map((side) => (
          <button
            key={side}
            type="button"
            aria-label={side === "left" ? "往左" : "往右"}
            {...steerProps(side)}
            className={`toy race-steer race-steer-${side}`}
            style={toneVars("blue")}
          >
            <svg viewBox="0 0 48 48" width="52" height="52" aria-hidden className={side === "left" ? "-scale-x-100" : ""}>
              <path d="M17 9l17 15-17 15z" fill="currentColor" stroke="currentColor" strokeWidth="6" strokeLinejoin="round" />
            </svg>
          </button>
        ))}

        {count !== null && !summary && (
          <div className="race-shout" key={`c${count}`}>
            <span className={`animate-bounce-in ${count === 0 ? "text-7xl" : "text-9xl"}`}>{count === 0 ? "出發！" : count}</span>
          </div>
        )}
        {cheer && count === null && !summary && (
          <div className="race-shout race-cheer" key={cheer.n}>
            <span className="animate-bounce-in text-4xl">{cheer.text}</span>
          </div>
        )}
      </div>

      {paused && !summary && (
        <Sheet title="暫停一下" onClose={() => engineRef.current?.setPause(false)}>
          <div className="flex flex-col gap-3">
            <ToyButton tone="green" size="lg" icon="play" onClick={() => engineRef.current?.setPause(false)}>
              繼續開
            </ToyButton>
            <ToyButton icon="restart" onClick={onStart}>
              重新出發
            </ToyButton>
            <ToyButton icon="menu" onClick={onHome}>
              選車和賽道
            </ToyButton>
          </div>
        </Sheet>
      )}

      {summary && <RaceResult summary={summary} save={save} onStart={onStart} onHome={onHome} />}
    </>
  );
}
