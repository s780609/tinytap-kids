"use client";

import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from "react";
import { audioManager } from "@/lib/audio/AudioManager";
import { useSettings } from "@/lib/settings/SettingsContext";
import { H, W } from "@/lib/raiden/constants";
import type { Difficulty } from "@/lib/raiden/constants";
import { DIFFICULTIES } from "@/lib/raiden/difficulty";
import { STAGES } from "@/lib/raiden/stages";
import { MEDAL_VALUES, carryOver, consumeTicks, continueCarry, createStage, loopMul, nextLoopCarry, startCarry, step } from "@/lib/raiden/sim";
import type { Carry, GameEvent, GameState } from "@/lib/raiden/sim";
import { mergeHiScore, mergeProgress } from "@/lib/tank/score";
import { mergeAxis, RAIDEN_FEEL, RAIDEN_STICK_BOOST } from "@/lib/raiden/stick";
import { buzz } from "@/lib/utils/haptics";
import { drawGame } from "./raidenRender";
import { BombIcon, RaidenTop, RaidenWeapons, type Hud } from "./RaidenHud";
import RaidenMenu, { hiStore, progressStore } from "./RaidenMenu";
import { RaidenEnding, RaidenOver, RaidenTally, loopName, type EndInfo, type TallyInfo } from "./RaidenResults";
import { IntroCard, PauseButton, PauseCard } from "./RetroOverlays";
import Stick from "./Stick";
import { mapSpace } from "./layout";
import { loadSprites } from "./raidenSprites";
import type { Sprites } from "./raidenSprites";

// ---------- 小段旋律（原創，Web Audio 合成） ----------

/** [頻率, 從現在起幾秒, 長度] */
function playNotes(notes: [number, number, number][]) {
  const ctx = audioManager.context;
  if (!ctx || ctx.state !== "running") return;
  const bus = audioManager.createMusicBus();
  if (!bus) return;
  const t = ctx.currentTime;
  let end = 0;
  for (const [f, at, dur] of notes) {
    audioManager.scheduleNote(bus, f, t + at, dur);
    end = Math.max(end, at + dur);
  }
  setTimeout(() => bus.disconnect(), (end + 0.3) * 1000);
}

/** 勳章連鎖越長音越高（五聲音階往上爬） */
const MEDAL_SCALE = [523, 587, 659, 784, 880, 1047, 1175];
const medalTone = (chain: number) => {
  const f = MEDAL_SCALE[Math.min(MEDAL_SCALE.length - 1, chain)];
  playNotes([
    [f, 0, 0.07],
    [f * 2, 0.06, 0.1],
  ]);
};
const medalLostTone = () =>
  playNotes([
    [659, 0, 0.09],
    [440, 0.09, 0.16],
  ]);
const midDownTone = () =>
  playNotes([
    [784, 0, 0.09],
    [1047, 0.09, 0.09],
    [1319, 0.18, 0.09],
    [1568, 0.27, 0.24],
  ]);

// ---------- 常數 ----------

type Screen = "select" | "intro" | "play" | "tally" | "over" | "ending";

const KEY_X: Record<string, number> = { ArrowLeft: -1, KeyA: -1, ArrowRight: 1, KeyD: 1 };
const KEY_Y: Record<string, number> = { ArrowUp: -1, KeyW: -1, ArrowDown: 1, KeyS: 1 };
const BOMB_KEYS = new Set(["KeyX", "KeyK", "KeyB", "Space"]);

const INTRO_MS = 1800;
const TALLY_AUTO_MS = 6500;
/** 戰場以外至少留給搖桿、炸彈的空間 */
const ROOM = { side: 150, bottom: 136 };
const SOUND_GAP_MS = 60;
/** 手指移動 1px，飛機移動幾倍（手指不用滑太遠） */
const DRAG_GAIN = 1.3;

const EMPTY_HUD: Hud = {
  stage: 1,
  score: 0,
  lives: 0,
  bombs: 0,
  weapon: { kind: "vulcan", level: 1 },
  missile: null,
  warn: false,
  loop: 1,
  medal: MEDAL_VALUES[0],
};

export default function RaidenGame() {
  const { settings } = useSettings();
  const layoutRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);

  const [screen, setScreen] = useState<Screen>("select");
  const [paused, setPaused] = useState(false);
  const [difficulty, setDifficulty] = useState<Difficulty>("classic");
  const [runDiff, setRunDiff] = useState<Difficulty>("classic");
  const [pickStage, setPickStage] = useState(1);
  const [introStage, setIntroStage] = useState(1);
  const [introLoop, setIntroLoop] = useState(1);
  const [hud, setHud] = useState<Hud>(EMPTY_HUD);
  const [tallyInfo, setTallyInfo] = useState<TallyInfo | null>(null);
  const [endInfo, setEndInfo] = useState<EndInfo | null>(null);
  const [bombDown, setBombDown] = useState(false);
  const [sprites, setSprites] = useState<Sprites | null>(null);
  const [loadFailed, setLoadFailed] = useState(false);
  const hi = useSyncExternalStore(hiStore.subscribe, hiStore.get, hiStore.server);

  const screenRef = useRef<Screen>("select");
  const pausedRef = useRef(false);
  const gameRef = useRef<GameState | null>(null);
  const accRef = useRef(0);
  const timersRef = useRef<ReturnType<typeof setTimeout>[]>([]);
  const hudKeyRef = useRef("");
  const scaleRef = useRef(1);
  const dragRef = useRef<{ id: number; x: number; y: number } | null>(null);
  const targetRef = useRef<{ x: number; y: number } | null>(null);
  const keysRef = useRef<Set<string>>(new Set());
  const stickRef = useRef({ dx: 0, dy: 0 });
  const bombReqRef = useRef(false);
  const soundAtRef = useRef<Map<string, number>>(new Map());
  const startingRef = useRef(false);
  /** 進這一關時帶著什麼（接關用） */
  const entryRef = useRef<Carry | null>(null);
  const spritesRef = useRef<Sprites | null>(null);

  useEffect(() => {
    audioManager.init();
    audioManager.setVolume(settings.volume);
  }, [settings.volume]);

  useEffect(() => {
    let alive = true;
    loadSprites().then(
      (sp) => {
        if (!alive) return;
        spritesRef.current = sp;
        setSprites(sp);
      },
      () => {
        if (alive) setLoadFailed(true);
      }
    );
    return () => {
      alive = false;
    };
  }, []);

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
    stickRef.current = { dx: 0, dy: 0 };
    dragRef.current = null;
    targetRef.current = null;
    bombReqRef.current = false;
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
      stage: g.stage,
      score: g.score,
      lives: g.lives,
      bombs: g.bombs,
      weapon: g.weapon,
      missile: g.missile,
      warn: g.warnTicks > 0,
      loop: g.loop,
      medal: MEDAL_VALUES[g.medalChain] * loopMul(g),
    };
    const key = [
      next.stage,
      next.score,
      next.lives,
      next.bombs,
      next.weapon.kind,
      next.weapon.level,
      next.missile?.kind,
      next.missile?.level,
      next.warn,
      next.loop,
      next.medal,
    ].join("|");
    if (key === hudKeyRef.current) return;
    hudKeyRef.current = key;
    setHud({ ...next, weapon: { ...next.weapon }, missile: next.missile ? { ...next.missile } : null });
  }, []);

  const recordScore = useCallback((diff: Difficulty, score: number): boolean => {
    const prev = hiStore.get();
    if (score <= prev[diff]) return false;
    hiStore.save(mergeHiScore(prev, diff, score));
    return true;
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
      pushHud(g);
      progressStore.save(mergeProgress(progressStore.get(), diff, index + 1));
      setIntroStage(index + 1);
      setIntroLoop(g.loop);
      setRunDiff(diff);
      setPause(false);
      goScreen("intro");
      audioManager.chipJingle("stageStart");
      later(() => {
        if (screenRef.current !== "intro") return;
        if (document.hidden) setPause(true);
        goScreen("play");
      }, INTRO_MS);
    },
    [clearTimers, pushHud, setPause, goScreen, later]
  );

  /** 從選單或結束畫面開始（必須在點擊事件裡呼叫，iOS 才會解鎖音訊） */
  const startGame = async (diff: Difficulty, stageNo: number, entry: Carry | null = null) => {
    if (startingRef.current) return;
    startingRef.current = true;
    await audioManager.resume();
    startingRef.current = false;
    const cfg = DIFFICULTIES[diff];
    beginStage(diff, stageNo - 1, entry ? continueCarry(cfg, entry) : startCarry(cfg), Date.now());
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
      setEndInfo({ diff, stage: g.stage, loop: g.loop, score: g.score, newRecord });
      goScreen("ending");
      audioManager.chipJingle("stageClear");
      return;
    }
    beginStage(diff, g.stage, carryOver(g), g.seed);
  }, [clearTimers, recordScore, goScreen, beginStage]);

  /** 全部過關後挑戰下一輪：分數、命、武器都帶著走 */
  const nextLoop = () => {
    const g = gameRef.current;
    if (!g) return;
    audioManager.pop();
    beginStage(g.cfg.id, 0, nextLoopCarry(g), g.seed + 1);
  };

  const onCleared = useCallback(
    (g: GameState) => {
      setTallyInfo({
        stage: g.stage,
        loop: g.loop,
        name: g.def.name,
        score: g.score,
        medals: g.medals,
        bonus: g.bonus,
        last: g.stage >= STAGES.length,
      });
      goScreen("tally");
      buzz("success");
      audioManager.chipJingle("stageClear");
      later(nextFromTally, TALLY_AUTO_MS);
    },
    [goScreen, later, nextFromTally]
  );

  const onLost = useCallback(
    (g: GameState) => {
      const diff = g.cfg.id;
      const newRecord = recordScore(diff, g.score);
      setEndInfo({ diff, stage: g.stage, loop: g.loop, score: g.score, newRecord });
      goScreen("over");
    },
    [recordScore, goScreen]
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
      const room = mapSpace(layout, ROOM);
      const scale = Math.max(0.5, Math.min(room.w / W, room.h / H));
      scaleRef.current = scale;
      canvas.style.width = `${Math.floor(W * scale)}px`;
      canvas.style.height = `${Math.floor(H * scale)}px`;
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
        case "boom":
          if (ev.big) playSound("boomL", () => audioManager.chip("boomL"));
          else playSound("boomS", () => audioManager.chip("boomS"));
          break;
        case "item":
          if (ev.kind === "medal") {
            playSound("medal", () => {
              audioManager.chip("medal");
              medalTone(ev.chain ?? 0);
            });
          } else {
            buzz();
            playSound("item", () => audioManager.chip("powerGet"));
          }
          break;
        case "medalLost":
          playSound("medalLost", medalLostTone);
          break;
        case "midDown":
          audioManager.chip("boomL");
          midDownTone();
          break;
        case "bomb":
          buzz("bump");
          audioManager.chip("bombBlast");
          break;
        case "playerDie":
          targetRef.current = null;
          buzz("bump");
          playSound("die", () => audioManager.chip("boomL"));
          break;
        case "extraLife":
          buzz("success");
          playSound("life", () => audioManager.chip("life"));
          break;
        case "warning":
          audioManager.chipJingle("warning");
          break;
        case "gameOver":
          audioManager.chipJingle("gameOver");
          break;
      }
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
        const keys = keysRef.current;
        let dx = 0;
        let dy = 0;
        keys.forEach((k) => {
          dx += KEY_X[k] ?? 0;
          dy += KEY_Y[k] ?? 0;
        });
        const stick = stickRef.current;
        const mx = mergeAxis(Math.sign(dx), stick.dx, RAIDEN_STICK_BOOST);
        const my = mergeAxis(Math.sign(dy), stick.dy, RAIDEN_STICK_BOOST);
        for (let i = 0; i < steps; i++) {
          const t = targetRef.current;
          step(
            g,
            { tx: t ? t.x : null, ty: t ? t.y : null, dx: mx, dy: my, bomb: bombReqRef.current },
            events
          );
          bombReqRef.current = false;
          if (g.phase === "cleared" || g.phase === "lost") break;
        }
        events.forEach(soundOf);
        pushHud(g);
        if (g.phase === "cleared") onCleared(g);
        else if (g.phase === "lost") onLost(g);
      } else {
        last = 0;
      }
      const canvas = canvasRef.current;
      const ctx = canvas?.getContext("2d");
      const sp = spritesRef.current;
      if (g && ctx && sp) drawGame(ctx, g, sp);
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
      if (KEY_X[e.code] !== undefined || KEY_Y[e.code] !== undefined) {
        e.preventDefault();
        keysRef.current.add(e.code);
      } else if (BOMB_KEYS.has(e.code)) {
        e.preventDefault();
        if (!e.repeat) bombReqRef.current = true;
      }
    };
    const onKeyUp = (e: KeyboardEvent) => {
      keysRef.current.delete(e.code);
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
  }, [pushHud, onCleared, onLost, togglePause, clearInput, setPause]);

  // ---------- 拖曳移動：畫面任何地方按住拖，飛機跟著手指的位移走 ----------
  const onDragDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (screenRef.current !== "play" || pausedRef.current || dragRef.current) return;
    dragRef.current = { id: e.pointerId, x: e.clientX, y: e.clientY };
  };
  const onDragMove = (e: React.PointerEvent<HTMLDivElement>) => {
    const d = dragRef.current;
    const g = gameRef.current;
    if (!d || d.id !== e.pointerId || !g) return;
    const k = DRAG_GAIN / scaleRef.current;
    const from = targetRef.current ?? { x: g.player.x, y: g.player.y };
    targetRef.current = {
      x: Math.max(8, Math.min(W - 8, from.x + (e.clientX - d.x) * k)),
      y: Math.max(16, Math.min(H - 10, from.y + (e.clientY - d.y) * k)),
    };
    dragRef.current = { id: e.pointerId, x: e.clientX, y: e.clientY };
  };
  const onDragUp = (e: React.PointerEvent<HTMLDivElement>) => {
    if (dragRef.current?.id !== e.pointerId) return;
    dragRef.current = null;
    targetRef.current = null;
  };

  // ---------- 畫面 ----------
  const inGame = screen !== "select";
  const covered = (screen === "play" && paused) || screen === "tally" || screen === "over" || screen === "ending";

  return (
    <div
      className="fixed inset-0 select-none overflow-hidden bg-[#14173f] text-white"
      style={{ touchAction: "none", WebkitTouchCallout: "none", zIndex: covered ? 50 : undefined }}
      onContextMenu={(e) => e.preventDefault()}
      onPointerDown={onDragDown}
      onPointerMove={onDragMove}
      onPointerUp={onDragUp}
      onPointerCancel={onDragUp}
    >
      <div ref={layoutRef} className="retro-layout raiden-layout">
        <RaidenTop hud={hud} best={Math.max(hi[runDiff], hud.score)} show={inGame} />

        <div className="retro-map">
          <canvas
            ref={canvasRef}
            width={W}
            height={H}
            className="block bg-black"
            style={{ imageRendering: "pixelated" }}
            aria-label="復古雷電戰場"
          />
        </div>

        <Stick
          className="raiden-stick"
          feel={RAIDEN_FEEL}
          onMove={(dx, dy) => {
            stickRef.current = { dx, dy };
          }}
        />
        <div className="retro-info">{inGame && <RaidenWeapons hud={hud} />}</div>
        <div className="retro-fire">
          <button
            type="button"
            aria-label={`放炸彈，還有 ${hud.bombs} 顆`}
            className="raiden-bomb"
            data-on={bombDown || undefined}
            disabled={hud.bombs === 0}
            onPointerDown={(e) => {
              e.stopPropagation();
              if (screenRef.current !== "play" || pausedRef.current) return;
              bombReqRef.current = true;
              setBombDown(true);
            }}
            onPointerUp={() => setBombDown(false)}
            onPointerCancel={() => setBombDown(false)}
            onPointerLeave={() => setBombDown(false)}
          >
            <BombIcon size={44} />
            <span className="text-xl leading-none">{hud.bombs}</span>
          </button>
        </div>
      </div>

      {screen === "play" && hud.warn && (
        <div className="pointer-events-none absolute inset-x-0 top-1/3 z-20 flex justify-center">
          <div className="animate-pulse rounded-xl bg-[#C23540] px-5 py-2 text-2xl font-black">大魔王來了！</div>
        </div>
      )}

      {screen === "play" && !paused && <PauseButton onPause={togglePause} />}

      {screen === "select" && (
        <RaidenMenu
          sprites={sprites}
          loadFailed={loadFailed}
          difficulty={difficulty}
          onDifficulty={setDifficulty}
          picked={pickStage}
          onPick={setPickStage}
          onStart={(n) => void startGame(difficulty, n)}
        />
      )}

      {screen === "intro" && (
        <IntroCard above={introLoop > 1 ? loopName(introLoop) : undefined} title={`第 ${introStage} 關`} name={STAGES[introStage - 1]?.name} />
      )}

      {screen === "play" && paused && <PauseCard onResume={togglePause} onMenu={toMenu} />}
      {screen === "tally" && tallyInfo && <RaidenTally info={tallyInfo} onNext={nextFromTally} />}
      {screen === "over" && endInfo && (
        <RaidenOver
          info={endInfo}
          onContinue={() => void startGame(endInfo.diff, endInfo.stage, entryRef.current)}
          onFirst={() => void startGame(endInfo.diff, 1)}
          onMenu={toMenu}
        />
      )}
      {screen === "ending" && endInfo && (
        <RaidenEnding info={endInfo} onNextLoop={nextLoop} onFirst={() => void startGame(endInfo.diff, 1)} onMenu={toMenu} />
      )}
    </div>
  );
}
