"use client";

import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from "react";
import { Icon, type IconName } from "@/components/ui/icons";
import { audioManager } from "@/lib/audio/AudioManager";
import { useSettings } from "@/lib/settings/SettingsContext";
import { buzz } from "@/lib/utils/haptics";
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
import { computeLayout, junkSlot, reelLift, toPond, type PondLayout } from "@/lib/fishing/layout";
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
import { preloadBaitArt } from "./fishing/BaitIcon";
import BucketDialog, { type BucketFish } from "./fishing/BucketDialog";
import { CatchIcon, preloadCatchArt } from "./fishing/CatchIcon";
import ChoicePanel, { type Choice } from "./fishing/ChoicePanel";
import FishDexDialog from "./fishing/FishDexDialog";
import JunkPile, { type JunkItem } from "./fishing/JunkPile";
import Reel from "./fishing/Reel";
import Shore from "./fishing/Shore";
import StreakMeter from "./fishing/StreakMeter";
import TopBar from "./fishing/TopBar";
import { drawScene, type PondView } from "./fishing/drawScene";
import { dexStore, progressStore } from "./fishing/stores";

type Dialog = "none" | "bucket" | "dex" | "aquarium" | "bait";

/** 開場隨機 6～9 隻，之後每隔幾秒輪替 */
const initialCount = () => 6 + Math.floor(Math.random() * 4);
/** 點魚時的判定半徑（px，還會乘上魚放大的倍率） */
const POKE_RADIUS = 34;
/** 任務完成後隔多久出下一個（毫秒） */
const NEXT_TASK_DELAY = 2600;
/** 釣上來後沒選「收下 / 丟回去」，幾毫秒後自動收下 */
const AUTO_KEEP_MS = 6000;

/** 池塘正規化座標換成畫面上的點，直接放特效 */
const pondX = (l: PondLayout, x: number) => l.pond.x + x * l.pond.w;
const pondY = (l: PondLayout, y: number) => l.pond.y + y * l.pond.h;

/** 每轉這麼多度冒一次水花，收線時看得出魚一路被拉過來 */
const WAKE_EVERY = 100;

interface Message {
  text: string;
  /** 左邊的小圖：某一種獵物，或介面圖示 */
  kind?: CatchKind;
  icon?: IconName;
}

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
  const [message, setMessage] = useState<Message | null>({ text: "點一下水面就能丟竿" });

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
    lift: 0,
    idleFor: 0,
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
  const wakeRef = useRef(0);

  const showMessage = useCallback((text: string, ms = 1800, art: Omit<Message, "text"> = {}) => {
    setMessage({ text, ...art });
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
    // 瀏海和手勢列的寬度用 padding 量（canvas 是絕對定位，不受影響）
    const pad = getComputedStyle(wrapper);
    const next = computeLayout(w, h, {
      top: parseFloat(pad.paddingTop) || 0,
      right: parseFloat(pad.paddingRight) || 0,
      bottom: parseFloat(pad.paddingBottom) || 0,
      left: parseFloat(pad.paddingLeft) || 0,
    });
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
      let icon: IconName | undefined;
      let isRecord = false;
      let completed = false;
      if (type.isJunk) {
        msg = `撿到${type.label}！拖到回收桶`;
        say = `撿到${type.label}`;
        audioManager.bubble();
        buzz();
      } else {
        buzz("success");
        const word = sizeWord(sizeClass(type.kind, cm));
        msg = `釣到${word}${type.label}了！`;
        say = `是${word}${type.label}！`;
        audioManager.success();

        const upd = recordCatch(dexStore.get(), type.kind, cm);
        dexStore.set(upd.dex);
        isRecord = upd.isRecord;
        if (upd.isRecord && cm !== undefined) {
          msg = `新紀錄！${type.label} ${sizeText(cm)}`;
          icon = "trophy";
          say += "新紀錄！";
        }
        if (upd.newMedal) {
          msg = `好大的${type.label}！拿到大魚獎章`;
          icon = "trophy";
          setDexBounce((n) => n + 1);
          effects.push(...confetti(l.w, 40));
        }
        if (upd.isNew) {
          msg = `新發現！${type.label}放進圖鑑了`;
          icon = "book";
          setDexBounce((n) => n + 1);
          audioManager.chime();
        }
        if (type.kind === "treasure") {
          msg = "撿到寶箱！打開看看裡面有什麼";
          say = "哇！是寶箱！";
          icon = undefined;
          effects.push(...confetti(l.w, 70));
        } else if (type.isRare) {
          msg = `哇！稀有的${type.label}！`;
          say = `哇！是${type.label}！`;
          icon = undefined;
          effects.push(...confetti(l.w, 70));
          audioManager.chime();
        }
        completed = upd.justCompleted;
        if (upd.justCompleted) {
          msg = "圖鑑全部收集完成！你是釣魚高手";
          icon = "trophy";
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
              ? `連續釣到 ${luckyStreak} 次！池底多了一個寶箱`
              : `連續釣到 ${luckyStreak} 次！${label}游進來了`;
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
            msg = "任務完成！拿到一顆星星";
            icon = "check";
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
                showMessage(`拿到新的餌：${bait.label}！點餌盒換換看`, 3600);
                audioManager.speak(`拿到新的餌，${bait.label}。${bait.hint}`);
              } else {
                showMessage(`新任務：${taskText(next)}`, 2500);
                audioManager.speak(taskText(next));
              }
            }, NEXT_TASK_DELAY);
          }
        }
      }

      showMessage(msg, 2400, icon ? { icon } : { kind: type.kind });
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
    // 魚放大了，水花也要跟著大
    const k = l.fishScale;
    for (let i = 0; i < events.length; i++) {
      const ev = events[i];
      if (ev.type === "sparkle") {
        effects.push(...sparkles(pondX(l, ev.swimmer.x), pondY(l, ev.swimmer.y), 1));
        continue;
      }
      if (ev.type === "landed") {
        effects.push(...splash(hx, hy, 0.7 * k));
        audioManager.bubble();
        setPhase("waiting");
        continue;
      }
      const type = getCatchType(ev.swimmer.kind);
      if (ev.type === "interest") {
        effects.push(...hearts(pondX(l, ev.swimmer.x), pondY(l, ev.swimmer.y) - 26 * k, 2));
      } else if (ev.type === "bite") {
        setReelNeeded(type.reelTurns);
        setTurns(0);
        setPhase("hooked");
        // 浮標被拉下去、濺起水花、跳出「！」、手機震一下
        effects.push(...splash(hx, hy, 1.6 * k), ...bubbles(hx, hy, 8), exclaim(hx, hy - 62 * k, 62 * k));
        wakeRef.current = 0;
        if (type.reaction === "ink") effects.push(...inkCloud(hx, hy));
        if (type.reaction === "strong") {
          buzz([120, 60, 180]);
          showMessage(`好大的力氣！要轉 ${type.reelTurns} 圈`, 3200, { icon: "redo" });
        } else {
          buzz([90, 50, 90]);
          const how = tapReelRef.current ? "轉轉或點點輪子" : "在輪子上畫圈圈";
          showMessage(`上鉤了！${how}`, 3000, { icon: "redo" });
        }
        audioManager.pop();
        audioManager.ding();
      } else if (ev.type === "turn") {
        // 每捲完一圈：魚掙扎一下
        setTurns(sim.reelTurns);
        audioManager.pop();
        effects.push(...splash(hx, hy, 0.9 * k));
        buzz(type.reaction === "strong" ? "bump" : "tap");
        if (type.reaction === "ink") effects.push(...inkCloud(hx, hy).slice(0, 3));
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
          showMessage("放進水桶囉", 1400, { kind: type.kind });
        }
        setTurns(0);
        setPhase("idle");
      } else if (ev.type === "returned") {
        const x = pondX(l, ev.swimmer.x);
        const y = pondY(l, ev.swimmer.y);
        effects.push(...splash(x, y, 1.4 * k), ...bubbles(x, y, 6));
        audioManager.bubble();
        showMessage(`掰掰${type.label}！游回去囉`, 2000, { kind: type.kind });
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
    // 收線時畫面往上移，要加回來才是池塘裡的位置
    const py = e.clientY - rect.top + viewRef.current.lift;
    // 只有點在池塘裡才有反應
    const at = toPond(l, px, py);
    if (!at) return;

    // 點到魚：牠會跳一下、吐泡泡（正在咬餌 / 上鉤的那隻不算）
    const poked = swimmerAt(
      sim.swimmers.filter((s) => s !== sim.attracted && s !== sim.hooked),
      at.x,
      at.y,
      (POKE_RADIUS * l.fishScale) / l.pond.h,
      l.pond.w / l.pond.h
    );
    if (poked && pokeSwimmer(poked)) {
      viewRef.current.effects.push(...bubbles(px, py, 6));
      audioManager.bubble();
      // 丟竿時已經有音效，只有沒在丟竿時才唸名字
      if (sim.phase !== "idle") audioManager.speak(getCatchType(poked.kind).label);
    }

    if (castHook(sim, at.x, at.y, envRef.current)) {
      viewRef.current.idleFor = 0;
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
      const l = layoutRef.current;
      const wake = Math.floor(Math.abs(sim.reelAccum) / WAKE_EVERY);
      if (l && wake > wakeRef.current) {
        wakeRef.current = wake;
        const x = pondX(l, sim.hook.x);
        const y = pondY(l, sim.hook.y);
        viewRef.current.effects.push(...splash(x, y, 0.45 * l.fishScale), ...bubbles(x, y, 2));
      }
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
          showMessage(`寶箱裡是${type.label}…`, 1400, { kind: type.kind });
          audioManager.speak(`寶箱裡是${type.label}`);
        } else {
          const isRecord = announceCatch(type, sim.hooked.cm, l);
          showMessage(`寶箱裡是${type.label}！`, 2400, { kind: type.kind });
          setChoice({ kind: type.kind, cm: sim.hooked.cm, isRecord });
        }
        return;
      }
      setChoice(null);
      buzz();
      audioManager.whoosh();
      if (action === "keep") {
        view.flyX = l.bucket.x;
        view.flyY = l.bucket.y - 10;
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
    showMessage(`掰掰${type.label}！游回池塘囉`, 2200, { kind });
    audioManager.speak(`掰掰，${type.label}`);
  };

  // ---------- 垃圾：拖到回收桶 ----------
  const recycleJunk = useCallback(
    (id: number) => {
      updateJunkPile(junkPileRef.current.filter((j) => j.id !== id));
      setRecycled((n) => n + 1);
      setBinBounce((n) => n + 1);
      audioManager.ding();
      buzz("success");
      showMessage("回收好了！池塘更乾淨了", 2000, { icon: "check" });
      audioManager.speak("回收好了");
    },
    [showMessage, updateJunkPile]
  );

  // ---------- 餌盒 ----------
  const pickBait = (bait: Bait) => {
    progressStore.set({ ...progressStore.get(), bait: bait.id });
    setDialog("none");
    audioManager.pop();
    buzz();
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
        // 收線時鏡頭跟著魚往上移，釣完再慢慢放下來
        const lift = sim.phase === "hooked" ? reelLift(l, pondY(l, sim.hook.fromY)) : 0;
        view.lift += (lift - view.lift) * Math.min(1, dt * 6);
        if (lift === 0 && view.lift < 0.5) view.lift = 0;
        view.idleFor = sim.phase === "idle" ? view.idleFor + dt : 0;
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
  /** 收線時岸上的按鈕讓給捲線輪，釣上來時讓給「收下 / 放回去」 */
  const shoreHidden = phase === "hooked" || (phase === "landing" && !layout?.landscape);

  const open = (next: Dialog) => {
    setDialog(next);
    buzz();
    audioManager.pop();
  };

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
      showMessage(`變成${next.label}了！新任務：${taskText(nt)}`, 2600);
      audioManager.speak(`${next.label}。新任務，${taskText(nt)}`);
      return;
    }
    showMessage(`變成${next.label}了`, 1600);
    audioManager.speak(next.label);
  };

  return (
    <>
      <div className="fixed inset-0 overflow-hidden" style={{ touchAction: "none", background: scene.grass }}>
        <div ref={wrapperRef} className="fishing-view">
          <canvas
            ref={canvasRef}
            className={`absolute inset-0 w-full h-full ${phase === "idle" ? "cursor-crosshair" : ""}`}
            onPointerDown={onCanvasPointerDown}
            onContextMenu={(e) => e.preventDefault()}
          />
        </div>

        {layout && (
          <>
            {message && (
              <div
                className="absolute z-30 pointer-events-none"
                style={{ left: layout.message.x, top: layout.message.y, transform: "translateX(-50%)" }}
              >
                <div
                  key={message.text}
                  role="status"
                  className="fishing-message animate-bounce-in"
                  style={{ maxWidth: layout.landscape ? layout.pond.w - 84 : layout.w - 24 }}
                >
                  {message.kind && <CatchIcon kind={message.kind} size={34} className="shrink-0" />}
                  {message.icon && <Icon name={message.icon} size={24} />}
                  {message.text}
                </div>
              </div>
            )}

            <TopBar
              layout={layout}
              task={task}
              taskKey={taskBounce}
              stars={progress.stars}
              scene={scene}
              onSpeak={() => task && audioManager.speak(taskText(task))}
              onScene={changeScene}
            />

            <Shore
              layout={layout}
              hidden={shoreHidden}
              bucket={bucket}
              bait={progress.bait}
              baitBounce={baitBounce}
              dexText={`${dexCount(dex)}/${DEX_TYPES.length}`}
              dexBounce={dexBounce}
              binRef={binRef}
              binBounce={binBounce}
              recycled={recycled}
              onBucket={() => open("bucket")}
              onBait={() => open("bait")}
              onDex={() => open("dex")}
            />
            <StreakMeter streak={streak} x={layout.streak.x} y={layout.streak.y} hidden={shoreHidden} />
            {!shoreHidden && (
              <JunkPile
                items={junkPile}
                layout={layout}
                binRef={binRef}
                onPick={() => {
                  buzz();
                  audioManager.pop();
                }}
                onRecycle={recycleJunk}
                onTap={() => showMessage("把垃圾拖到回收桶", 1800)}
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

            {/* 釣上來了：收下或放回去（沒選的話自動收下） */}
            {choice && <ChoicePanel choice={choice} layout={layout} autoMs={AUTO_KEEP_MS} onDecide={decide} />}
          </>
        )}
      </div>

      {/* 紙卡放在遊戲的外面，才會蓋過返回鍵 */}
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
    </>
  );
}
