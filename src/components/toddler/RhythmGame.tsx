"use client";

import { useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore } from "react";
import { audioManager } from "@/lib/audio/AudioManager";
import { useSettings } from "@/lib/settings/SettingsContext";
import { midiToFreq } from "@/lib/rhythm/music";
import { ALL_SONGS, type Song } from "@/lib/rhythm/songs";
import {
  DIFFICULTIES,
  LANE_COUNT,
  buildChart,
  type Chart,
  type Difficulty,
} from "@/lib/rhythm/chart";
import {
  advance,
  createPlayState,
  isBetterResult,
  isSongOver,
  mergeBest,
  pressLane,
  rankFor,
  releaseLane,
  summarize,
  windowsFor,
  type Judgement,
  type PlayEvent,
  type PlayState,
  type SongResult,
  type Windows,
} from "@/lib/rhythm/judge";
import {
  computeLayout,
  countdownLabel,
  isSideLayout,
  laneAt,
  noteY,
  songProgress,
  songTimeAt,
  takeDue,
  type Layout,
} from "@/lib/rhythm/playfield";
import {
  UNLOCKS,
  isUnlocked,
  newUnlocks,
  nextUnlock,
  resolveScene,
  totalStars,
  unlockProgress,
  unlockedList,
  type Unlock,
} from "@/lib/rhythm/progress";
import { fireworkOnBeat, heatAfter, heatLevel, isComboMilestone } from "@/lib/rhythm/stage";
import {
  FONT,
  LANE_COLORS,
  burstFirework,
  drawEmoji,
  drawHeatFx,
  drawSceneFx,
  drawSparks,
  dropConfetti,
  fieldColor,
  paintField,
  paintStage,
  starPath,
  updateSparks,
  type Spark,
} from "./rhythmRender";

// ---------- 常數 ----------

/** 預先排程的提前量（秒） */
const LOOKAHEAD = 0.3;
/** 開始時給 AudioContext 的緩衝（秒） */
const START_DELAY = 0.2;
/** 手動校正音訊延遲（秒），正值 = 判定往後挪 */
const AUDIO_OFFSET = 0;
/** 音符過線後還畫多久（秒） */
const PAST_SEC = 0.35;
const TEXT_LIFE = 0.5;
const RING_LIFE = 0.35;
const GRAVITY = 1800;
const MAX_PARTICLES = 60;
/** 合奏、伴奏星的和聲比主旋律小聲 */
const HARMONY_GAIN = 0.5;

const LANES = [
  { animal: "🐧", inst: "🥁", color: LANE_COLORS[0], name: "企鵝" },
  { animal: "🐱", inst: "🎹", color: LANE_COLORS[1], name: "貓咪" },
  { animal: "🐶", inst: "🎺", color: LANE_COLORS[2], name: "狗狗" },
];

/** 選歌、結算畫面點動物時，貓咪和狗狗輪流彈的音（五聲音階，怎麼點都好聽） */
const POKE_NOTES = [60, 62, 64, 67, 69, 72, 69, 67, 64, 62];

const SCENES = UNLOCKS.filter((u) => u.kind === "scene");
const GUESTS = UNLOCKS.filter((u) => u.kind === "guest");

const JUDGE_TEXT: Record<Judgement, { text: string; color: string }> = {
  perfect: { text: "超棒！", color: "#FFE082" },
  good: { text: "不錯！", color: "#C5E1A5" },
  miss: { text: "差一點", color: "#B0BEC5" },
};

const KEY_LANES: Record<string, number> = {
  KeyA: 0,
  KeyS: 1,
  KeyD: 2,
  ArrowLeft: 0,
  ArrowDown: 1,
  ArrowRight: 2,
};

const DIFFICULTY_ORDER = Object.keys(DIFFICULTIES) as Difficulty[];

// ---------- 最佳紀錄與選的佈景（localStorage） ----------

const BEST_KEY = "tinytap-rhythm-best";
const SCENE_KEY = "tinytap-rhythm-scene";
type BestMap = Record<string, SongResult>;
const EMPTY_BEST: BestMap = {};
let bestCache: BestMap | null = null;
let sceneCache: string | null = null;
const storeListeners = new Set<() => void>();

function loadBest(): BestMap {
  try {
    const raw = localStorage.getItem(BEST_KEY);
    const parsed: unknown = raw ? JSON.parse(raw) : null;
    return parsed && typeof parsed === "object" ? (parsed as BestMap) : {};
  } catch {
    return {};
  }
}

function getBestSnapshot(): BestMap {
  if (bestCache === null) bestCache = loadBest();
  return bestCache;
}

function getSceneSnapshot(): string {
  if (sceneCache === null) {
    try {
      sceneCache = localStorage.getItem(SCENE_KEY) ?? "";
    } catch {
      sceneCache = "";
    }
  }
  return sceneCache;
}

function subscribeStore(cb: () => void) {
  storeListeners.add(cb);
  return () => {
    storeListeners.delete(cb);
  };
}

function saveBest(next: BestMap) {
  bestCache = next;
  try {
    localStorage.setItem(BEST_KEY, JSON.stringify(next));
  } catch {
    // localStorage 可能已滿或無法使用，至少這次遊玩期間還記得
  }
  storeListeners.forEach((l) => l());
}

function saveScene(id: string) {
  sceneCache = id;
  try {
    localStorage.setItem(SCENE_KEY, id);
  } catch {
    // 存不了就只在這次遊玩期間有效
  }
  storeListeners.forEach((l) => l());
}

const bestKey = (songId: string, d: Difficulty) => `${songId}:${d}`;
/** 算星星總數時要看的所有「歌曲:難度」 */
const ALL_KEYS = ALL_SONGS.flatMap((s) => DIFFICULTY_ORDER.map((d) => bestKey(s.id, d)));

function subscribeResize(cb: () => void) {
  window.addEventListener("resize", cb);
  return () => window.removeEventListener("resize", cb);
}
const getSideSnapshot = () => isSideLayout(window.innerWidth, window.innerHeight);

/** 並排版面時右邊那一欄（軌道、選單）的寬度，要跟 computeLayout 一致 */
const SIDE_PANEL_W = "clamp(300px, 50vw, 480px)";

// ---------- 型別 ----------

type Screen = "select" | "play" | "result";

interface Geometry extends Layout {
  w: number;
  h: number;
  dpr: number;
}

interface Run {
  song: Song;
  difficulty: Difficulty;
  chart: Chart;
  approach: number;
  windows: Windows;
  state: PlayState;
  startCtx: number;
  bus: GainNode | null;
  harmonyBus: GainNode | null;
  toneIdx: number;
  clickIdx: number;
  /** state.notes 裡第一顆還需要畫的音符 */
  drawFrom: number;
  /** 分數的千分位字串，分數變了才重算 */
  scoreShown: number;
  scoreText: string;
  songTime: number;
  paused: boolean;
  finished: boolean;
}

interface AnimalFx {
  y: number;
  vy: number;
  shake: number;
  /** 樂器敲下去的動作，1 → 0 */
  punch: number;
}

interface Particle {
  /** emoji，或搭配 color 的文字符號（♪） */
  glyph: string;
  color: string | null;
  x: number;
  y: number;
  vx: number;
  vy: number;
  age: number;
  life: number;
  size: number;
}

interface Fx {
  time: number;
  animals: AnimalFx[];
  guests: { y: number; vy: number }[];
  texts: { j: Judgement; age: number }[];
  laneFlash: number[];
  rings: { lane: number; age: number; perfect: boolean }[];
  particles: Particle[];
  sparks: Spark[];
  banner: { text: string; age: number } | null;
  /** 舞台熱度 0～100 */
  heat: number;
  /** 已經處理過的拍（從第一顆音符起算） */
  lastBeat: number;
  seed: number;
}

interface ResultInfo {
  song: Song;
  difficulty: Difficulty;
  res: SongResult;
  newBest: boolean;
  totalStars: number;
  unlocks: Unlock[];
}

/** 離屏畫布：佈景與軌道不會動的部分，換佈景或改尺寸才重畫 */
interface StaticCache {
  key: string;
  stage: HTMLCanvasElement | null;
  field: HTMLCanvasElement | null;
}

const newFx = (): Fx => ({
  time: 0,
  animals: LANES.map(() => ({ y: 0, vy: 0, shake: 0, punch: 0 })),
  guests: GUESTS.map(() => ({ y: 0, vy: 0 })),
  texts: LANES.map(() => ({ j: "good" as Judgement, age: TEXT_LIFE })),
  laneFlash: LANES.map(() => 0),
  rings: [],
  particles: [],
  sparks: [],
  banner: null,
  heat: 0,
  lastBeat: -1,
  seed: 1,
});

const jump = (a: { vy: number }, height: number) => {
  a.vy = Math.min(a.vy, -Math.sqrt(2 * GRAVITY * height));
};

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

/** 離 x 最近的那隻動物 */
function nearestAnimal(g: Geometry, x: number): number {
  let bestLane = 0;
  for (let i = 1; i < g.animalX.length; i++) {
    if (Math.abs(g.animalX[i] - x) < Math.abs(g.animalX[bestLane] - x)) bestLane = i;
  }
  return bestLane;
}

function makeLayer(w: number, h: number, dpr: number): HTMLCanvasElement {
  const c = document.createElement("canvas");
  c.width = Math.max(1, Math.round(w * dpr));
  c.height = Math.max(1, Math.round(h * dpr));
  return c;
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
  const [collectNote, setCollectNote] = useState<string | null>(null);
  const best = useSyncExternalStore(subscribeStore, getBestSnapshot, () => EMPTY_BEST);
  const savedScene = useSyncExternalStore(subscribeStore, getSceneSnapshot, () => "");
  const side = useSyncExternalStore(subscribeResize, getSideSnapshot, () => false);

  const stars = useMemo(() => totalStars(best, ALL_KEYS), [best]);
  const scene = resolveScene(savedScene, stars);
  const guestEmojis = useMemo(() => unlockedList(stars, "guest").map((u) => u.emoji), [stars]);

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
    lookRef.current = { scene, guests: guestEmojis };
  }, [scene, guestEmojis]);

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
    geomRef.current = { ...computeLayout(w, h, LANE_COUNT), w, h, dpr };
  }, []);

  /** 全部動物（和朋友）一起跳 */
  const everyoneJump = useCallback((height: number) => {
    const fx = fxRef.current;
    fx.animals.forEach((a) => jump(a, height));
    fx.guests.forEach((a) => jump(a, height * 0.7));
  }, []);

  // ---------- 判定事件 → 動畫與音效 ----------
  const applyEvent = useCallback(
    (ev: PlayEvent) => {
      const fx = fxRef.current;
      const g = geomRef.current;
      const a = fx.animals[ev.lane];
      const text = fx.texts[ev.lane];
      text.j = ev.judgement;
      text.age = 0;
      const ax = g ? g.animalX[ev.lane] : 0;
      const ay = g ? g.animalY : 0;
      const room = fx.particles.length < MAX_PARTICLES;
      if (ev.judgement === "miss") {
        // 長按的頭沒按到時頭尾各一個 miss，熱度只降一次
        if (ev.part === "head") fx.heat = heatAfter(fx.heat, "miss");
        a.shake = 0.45;
        if (g && room) {
          fx.particles.push({ glyph: "💦", color: null, x: ax + 26, y: ay - 30, vx: 40, vy: -120, age: 0, life: 0.7, size: 22 });
        }
        return;
      }
      audioManager.tick();
      fx.heat = heatAfter(fx.heat, ev.judgement);
      const perfect = ev.judgement === "perfect";
      jump(a, perfect ? 34 : 14);
      a.punch = 1;
      fx.laneFlash[ev.lane] = 1;
      fx.rings.push({ lane: ev.lane, age: 0, perfect });
      if (g && room) {
        // 樂器冒出一個音符
        fx.particles.push({
          glyph: Math.random() < 0.5 ? "♪" : "♫",
          color: LANES[ev.lane].color,
          x: ax + g.animalSize * 0.5,
          y: ay,
          vx: 30 + Math.random() * 50,
          vy: -150 - Math.random() * 60,
          age: 0,
          life: 0.9,
          size: 20 + Math.random() * 6,
        });
        if (perfect) {
          for (let i = 0; i < 3; i++) {
            fx.particles.push({
              glyph: "✨",
              color: null,
              x: ax + (Math.random() - 0.5) * 40,
              y: ay - 30,
              vx: (Math.random() - 0.5) * 160,
              vy: -160 - Math.random() * 120,
              age: 0,
              life: 0.7,
              size: 18 + Math.random() * 8,
            });
          }
        }
      }
      if (isComboMilestone(ev.combo)) {
        fx.banner = { text: `${ev.combo} COMBO!`, age: 0 };
        everyoneJump(44);
        if (g) dropConfetti(fx.sparks, g, 24, fx.seed++);
        audioManager.chime();
      }
    },
    [everyoneJump]
  );

  const pressInput = useCallback(
    (lane: number, stamp: number) => {
      const run = runRef.current;
      if (!run || run.paused || run.finished) return;
      const fx = fxRef.current;
      // 沒有星星的時候點也有反應：軌道閃一下、動物敲一下樂器
      fx.laneFlash[lane] = Math.max(fx.laneFlash[lane], 0.5);
      fx.animals[lane].punch = Math.max(fx.animals[lane].punch, 0.6);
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

  /** 選歌、結算畫面點舞台上的動物：跳一下、玩一下自己的樂器 */
  const pokeAnimal = useCallback(
    (lane: number) => {
      const fx = fxRef.current;
      jump(fx.animals[lane], 30);
      fx.animals[lane].punch = 1;
      fx.guests.forEach((a) => jump(a, 12));
      const g = geomRef.current;
      if (g && fx.particles.length < MAX_PARTICLES) {
        fx.particles.push({
          glyph: "♪",
          color: LANES[lane].color,
          x: g.animalX[lane] + g.animalSize * 0.5,
          y: g.animalY,
          vx: 40,
          vy: -170,
          age: 0,
          life: 0.9,
          size: 22,
        });
      }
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
    },
    []
  );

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
      const prev = getBestSnapshot();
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
            everyoneJump(40);
            const g = geomRef.current;
            if (g) dropConfetti(fxRef.current.sparks, g, 40, fxRef.current.seed++);
          }, 1700)
        );
      }
      setResult({ song: run.song, difficulty: run.difficulty, res, newBest, totalStars: after, unlocks });
      goScreen("result");
    },
    [goScreen, everyoneJump]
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
      scoreShown: 0,
      scoreText: "0",
      songTime: -START_DELAY,
      paused: false,
      finished: false,
    };
    setPaused(false);
    setCollectNote(null);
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

    const laneX = (g: Geometry, lane: number) => g.lanesLeft + g.laneW * (lane + 0.5);

    /** 從第一顆音符起算的拍數；沒在玩的時候用時間假裝有拍子，讓舞台繼續動 */
    const beatOf = (run: Run | null): number => {
      if (run && !run.finished && screenRef.current === "play") {
        return (run.songTime - run.chart.firstNoteTime) / run.chart.secPerBeat;
      }
      return fxRef.current.time * 2;
    };

    const updateFx = (dt: number) => {
      const fx = fxRef.current;
      fx.time += dt;
      for (const a of fx.animals) {
        a.vy += GRAVITY * dt;
        a.y += a.vy * dt;
        if (a.y > 0) {
          a.y = 0;
          a.vy = 0;
        }
        a.shake = Math.max(0, a.shake - dt);
        a.punch = Math.max(0, a.punch - dt * 5);
      }
      for (const a of fx.guests) {
        a.vy += GRAVITY * dt;
        a.y += a.vy * dt;
        if (a.y > 0) {
          a.y = 0;
          a.vy = 0;
        }
      }
      for (const t of fx.texts) if (t.age < TEXT_LIFE) t.age += dt;
      for (let i = 0; i < fx.laneFlash.length; i++) fx.laneFlash[i] = Math.max(0, fx.laneFlash[i] - dt * 4);
      let keep = 0;
      for (const r of fx.rings) {
        r.age += dt;
        if (r.age < RING_LIFE) fx.rings[keep++] = r;
      }
      fx.rings.length = keep;
      keep = 0;
      for (const p of fx.particles) {
        p.age += dt;
        if (p.age >= p.life) continue;
        p.vy += 400 * dt;
        p.x += p.vx * dt;
        p.y += p.vy * dt;
        fx.particles[keep++] = p;
      }
      fx.particles.length = keep;
      updateSparks(fx.sparks, dt);
      if (fx.banner) {
        fx.banner.age += dt;
        if (fx.banner.age > 1.1) fx.banner = null;
      }
    };

    /** 每過一拍：熱的時候朋友跟著跳、最熱的時候放煙火 */
    const onBeat = (beatIndex: number) => {
      const fx = fxRef.current;
      const g = geomRef.current;
      const level = heatLevel(fx.heat);
      if (level >= 1) {
        fx.guests.forEach((a, i) => {
          if ((i + beatIndex) % 2 === 0) jump(a, 6 + level * 4);
        });
      }
      if (g && fireworkOnBeat(level, beatIndex)) {
        const skyH = g.floorY - g.stage.y;
        burstFirework(
          fx.sparks,
          g.stage.x + g.stage.w * (0.2 + Math.random() * 0.6),
          g.stage.y + Math.min(skyH * 0.5, 70 + Math.random() * skyH * 0.2),
          fx.seed++
        );
      }
    };

    const update = (dt: number) => {
      updateFx(dt);
      const fx = fxRef.current;

      const run = runRef.current;
      if (!run || run.paused || run.finished) {
        // 結算畫面：舞台還熱著就繼續慶祝
        const idleBeat = Math.floor(fx.time * 2);
        if (idleBeat > fx.lastBeat) {
          fx.lastBeat = idleBeat;
          if (screenRef.current === "result") onBeat(idleBeat);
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
        onBeat(beatIndex);
      }

      for (const ev of advance(run.state, run.songTime, run.windows)) applyEvent(ev);
      if (isSongOver(run.state, run.songTime, run.chart)) {
        // 結算畫面的假拍子從頭算
        fx.lastBeat = Math.floor(fx.time * 2);
        finishRun(run);
      }
    };

    /** 佈景或尺寸變了才重畫離屏畫布 */
    const ensureCache = (g: Geometry, sceneId: string): StaticCache => {
      const cache = cacheRef.current;
      const key = `${sceneId}|${g.w}|${g.h}|${g.dpr}`;
      if (cache.key === key) return cache;
      cache.key = key;
      const { stage } = g;
      cache.stage = makeLayer(stage.w, stage.h, g.dpr);
      const sctx = cache.stage.getContext("2d");
      if (sctx) {
        sctx.setTransform(g.dpr, 0, 0, g.dpr, -stage.x * g.dpr, -stage.y * g.dpr);
        paintStage(sctx, sceneId, g);
      }
      cache.field = makeLayer(g.lanesW, g.h - g.fieldTop, g.dpr);
      const fctx = cache.field.getContext("2d");
      if (fctx) {
        fctx.setTransform(g.dpr, 0, 0, g.dpr, -g.lanesLeft * g.dpr, -g.fieldTop * g.dpr);
        paintField(fctx, sceneId, g, g.h);
      }
      return cache;
    };

    const drawBand = (ctx: CanvasRenderingContext2D, g: Geometry, run: Run | null, beat: number) => {
      const fx = fxRef.current;
      const scr = screenRef.current;
      const playing = run !== null && !run.finished && scr === "play";
      const bopOn = playing && beat >= -4;
      const phase = beat - Math.floor(beat);
      const bop = bopOn ? Math.pow(1 - phase, 3) : 0;
      const swing = bopOn ? Math.sin(beat * Math.PI) : 0;
      const amp = 1 + heatLevel(fx.heat) * 0.35;
      const size = g.animalSize;

      // 來幫忙的朋友站在後面的台子上
      const guests = lookRef.current.guests;
      if (guests.length > 0) {
        const gSize = size * 0.56;
        const gy = g.animalY - size * 0.95;
        const left = g.animalX[0];
        const span = g.animalX[g.animalX.length - 1] - left;
        const slot = span / (g.animalX.length - 1);
        ctx.fillStyle = "rgba(20,10,50,0.4)";
        ctx.beginPath();
        ctx.roundRect(left - slot * 0.3, gy + gSize * 0.42, span + slot * 0.6, g.floorY - gy - gSize * 0.42, 8);
        ctx.fill();
        ctx.fillStyle = "rgba(255,255,255,0.3)";
        ctx.fillRect(left - slot * 0.3 + 6, gy + gSize * 0.42, span + slot * 0.6 - 12, 2);
        guests.forEach((emoji, i) => {
          const a = fx.guests[i];
          const x = left + (span * (i + 0.5)) / guests.length;
          const rot = Math.sin(fx.time * 2.2 + i * 1.9) * 0.12 * amp;
          drawEmoji(ctx, emoji, x, gy + (a ? a.y : 0), gSize, rot);
        });
      }

      LANES.forEach((l, lane) => {
        const a = fx.animals[lane];
        let x = g.animalX[lane];
        let y = g.animalY + a.y;
        let rot = 0;
        if (bopOn) {
          // 每隻動物有自己的律動：企鵝左右搖、貓咪橫著晃、狗狗點頭點得最用力
          y -= bop * 7;
          if (lane === 0) rot = swing * 0.1 * amp;
          else if (lane === 1) x += swing * 4 * amp;
          else y -= bop * 4 * amp;
        } else if (scr === "select") {
          y -= Math.abs(Math.sin(fx.time * 2.2 + lane)) * 5;
        }
        if (scr === "result") rot = Math.max(0, Math.sin(fx.time * 2.4 - lane * 0.5)) * 0.5; // 鞠躬
        if (a.shake > 0) rot += Math.sin(a.shake * 40) * 0.25;
        // 影子
        ctx.fillStyle = "rgba(0,0,0,0.25)";
        ctx.beginPath();
        ctx.ellipse(g.animalX[lane], g.floorY + 10, size * 0.42, 6, 0, 0, Math.PI * 2);
        ctx.fill();
        drawEmoji(ctx, l.animal, x, y, size, rot);
        const punch = a.punch;
        drawEmoji(
          ctx,
          l.inst,
          x + size * 0.48,
          y + size * 0.22 - punch * 6,
          size * 0.5,
          rot - punch * 0.4,
          1 + punch * 0.4,
          1 + punch * 0.4
        );
      });
    };

    const drawPlay = (ctx: CanvasRenderingContext2D, g: Geometry, run: Run, cache: StaticCache) => {
      const fx = fxRef.current;
      const { lanesLeft, lanesW, laneW, lineY, fieldTop, h } = g;
      const t = run.songTime;
      const fieldCx = lanesLeft + lanesW / 2;
      const fieldCy = (fieldTop + lineY) / 2;

      // 軌道
      if (cache.field) ctx.drawImage(cache.field, lanesLeft, fieldTop, lanesW, h - fieldTop);
      for (let lane = 0; lane < LANE_COUNT; lane++) {
        const flash = fx.laneFlash[lane];
        if (flash <= 0) continue;
        ctx.globalAlpha = flash * 0.35;
        ctx.fillStyle = LANES[lane].color;
        ctx.fillRect(lanesLeft + lane * laneW, fieldTop, laneW, lineY - fieldTop);
      }
      ctx.globalAlpha = 1;

      // 大型半透明 combo
      if (run.state.combo >= 3) {
        ctx.fillStyle = "rgba(255,255,255,0.16)";
        ctx.textAlign = "center";
        ctx.textBaseline = "middle";
        ctx.font = `900 72px ${FONT}`;
        ctx.fillText(String(run.state.combo), fieldCx, fieldCy - 10);
        ctx.font = `900 20px ${FONT}`;
        ctx.fillText("COMBO", fieldCx, fieldCy + 38);
      }

      // 音符：跳過前面已經處理完的，後面還沒出現的也不用看
      const notes = run.state.notes;
      while (run.drawFrom < notes.length) {
        const ns = notes[run.drawFrom];
        if (ns.head === null || ns.holding || t <= ns.note.endTime + PAST_SEC) break;
        run.drawFrom++;
      }
      const noteR = Math.min(30, laneW * 0.28);
      ctx.save();
      ctx.beginPath();
      ctx.rect(lanesLeft, fieldTop, lanesW, h - fieldTop);
      ctx.clip();
      for (let i = run.drawFrom; i < notes.length; i++) {
        const ns = notes[i];
        const n = ns.note;
        if (n.time - run.approach > t) break;
        if (t > n.endTime + PAST_SEC) continue;
        const hitDone = ns.head !== null && ns.head !== "miss" && !ns.holding;
        if (hitDone) continue;
        const missed = ns.head === "miss" || ns.tail === "miss";
        const color = LANES[n.lane].color;
        const x = laneX(g, n.lane);
        let headY = noteY(n.time, t, run.approach, fieldTop, lineY);
        if (ns.holding) headY = lineY;

        // 合奏星：跟要一起按的那顆用一條亮線連起來
        if (n.pairId !== undefined && n.pairId > n.id && ns.head === null) {
          const other = notes[n.pairId];
          if (other && other.note.id === n.pairId && other.head === null) {
            ctx.strokeStyle = "rgba(255,255,255,0.85)";
            ctx.lineWidth = 7;
            ctx.lineCap = "round";
            ctx.beginPath();
            ctx.moveTo(x, headY);
            ctx.lineTo(laneX(g, other.note.lane), headY);
            ctx.stroke();
          }
        }

        ctx.globalAlpha = missed ? 0.3 : 1;
        if (n.type === "hold") {
          const tailY = Math.min(headY, noteY(n.endTime, t, run.approach, fieldTop, lineY));
          const bw = noteR * 0.9;
          ctx.fillStyle = ns.holding ? `${color}EE` : `${color}99`;
          ctx.beginPath();
          ctx.roundRect(x - bw / 2, tailY - bw / 2, bw, headY - tailY + bw / 2, bw / 2);
          ctx.fill();
          ctx.fillStyle = "rgba(255,255,255,0.55)";
          ctx.fillRect(x - 3, tailY, 6, headY - tailY);
        }
        // 光暈
        ctx.fillStyle = `${color}44`;
        ctx.beginPath();
        ctx.arc(x, headY, noteR * 1.35, 0, Math.PI * 2);
        ctx.fill();
        // 伴奏星是白底彩色邊，跟主旋律的星星分得出來
        const echo = n.role === "echo";
        starPath(ctx, x, headY, echo ? noteR * 0.85 : noteR);
        ctx.fillStyle = echo ? "#FFFFFF" : color;
        ctx.fill();
        ctx.lineWidth = echo ? 4 : 3;
        ctx.strokeStyle = echo ? color : "#FFFFFF";
        ctx.stroke();
        ctx.globalAlpha = 1;
      }
      ctx.restore();

      // 命中光圈
      for (const r of fx.rings) {
        const k = r.age / RING_LIFE;
        ctx.globalAlpha = 1 - k;
        ctx.strokeStyle = r.perfect ? "#FFE082" : "#FFFFFF";
        ctx.lineWidth = 5;
        ctx.beginPath();
        ctx.arc(laneX(g, r.lane), lineY, noteR * (1 + k * 1.2), 0, Math.PI * 2);
        ctx.stroke();
      }
      ctx.globalAlpha = 1;

      // 線下大圓按鈕
      LANES.forEach((l, lane) => {
        const x = laneX(g, lane);
        const held = laneHeld(lane, lanePointersRef.current, keyLanesRef.current);
        if (held) {
          ctx.fillStyle = `${l.color}66`;
          ctx.beginPath();
          ctx.arc(x, g.btnY, g.btnR * 1.35, 0, Math.PI * 2);
          ctx.fill();
        }
        ctx.fillStyle = held ? l.color : `${l.color}AA`;
        ctx.beginPath();
        ctx.arc(x, g.btnY, g.btnR, 0, Math.PI * 2);
        ctx.fill();
        ctx.lineWidth = 4;
        ctx.strokeStyle = held ? "#FFFFFF" : "rgba(255,255,255,0.6)";
        ctx.stroke();
        drawEmoji(ctx, l.inst, x, g.btnY + 1, g.btnR * 0.95);
      });

      // 判定飄字
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      fx.texts.forEach((tx, lane) => {
        if (tx.age >= TEXT_LIFE) return;
        const k = tx.age / TEXT_LIFE;
        const info = JUDGE_TEXT[tx.j];
        ctx.globalAlpha = 1 - k * k;
        ctx.font = `900 ${Math.min(30, laneW * 0.24)}px ${FONT}`;
        ctx.lineWidth = 5;
        ctx.strokeStyle = "rgba(0,0,0,0.45)";
        const y = lineY - 64 - k * 30;
        ctx.strokeText(info.text, laneX(g, lane), y);
        ctx.fillStyle = info.color;
        ctx.fillText(info.text, laneX(g, lane), y);
      });
      ctx.globalAlpha = 1;

      // 倒數
      const label = countdownLabel(t, run.chart);
      if (label) {
        const k = (t - (run.chart.firstNoteTime - 4 * run.chart.secPerBeat)) / run.chart.secPerBeat;
        const frac = k - Math.floor(k);
        const size = (label === "開始！" ? 64 : 96) * (1.25 - 0.25 * Math.min(1, frac * 3));
        ctx.font = `900 ${size}px ${FONT}`;
        ctx.lineWidth = 8;
        ctx.strokeStyle = "rgba(0,0,0,0.5)";
        ctx.strokeText(label, fieldCx, fieldCy);
        ctx.fillStyle = label === "開始！" ? "#FFE082" : "#FFFFFF";
        ctx.fillText(label, fieldCx, fieldCy);
      }
    };

    /** 歌名、進度條、熱度（避開左上的返回鍵）與右上的分數 */
    const drawHud = (ctx: CanvasRenderingContext2D, g: Geometry, run: Run) => {
      const hudCx = (g.hudLeft + g.hudRight) / 2;
      const barW = Math.max(40, g.hudRight - g.hudLeft);
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.font = `900 18px ${FONT}`;
      ctx.lineWidth = 4;
      ctx.strokeStyle = "rgba(0,0,0,0.35)";
      const title = `${run.song.emoji} ${run.song.title}`;
      ctx.strokeText(title, hudCx, 30);
      ctx.fillStyle = "#FFFFFF";
      ctx.fillText(title, hudCx, 30);
      ctx.fillStyle = "rgba(255,255,255,0.25)";
      ctx.beginPath();
      ctx.roundRect(g.hudLeft, 50, barW, 10, 5);
      ctx.fill();
      ctx.fillStyle = "#FFE082";
      ctx.beginPath();
      ctx.roundRect(g.hudLeft, 50, Math.max(10, barW * songProgress(run.songTime, run.chart)), 10, 5);
      ctx.fill();
      // 熱度：直向置中；並排時靠左，右邊留給分數
      const level = heatLevel(fxRef.current.heat);
      const flameX = g.side ? g.hudLeft + 10 : hudCx - (level - 1) * 11;
      for (let i = 0; i < level; i++) drawEmoji(ctx, "🔥", flameX + i * 22, 78, 17);

      // 分數：直向在右上角；並排時右上角是音符出現的地方，改放進度條下面
      if (run.scoreShown !== run.state.score) {
        run.scoreShown = run.state.score;
        run.scoreText = run.state.score.toLocaleString();
      }
      const score = run.scoreText;
      const scoreX = g.side ? g.hudRight : g.w - 14;
      const scoreY = g.side ? 80 : 30;
      ctx.textAlign = "right";
      ctx.font = `900 20px ${FONT}`;
      ctx.strokeText(score, scoreX, scoreY);
      ctx.fillStyle = "#FFFFFF";
      ctx.fillText(score, scoreX, scoreY);
      if (!g.side) {
        ctx.font = `700 12px ${FONT}`;
        ctx.fillStyle = "rgba(255,255,255,0.8)";
        ctx.fillText("分數", scoreX, 52);
      }
      ctx.textAlign = "center";
    };

    const draw = (ctx: CanvasRenderingContext2D, g: Geometry) => {
      const fx = fxRef.current;
      const run = runRef.current;
      const sceneId = lookRef.current.scene;
      const cache = ensureCache(g, sceneId);
      const playing = run !== null && screenRef.current === "play";
      const beat = beatOf(run);
      ctx.setTransform(g.dpr, 0, 0, g.dpr, 0, 0);

      ctx.fillStyle = fieldColor(sceneId);
      ctx.fillRect(0, 0, g.w, g.h);
      if (cache.stage) ctx.drawImage(cache.stage, g.stage.x, g.stage.y, g.stage.w, g.stage.h);
      drawSceneFx(ctx, sceneId, g, fx.time);
      drawHeatFx(ctx, g, heatLevel(fx.heat), fx.time, beat);
      drawSparks(ctx, fx.sparks);
      if (playing) drawPlay(ctx, g, run, cache);
      drawBand(ctx, g, run, beat);

      for (const p of fx.particles) {
        ctx.globalAlpha = 1 - p.age / p.life;
        if (p.color) {
          ctx.font = `900 ${p.size}px ${FONT}`;
          ctx.textAlign = "center";
          ctx.textBaseline = "middle";
          ctx.fillStyle = p.color;
          ctx.fillText(p.glyph, p.x, p.y);
        } else {
          drawEmoji(ctx, p.glyph, p.x, p.y, p.size);
        }
      }
      ctx.globalAlpha = 1;

      if (playing) drawHud(ctx, g, run);

      if (fx.banner) {
        const k = fx.banner.age;
        const scale = k < 0.2 ? 0.6 + (k / 0.2) * 0.6 : 1.2 - Math.min(0.2, (k - 0.2) * 0.8);
        const bx = g.stage.x + g.stage.w / 2;
        const by = g.stage.y + Math.min(g.stage.h * 0.42, 150);
        ctx.globalAlpha = k > 0.8 ? Math.max(0, 1 - (k - 0.8) / 0.3) : 1;
        ctx.font = `900 ${Math.round(34 * scale)}px ${FONT}`;
        ctx.textAlign = "center";
        ctx.textBaseline = "middle";
        ctx.lineWidth = 6;
        ctx.strokeStyle = "#6A1B9A";
        ctx.strokeText(fx.banner.text, bx, by);
        ctx.fillStyle = "#FFE082";
        ctx.fillText(fx.banner.text, bx, by);
        ctx.globalAlpha = 1;
      }
    };

    (window as unknown as Record<string, unknown>).__debug = { runRef, fxRef, geomRef }; // __DEBUG__
    let last = 0;
    const loop = (now: number) => {
      const canvas = canvasRef.current;
      const ctx = canvas?.getContext("2d");
      const g = geomRef.current;
      const dt = last ? Math.min(0.05, (now - last) / 1000) : 0;
      last = now;
      update(dt);
      if (ctx && g) draw(ctx, g);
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
      // 選歌、結算畫面：點舞台上的動物會跳、會玩樂器
      if (onStage) pokeAnimal(nearestAnimal(g, x));
      return;
    }
    if (run.paused) return;
    e.preventDefault();
    // 軌道外：並排版面點舞台就算最近的那隻動物，其餘（寬螢幕兩側）算最近的那一軌
    const lane =
      laneAt(x, g.lanesLeft, g.lanesW, LANE_COUNT) ??
      (g.side && onStage ? nearestAnimal(g, x) : x < g.lanesLeft ? 0 : LANE_COUNT - 1);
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

  // ---------- UI ----------
  const rank = result ? rankFor(result.res.accuracy) : null;
  const next = nextUnlock(stars);
  const columnStyle = side ? { touchAction: "pan-y", width: SIDE_PANEL_W } : { touchAction: "pan-y" };
  const columnClass = `absolute z-20 overflow-y-auto pointer-events-none ${side ? "inset-y-0 right-0" : "inset-0"}`;

  const tapCollectible = (u: Unlock) => {
    audioManager.pop();
    if (!isUnlocked(u.id, stars)) {
      setCollectNote(
        u.kind === "scene"
          ? `再收集 ${u.stars - stars} 顆星星，就能換上「${u.name}」佈景`
          : `再收集 ${u.stars - stars} 顆星星，${u.name}就會來幫忙`
      );
      return;
    }
    if (u.kind === "scene") {
      saveScene(u.id);
      setCollectNote(`舞台換成「${u.name}」了`);
    } else {
      const i = guestEmojis.indexOf(u.emoji);
      if (i >= 0) jump(fxRef.current.guests[i], 34);
      audioManager.speak(u.name);
      setCollectNote(`${u.name}在後面幫忙跳舞`);
    }
  };

  return (
    <div
      className="fixed inset-0 bg-[#1A1440] select-none"
      style={{ touchAction: "none", WebkitTouchCallout: "none" }}
      onContextMenu={(e) => e.preventDefault()}
    >
      <div ref={wrapperRef} className="absolute inset-0">
        <canvas
          ref={canvasRef}
          className="absolute inset-0 w-full h-full"
          onPointerDown={onPointerDown}
          onPointerUp={onPointerUp}
          onPointerCancel={onPointerUp}
          onLostPointerCapture={onPointerUp}
        />
      </div>

      {/* 選歌：空出舞台的部分讓點擊穿過去，可以點動物玩 */}
      {screen === "select" && (
        <>
          <h1 className="absolute left-0 top-0 z-10 pointer-events-none pl-20 pr-4 pt-6 text-3xl font-black text-white drop-shadow-[0_2px_4px_rgba(0,0,0,0.6)]">
            🎶 動物樂團
          </h1>
          <div className={columnClass} style={columnStyle}>
            {!side && <div style={{ height: "max(200px, 34dvh)" }} />}
            <div
              className={`pointer-events-auto bg-[#1A1440]/95 px-4 pt-5 pb-10 ${
                side ? "min-h-full rounded-l-3xl" : "min-h-[66dvh] rounded-t-3xl"
              }`}
            >
              <div className="mx-auto max-w-xl">
                <div className="grid grid-cols-3 gap-2">
                  {DIFFICULTY_ORDER.map((d) => {
                    const cfg = DIFFICULTIES[d];
                    const on = d === difficulty;
                    return (
                      <button
                        key={d}
                        type="button"
                        aria-pressed={on}
                        onClick={() => {
                          setDifficulty(d);
                          audioManager.pop();
                        }}
                        className={`rounded-2xl py-3 text-xl font-black whitespace-nowrap transition-transform active:scale-95 ${
                          on
                            ? "bg-[#26A69A] text-white ring-4 ring-white/80 shadow-lg"
                            : "bg-white/10 text-white/70"
                        }`}
                      >
                        {cfg.emoji} {cfg.label}
                      </button>
                    );
                  })}
                </div>
                <p className="mt-3 text-center text-sm font-bold text-white/70">{DIFFICULTIES[difficulty].hint}</p>

                {/* 收集：星星總數解鎖佈景和來幫忙的朋友 */}
                <div className="mt-4 rounded-2xl bg-white/10 p-3">
                  <div className="flex items-center gap-2 font-black text-white">
                    <span className="text-lg whitespace-nowrap" aria-label={`一共 ${stars} 顆星星`}>
                      <span className="text-[#FFC107]">★</span> {stars}
                    </span>
                    <div className="h-3 flex-1 overflow-hidden rounded-full bg-white/15">
                      <div
                        className="h-full rounded-full bg-[#FFC107] transition-[width] duration-500"
                        style={{ width: `${Math.round(unlockProgress(stars) * 100)}%` }}
                      />
                    </div>
                    <span className="text-sm whitespace-nowrap text-white/80">
                      {next ? `${next.emoji} ★${next.stars}` : "收集完成 🎉"}
                    </span>
                  </div>
                  {[SCENES, GUESTS].map((group, gi) => (
                    <div key={gi} className="mt-2 flex items-center gap-2">
                      <span className="w-9 shrink-0 text-xs font-black text-white/60">{gi === 0 ? "佈景" : "朋友"}</span>
                      {group.map((u) => {
                        const open = isUnlocked(u.id, stars);
                        const on = u.kind === "scene" && u.id === scene;
                        return (
                          <button
                            key={u.id}
                            type="button"
                            aria-label={open ? u.name : `${u.name}（要 ${u.stars} 顆星星）`}
                            aria-pressed={u.kind === "scene" ? on : undefined}
                            onClick={() => tapCollectible(u)}
                            className={`relative flex h-12 w-12 items-center justify-center rounded-xl text-2xl transition-transform active:scale-90 ${
                              on ? "bg-[#26A69A] ring-2 ring-white" : "bg-white/10"
                            }`}
                          >
                            <span className={open ? "" : "opacity-25 grayscale"}>{u.emoji}</span>
                            {!open && (
                              <span className="absolute inset-x-0 bottom-0.5 text-center text-[10px] font-black leading-none text-[#FFC107]">
                                ★{u.stars}
                              </span>
                            )}
                          </button>
                        );
                      })}
                    </div>
                  ))}
                  {collectNote && <p className="mt-2 text-center text-sm font-bold text-white/80">{collectNote}</p>}
                </div>

                <div className="mt-4 grid grid-cols-2 sm:grid-cols-3 gap-3">
                  {ALL_SONGS.map((song) => {
                    const rec = best[bestKey(song.id, difficulty)];
                    return (
                      <button
                        key={song.id}
                        type="button"
                        onClick={() => void startSong(song, difficulty)}
                        className="rounded-3xl bg-white/95 p-3 shadow-lg flex flex-col items-center gap-1 active:scale-95 transition-transform"
                      >
                        <span className="text-5xl leading-none">{song.emoji}</span>
                        <span className="mt-1 text-lg font-black text-[#4A3B8F] text-center leading-tight">
                          {song.title}
                        </span>
                        <span className="text-xl tracking-wider" aria-label={`最佳 ${rec?.stars ?? 0} 顆星`}>
                          {[0, 1, 2].map((i) => (
                            <span key={i} className={rec && i < rec.stars ? "text-[#FFC107]" : "text-gray-300"}>
                              ★
                            </span>
                          ))}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>
          </div>
        </>
      )}

      {/* 遊玩中的暫停鍵：小小一顆放在舞台角落（並排時在返回鍵下面），離按鈕遠遠的 */}
      {screen === "play" && !paused && (
        <button
          type="button"
          aria-label="暫停"
          onClick={pauseRun}
          className="absolute z-10 flex h-10 w-10 items-center justify-center rounded-full bg-black/30 text-lg text-white/80 active:scale-90 transition-transform"
          style={side ? { top: 84, left: 24 } : { top: 66, right: 10 }}
        >
          ⏸
        </button>
      )}

      {/* 暫停 */}
      {screen === "play" && paused && (
        <div className="absolute inset-0 z-30 flex flex-col items-center justify-center gap-5 bg-black/65">
          <div className="text-3xl font-black text-white">休息一下 😴</div>
          <button
            type="button"
            onClick={() => void resumeRun()}
            className="rounded-full bg-[#26A69A] px-10 py-5 text-3xl font-black text-white shadow-xl active:scale-95 transition-transform animate-bounce-in"
          >
            ▶ 繼續
          </button>
          <button
            type="button"
            onClick={() => void quitRun()}
            className="rounded-full bg-white/15 px-7 py-3 text-xl font-black text-white active:scale-95 transition-transform"
          >
            🎵 換一首
          </button>
        </div>
      )}

      {/* 結算 */}
      {screen === "result" && result && rank && (
        <div className={columnClass} style={columnStyle}>
          {!side && <div style={{ height: "max(150px, calc(34dvh - 20px))" }} />}
          <div
            className={`pointer-events-auto mx-auto w-[min(92vw,420px)] max-w-[calc(100%-16px)] rounded-3xl bg-white p-6 shadow-2xl animate-bounce-in text-center ${
              side ? "my-3" : "mb-10"
            }`}
          >
            <div className="text-lg font-black text-[#4A3B8F]">
              {result.song.emoji} {result.song.title} · {DIFFICULTIES[result.difficulty].emoji}{" "}
              {DIFFICULTIES[result.difficulty].label}
            </div>
            <div className="mt-2 flex justify-center gap-2">
              {[0, 1, 2].map((i) => (
                <span
                  key={i}
                  className={`text-6xl leading-none ${i < result.res.stars ? "animate-bounce-in text-[#FFC107]" : "text-gray-200"}`}
                  style={
                    i < result.res.stars
                      ? { animationDelay: `${0.5 + i * 0.35}s`, animationFillMode: "both" }
                      : undefined
                  }
                >
                  ★
                </span>
              ))}
            </div>
            <div className="mt-3 text-3xl font-black text-[#26A69A]">
              {rank.rank} · {rank.title}
            </div>
            {result.res.fullCombo && (
              <div className="mt-1 text-xl font-black text-[#FF69B4]">全部連擊 🎉</div>
            )}
            <div className="mt-3 text-4xl font-black text-gray-700">
              {result.res.score.toLocaleString()}
              <span className="ml-1 text-base text-gray-400">分</span>
            </div>
            {result.newBest && <div className="text-sm font-black text-[#FFB300]">新紀錄！🏆</div>}
            <div className="mt-2 text-base font-bold text-gray-500">最大連擊 {result.res.maxCombo}</div>
            <div className="mt-3 grid grid-cols-3 gap-2 text-sm font-black">
              <div className="rounded-2xl bg-[#FFF8E1] py-2 text-[#F9A825]">
                超棒！<div className="text-xl">{result.res.counts.perfect}</div>
              </div>
              <div className="rounded-2xl bg-[#F1F8E9] py-2 text-[#7CB342]">
                不錯！<div className="text-xl">{result.res.counts.good}</div>
              </div>
              <div className="rounded-2xl bg-[#ECEFF1] py-2 text-[#78909C]">
                差一點<div className="text-xl">{result.res.counts.miss}</div>
              </div>
            </div>
            {result.unlocks.length > 0 ? (
              <div
                className="mt-4 rounded-2xl bg-[#FFF3E0] p-3 animate-bounce-in"
                style={{ animationDelay: "1.7s", animationFillMode: "both" }}
              >
                <div className="text-sm font-black text-[#EF6C00]">
                  🎁 一共 {result.totalStars} 顆星星，有新東西！
                </div>
                <div className="mt-1 flex justify-center gap-4">
                  {result.unlocks.map((u) => (
                    <div key={u.id}>
                      <div className="text-4xl leading-tight">{u.emoji}</div>
                      <div className="text-sm font-black text-[#5D4037]">
                        {u.kind === "scene" ? `新佈景「${u.name}」` : `${u.name}來幫忙了`}
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            ) : (
              <div className="mt-3 text-sm font-bold text-gray-400">
                一共 <span className="text-[#FFB300]">★</span> {result.totalStars}
                {next && `　再 ${next.stars - result.totalStars} 顆：${next.emoji} ${next.name}`}
              </div>
            )}
            <div className="mt-5 grid grid-cols-2 gap-3">
              <button
                type="button"
                onClick={() => void startSong(result.song, result.difficulty)}
                className="rounded-2xl bg-[#26A69A] py-3 text-xl font-black text-white shadow active:scale-95 transition-transform"
              >
                🔁 再一次
              </button>
              <button
                type="button"
                onClick={() => {
                  audioManager.pop();
                  fxRef.current.heat = 0;
                  goScreen("select");
                }}
                className="rounded-2xl bg-[#7E57C2] py-3 text-xl font-black text-white shadow active:scale-95 transition-transform"
              >
                🎵 換一首
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
