"use client";

import { useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore } from "react";
import { RoundButton, Sheet, ToyButton } from "@/components/ui/kit";
import { audioManager } from "@/lib/audio/AudioManager";
import { useSettings } from "@/lib/settings/SettingsContext";
import { midiToFreq } from "@/lib/rhythm/music";
import type { Song } from "@/lib/rhythm/songs";
import { DIFFICULTIES, LANE_COUNT, buildChart, type Difficulty } from "@/lib/rhythm/chart";
import {
  advance,
  createPlayState,
  isBetterResult,
  isSongOver,
  mergeBest,
  pressLane,
  releaseLane,
  summarize,
  windowsFor,
  type PlayEvent,
} from "@/lib/rhythm/judge";
import { computeLayout, isSideLayout, laneAt, songTimeAt, takeDue } from "@/lib/rhythm/playfield";
import { newUnlocks, resolveScene, totalStars, unlockedList } from "@/lib/rhythm/progress";
import { heatAfter, isComboMilestone } from "@/lib/rhythm/stage";
import { buzz } from "@/lib/utils/haptics";
import { readInsets } from "./pinball/boardView";
import {
  drawBand,
  drawBanner,
  drawButtons,
  drawCalls,
  drawHud,
  drawLanes,
  drawParticles,
  drawStageBase,
  type Run,
  type StaticCache,
} from "./rhythm/drawPlay";
import { addParticle, everyoneJump, jump, nearestMember, newFx, onBeat, popNote, updateFx, type Fx, type Geometry } from "./rhythm/fx";
import RhythmMenu from "./rhythm/RhythmMenu";
import RhythmResult, { type ResultInfo } from "./rhythm/RhythmResult";
import { LANE_COLORS, burstHit, dropConfetti } from "./rhythm/stageRender";
import { ALL_KEYS, EMPTY_BEST, bestKey, getBest, getScene, saveBest, saveScene, subscribeStore } from "./rhythm/stores";

/** 預先排程的提前量（秒） */
const LOOKAHEAD = 0.3;
/** 開始時給 AudioContext 的緩衝（秒） */
const START_DELAY = 0.2;
/** 手動校正音訊延遲（秒），正值 = 判定往後挪 */
const AUDIO_OFFSET = 0;
/** 合奏、伴奏星的和聲比主旋律小聲 */
const HARMONY_GAIN = 0.5;
/** 「慢慢」以外的難度，只有前幾顆星星會用發亮的按鈕提示 */
const CUE_NOTES = 4;

/** 點樂手時，貓咪和狗狗輪流彈的音（五聲音階，怎麼點都好聽） */
const POKE_NOTES = [60, 62, 64, 67, 69, 72, 69, 67, 64, 62];

const KEY_LANES: Record<string, number> = {
  KeyA: 0,
  KeyS: 1,
  KeyD: 2,
  ArrowLeft: 0,
  ArrowDown: 1,
  ArrowRight: 2,
};

function subscribeResize(cb: () => void) {
  window.addEventListener("resize", cb);
  return () => window.removeEventListener("resize", cb);
}
const getSideSnapshot = () => isSideLayout(window.innerWidth, window.innerHeight);

type Screen = "select" | "play" | "result";

/** 事件時間戳（performance 時基）→ 歌曲時間 */
function songTimeOf(run: Run, stamp: number): number {
  const now = performance.now();
  const perf = stamp > 0 && Math.abs(stamp - now) < 1000 ? stamp : now;
  const anchor = audioManager.clockAnchor();
  if (!anchor) return run.songTime;
  return songTimeAt(perf, anchor, run.startCtx) - AUDIO_OFFSET;
}

/** 這一軌還有沒有手指或按鍵按著 */
function laneHeld(lane: number, pointers: Map<number, number>, keys: Map<string, number>): boolean {
  for (const l of pointers.values()) if (l === lane) return true;
  for (const l of keys.values()) if (l === lane) return true;
  return false;
}

/** 把這首歌已經排程的聲音一次關掉 */
function stopRunAudio(run: Run) {
  run.bus?.disconnect();
  run.bus = null;
  run.harmonyBus?.disconnect();
  run.harmonyBus = null;
}

export default function RhythmGame() {
  const { settings } = useSettings();
  const wrapperRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);

  const [screen, setScreen] = useState<Screen>("select");
  const [paused, setPaused] = useState(false);
  const [difficulty, setDifficulty] = useState<Difficulty>("easy");
  const [result, setResult] = useState<ResultInfo | null>(null);
  const best = useSyncExternalStore(subscribeStore, getBest, () => EMPTY_BEST);
  const savedScene = useSyncExternalStore(subscribeStore, getScene, () => "");
  const side = useSyncExternalStore(subscribeResize, getSideSnapshot, () => false);

  const stars = useMemo(() => totalStars(best, ALL_KEYS), [best]);
  const scene = resolveScene(savedScene, stars);
  const guests = useMemo(() => unlockedList(stars, "guest").map((u) => u.id), [stars]);

  const screenRef = useRef<Screen>("select");
  const geomRef = useRef<Geometry | null>(null);
  const cacheRef = useRef<StaticCache>({ key: "", stage: null, field: null });
  const lookRef = useRef<{ scene: string; guests: string[] }>({ scene: "night", guests: [] });
  const runRef = useRef<Run | null>(null);
  const fxRef = useRef<Fx>(newFx());
  const lanePointersRef = useRef<Map<number, number>>(new Map());
  const keyLanesRef = useRef<Map<string, number>>(new Map());
  const selfSuspendedRef = useRef(false);
  const startingRef = useRef(false);
  const timersRef = useRef<ReturnType<typeof setTimeout>[]>([]);
  const animRef = useRef<number | null>(null);
  const pokeRef = useRef<{ bus: GainNode | null; step: number }>({ bus: null, step: 0 });

  const goScreen = useCallback((s: Screen) => {
    screenRef.current = s;
    setScreen(s);
  }, []);

  useEffect(() => {
    audioManager.init();
    audioManager.setVolume(settings.volume);
  }, [settings.volume]);

  // 主迴圈從 ref 讀目前的佈景與已經加入的朋友
  useEffect(() => {
    lookRef.current = { scene, guests };
  }, [scene, guests]);

  // ---------- 幾何 ----------
  const handleResize = useCallback(() => {
    const wrapper = wrapperRef.current;
    const canvas = canvasRef.current;
    if (!wrapper || !canvas) return;
    const w = wrapper.clientWidth;
    const h = wrapper.clientHeight;
    if (w < 40 || h < 40) return;
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    canvas.width = Math.round(w * dpr);
    canvas.height = Math.round(h * dpr);
    geomRef.current = { ...computeLayout(w, h, LANE_COUNT, readInsets(wrapper)), w, h, dpr };
  }, []);

  // ---------- 判定事件 → 動畫與音效 ----------
  const applyEvent = useCallback((ev: PlayEvent) => {
    const fx = fxRef.current;
    const g = geomRef.current;
    const a = fx.members[ev.lane];
    const color = LANE_COLORS[ev.lane];
    const text = fx.texts[ev.lane];
    text.j = ev.judgement;
    text.age = 0;
    if (ev.judgement === "miss") {
      // 長按的頭沒按到時頭尾各一個 miss，熱度只降一次
      if (ev.part === "head") fx.heat = heatAfter(fx.heat, "miss");
      a.shake = 0.45;
      if (g) {
        addParticle(fx, {
          kind: "drop",
          color: "#8FD3FF",
          x: g.animalX[ev.lane] + g.animalSize * 0.36,
          y: g.animalY - g.animalSize * 0.35,
          vx: 40,
          vy: -120,
          life: 0.7,
          size: 16,
        });
      }
      return;
    }
    audioManager.tick();
    buzz();
    fx.heat = heatAfter(fx.heat, ev.judgement);
    const perfect = ev.judgement === "perfect";
    jump(a, perfect ? 34 : 14);
    a.punch = 1;
    fx.laneFlash[ev.lane] = 1;
    fx.rings.push({ lane: ev.lane, age: 0, perfect });
    if (g) {
      popNote(fx, g, ev.lane, color);
      burstHit(fx.sparks, g.lanesLeft + g.laneW * (ev.lane + 0.5), g.lineY, color, perfect ? 10 : 5, fx.seed++);
      if (perfect) {
        for (let i = 0; i < 3; i++) {
          addParticle(fx, {
            kind: "star",
            color: "#FFE082",
            x: g.animalX[ev.lane] + (Math.random() - 0.5) * 40,
            y: g.animalY - g.animalSize * 0.4,
            vx: (Math.random() - 0.5) * 160,
            vy: -160 - Math.random() * 120,
            life: 0.7,
            size: 16 + Math.random() * 8,
          });
        }
      }
    }
    if (isComboMilestone(ev.combo)) {
      fx.banner = { text: `${ev.combo} 連擊！`, age: 0 };
      fx.stageFlash = 1;
      everyoneJump(fx, 44);
      if (g) dropConfetti(fx.sparks, g, 24, fx.seed++);
      audioManager.chime();
      buzz("success");
    }
  }, []);

  const pressInput = useCallback(
    (lane: number, stamp: number) => {
      const run = runRef.current;
      if (!run || run.paused || run.finished) return;
      const fx = fxRef.current;
      // 沒有星星的時候點也有反應：軌道閃一下、樂手敲一下樂器
      fx.laneFlash[lane] = Math.max(fx.laneFlash[lane], 0.5);
      fx.members[lane].punch = Math.max(fx.members[lane].punch, 0.6);
      const ev = pressLane(run.state, lane, songTimeOf(run, stamp), run.windows);
      if (ev) applyEvent(ev);
    },
    [applyEvent]
  );

  const releaseInput = useCallback(
    (lane: number, stamp: number) => {
      const run = runRef.current;
      if (!run || run.paused || run.finished) return;
      if (laneHeld(lane, lanePointersRef.current, keyLanesRef.current)) return; // 同軌還有其他手指按著
      const ev = releaseLane(run.state, lane, songTimeOf(run, stamp), run.windows);
      if (ev) applyEvent(ev);
    },
    [applyEvent]
  );

  /** 「佈置舞台」和結算畫面點樂手：玩一下自己的樂器 */
  const pokeSound = useCallback((lane: number) => {
    void audioManager.resume().then((actx) => {
      if (!actx || screenRef.current === "play") return;
      const poke = pokeRef.current;
      if (!poke.bus) poke.bus = audioManager.createMusicBus();
      if (!poke.bus) return;
      const now = actx.currentTime + 0.01;
      if (lane === 0) {
        audioManager.scheduleBeat(poke.bus, now, "kick");
        audioManager.scheduleBeat(poke.bus, now + 0.12, "hat");
      } else {
        const midi = POKE_NOTES[poke.step++ % POKE_NOTES.length] + (lane === 2 ? -5 : 0);
        audioManager.scheduleNote(poke.bus, midiToFreq(midi), now, 0.35);
      }
    });
  }, []);

  // ---------- 暫停 / 結束 ----------
  const pauseRun = useCallback(() => {
    const run = runRef.current;
    if (!run || run.paused || run.finished) return;
    // 正在長按的直接判完成
    run.state.holdingByLane.forEach((id, lane) => {
      if (id == null) return;
      const ns = run.state.notes.find((n) => n.note.id === id);
      const ev = releaseLane(run.state, lane, ns ? ns.note.endTime : run.songTime, run.windows);
      if (ev) applyEvent(ev);
    });
    lanePointersRef.current.clear();
    keyLanesRef.current.clear();
    run.paused = true;
    selfSuspendedRef.current = true;
    audioManager.suspend();
    setPaused(true);
  }, [applyEvent]);

  const finishRun = useCallback(
    (run: Run) => {
      run.finished = true;
      stopRunAudio(run);
      lanePointersRef.current.clear();
      keyLanesRef.current.clear();
      const res = summarize(run.state);
      const key = bestKey(run.song.id, run.difficulty);
      const prev = getBest();
      const newBest = isBetterResult(prev[key], res);
      const merged = mergeBest(prev[key], res);
      const next = merged === prev[key] ? prev : { ...prev, [key]: merged };
      const before = totalStars(prev, ALL_KEYS);
      const after = totalStars(next, ALL_KEYS);
      const unlocks = newUnlocks(before, after);
      if (next !== prev) saveBest(next);
      // 新佈景直接換上去，馬上看得到
      const newScene = unlocks.filter((u) => u.kind === "scene").pop();
      if (newScene) saveScene(newScene.id);
      audioManager.success();
      timersRef.current.forEach(clearTimeout);
      timersRef.current = Array.from({ length: res.stars }, (_, i) =>
        setTimeout(() => audioManager.ding(), 550 + i * 350)
      );
      if (unlocks.length > 0) {
        timersRef.current.push(
          setTimeout(() => {
            audioManager.chime();
            everyoneJump(fxRef.current, 40);
            const g = geomRef.current;
            if (g) dropConfetti(fxRef.current.sparks, g, 40, fxRef.current.seed++);
          }, 1700)
        );
      }
      setResult({ song: run.song, difficulty: run.difficulty, res, newBest, totalStars: after, unlocks });
      goScreen("result");
    },
    [goScreen]
  );

  // ---------- 開始一首歌（必須在使用者手勢裡呼叫，iOS 才會解鎖音訊） ----------
  const startSong = async (song: Song, diff: Difficulty) => {
    if (startingRef.current) return;
    startingRef.current = true;
    const actx = await audioManager.resume();
    startingRef.current = false;
    if (!actx) return;

    const old = runRef.current;
    if (old) stopRunAudio(old);
    timersRef.current.forEach(clearTimeout);
    timersRef.current = [];

    const chart = buildChart(song, diff);
    const cfg = DIFFICULTIES[diff];
    const harmonyBus = chart.tones.some((t) => t.harmony) ? audioManager.createMusicBus() : null;
    if (harmonyBus) harmonyBus.gain.value = HARMONY_GAIN;
    selfSuspendedRef.current = false;
    lanePointersRef.current.clear();
    keyLanesRef.current.clear();
    fxRef.current = newFx();
    runRef.current = {
      song,
      difficulty: diff,
      chart,
      approach: cfg.approachTime,
      windows: windowsFor(cfg.windowScale),
      state: createPlayState(chart),
      startCtx: actx.currentTime + START_DELAY,
      bus: audioManager.createMusicBus(),
      harmonyBus,
      toneIdx: 0,
      clickIdx: 0,
      drawFrom: 0,
      cueLimit: diff === "easy" ? Infinity : CUE_NOTES,
      scoreShown: 0,
      scoreText: "0",
      songTime: -START_DELAY,
      paused: false,
      finished: false,
    };
    setPaused(false);
    goScreen("play");
  };

  const resumeRun = async () => {
    const run = runRef.current;
    if (!run) return;
    await audioManager.resume();
    selfSuspendedRef.current = false;
    run.paused = false;
    setPaused(false);
  };

  /** 暫停畫面的「換一首」：這首不算成績，回選歌 */
  const quitRun = async () => {
    const run = runRef.current;
    if (run) {
      run.finished = true;
      stopRunAudio(run);
      runRef.current = null;
    }
    lanePointersRef.current.clear();
    keyLanesRef.current.clear();
    fxRef.current = newFx();
    await audioManager.resume();
    selfSuspendedRef.current = false;
    setPaused(false);
    goScreen("select");
    audioManager.pop();
  };

  // ---------- 主迴圈 ----------
  useEffect(() => {
    handleResize();
    const wrapper = wrapperRef.current;
    if (!wrapper) return;
    const ro = new ResizeObserver(() => handleResize());
    ro.observe(wrapper);

    const update = (dt: number) => {
      const fx = fxRef.current;
      updateFx(fx, dt);

      const run = runRef.current;
      if (!run || run.paused || run.finished) {
        // 結算畫面：舞台還熱著就繼續慶祝
        const idleBeat = Math.floor(fx.time * 2);
        if (idleBeat > fx.lastBeat) {
          fx.lastBeat = idleBeat;
          if (screenRef.current === "result") onBeat(fx, geomRef.current, idleBeat);
        }
        return;
      }
      const actx = audioManager.context;
      if (!actx) return;
      // 系統把音訊停掉（例如 iOS 來電）也當作暫停
      if (actx.state !== "running") {
        pauseRun();
        return;
      }
      const anchor = audioManager.clockAnchor();
      if (!anchor) return;
      const t = songTimeAt(performance.now(), anchor, run.startCtx) - AUDIO_OFFSET;
      run.songTime = Math.max(run.songTime, t);

      // 預先排程：AudioContext 時間 300ms 內要響的音
      if (run.bus) {
        const horizon = actx.currentTime - run.startCtx + LOOKAHEAD;
        const { tones, clicks } = run.chart;
        const ti = takeDue(tones, run.toneIdx, horizon);
        for (let i = run.toneIdx; i < ti; i++) {
          const tone = tones[i];
          const bus = tone.harmony ? run.harmonyBus : run.bus;
          if (bus) audioManager.scheduleNote(bus, tone.freq, run.startCtx + tone.time, tone.duration);
        }
        run.toneIdx = ti;
        const ci = takeDue(clicks, run.clickIdx, horizon);
        for (let i = run.clickIdx; i < ci; i++) {
          const c = clicks[i];
          const when = run.startCtx + c.time;
          if (c.kind === "kick" || c.kind === "hat") audioManager.scheduleBeat(run.bus, when, c.kind);
          else audioManager.scheduleCount(run.bus, when, c.kind === "countGo");
        }
        run.clickIdx = ci;
      }

      const beatIndex = Math.floor((run.songTime - run.chart.firstNoteTime) / run.chart.secPerBeat);
      if (beatIndex > fx.lastBeat) {
        fx.lastBeat = beatIndex;
        onBeat(fx, geomRef.current, beatIndex);
      }

      for (const ev of advance(run.state, run.songTime, run.windows)) applyEvent(ev);
      if (isSongOver(run.state, run.songTime, run.chart)) {
        // 結算畫面的假拍子從頭算
        fx.lastBeat = Math.floor(fx.time * 2);
        finishRun(run);
      }
    };

    const held = [false, false, false];
    const draw = (ctx: CanvasRenderingContext2D, g: Geometry) => {
      const fx = fxRef.current;
      const run = runRef.current;
      const playing = run !== null && screenRef.current === "play";
      // 沒在玩的時候用時間假裝有拍子，讓舞台繼續動
      const beat =
        playing && !run.finished ? (run.songTime - run.chart.firstNoteTime) / run.chart.secPerBeat : fx.time * 2;
      drawStageBase(ctx, g, cacheRef.current, lookRef.current.scene, fx, beat);
      if (playing) {
        for (let i = 0; i < LANE_COUNT; i++) held[i] = laneHeld(i, lanePointersRef.current, keyLanesRef.current);
        drawLanes(ctx, g, run, fx, cacheRef.current, held);
        drawButtons(ctx, g, run, fx, held);
      }
      drawBand(ctx, g, fx, lookRef.current.guests, playing ? "play" : "bow", beat);
      drawParticles(ctx, fx);
      if (playing) {
        drawCalls(ctx, g, run, fx);
        drawHud(ctx, g, run, fx);
      }
      drawBanner(ctx, g, fx);
    };

    let last = 0;
    const loop = (now: number) => {
      const canvas = canvasRef.current;
      const ctx = canvas?.getContext("2d");
      const g = geomRef.current;
      const dt = last ? Math.min(0.05, (now - last) / 1000) : 0;
      last = now;
      update(dt);
      // 選歌時整個畫面被選單蓋住，不用畫
      if (ctx && g && screenRef.current !== "select") draw(ctx, g);
      animRef.current = requestAnimationFrame(loop);
    };
    animRef.current = requestAnimationFrame(loop);

    // 鍵盤：A/S/D 與 ← ↓ →
    const onKeyDown = (e: KeyboardEvent) => {
      const lane = KEY_LANES[e.code];
      if (lane === undefined) return;
      const run = runRef.current;
      if (!run || run.paused || run.finished) return;
      e.preventDefault();
      if (e.repeat || keyLanesRef.current.has(e.code)) return;
      keyLanesRef.current.set(e.code, lane);
      pressInput(lane, e.timeStamp);
    };
    const onKeyUp = (e: KeyboardEvent) => {
      const lane = keyLanesRef.current.get(e.code);
      if (lane === undefined) return;
      keyLanesRef.current.delete(e.code);
      releaseInput(lane, e.timeStamp);
    };
    const onVisibility = () => {
      if (document.hidden) pauseRun();
    };
    window.addEventListener("keydown", onKeyDown);
    window.addEventListener("keyup", onKeyUp);
    document.addEventListener("visibilitychange", onVisibility);

    const timers = timersRef;
    const poke = pokeRef.current;
    return () => {
      ro.disconnect();
      window.removeEventListener("keydown", onKeyDown);
      window.removeEventListener("keyup", onKeyUp);
      document.removeEventListener("visibilitychange", onVisibility);
      if (animRef.current) cancelAnimationFrame(animRef.current);
      timers.current.forEach(clearTimeout);
      const run = runRef.current;
      if (run) {
        stopRunAudio(run);
        run.finished = true;
        runRef.current = null;
      }
      poke.bus?.disconnect();
      poke.bus = null;
      if (selfSuspendedRef.current) {
        selfSuspendedRef.current = false;
        void audioManager.resume();
      }
    };
  }, [handleResize, applyEvent, pressInput, releaseInput, pauseRun, finishRun]);

  // ---------- 多指觸控 ----------
  const onPointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const g = geomRef.current;
    if (!g) return;
    const rect = e.currentTarget.getBoundingClientRect();
    const x = e.clientX - rect.left;
    const y = e.clientY - rect.top;
    const onStage = x >= g.stage.x && x <= g.stage.x + g.stage.w && y >= g.stage.y && y <= g.stage.y + g.stage.h;
    const run = runRef.current;
    if (!run || run.finished || screenRef.current !== "play") {
      return;
    }
    if (run.paused) return;
    e.preventDefault();
    // 軌道外：並排版面點舞台就算最近的那位樂手，其餘（寬螢幕兩側）算最近的那一軌
    const lane =
      laneAt(x, g.lanesLeft, g.lanesW, LANE_COUNT) ??
      (g.side && onStage ? nearestMember(g, x) : x < g.lanesLeft ? 0 : LANE_COUNT - 1);
    try {
      e.currentTarget.setPointerCapture(e.pointerId);
    } catch {
      // 指標已失效時略過
    }
    lanePointersRef.current.set(e.pointerId, lane);
    pressInput(lane, e.timeStamp);
  };

  const onPointerUp = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const lane = lanePointersRef.current.get(e.pointerId);
    if (lane === undefined) return;
    lanePointersRef.current.delete(e.pointerId);
    releaseInput(lane, e.timeStamp);
  };

  return (
    <>
      <div
        className="fixed inset-0 bg-[#1A1440] text-white select-none"
        style={{ touchAction: "none", WebkitTouchCallout: "none" }}
        onContextMenu={(e) => e.preventDefault()}
      >
        <div ref={wrapperRef} className="board-canvas">
          <canvas
            ref={canvasRef}
            className="absolute inset-0 w-full h-full"
            onPointerDown={onPointerDown}
            onPointerUp={onPointerUp}
            onPointerCancel={onPointerUp}
            onLostPointerCapture={onPointerUp}
          />
        </div>

        {/* 直向在右上角；左右並排時放返回鍵下面，右上角是星星出現的地方 */}
        {screen === "play" && (
          <RoundButton
            label="暫停"
            icon="pause"
            tone="night"
            onClick={pauseRun}
            className="absolute z-10"
            style={
              side
                ? { top: "calc(80px + var(--sat))", left: "calc(12px + var(--sal))" }
                : { top: "calc(12px + var(--sat))", right: "calc(12px + var(--sar))" }
            }
          />
        )}

        {screen === "play" && paused && (
          <Sheet title="休息一下" dark onClose={() => void resumeRun()}>
            <div className="flex flex-wrap justify-center gap-3 pt-2">
              <ToyButton tone="white" size="lg" icon="music" onClick={() => void quitRun()}>
                換一首
              </ToyButton>
              <ToyButton tone="yellow" size="lg" icon="play" onClick={() => void resumeRun()}>
                繼續
              </ToyButton>
            </div>
          </Sheet>
        )}

        {screen === "result" && result && (
          <RhythmResult
            info={result}
            onAgain={() => void startSong(result.song, result.difficulty)}
            onMenu={() => {
              audioManager.pop();
              fxRef.current.heat = 0;
              goScreen("select");
            }}
          />
        )}
      </div>

      {/* 放在全螢幕那層外面，「佈置舞台」的紙卡才能蓋過返回鍵 */}
      {screen === "select" && (
        <div className="relative" style={{ touchAction: "pan-y" }}>
          <RhythmMenu
            best={best}
            stars={stars}
            scene={scene}
            difficulty={difficulty}
            onDifficulty={setDifficulty}
            onStart={(song) => void startSong(song, difficulty)}
            onPoke={pokeSound}
          />
        </div>
      )}
    </>
  );
}
