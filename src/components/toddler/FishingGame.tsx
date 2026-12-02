"use client";

import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from "react";
import { audioManager } from "@/lib/audio/AudioManager";
import { useSettings } from "@/lib/settings/SettingsContext";
import {
  CATCH_TYPES,
  REEL_TURNS_NEEDED,
  getCatchType,
  pokeSwimmer,
  swimmerAt,
  tapReel,
  type CatchKind,
  type CatchType,
} from "@/lib/fishing/fishingLogic";
import { BAITS, baitFavor, eitherFavor, getBait, newlyUnlocked, type Bait } from "@/lib/fishing/bait";
import { DEX_TYPES, dexCount, recordCatch } from "@/lib/fishing/fishDex";
import { sizeClass, sizeText, sizeWord } from "@/lib/fishing/fishSize";
import {
  applyCatchInfo,
  createTaskFor,
  isTaskDone,
  taskFavor,
  taskPossible,
  taskText,
  taskWantsBig,
  type FishingTask,
} from "@/lib/fishing/fishingTasks";
import { computeLayout, junkSlot, toPond, type PondLayout } from "@/lib/fishing/layout";
import {
  castHook,
  changeFish,
  createPond,
  hasBigFish,
  keepCatch,
  openTreasure,
  pondKinds,
  reelTo,
  releaseInto,
  spawnLucky,
  stepPond,
  throwBack,
  type Phase,
  type PondEnv,
  type PondEvent,
  type PondSim,
} from "@/lib/fishing/pondSim";
import { getScene, nextScene, pickScene, type SceneId } from "@/lib/fishing/scenes";
import { nextStreak, pickLucky } from "@/lib/fishing/streak";
import {
  bubbles,
  confetti,
  createWeather,
  exclaim,
  hearts,
  inkCloud,
  sparkles,
  splash,
  stepEffects,
  updateWeather,
} from "@/lib/fishing/effects";
import Aquarium from "./fishing/Aquarium";
import BaitDialog from "./fishing/BaitDialog";
import { BaitIcon, preloadBaitArt } from "./fishing/BaitIcon";
import BucketDialog, { type BucketFish } from "./fishing/BucketDialog";
import { CatchIcon, preloadCatchArt } from "./fishing/CatchIcon";
import ChoicePanel, { type Choice } from "./fishing/ChoicePanel";
import FishDexDialog from "./fishing/FishDexDialog";
import JunkPile, { type JunkItem } from "./fishing/JunkPile";
import Reel from "./fishing/Reel";
import StreakMeter from "./fishing/StreakMeter";
import TaskCard from "./fishing/TaskCard";
import { drawScene, type PondView } from "./fishing/drawScene";
import { dexStore, progressStore } from "./fishing/stores";

type Dialog = "none" | "bucket" | "dex" | "aquarium" | "bait";

/** 開場隨機 6～9 隻，之後每隔幾秒輪替 */
const initialCount = () => 6 + Math.floor(Math.random() * 4);
/** 點魚時的判定半徑（px） */
const POKE_RADIUS = 40;
/** 任務完成後隔多久出下一個（毫秒） */
const NEXT_TASK_DELAY = 2600;
/** 釣上來後沒選「收下 / 丟回去」，幾毫秒後自動收下 */
const AUTO_KEEP_MS = 6000;

/** 池塘正規化座標換成畫面上的點，直接放特效 */
const pondX = (l: PondLayout, x: number) => l.pond.x + x * l.pond.w;
const pondY = (l: PondLayout, y: number) => l.pond.y + y * l.pond.h;

const vibrate = (pattern: number | number[]) => {
  if (typeof navigator !== "undefined" && "vibrate" in navigator) navigator.vibrate(pattern);
};

export default function FishingGame() {
  const { settings } = useSettings();
  const wrapperRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const binRef = useRef<HTMLDivElement>(null);

  const [phase, setPhase] = useState<Phase>("idle");
  const [turns, setTurns] = useState(0);
  const [reelNeeded, setReelNeeded] = useState(REEL_TURNS_NEEDED);
  const [bucket, setBucket] = useState<BucketFish[]>([]);
  const [junkPile, setJunkPile] = useState<JunkItem[]>([]);
  const [recycled, setRecycled] = useState(0);
  const [binBounce, setBinBounce] = useState(0);
  const [dialog, setDialog] = useState<Dialog>("none");
  const dex = useSyncExternalStore(dexStore.subscribe, dexStore.get, dexStore.getServer);
  const progress = useSyncExternalStore(progressStore.subscribe, progressStore.get, progressStore.getServer);
  const [dexBounce, setDexBounce] = useState(0);
  const [baitBounce, setBaitBounce] = useState(0);
  const [task, setTask] = useState<FishingTask | null>(null);
  const [taskBounce, setTaskBounce] = useState(0);
  /** 連續釣到幾次（釣到垃圾從頭數） */
  const [streak, setStreak] = useState(0);
  const [sceneId, setSceneId] = useState<SceneId>("day");
  /** 釣上來、等小朋友決定要不要留下的那隻 */
  const [choice, setChoice] = useState<Choice | null>(null);
  const [layout, setLayout] = useState<PondLayout | null>(null);
  const [message, setMessage] = useState<{ text: string; icon?: CatchKind } | null>({ text: "點一下池塘就能丟竿 🎣" });

  // 每一格都在變的東西放在 ref，不經過 React
  const simRef = useRef<PondSim | null>(null);
  const layoutRef = useRef<PondLayout | null>(null);
  const dprRef = useRef(1);
  const envRef = useRef<PondEnv>({
    tipX: 0.7,
    tipY: 1,
    allowed: getScene("day").fish,
    bait: BAITS[0],
    bigBoost: false,
    rand: Math.random,
  });
  const viewRef = useRef<PondView>({
    scene: getScene("day"),
    effects: [],
    weather: [],
    flyX: 0,
    flyY: 0,
    bait: "worm",
  });
  const eventsRef = useRef<PondEvent[]>([]);
  const msgTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const taskTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const taskRef = useRef<FishingTask | null>(null);
  const junkPileRef = useRef<JunkItem[]>([]);
  const idRef = useRef(1);
  const streakRef = useRef(0);
  /** 用磁鐵餌時，垃圾在竿尖就湊滿連續獎勵，等落到草地宣布時再說 */
  const pendingLuckyRef = useRef(0);
  const tapReelRef = useRef(settings.fishingTapReel);

  const showMessage = useCallback((text: string, ms = 1800, icon?: CatchKind) => {
    setMessage({ text, icon });
    if (msgTimerRef.current) clearTimeout(msgTimerRef.current);
    msgTimerRef.current = setTimeout(() => setMessage(null), ms);
  }, []);

  /** 新游進來的魚偏好任務要的、喜歡現在這種餌的 */
  const syncFavor = useCallback(() => {
    const env = envRef.current;
    env.favor = eitherFavor(taskFavor(taskRef.current), baitFavor(env.bait));
    env.bigBoost = taskWantsBig(taskRef.current);
  }, []);

  const updateTask = useCallback(
    (t: FishingTask | null) => {
      taskRef.current = t;
      setTask(t);
      syncFavor();
    },
    [syncFavor]
  );

  const updateJunkPile = useCallback((pile: JunkItem[]) => {
    junkPileRef.current = pile;
    setJunkPile(pile);
  }, []);

  /** 依現在的進度與池裡的魚出一個新任務 */
  const newTask = useCallback((sim: PondSim, previous?: FishingTask["target"]) => {
    return createTaskFor({
      pondKinds: pondKinds(sim),
      previous,
      available: envRef.current.allowed,
      stars: progressStore.get().stars,
      bigInPond: hasBigFish(sim),
    });
  }, []);

  // 開場提示，幾秒後自動消失
  useEffect(() => {
    msgTimerRef.current = setTimeout(() => setMessage(null), 3000);
  }, []);

  useEffect(() => {
    audioManager.init();
    audioManager.setVolume(settings.volume);
  }, [settings.volume]);

  useEffect(() => {
    tapReelRef.current = settings.fishingTapReel;
  }, [settings.fishingTapReel]);

  useEffect(() => {
    preloadCatchArt(CATCH_TYPES.map((c) => c.kind));
    preloadBaitArt(BAITS.map((b) => b.id));
  }, []);

  // 換了餌：鉤子上掛的、來咬的魚、游進來的魚都跟著變
  useEffect(() => {
    const bait = getBait(progress.bait);
    envRef.current.bait = bait;
    viewRef.current.bait = bait.id;
    syncFavor();
  }, [progress.bait, syncFavor]);

  // 換場景或畫面大小改變：重新產生天氣粒子
  useEffect(() => {
    const scene = getScene(sceneId);
    viewRef.current.scene = scene;
    viewRef.current.weather = layout ? createWeather(scene.weather, layout.w, layout.h) : [];
  }, [sceneId, layout]);

  // ---------- 版面 ----------
  const handleResize = useCallback(() => {
    const wrapper = wrapperRef.current;
    const canvas = canvasRef.current;
    if (!wrapper || !canvas) return;
    const w = wrapper.clientWidth;
    const h = wrapper.clientHeight;
    if (w < 40 || h < 40) return;
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    const prev = layoutRef.current;
    if (prev && prev.w === w && prev.h === h && dprRef.current === dpr) return;
    canvas.width = Math.round(w * dpr);
    canvas.height = Math.round(h * dpr);
    dprRef.current = dpr;
    const next = computeLayout(w, h);
    layoutRef.current = next;
    const env = envRef.current;
    env.tipX = (next.rodTip.x - next.pond.x) / next.pond.w;
    env.tipY = (next.rodTip.y - next.pond.y) / next.pond.h;
    // 轉向時魚剛好掛在竿尖：鉤子跟著竿尖走
    const sim = simRef.current;
    if (sim && sim.phase === "landing" && sim.landing.stage === "show") {
      sim.hook.x = env.tipX;
      sim.hook.y = env.tipY;
    }
    setLayout(next);
    if (!simRef.current) {
      // 第一次量到畫面大小：隨機挑場景，放這種天氣會出現的魚
      const first = getScene(pickScene());
      viewRef.current.scene = first;
      env.allowed = first.fish;
      setSceneId(first.id);
      const created = createPond(initialCount(), first.fish);
      simRef.current = created;
      updateTask(newTask(created));
    }
  }, [newTask, updateTask]);

  // ---------- 釣到東西 ----------
  /**
   * 釣到東西：更新圖鑑和任務，挑一句最重要的話說。
   * 魚在竿尖掛著讓小朋友選的時候就算釣到（丟回去也算），垃圾在落到草地時算。
   * 回傳這一隻是不是破了體長紀錄。
   */
  const announceCatch = useCallback(
    (type: CatchType, cm: number | undefined, l: PondLayout, luckyStreak = 0): boolean => {
      const effects = viewRef.current.effects;
      let msg: string;
      let say: string;
      let isRecord = false;
      let completed = false;
      if (type.isJunk) {
        msg = `撿到${type.label}！拖到回收桶 ♻️`;
        say = `撿到${type.label}`;
        audioManager.bubble();
      } else {
        const word = sizeWord(sizeClass(type.kind, cm));
        msg = `釣到${word}${type.label}了！`;
        say = `是${word}${type.label}！`;
        audioManager.success();

        const upd = recordCatch(dexStore.get(), type.kind, cm);
        dexStore.set(upd.dex);
        isRecord = upd.isRecord;
        if (upd.isRecord && cm !== undefined) {
          msg = `新紀錄！${type.label} ${sizeText(cm)} 🏆`;
          say += "新紀錄！";
        }
        if (upd.newMedal) {
          msg = `好大的${type.label}！拿到大魚獎章 🏅`;
          setDexBounce((n) => n + 1);
          effects.push(...confetti(l.w, 40));
        }
        if (upd.isNew) {
          msg = `新發現！${type.label}放進圖鑑了`;
          setDexBounce((n) => n + 1);
          audioManager.chime();
        }
        if (type.kind === "treasure") {
          msg = "撿到寶箱！打開看看裡面有什麼 🔓";
          say = "哇！是寶箱！";
          effects.push(...confetti(l.w, 70));
        } else if (type.isRare) {
          msg = `哇！稀有的${type.label}！🌟`;
          say = `哇！是${type.label}！`;
          effects.push(...confetti(l.w, 70));
          audioManager.chime();
        }
        completed = upd.justCompleted;
        if (upd.justCompleted) {
          msg = "圖鑑全部收集完成！你是釣魚高手 🏆";
          say += "圖鑑全部收集完成了！";
          effects.push(...confetti(l.w, 140));
          audioManager.playFile("/sounds/feedback/clap.mp3");
        }
      }

      // 連續釣到的獎勵：一隻稀有朋友從池邊游進來，亮晶晶的
      const sim = simRef.current;
      if (luckyStreak > 0 && sim) {
        const lucky = spawnLucky(sim, pickLucky(pondKinds(sim)));
        const label = getCatchType(lucky.kind).label;
        const lx = pondX(l, lucky.x);
        const ly = pondY(l, lucky.y);
        effects.push(...sparkles(lx, ly, 12), ...splash(lx, ly, 0.8), ...confetti(l.w, 40));
        audioManager.chime();
        if (!completed) {
          msg =
            lucky.kind === "treasure"
              ? `連續釣到 ${luckyStreak} 次！池底多了一個寶箱 🌈`
              : `連續釣到 ${luckyStreak} 次！${label}游進來了 🌈`;
          say += `連續釣到${luckyStreak}次！`;
        }
      }

      const t = taskRef.current;
      if (t) {
        const nt = applyCatchInfo(t, { kind: type.kind, cm });
        if (nt !== t) {
          updateTask(nt);
          setTaskBounce((n) => n + 1);
          if (isTaskDone(nt)) {
            // 完成一個任務拿一顆星星，星星夠了會解鎖新的餌
            const before = progressStore.get();
            const stars = before.stars + 1;
            progressStore.set({ ...before, stars });
            const unlocked = newlyUnlocked(before.stars, stars);
            msg = `任務完成！${taskText(nt)}，拿到一顆星星 ⭐`;
            say += "任務完成！";
            effects.push(...confetti(l.w, 50));
            audioManager.playFile("/sounds/feedback/clap.mp3");
            if (taskTimerRef.current) clearTimeout(taskTimerRef.current);
            taskTimerRef.current = setTimeout(() => {
              const sim = simRef.current;
              if (!sim) return;
              const next = newTask(sim, nt.target);
              updateTask(next);
              setTaskBounce((n) => n + 1);
              if (unlocked.length > 0) {
                const bait = unlocked[unlocked.length - 1];
                setBaitBounce((n) => n + 1);
                audioManager.chime();
                showMessage(`拿到新的餌：${bait.label}！點餌盒換換看 🎁`, 3600);
                audioManager.speak(`拿到新的餌，${bait.label}。${bait.hint}`);
              } else {
                showMessage(`新任務：${taskText(next)} 🎯`, 2500);
                audioManager.speak(taskText(next));
              }
            }, NEXT_TASK_DELAY);
          }
        }
      }

      showMessage(msg, 2400, type.kind);
      audioManager.speak(say);
      return isRecord;
    },
    [newTask, showMessage, updateTask]
  );

  /** 把模擬這一步發生的事變成畫面、聲音和訊息 */
  const handleEvents = useCallback(() => {
    const events = eventsRef.current;
    const sim = simRef.current;
    const l = layoutRef.current;
    if (events.length === 0 || !sim || !l) {
      events.length = 0;
      return;
    }
    const effects = viewRef.current.effects;
    const hx = pondX(l, sim.hook.x);
    const hy = pondY(l, sim.hook.y);
    for (let i = 0; i < events.length; i++) {
      const ev = events[i];
      if (ev.type === "sparkle") {
        effects.push(...sparkles(pondX(l, ev.swimmer.x), pondY(l, ev.swimmer.y), 1));
        continue;
      }
      if (ev.type === "landed") {
        effects.push(...splash(hx, hy, 0.7));
        audioManager.bubble();
        setPhase("waiting");
        continue;
      }
      const type = getCatchType(ev.swimmer.kind);
      if (ev.type === "interest") {
        effects.push(...hearts(pondX(l, ev.swimmer.x), pondY(l, ev.swimmer.y) - 22));
      } else if (ev.type === "bite") {
        setReelNeeded(type.reelTurns);
        setTurns(0);
        setPhase("hooked");
        // 浮標被拉下去、濺起水花、跳出「！」、手機震一下
        effects.push(...splash(hx, hy, 1.2), exclaim(hx, hy - 56));
        if (type.reaction === "ink") effects.push(...inkCloud(hx, hy));
        if (type.reaction === "strong") {
          vibrate([120, 60, 180]);
          showMessage(`好大的力氣！要轉 ${type.reelTurns} 圈 💪`, 3200);
        } else {
          vibrate(150);
          const how = tapReelRef.current ? "轉轉或點點輪子" : "手指在輪子上畫圈圈";
          showMessage(`上鉤了！${how} 🔄`, 3000);
        }
        audioManager.pop();
        audioManager.ding();
      } else if (ev.type === "turn") {
        // 每捲完一圈：魚掙扎一下
        setTurns(sim.reelTurns);
        audioManager.pop();
        effects.push(...splash(hx, hy, 0.5));
        if (type.reaction === "strong") vibrate(60);
        else if (type.reaction === "ink") effects.push(...inkCloud(hx, hy).slice(0, 3));
      } else if (ev.type === "reeled") {
        setPhase("landing");
        audioManager.ding();
      } else if (ev.type === "tip") {
        // 連續釣到幾次（寶箱在這裡算一次，打開後裡面的東西不再算）
        const st = nextStreak(streakRef.current, type.kind, envRef.current.bait);
        streakRef.current = st.streak;
        setStreak(st.streak);
        const lucky = st.reward ? st.streak : 0;
        if (type.isJunk) {
          pendingLuckyRef.current = lucky;
          // 垃圾直接飛到回收桶旁邊的草地
          const slot = junkSlot(l, junkPileRef.current.length);
          viewRef.current.flyX = slot.x;
          viewRef.current.flyY = slot.y;
          keepCatch(sim);
        } else {
          // 魚掛在竿尖，讓小朋友選要收下還是丟回去
          const isRecord = announceCatch(type, ev.swimmer.cm, l, lucky);
          setChoice({ kind: type.kind, cm: ev.swimmer.cm, isRecord });
        }
      } else if (ev.type === "kept") {
        if (type.isJunk) {
          updateJunkPile([...junkPileRef.current, { id: idRef.current++, kind: type.kind }]);
          announceCatch(type, undefined, l, pendingLuckyRef.current);
          pendingLuckyRef.current = 0;
        } else {
          const fish: BucketFish = { id: idRef.current++, kind: type.kind, cm: ev.swimmer.cm };
          setBucket((prev) => [...prev, fish]);
          audioManager.pop();
          showMessage("放進水桶囉", 1400, type.kind);
        }
        setTurns(0);
        setPhase("idle");
      } else if (ev.type === "returned") {
        const x = pondX(l, ev.swimmer.x);
        const y = pondY(l, ev.swimmer.y);
        effects.push(...splash(x, y, 1.2), ...bubbles(x, y, 6));
        audioManager.bubble();
        showMessage(`掰掰${type.label}！游回去囉 👋`, 2000);
        audioManager.speak(`掰掰，${type.label}`);
        setTurns(0);
        setPhase("idle");
      }
    }
    events.length = 0;
  }, [announceCatch, showMessage, updateJunkPile]);

  // ---------- 操作：丟竿（直接點池塘） ----------
  const onCanvasPointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const l = layoutRef.current;
    const sim = simRef.current;
    if (!l || !sim) return;
    const rect = e.currentTarget.getBoundingClientRect();
    const px = e.clientX - rect.left;
    const py = e.clientY - rect.top;
    // 只有點在池塘裡才有反應
    const at = toPond(l, px, py);
    if (!at) return;

    // 點到魚：牠會跳一下、吐泡泡（正在咬餌 / 上鉤的那隻不算）
    const poked = swimmerAt(
      sim.swimmers.filter((s) => s !== sim.attracted && s !== sim.hooked),
      at.x,
      at.y,
      POKE_RADIUS / l.pond.h,
      l.pond.w / l.pond.h
    );
    if (poked && pokeSwimmer(poked)) {
      viewRef.current.effects.push(...bubbles(px, py, 6));
      audioManager.bubble();
      // 丟竿時已經有音效，只有沒在丟竿時才唸名字
      if (sim.phase !== "idle") audioManager.speak(getCatchType(poked.kind).label);
    }

    if (castHook(sim, at.x, at.y, envRef.current)) {
      setTurns(0);
      setMessage(null);
      setPhase("casting");
      audioManager.whoosh();
    }
  };

  // ---------- 操作：手指在捲線輪上畫圈（或連點） ----------
  const onSpin = useCallback(
    (delta: number | "tap") => {
      const sim = simRef.current;
      if (!sim) return 0;
      reelTo(sim, delta === "tap" ? tapReel(sim.reelAccum) : sim.reelAccum + delta, eventsRef.current);
      handleEvents();
      return sim.reelAccum;
    },
    [handleEvents]
  );

  // ---------- 釣上來後：收下或丟回去（寶箱要先打開） ----------
  const decide = useCallback(
    (action: "keep" | "throw" | "open") => {
      const l = layoutRef.current;
      const sim = simRef.current;
      if (!l || !sim || !sim.hooked || sim.phase !== "landing" || sim.landing.stage !== "show") return;
      const view = viewRef.current;
      if (action === "open") {
        // 寶箱打開：變成裡面的東西，魚照樣選收下或丟回去，垃圾直接飛到草地
        const type = openTreasure(sim);
        if (!type) return;
        view.effects.push(...sparkles(l.rodTip.x, l.rodTip.y + 20, 14), ...confetti(l.w, 40));
        audioManager.chime();
        if (type.isJunk) {
          setChoice(null);
          const slot = junkSlot(l, junkPileRef.current.length);
          view.flyX = slot.x;
          view.flyY = slot.y;
          keepCatch(sim);
          showMessage(`寶箱裡是${type.label}…`, 1400, type.kind);
          audioManager.speak(`寶箱裡是${type.label}`);
        } else {
          const isRecord = announceCatch(type, sim.hooked.cm, l);
          showMessage(`寶箱裡是${type.label}！`, 2400, type.kind);
          setChoice({ kind: type.kind, cm: sim.hooked.cm, isRecord });
        }
        return;
      }
      setChoice(null);
      audioManager.whoosh();
      if (action === "keep") {
        view.flyX = l.bucket.x;
        view.flyY = l.bucket.y - 30;
        keepCatch(sim);
      } else {
        throwBack(sim);
      }
    },
    [announceCatch, showMessage]
  );

  // 小朋友沒選的話，過一陣子自動收下（寶箱自動打開），遊戲不會卡住
  useEffect(() => {
    if (!choice) return;
    const id = setTimeout(() => decide(choice.kind === "treasure" ? "open" : "keep"), AUTO_KEEP_MS);
    return () => clearTimeout(id);
  }, [choice, decide]);

  // ---------- 水桶：放生 ----------
  const releaseFish = (kind: CatchKind) => {
    const sim = simRef.current;
    const l = layoutRef.current;
    const i = bucket.findLastIndex((f) => f.kind === kind);
    if (!sim || !l || i < 0) return;
    const fish = bucket[i];
    setBucket(bucket.filter((f) => f.id !== fish.id));
    const s = releaseInto(sim, fish.kind, fish.cm);
    const x = pondX(l, s.x);
    const y = pondY(l, s.y);
    viewRef.current.effects.push(...splash(x, y, 1.1), ...bubbles(x, y, 6));
    const type = getCatchType(kind);
    setDialog("none");
    audioManager.bubble();
    showMessage(`掰掰${type.label}！游回池塘囉 👋`, 2200);
    audioManager.speak(`掰掰，${type.label}`);
  };

  // ---------- 垃圾：拖到回收桶 ----------
  const recycleJunk = useCallback(
    (id: number) => {
      updateJunkPile(junkPileRef.current.filter((j) => j.id !== id));
      setRecycled((n) => n + 1);
      setBinBounce((n) => n + 1);
      audioManager.ding();
      showMessage("回收好了！池塘更乾淨了 ♻️", 2000);
      audioManager.speak("回收好了");
    },
    [showMessage, updateJunkPile]
  );

  // ---------- 餌盒 ----------
  const pickBait = (bait: Bait) => {
    progressStore.set({ ...progressStore.get(), bait: bait.id });
    setDialog("none");
    audioManager.pop();
    showMessage(`換成${bait.label}！${bait.hint}`, 2600);
    audioManager.speak(`${bait.label}。${bait.hint}`);
  };

  const lockedBait = (bait: Bait) => {
    const more = bait.stars - progress.stars;
    audioManager.bubble();
    audioManager.speak(`再完成${more}個任務，就可以用${bait.label}`);
  };

  // ---------- 主迴圈 ----------
  useEffect(() => {
    handleResize();
    const wrapper = wrapperRef.current;
    if (!wrapper) return;
    const ro = new ResizeObserver(() => handleResize());
    ro.observe(wrapper);

    let ctx: CanvasRenderingContext2D | null = null;
    let last = 0;
    let anim = 0;
    const loop = (now: number) => {
      const canvas = canvasRef.current;
      if (!ctx && canvas) ctx = canvas.getContext("2d");
      const l = layoutRef.current;
      const sim = simRef.current;
      if (ctx && l && sim) {
        const dt = last ? Math.min(0.05, (now - last) / 1000) : 0;
        last = now;
        const view = viewRef.current;
        stepPond(sim, dt, envRef.current, eventsRef.current);
        handleEvents();
        // 下雨：水面上到處冒小漣漪
        if (view.scene.weather === "rain" && Math.random() < dt * 8) {
          view.effects.push(...splash(pondX(l, Math.random()), pondY(l, Math.random()), 0.3));
        }
        stepEffects(view.effects, dt);
        updateWeather(view.weather, view.scene.weather, dt, l.w, l.h);
        drawScene(ctx, l, dprRef.current, sim, view);
      }
      anim = requestAnimationFrame(loop);
    };
    anim = requestAnimationFrame(loop);

    // 切到背景：畫面本來就會停，語音也停掉；回來時不要把離開的時間算進去
    const onVisibility = () => {
      if (!document.hidden) {
        last = 0;
        return;
      }
      if ("speechSynthesis" in window) window.speechSynthesis.cancel();
    };
    document.addEventListener("visibilitychange", onVisibility);

    return () => {
      ro.disconnect();
      cancelAnimationFrame(anim);
      document.removeEventListener("visibilitychange", onVisibility);
      if (msgTimerRef.current) clearTimeout(msgTimerRef.current);
      if (taskTimerRef.current) clearTimeout(taskTimerRef.current);
    };
  }, [handleResize, handleEvents]);

  // ---------- UI ----------
  const scene = getScene(sceneId);
  const found = dexCount(dex);
  const landscape = layout?.landscape ?? false;
  /** 窄螢幕：圖鑑按鈕縮成一顆方的，任務卡才放得下 */
  const narrow = !!layout && layout.w < 400;
  /** 任務卡夾在圖鑑按鈕和換場景按鈕中間，最寬只能這麼寬 */
  const taskMaxWidth = layout ? Math.min(240, layout.w - 80 - (narrow ? 136 : 186) - 8) : 160;
  /** 橫向時捲線輪出現在草地上，水桶、餌盒、垃圾先讓開 */
  const sideHidden = landscape && phase === "hooked";

  const changeScene = () => {
    const sim = simRef.current;
    if (!sim) return;
    const next = getScene(nextScene(sceneId));
    viewRef.current.scene = next;
    envRef.current.allowed = next.fish;
    setSceneId(next.id);
    audioManager.chime();
    // 不屬於這種天氣的魚游走，換一批這種天氣的魚游進來
    changeFish(sim, envRef.current);
    // 任務要的魚這種天氣不會出現，就換一個做得到的任務
    const t = taskRef.current;
    if (t && !isTaskDone(t) && !taskPossible(t, next.fish)) {
      const nt = newTask(sim, t.target);
      updateTask(nt);
      setTaskBounce((n) => n + 1);
      showMessage(`${next.emoji} 變成${next.label}了！新任務：${taskText(nt)}`, 2600);
      audioManager.speak(`${next.label}。新任務，${taskText(nt)}`);
      return;
    }
    showMessage(`${next.emoji} 變成${next.label}了`, 1600);
    audioManager.speak(next.label);
  };

  return (
    <div className="fixed inset-0" style={{ touchAction: "none", background: scene.grass }}>
      <div ref={wrapperRef} className="absolute inset-0">
        <canvas
          ref={canvasRef}
          className={`absolute inset-0 w-full h-full ${phase === "idle" ? "cursor-crosshair" : ""}`}
          onPointerDown={onCanvasPointerDown}
        />
      </div>

      {/* 訊息 */}
      {message && (
        <div
          className="fixed z-30 pointer-events-none"
          style={{
            top: landscape ? 84 : 92,
            left: layout ? layout.centerX : "50%",
            transform: "translateX(-50%)",
            width: "max-content",
            maxWidth: layout ? Math.min(layout.w - 32, landscape ? layout.pond.w : layout.w) : "92vw",
          }}
        >
          <div
            key={message.text}
            className="bg-white/90 backdrop-blur rounded-2xl px-4 py-2 shadow-md text-lg font-black text-[#FF69B4] animate-bounce-in text-center flex items-center gap-1.5"
          >
            {message.icon && <CatchIcon kind={message.icon} size={32} />}
            {message.text}
          </div>
        </div>
      )}

      {/* 圖鑑 */}
      <button
        key={`dex-${dexBounce}`}
        type="button"
        aria-label="打開魚類圖鑑"
        onClick={() => {
          setDialog("dex");
          audioManager.pop();
        }}
        className={`fixed top-4 left-20 z-30 h-14 rounded-2xl bg-white/85 backdrop-blur shadow-md flex items-center justify-center active:scale-95 transition-transform select-none animate-bounce-in ${
          narrow ? "w-14 flex-col" : "px-3 gap-1.5"
        }`}
      >
        <span className={`leading-none ${narrow ? "text-2xl" : "text-3xl"}`}>📖</span>
        <span className={`font-black text-[#4FC3F7] ${narrow ? "text-xs leading-tight" : "text-lg"}`}>
          {found}/{DEX_TYPES.length}
        </span>
      </button>

      {/* 任務卡：點一下再唸一次 */}
      {task && (
        <TaskCard
          key={`task-${taskBounce}`}
          task={task}
          stars={progress.stars}
          maxWidth={taskMaxWidth}
          onSpeak={() => audioManager.speak(taskText(task))}
        />
      )}

      {/* 換場景 */}
      <button
        type="button"
        aria-label={`換場景，現在是${scene.label}`}
        onClick={changeScene}
        className="fixed top-4 right-4 z-30 w-14 h-14 rounded-full bg-white/85 backdrop-blur shadow-md text-3xl flex items-center justify-center active:scale-90 transition-transform select-none"
      >
        {scene.emoji}
      </button>

      {layout && (
        <>
          {/* 水桶（點一下看裡面有什麼） */}
          <button
            type="button"
            aria-label="看看水桶裡有什麼"
            onClick={() => {
              setDialog("bucket");
              audioManager.pop();
            }}
            className={`fixed z-20 flex flex-col items-center w-28 active:scale-95 transition-[transform,opacity] select-none ${
              sideHidden ? "opacity-0 pointer-events-none" : ""
            }`}
            style={{ left: layout.bucket.x - 46, top: layout.bucket.y - 28 }}
          >
            <div className="relative">
              <span className="text-7xl leading-none">🪣</span>
              <span className="absolute -top-1 -right-2 min-w-8 h-8 px-2 rounded-full bg-[#FFB74D] text-white text-lg font-black flex items-center justify-center shadow">
                {bucket.length}
              </span>
            </div>
            <div className="mt-1 flex flex-wrap justify-center gap-0.5 max-w-28 min-h-6">
              {bucket.slice(-8).map((f) => (
                <CatchIcon key={f.id} kind={f.kind} size={20} />
              ))}
            </div>
          </button>

          {/* 餌盒：換一種餌，吸引不一樣的魚 */}
          <button
            key={`bait-${baitBounce}`}
            type="button"
            aria-label={`換魚餌，現在是${getBait(progress.bait).label}`}
            onClick={() => {
              setDialog("bait");
              audioManager.pop();
            }}
            className={`fixed z-20 w-16 h-16 rounded-2xl bg-[#FFF8E1] border-4 border-[#FFB74D] shadow-md flex items-center justify-center active:scale-90 transition-[transform,opacity] select-none ${
              baitBounce > 0 ? "animate-bounce-in" : ""
            } ${sideHidden ? "opacity-0 pointer-events-none" : ""}`}
            style={{ left: layout.bait.x - 32, top: layout.bait.y - 32 }}
          >
            <BaitIcon id={progress.bait} size={44} />
          </button>

          {/* 連續釣到的格子 */}
          <StreakMeter streak={streak} x={layout.streak.x} y={layout.streak.y} hidden={sideHidden} />

          {/* 回收桶 */}
          <div
            ref={binRef}
            key={`bin-${binBounce}`}
            className={`fixed z-10 w-20 flex flex-col items-center select-none pointer-events-none transition-opacity ${
              binBounce > 0 ? "animate-bounce-in" : ""
            } ${phase === "hooked" ? "opacity-0" : ""}`}
            style={{ left: layout.bin.x - 40, top: layout.bin.y - 42 }}
          >
            <div className="relative">
              <span className="text-6xl leading-none">♻️</span>
              {recycled > 0 && (
                <span className="absolute -top-1 -right-3 min-w-7 h-7 px-1.5 rounded-full bg-[#81C784] text-white font-black flex items-center justify-center shadow">
                  {recycled}
                </span>
              )}
            </div>
            <span className="text-xs font-black text-[#2E7D32] bg-white/70 rounded-full px-2 mt-0.5">回收桶</span>
          </div>

          {/* 撿到的垃圾：拖到回收桶 */}
          {!sideHidden && (
            <JunkPile
              items={junkPile}
              layout={layout}
              binRef={binRef}
              onPick={() => audioManager.pop()}
              onRecycle={recycleJunk}
              onTap={() => showMessage("把垃圾拖到回收桶 ♻️", 1800)}
            />
          )}

          {/* 捲線輪：上鉤時出現，手指畫圈（連點模式也可以點） */}
          {phase === "hooked" && (
            <Reel
              x={layout.reel.x}
              y={layout.reel.y}
              size={layout.reel.size}
              needed={reelNeeded}
              turns={turns}
              tapMode={settings.fishingTapReel}
              onSpin={onSpin}
            />
          )}

          {/* 釣上來了：收下或丟回去（沒選的話自動收下） */}
          {choice && (
            <ChoicePanel
              choice={choice}
              centerX={layout.centerX}
              bottom={layout.choiceBottom}
              compact={landscape}
              autoMs={AUTO_KEEP_MS}
              onDecide={decide}
            />
          )}
        </>
      )}

      {dialog === "bucket" && (
        <BucketDialog
          bucket={bucket}
          onRelease={releaseFish}
          onAquarium={() => {
            setDialog("aquarium");
            audioManager.bubble();
          }}
          onClose={() => setDialog("none")}
        />
      )}

      {dialog === "dex" && (
        <FishDexDialog
          dex={dex}
          onPick={(type) => {
            audioManager.pop();
            audioManager.speak(type.label);
          }}
          onClose={() => setDialog("none")}
        />
      )}

      {dialog === "bait" && (
        <BaitDialog
          current={progress.bait}
          stars={progress.stars}
          onPick={pickBait}
          onLocked={lockedBait}
          onClose={() => setDialog("none")}
        />
      )}

      {dialog === "aquarium" && <Aquarium fish={bucket} onClose={() => setDialog("none")} />}
    </div>
  );
}
