"use client";

import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from "react";
import { audioManager } from "@/lib/audio/AudioManager";
import { useSettings } from "@/lib/settings/SettingsContext";
import { COLS, ROWS } from "@/lib/pacman/maze";
import type { Dir } from "@/lib/pacman/maze";
import { DIFFICULTIES, fruitOf } from "@/lib/pacman/levels";
import type { Difficulty, ItemKind } from "@/lib/pacman/levels";
import { createGame, step } from "@/lib/pacman/sim";
import type { GameEvent, GameState } from "@/lib/pacman/sim";
import { consumeTicks } from "@/lib/tank/sim";
import { DirStack, swipeDir } from "@/lib/tank/input";
import { mergeHiScore, mergeProgress } from "@/lib/tank/score";
import { buzz } from "@/lib/utils/haptics";
import PacmanMenu, { FruitIcon, PacIcon, PacmanOver, hiStore, progressStore, type EndInfo } from "./PacmanMenu";
import { PauseButton, PauseCard } from "./RetroOverlays";
import { DPad } from "./RetroPad";
import { KEY_DIRS, mapSpace } from "./layout";
import { ITEM_INFO, createRenderCache, drawGame } from "./pacmanRender";
import { pacSfx } from "./pacmanSound";

// ---------- 常數 ----------

type Screen = "select" | "play" | "over";

/** 地圖以外至少留給十字鍵的空間 */
const ROOM = { side: 168, bottom: 176 };
const SOUND_GAP_MS = 50;
/** 在地圖上滑多遠算一次滑動（px）；滑一小段就轉，不用滑很長 */
const SWIPE_PX = 16;

interface Hud {
  level: number;
  score: number;
  lives: number;
  /** 獎勵關剩幾秒；不是獎勵關為 -1 */
  bonusSec: number;
  power: ItemKind | null;
  powerSec: number;
}
const EMPTY_HUD: Hud = { level: 1, score: 0, lives: 0, bonusSec: -1, power: null, powerSec: 0 };

export default function PacmanGame() {
  const { settings } = useSettings();
  const layoutRef = useRef<HTMLDivElement>(null);
  const effectRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);

  const [screen, setScreen] = useState<Screen>("select");
  const [paused, setPaused] = useState(false);
  const [difficulty, setDifficulty] = useState<Difficulty>("classic");
  const [runDiff, setRunDiff] = useState<Difficulty>("classic");
  const [pickLevel, setPickLevel] = useState(1);
  const [hud, setHud] = useState<Hud>(EMPTY_HUD);
  const [endInfo, setEndInfo] = useState<EndInfo | null>(null);
  const hi = useSyncExternalStore(hiStore.subscribe, hiStore.get, hiStore.server);

  const screenRef = useRef<Screen>("select");
  const pausedRef = useRef(false);
  const gameRef = useRef<GameState | null>(null);
  const cacheRef = useRef(createRenderCache());
  const accRef = useRef(0);
  const hudKeyRef = useRef("");
  const padDirRef = useRef<Dir | null>(null);
  const swipeDirRef = useRef<Dir | null>(null);
  const swipeRef = useRef<{ id: number; x: number; y: number } | null>(null);
  const keysRef = useRef(new DirStack());
  const soundAtRef = useRef<Map<string, number>>(new Map());
  const wakaRef = useRef(false);
  const starRef = useRef(false);
  const startingRef = useRef(false);
  /** 上一次畫的是哪一格（同一格就不重畫） */
  const drawnRef = useRef("");
  /** 這一局開始前的最遠關卡（結束時判斷是不是新紀錄） */
  const bestAtStartRef = useRef(1);

  useEffect(() => {
    audioManager.init();
    audioManager.setVolume(settings.volume);
  }, [settings.volume]);

  // ---------- 小工具 ----------
  const goScreen = useCallback((s: Screen) => {
    screenRef.current = s;
    setScreen(s);
  }, []);

  const clearInput = useCallback(() => {
    keysRef.current.clear();
    padDirRef.current = null;
    swipeDirRef.current = null;
    swipeRef.current = null;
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
    const next: Hud = {
      level: g.level,
      score: g.score,
      lives: g.lives,
      bonusSec: g.bonus ? Math.ceil(g.bonusTicks / 60) : -1,
      power: g.power?.kind ?? null,
      powerSec: g.power ? Math.ceil(g.power.ticks / 60) : 0,
    };
    const key = `${next.level}|${next.score}|${next.lives}|${next.bonusSec}|${next.power}|${next.powerSec}`;
    if (key === hudKeyRef.current) return;
    hudKeyRef.current = key;
    setHud(next);
  }, []);

  /** 到了新的一關就記下來（中途離開也算） */
  const recordLevel = useCallback((diff: Difficulty, level: number) => {
    const prev = progressStore.get();
    if (level > prev[diff]) progressStore.save(mergeProgress(prev, diff, level));
  }, []);

  const recordScore = useCallback((diff: Difficulty, score: number): boolean => {
    const prev = hiStore.get();
    if (score <= prev[diff]) return false;
    hiStore.save(mergeHiScore(prev, diff, score));
    return true;
  }, []);

  // ---------- 流程 ----------

  /** 從選單或結束畫面開始（必須在點擊事件裡呼叫，iOS 才會解鎖音訊） */
  const startGame = async (diff: Difficulty, level: number) => {
    if (startingRef.current) return;
    startingRef.current = true;
    await audioManager.resume();
    startingRef.current = false;
    const g = createGame(DIFFICULTIES[diff], Date.now(), level);
    gameRef.current = g;
    bestAtStartRef.current = progressStore.get()[diff];
    accRef.current = 0;
    hudKeyRef.current = "";
    pushHud(g);
    setRunDiff(diff);
    setPause(false);
    goScreen("play");
    audioManager.chipJingle("pacStart");
  };

  const toMenu = () => {
    const g = gameRef.current;
    if (g) recordScore(g.cfg.id, g.score);
    gameRef.current = null;
    setPause(false);
    audioManager.pop();
    goScreen("select");
  };

  const onOver = useCallback(
    (g: GameState) => {
      const diff = g.cfg.id;
      const newRecord = recordScore(diff, g.score);
      recordLevel(diff, g.level);
      const newLevelRecord = g.level > bestAtStartRef.current;
      setEndInfo({ diff, level: g.level, score: g.score, newRecord, newLevelRecord });
      goScreen("over");
    },
    [recordScore, recordLevel, goScreen]
  );

  const togglePause = useCallback(() => {
    if (screenRef.current !== "play") return;
    const next = !pausedRef.current;
    setPause(next);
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
      drawnRef.current = "";
      const room = mapSpace(layout, ROOM);
      const dpr = Math.min(2, window.devicePixelRatio || 1);
      const u = Math.max(6, Math.floor(Math.min((room.w - 8) / COLS, (room.h - 8) / ROWS) * dpr));
      canvas.style.width = `${(u * COLS) / dpr}px`;
      canvas.style.height = `${(u * ROWS) / dpr}px`;
      if (canvas.width !== u * COLS) {
        canvas.width = u * COLS;
        canvas.height = u * ROWS;
      }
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

    const soundOf = (ev: GameEvent) => {
      switch (ev.type) {
        case "dot":
          wakaRef.current = !wakaRef.current;
          playSound("waka", () => audioManager.chip(wakaRef.current ? "waka1" : "waka2"));
          break;
        case "power":
          playSound("power", () => audioManager.chip("powerAppear"));
          break;
        case "ghost":
          buzz("success");
          playSound("ghost", () => audioManager.chip("eatGhost"));
          break;
        case "fruit":
          playSound("fruit", () => audioManager.chip("powerGet"));
          break;
        case "extraLife":
          playSound("life", () => audioManager.chip("life"));
          break;
        case "death":
          buzz("bump");
          playSound("death", () => audioManager.chipJingle("pacDeath"));
          break;
        case "levelClear":
          buzz("success");
          playSound("clear", () => audioManager.chipJingle("stageClear"));
          break;
        case "gameOver":
          playSound("over", () => audioManager.chipJingle("gameOver"));
          break;
        case "itemAppear":
          playSound("itemAppear", pacSfx.itemAppear);
          break;
        case "item":
          buzz();
          playSound("item", pacSfx.itemGet);
          break;
        case "powerEnd":
          playSound("powerEnd", pacSfx.powerEnd);
          break;
        case "star":
          if (ev.big) {
            playSound("bigStar", pacSfx.bigStar);
          } else {
            starRef.current = !starRef.current;
            playSound("star", () => pacSfx.star(starRef.current));
          }
          break;
        case "bonusStart":
          playSound("bonusStart", pacSfx.bonusStart);
          break;
        case "bonusEnd":
          playSound("bonusEnd", () => pacSfx.bonusEnd(ev.perfect));
          break;
      }
    };

    /** 大力丸或道具還剩多久：地圖上緣的一條線，每格直接改寬度，不用整個重畫介面 */
    const showEffect = (g: GameState) => {
      const bar = effectRef.current;
      if (!bar) return;
      const fright = g.frightTicks > 0;
      const k = fright ? g.frightTicks / g.spec.frightTicks : g.power ? g.power.ticks / g.power.total : 0;
      bar.style.transform = `scaleX(${k})`;
      bar.style.backgroundColor = fright ? "#5B6CFF" : g.power ? ITEM_INFO[g.power.kind].color : "transparent";
    };

    let raf = 0;
    let last = 0;
    const loop = (now: number) => {
      raf = requestAnimationFrame(loop);
      const g = gameRef.current;
      if (g && screenRef.current === "play" && !pausedRef.current) {
        const dt = last ? Math.min(0.1, (now - last) / 1000) : 0;
        last = now;
        const { steps, acc } = consumeTicks(accRef.current, dt);
        accRef.current = acc;
        const events: GameEvent[] = [];
        for (let i = 0; i < steps; i++) {
          const dir = padDirRef.current ?? keysRef.current.current() ?? swipeDirRef.current;
          swipeDirRef.current = null;
          step(g, { dir }, events);
          if (g.phase === "over") break;
        }
        events.forEach(soundOf);
        pushHud(g);
        if (g.level > progressStore.get()[g.cfg.id]) recordLevel(g.cfg.id, g.level);
        if (g.phase === "over") onOver(g);
      } else {
        last = 0;
      }
      // 只有畫面真的變了才重畫（暫停、結束畫面時不再每格重畫）
      const canvas = canvasRef.current;
      if (!g || !canvas) return;
      const drawKey = `${g.tick}|${canvas.width}|${g.phase}`;
      if (drawKey === drawnRef.current) return;
      const ctx = canvas.getContext("2d");
      if (!ctx) return;
      drawnRef.current = drawKey;
      showEffect(g);
      drawGame(ctx, canvas.width / COLS, g, cacheRef.current);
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
      }
    };
    const onKeyUp = (e: KeyboardEvent) => {
      const d = KEY_DIRS[e.code];
      if (d !== undefined) keysRef.current.release(d);
    };
    const onBlur = () => clearInput();
    const onVisibility = () => {
      if (document.hidden && screenRef.current === "play" && !pausedRef.current) setPause(true);
    };
    window.addEventListener("keydown", onKeyDown);
    window.addEventListener("keyup", onKeyUp);
    window.addEventListener("blur", onBlur);
    document.addEventListener("visibilitychange", onVisibility);

    return () => {
      cancelAnimationFrame(raf);
      ro.disconnect();
      window.removeEventListener("keydown", onKeyDown);
      window.removeEventListener("keyup", onKeyUp);
      window.removeEventListener("blur", onBlur);
      document.removeEventListener("visibilitychange", onVisibility);
    };
  }, [pushHud, onOver, togglePause, clearInput, setPause, recordLevel]);

  // ---------- 在畫面上滑動也能轉彎（十字鍵以外的地方都可以滑） ----------
  const onSwipeDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (swipeRef.current) return;
    swipeRef.current = { id: e.pointerId, x: e.clientX, y: e.clientY };
    try {
      // 手指滑出畫面也繼續追蹤
      e.currentTarget.setPointerCapture(e.pointerId);
    } catch {
      // 指標已失效時略過
    }
  };
  const onSwipeMove = (e: React.PointerEvent<HTMLDivElement>) => {
    const sw = swipeRef.current;
    if (!sw || sw.id !== e.pointerId) return;
    const d = swipeDir(e.clientX - sw.x, e.clientY - sw.y, SWIPE_PX);
    if (d === null) return;
    if (gameRef.current?.want !== d) buzz();
    swipeDirRef.current = d;
    swipeRef.current = { id: e.pointerId, x: e.clientX, y: e.clientY };
  };
  const onSwipeUp = (e: React.PointerEvent<HTMLDivElement>) => {
    if (swipeRef.current?.id !== e.pointerId) return;
    // 很快的一撥可能只收到 down 和 up：放開時再判斷一次
    onSwipeMove(e);
    swipeRef.current = null;
  };
  const onSwipeCancel = (e: React.PointerEvent<HTMLDivElement>) => {
    if (swipeRef.current?.id === e.pointerId) swipeRef.current = null;
  };

  // ---------- 畫面 ----------
  const inGame = screen !== "select";
  const fruits = Array.from({ length: Math.min(hud.level, 4) }, (_, i) => fruitOf(hud.level - i)).reverse();
  const covered = (screen === "play" && paused) || screen === "over";

  return (
    <div
      className="fixed inset-0 select-none overflow-hidden bg-[#0B0B2A] text-white"
      style={{ touchAction: "none", WebkitTouchCallout: "none", zIndex: covered ? 50 : undefined }}
      onContextMenu={(e) => e.preventDefault()}
    >
      <div
        ref={layoutRef}
        className="retro-layout pacman-layout"
        onPointerDown={onSwipeDown}
        onPointerMove={onSwipeMove}
        onPointerUp={onSwipeUp}
        onPointerCancel={onSwipeCancel}
      >
        <div className="retro-hud">
          <div className="retro-hud-a">
            {inGame && (
              <>
                <span className="text-base whitespace-nowrap">{hud.bonusSec >= 0 ? "獎勵關" : `第 ${hud.level} 關`}</span>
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
                <span className="flex items-center gap-1.5 text-xl" aria-label={`還有 ${Math.max(0, hud.lives - 1)} 條命`}>
                  <PacIcon size={22} />
                  {Math.max(0, hud.lives - 1)}
                </span>
                {hud.bonusSec >= 0 ? (
                  <span className={`text-lg whitespace-nowrap ${hud.bonusSec <= 5 ? "text-[#FF6B6B]" : "text-[#FFE45C]"}`}>剩 {hud.bonusSec} 秒</span>
                ) : hud.power ? (
                  <span className="text-lg whitespace-nowrap" style={{ color: ITEM_INFO[hud.power].color }}>
                    {ITEM_INFO[hud.power].label} {hud.powerSec}
                  </span>
                ) : (
                  <span className="flex gap-0.5" aria-hidden>
                    {fruits.map((f, i) => (
                      <FruitIcon key={i} kind={f} />
                    ))}
                  </span>
                )}
              </>
            )}
          </div>
        </div>

        <div className="retro-map">
          <div className="relative">
            <canvas ref={canvasRef} className="block bg-black" aria-label="小精靈迷宮" />
            {/* 鬼變藍、道具還剩多久 */}
            <div ref={effectRef} className="pointer-events-none absolute inset-x-0 top-0 h-1.5 origin-left rounded-full" aria-hidden />
          </div>
        </div>

        <DPad
          onDir={(d) => {
            padDirRef.current = d;
          }}
        />
      </div>

      {screen === "play" && !paused && <PauseButton onPause={togglePause} />}

      {screen === "select" && (
        <PacmanMenu
          difficulty={difficulty}
          onDifficulty={setDifficulty}
          picked={pickLevel}
          onPick={setPickLevel}
          onStart={(n) => void startGame(difficulty, n)}
        />
      )}

      {screen === "play" && paused && <PauseCard onResume={togglePause} onMenu={toMenu} />}
      {screen === "over" && endInfo && (
        <PacmanOver info={endInfo} onStart={(level) => void startGame(endInfo.diff, level)} onMenu={toMenu} />
      )}
    </div>
  );
}
