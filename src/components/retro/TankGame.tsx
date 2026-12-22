"use client";

import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from "react";
import { audioManager } from "@/lib/audio/AudioManager";
import type { ChipSfx } from "@/lib/audio/chiptune";
import { useSettings } from "@/lib/settings/SettingsContext";
import type { Carry, Difficulty, Dir, GameEvent, GameState } from "@/lib/tank/constants";
import { DIFFICULTIES } from "@/lib/tank/difficulty";
import { STAGES } from "@/lib/tank/stages";
import { carryOver, consumeTicks, continueCarry, createStage, step, tally } from "@/lib/tank/sim";
import { DirStack } from "@/lib/tank/input";
import { mergeHiScore, mergeProgress, mergeStageStars } from "@/lib/tank/score";
import { buzz } from "@/lib/utils/haptics";
import { Stars } from "@/components/ui/icons";
import { IntroCard, PauseButton, PauseCard } from "./RetroOverlays";
import { DPad, FireButton } from "./RetroPad";
import TankMenu, { TankIcon, hiStore, progressStore, starsStore } from "./TankMenu";
import { TankEnding, TankOver, TankTally, type EndInfo, type TallyInfo } from "./TankResults";
import { KEY_DIRS, mapSpace } from "./layout";
import { createRenderCache, drawGame } from "./tankRender";

// ---------- 常數 ----------

type Screen = "select" | "intro" | "play" | "tally" | "over" | "ending";

const FIRE_KEYS = new Set(["Space", "KeyJ"]);

const INTRO_MS = 1600;
/** 開場有提示（新地形、大魔王）時多停一下讓人看完 */
const INTRO_HINT_MS = 2800;
const TALLY_STARS_MS = 1000;
const TALLY_ROW_MS = 380;
const TALLY_AUTO_MS = 6000;
const BANNER_MS = 2400;
/** 地圖以外至少留給控制的空間 */
const ROOM = { side: 168, bottom: 196 };
const SOUND_GAP_MS = 50;

interface Hud {
  stage: number;
  score: number;
  left: number;
  lives: number;
  stars: number;
}
const EMPTY_HUD: Hud = { stage: 1, score: 0, left: 0, lives: 0, stars: 0 };

/** 事件 → 音效種類（敵人開火不播） */
function soundOf(ev: GameEvent): ChipSfx | null {
  switch (ev.type) {
    case "shoot":
      return ev.side === "player" ? "shoot" : null;
    case "brick":
      return "brick";
    case "steel":
      return "steel";
    case "armorHit":
      return "armorHit";
    case "explode":
      return ev.big ? "boomL" : "boomS";
    case "barrel":
    case "bossDown":
      return "bombBlast";
    case "powerAppear":
      return "powerAppear";
    case "powerGet":
      return "powerGet";
    case "extraLife":
      return "life";
    default:
      return null;
  }
}

/** 事件 → 震動：只在自己被打爆、撿到道具、大爆炸時 */
function buzzOf(ev: GameEvent): void {
  if (ev.type === "powerGet" || ev.type === "extraLife") buzz("success");
  else if (ev.type === "explode" ? ev.big : ev.type === "barrel" || ev.type === "bossDown" || ev.type === "gameOver") buzz("bump");
}

export default function TankGame() {
  const { settings } = useSettings();
  const layoutRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);

  const [screen, setScreen] = useState<Screen>("select");
  const [paused, setPaused] = useState(false);
  const [difficulty, setDifficulty] = useState<Difficulty>("classic");
  const [runDiff, setRunDiff] = useState<Difficulty>("classic");
  const [pickStage, setPickStage] = useState<number | null>(null);
  const [introStage, setIntroStage] = useState(1);
  const [hud, setHud] = useState<Hud>(EMPTY_HUD);
  const [tallyInfo, setTallyInfo] = useState<TallyInfo | null>(null);
  const [tallyStep, setTallyStep] = useState(0);
  const [endInfo, setEndInfo] = useState<EndInfo | null>(null);
  const [banner, setBanner] = useState(false);
  const hi = useSyncExternalStore(hiStore.subscribe, hiStore.get, hiStore.server);

  const screenRef = useRef<Screen>("select");
  const pausedRef = useRef(false);
  const gameRef = useRef<GameState | null>(null);
  const cacheRef = useRef(createRenderCache());
  const accRef = useRef(0);
  const timersRef = useRef<ReturnType<typeof setTimeout>[]>([]);
  const hudKeyRef = useRef("");
  const padDirRef = useRef<Dir | null>(null);
  const padFireRef = useRef(false);
  const keysRef = useRef(new DirStack());
  const keyFireRef = useRef<Set<string>>(new Set());
  const soundAtRef = useRef<Map<string, number>>(new Map());
  const startingRef = useRef(false);
  /** 進這一關時帶著什麼（接關用） */
  const entryRef = useRef<Carry | null>(null);
  /** 沒在跑的時候（暫停、結算…）只有畫面真的需要更新才重畫 */
  const dirtyRef = useRef(true);
  const parBarRef = useRef<HTMLDivElement>(null);
  const parShownRef = useRef(-1);

  useEffect(() => {
    audioManager.init();
    audioManager.setVolume(settings.volume);
  }, [settings.volume]);

  // ---------- 小工具 ----------
  const goScreen = useCallback((s: Screen) => {
    screenRef.current = s;
    setScreen(s);
  }, []);

  const clearTimers = useCallback(() => {
    timersRef.current.forEach(clearTimeout);
    timersRef.current = [];
  }, []);

  const later = useCallback((fn: () => void, ms: number) => {
    timersRef.current.push(setTimeout(fn, ms));
  }, []);

  const clearInput = useCallback(() => {
    keysRef.current.clear();
    keyFireRef.current.clear();
    padDirRef.current = null;
    padFireRef.current = false;
  }, []);

  const setPause = useCallback(
    (p: boolean) => {
      pausedRef.current = p;
      setPaused(p);
      clearInput();
    },
    [clearInput]
  );

  const pushHud = useCallback((g: GameState) => {
    const next: Hud = { stage: g.stage, score: g.score, left: g.queue.length, lives: g.lives, stars: g.stars };
    const key = `${next.stage}|${next.score}|${next.left}|${next.lives}|${next.stars}`;
    if (key === hudKeyRef.current) return;
    hudKeyRef.current = key;
    setHud(next);
  }, []);

  const recordScore = useCallback((diff: Difficulty, score: number): boolean => {
    const prev = hiStore.get();
    if (score <= prev[diff]) return false;
    hiStore.save(mergeHiScore(prev, diff, score));
    return score > 0;
  }, []);

  // ---------- 流程 ----------
  const beginStage = useCallback(
    (diff: Difficulty, index: number, carry: Carry, seed: number) => {
      clearTimers();
      const g = createStage(DIFFICULTIES[diff], index, carry, seed);
      gameRef.current = g;
      entryRef.current = carry;
      accRef.current = 0;
      hudKeyRef.current = "";
      dirtyRef.current = true;
      setBanner(false);
      pushHud(g);
      progressStore.save(mergeProgress(progressStore.get(), diff, index + 1));
      setIntroStage(index + 1);
      setRunDiff(diff);
      setPause(false);
      goScreen("intro");
      audioManager.chipJingle("stageStart");
      later(
        () => {
          if (screenRef.current !== "intro") return;
          if (document.hidden) setPause(true);
          goScreen("play");
        },
        STAGES[index]?.hint ? INTRO_HINT_MS : INTRO_MS
      );
    },
    [clearTimers, pushHud, setPause, goScreen, later]
  );

  /** 從選單或結束畫面開始（必須在點擊事件裡呼叫，iOS 才會解鎖音訊） */
  const startGame = async (diff: Difficulty, stageNo: number, entry: Carry | null = null) => {
    if (startingRef.current) return;
    startingRef.current = true;
    await audioManager.resume();
    startingRef.current = false;
    setPickStage(null);
    const cfg = DIFFICULTIES[diff];
    beginStage(diff, stageNo - 1, continueCarry(cfg, entry ?? { score: 0, lives: cfg.lives, stars: 0, nextLifeIdx: 0 }), Date.now());
  };

  const toMenu = () => {
    clearTimers();
    const g = gameRef.current;
    if (g) recordScore(g.cfg.id, g.score);
    gameRef.current = null;
    setPause(false);
    audioManager.pop();
    goScreen("select");
  };

  const nextFromTally = useCallback(() => {
    clearTimers();
    const g = gameRef.current;
    if (!g) return;
    const diff = g.cfg.id;
    if (g.stage >= STAGES.length) {
      const newRecord = recordScore(diff, g.score);
      setEndInfo({ diff, stage: g.stage, score: g.score, newRecord });
      goScreen("ending");
      audioManager.chipJingle("stageClear");
      return;
    }
    beginStage(diff, g.stage, carryOver(g), g.seed);
  }, [clearTimers, recordScore, goScreen, beginStage]);

  const onCleared = useCallback(
    (g: GameState) => {
      const t = tally(g);
      const result = g.result;
      if (!result) return;
      setTallyInfo({
        stage: g.stage,
        rows: t.rows,
        total: t.total,
        result,
        score: g.score,
        last: g.stage >= STAGES.length,
      });
      starsStore.save(mergeStageStars(starsStore.get(), g.cfg.id, g.stage, result.stars));
      setTallyStep(0);
      goScreen("tally");
      buzz("success");
      // 星星蓋完後，獎勵分一項一項亮出來
      const steps = result.bonuses.length;
      for (let i = 1; i <= steps; i++) {
        later(() => {
          setTallyStep(i);
          audioManager.chip("powerGet");
        }, TALLY_STARS_MS + i * TALLY_ROW_MS);
      }
      later(nextFromTally, TALLY_STARS_MS + steps * TALLY_ROW_MS + TALLY_AUTO_MS);
    },
    [goScreen, later, nextFromTally]
  );

  const onLost = useCallback(
    (g: GameState) => {
      const diff = g.cfg.id;
      const newRecord = recordScore(diff, g.score);
      setEndInfo({ diff, stage: g.stage, score: g.score, newRecord });
      goScreen("over");
    },
    [recordScore, goScreen]
  );

  const togglePause = useCallback(() => {
    if (screenRef.current !== "play") return;
    const next = !pausedRef.current;
    setPause(next);
    dirtyRef.current = true;
    if (next) audioManager.chip("pause");
    else void audioManager.resume();
  }, [setPause]);

  // ---------- 主迴圈、尺寸、鍵盤、背景暫停 ----------
  useEffect(() => {
    const layout = layoutRef.current;
    if (!layout) return;

    const resize = () => {
      const canvas = canvasRef.current;
      if (!canvas) return;
      const room = mapSpace(layout, ROOM);
      const s = Math.max(120, Math.floor(Math.min(room.w, room.h) - 8));
      const dpr = Math.min(2, window.devicePixelRatio || 1);
      canvas.style.width = `${s}px`;
      canvas.style.height = `${s}px`;
      const px = Math.round(s * dpr);
      // 寬高都要比：canvas 預設是 300×150，只比寬的話剛好算出 300 時高度不會被設定，地圖會被拉長
      if (canvas.width !== px || canvas.height !== px) {
        canvas.width = px;
        canvas.height = px;
      }
      dirtyRef.current = true;
    };
    resize();
    const ro = new ResizeObserver(resize);
    ro.observe(layout);

    const playSound = (kind: string, play: () => void) => {
      const now = performance.now();
      const lastAt = soundAtRef.current.get(kind) ?? -Infinity;
      if (now - lastAt < SOUND_GAP_MS) return;
      soundAtRef.current.set(kind, now);
      play();
    };

    /** 標準時間剩多少：只在長度真的變了才動 DOM */
    const showPar = (g: GameState) => {
      const bar = parBarRef.current;
      if (!bar) return;
      const shown = Math.round(Math.max(0, 1 - g.tick / g.parTicks) * 200);
      if (shown === parShownRef.current) return;
      parShownRef.current = shown;
      bar.style.transform = `scaleX(${shown / 200})`;
    };

    let raf = 0;
    let last = 0;
    const loop = (now: number) => {
      raf = requestAnimationFrame(loop);
      const g = gameRef.current;
      const running = g !== null && screenRef.current === "play" && !pausedRef.current;
      if (g && running) {
        const dt = last ? Math.min(0.1, (now - last) / 1000) : 0;
        last = now;
        const { steps, acc } = consumeTicks(accRef.current, dt);
        accRef.current = acc;
        const events: GameEvent[] = [];
        const input = {
          dir: padDirRef.current ?? keysRef.current.current(),
          fire: padFireRef.current || keyFireRef.current.size > 0,
        };
        for (let i = 0; i < steps; i++) {
          step(g, input, events);
          if (g.phase === "cleared" || g.phase === "lost") break;
        }
        for (const ev of events) {
          buzzOf(ev);
          const sfx = soundOf(ev);
          if (sfx) playSound(sfx, () => audioManager.chip(sfx));
          else if (ev.type === "gameOver") playSound("gameOver", () => audioManager.chipJingle("gameOver"));
          else if (ev.type === "stageClear") playSound("stageClear", () => audioManager.chipJingle("stageClear"));
          else if (ev.type === "bossAppear") {
            playSound("warning", () => audioManager.chipJingle("warning"));
            setBanner(true);
            later(() => setBanner(false), BANNER_MS);
          }
        }
        pushHud(g);
        if (g.phase === "playing") showPar(g);
        if (g.phase === "cleared") onCleared(g);
        else if (g.phase === "lost") onLost(g);
      } else {
        last = 0;
      }
      if (!g || !(running || dirtyRef.current)) return;
      const canvas = canvasRef.current;
      const ctx = canvas?.getContext("2d");
      if (!canvas || !ctx) return;
      dirtyRef.current = false;
      drawGame(ctx, canvas.width, g, cacheRef.current);
      if (!running) showPar(g);
    };
    raf = requestAnimationFrame(loop);

    const onKeyDown = (e: KeyboardEvent) => {
      if (screenRef.current !== "play") return;
      if (e.code === "KeyP" || e.code === "Escape") {
        e.preventDefault();
        if (!e.repeat) togglePause();
        return;
      }
      if (pausedRef.current) return;
      const d = KEY_DIRS[e.code];
      if (d !== undefined) {
        e.preventDefault();
        keysRef.current.press(d);
      } else if (FIRE_KEYS.has(e.code)) {
        e.preventDefault();
        keyFireRef.current.add(e.code);
      }
    };
    const onKeyUp = (e: KeyboardEvent) => {
      const d = KEY_DIRS[e.code];
      if (d !== undefined) keysRef.current.release(d);
      else if (FIRE_KEYS.has(e.code)) keyFireRef.current.delete(e.code);
    };
    const onBlur = () => clearInput();
    const onVisibility = () => {
      if (document.hidden && screenRef.current === "play" && !pausedRef.current) setPause(true);
    };
    window.addEventListener("keydown", onKeyDown);
    window.addEventListener("keyup", onKeyUp);
    window.addEventListener("blur", onBlur);
    document.addEventListener("visibilitychange", onVisibility);

    const timers = timersRef;
    return () => {
      cancelAnimationFrame(raf);
      ro.disconnect();
      window.removeEventListener("keydown", onKeyDown);
      window.removeEventListener("keyup", onKeyUp);
      window.removeEventListener("blur", onBlur);
      document.removeEventListener("visibilitychange", onVisibility);
      timers.current.forEach(clearTimeout);
      timers.current = [];
    };
  }, [pushHud, onCleared, onLost, togglePause, clearInput, setPause, later]);

  // ---------- 畫面 ----------
  const introDef = STAGES[introStage - 1];
  const inGame = screen !== "select";
  /** 有卡片蓋著時連返回鍵一起蓋住 */
  const covered = (screen === "play" && paused) || screen === "tally" || screen === "over" || screen === "ending";

  return (
    <div
      className="fixed inset-0 select-none overflow-hidden bg-[#4b4f63] text-white"
      style={{ touchAction: "none", WebkitTouchCallout: "none", zIndex: covered ? 50 : undefined }}
      onContextMenu={(e) => e.preventDefault()}
    >
      <div ref={layoutRef} className="retro-layout">
        <div className="retro-hud">
          <div className="retro-hud-a">
            {inGame && (
              <>
                <span className="text-base whitespace-nowrap">第 {hud.stage} 關</span>
                <span className="text-2xl text-[#FFCA3A]" aria-label={`分數 ${hud.score}`}>
                  {hud.score}
                </span>
                <span className="hidden text-sm text-white/75 whitespace-nowrap landscape:block">最高 {Math.max(hi[runDiff], hud.score)}</span>
              </>
            )}
          </div>
          <div className="retro-hud-b">
            {inGame && (
              <>
                <div className="flex gap-x-3 landscape:flex-col landscape:items-end landscape:gap-1">
                  <span className="flex items-center gap-1 text-xl" aria-label={`${hud.lives} 條命`}>
                    <TankIcon kind="player" size={22} />
                    {hud.lives}
                  </span>
                  <span className="flex items-center gap-1 text-xl" aria-label={`還有 ${hud.left} 台敵車沒出來`}>
                    <TankIcon kind="basic" size={22} />
                    {hud.left}
                  </span>
                </div>
                <Stars n={hud.stars} size={17} />
              </>
            )}
          </div>
        </div>

        <div className="retro-map">
          <div className="relative rounded-md outline-4 outline-[#2a2d3d]">
            <canvas ref={canvasRef} className="block bg-black" style={{ imageRendering: "pixelated" }} aria-label="坦克大戰地圖" />
            {/* 標準時間：疊在地圖上緣的一條線，縮到沒有就拿不到「時間內」那顆星 */}
            {inGame && (
              <div className="pointer-events-none absolute -top-1 left-0 right-0 h-1.5 bg-[#2a2d3d]" aria-hidden>
                <div ref={parBarRef} className="h-full origin-left bg-[#38B36A]" />
              </div>
            )}
            {screen === "play" && banner && (
              <div className="pointer-events-none absolute inset-x-0 top-[38%] text-center">
                <span className="inline-block animate-pulse rounded-xl bg-[#C23540] px-4 py-2 text-2xl font-black">大魔王出現！</span>
              </div>
            )}
          </div>
        </div>

        <DPad
          onDir={(d) => {
            padDirRef.current = d;
          }}
        />
        <FireButton
          onFire={(down) => {
            padFireRef.current = down;
          }}
        />
      </div>

      {screen === "play" && !paused && <PauseButton onPause={togglePause} />}

      {screen === "select" && (
        <TankMenu
          difficulty={difficulty}
          onDifficulty={setDifficulty}
          picked={pickStage}
          onPick={setPickStage}
          onStart={(n) => void startGame(difficulty, n)}
        />
      )}

      {screen === "intro" && (
        <IntroCard title={`第 ${introStage} 關`} name={introDef?.name} badge={introDef?.boss ? "大魔王關" : undefined} hint={introDef?.hint} />
      )}

      {screen === "play" && paused && <PauseCard onResume={togglePause} onMenu={toMenu} />}
      {screen === "tally" && tallyInfo && <TankTally info={tallyInfo} step={tallyStep} onNext={nextFromTally} />}
      {screen === "over" && endInfo && (
        <TankOver
          info={endInfo}
          onContinue={() => void startGame(endInfo.diff, endInfo.stage, entryRef.current)}
          onFirst={() => void startGame(endInfo.diff, 1)}
          onMenu={toMenu}
        />
      )}
      {screen === "ending" && endInfo && <TankEnding info={endInfo} onFirst={() => void startGame(endInfo.diff, 1)} onMenu={toMenu} />}
    </div>
  );
}
