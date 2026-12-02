"use client";

import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from "react";
import { audioManager } from "@/lib/audio/AudioManager";
import { useSettings } from "@/lib/settings/SettingsContext";
import {
  MAX_MULTIPLIER,
  createMission,
  currentGoal,
  goalRemaining,
  missionForRank,
  rankMultiplier,
  type GoalKind,
  type MissionState,
} from "@/lib/pinball/missions";
import {
  FIELD_CX,
  PLUNGER_MAX_PULL,
  TABLE_H,
  TABLE_W,
  createTable,
  isBallOnPlunger,
  releasePlunger,
  resetBall,
  setPlungerPull,
  stepTable,
  type Flipper,
  type Table,
} from "@/lib/pinball/pinballPhysics";
import { isNewBest } from "@/lib/pinball/records";
import {
  buildSprites,
  createFx,
  drawFrame,
  recordTrails,
  type SpaceFx,
  type SpaceSprites,
  type View,
} from "./pinball/spaceRender";
import { METEOR_NOTES, RANK_UP_NOTES, playArpeggio } from "./pinball/sounds";
import { spaceBestStore } from "./pinball/stores";

const TOTAL_BALLS = 5;
/** 進檯面後這段時間內掉球會免費還一顆，避免一發射就沒了 */
const BALL_SAVE_SECONDS = 8;
// 直向（手機）：上面留給分數，下面留給擋板按鈕，檯面盡量放大
const HUD_TOP = 48;
const CONTROLS_H = 64;
/** 橫向：檯面放中間，兩側各留這麼寬給按鈕和分數；檯面下方要多留拉桿把手的高度 */
const SIDE_MIN = 112;
const KNOB_BELOW = 92;
/** 放大版拉桿視窗：把手大小與可以往下拉的距離（px） */
const BIG_KNOB = 64;
const BIG_TRAVEL = 120;
/** 擋板按鈕的最大 / 最小尺寸（px）；直向時大小跟著檯面縮放，才不會兩顆疊在一起 */
const FLIPPER_BTN_MAX = 72;
const FLIPPER_BTN_MIN = 48;
/** 橫向時擋板按鈕放在左右下角，可以做得比較大 */
const FLIPPER_BTN_WIDE = 96;

/** 任務目標的圖示與說明（給大人看的字，小孩看圖示和箭頭） */
const GOAL_INFO: Record<GoalKind, { icon: string; label: string }> = {
  targets: { icon: "🎯", label: "打倒三個靶" },
  wormhole: { icon: "🌀", label: "進黑洞" },
  ramp: { icon: "🚀", label: "衝上坡道" },
  planets: { icon: "🪐", label: "撞星球" },
  stars: { icon: "⭐", label: "點亮四顆星星" },
  slings: { icon: "🔺", label: "撞三角彈射板" },
};

/** 觸控區域：直向時擋板以下的整條、橫向時檯面兩側，按左邊或右邊就是那一邊的擋板 */
interface Layout {
  wide: boolean;
  flipZoneY: number;
  tableLeft: number;
  tableRight: number;
}

export default function PinballGame() {
  const { settings } = useSettings();
  const wrapperRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);

  const [score, setScore] = useState(0);
  const [ballsLeft, setBallsLeft] = useState(TOTAL_BALLS);
  const [gameOver, setGameOver] = useState(false);
  const [newRecord, setNewRecord] = useState(false);
  const [pressed, setPressed] = useState({ left: false, right: false });
  const [banner, setBanner] = useState<string | null>(null);
  const [mission, setMission] = useState<MissionState>(createMission);
  /** 放大版拉桿視窗是否開著，以及目前拉了多少（0～1） */
  const [plungerOpen, setPlungerOpen] = useState(false);
  const [pullRatio, setPullRatio] = useState(0);
  const best = useSyncExternalStore(
    spaceBestStore.subscribe,
    spaceBestStore.get,
    spaceBestStore.getServer
  );
  const leftBtnRef = useRef<HTMLDivElement>(null);
  const rightBtnRef = useRef<HTMLDivElement>(null);
  const missionRef = useRef<HTMLDivElement>(null);

  const tableRef = useRef<Table | null>(null);
  const viewRef = useRef<View | null>(null);
  const spritesRef = useRef<SpaceSprites | null>(null);
  const fxRef = useRef<SpaceFx>(createFx());
  const layoutRef = useRef<Layout>({ wide: false, flipZoneY: Infinity, tableLeft: 0, tableRight: 0 });
  const inputRef = useRef({ left: false, right: false });
  const pointersRef = useRef(new Map<number, "left" | "right">());
  const keysRef = useRef({ left: false, right: false });
  const scoreRef = useRef(0);
  const ballsRef = useRef(TOTAL_BALLS);
  const overRef = useRef(false);
  /** 拉桿拖曳狀態：哪一根手指在拉、起點在哪 */
  const pullRef = useRef<{ pointerId: number | null; startY: number }>({
    pointerId: null,
    startY: 0,
  });
  const keyPullRef = useRef(false);
  const saveUntilRef = useRef(0);
  const serveTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const bannerTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  /** 排隊等著顯示的橫幅（同時發生好幾件事時一個一個來，最多排兩個） */
  const bannerQueueRef = useRef<{ text: string; ms: number }[]>([]);
  const animRef = useRef<number | null>(null);

  useEffect(() => {
    audioManager.init();
    audioManager.setVolume(settings.volume);
  }, [settings.volume]);

  const nextBanner = useCallback(() => {
    const step = () => {
      const item = bannerQueueRef.current.shift();
      if (!item) {
        bannerTimerRef.current = null;
        setBanner(null);
        return;
      }
      setBanner(item.text);
      bannerTimerRef.current = setTimeout(step, item.ms);
    };
    step();
  }, []);

  const showBanner = useCallback(
    (text: string, ms = 1600) => {
      const q = bannerQueueRef.current;
      q.push({ text, ms });
      if (q.length > 2) q.shift();
      if (!bannerTimerRef.current) nextBanner();
    },
    [nextBanner]
  );

  const syncInput = useCallback(() => {
    let left = keysRef.current.left;
    let right = keysRef.current.right;
    for (const side of pointersRef.current.values()) {
      if (side === "left") left = true;
      else right = true;
    }
    const prev = inputRef.current;
    if (prev.left !== left || prev.right !== right) {
      // 擋板剛被按下（不是放開）時發出聲音
      if ((left && !prev.left) || (right && !prev.right)) audioManager.pop();
      inputRef.current = { left, right };
      setPressed({ left, right });
    }
  }, []);

  /** 放開拉桿：依下拉深度把彈珠打出去 */
  const release = useCallback(() => {
    const table = tableRef.current;
    if (!table) return;
    if (releasePlunger(table) > 0) {
      audioManager.whoosh();
      setPlungerOpen(false);
    }
  }, []);

  /** 建立新檯面並重置所有 ref 狀態（不動 React state） */
  const initTable = useCallback(() => {
    const table = createTable();
    resetBall(table);
    tableRef.current = table;
    scoreRef.current = 0;
    ballsRef.current = TOTAL_BALLS;
    overRef.current = false;
    const fx = fxRef.current;
    fx.popups = [];
    fx.flash.clear();
    fx.goal = currentGoal(table.mission).kind;
  }, []);

  const startGame = useCallback(() => {
    if (serveTimerRef.current) clearTimeout(serveTimerRef.current);
    if (bannerTimerRef.current) clearTimeout(bannerTimerRef.current);
    bannerTimerRef.current = null;
    bannerQueueRef.current = [];
    setBanner(null);
    initTable();
    setScore(0);
    setBallsLeft(TOTAL_BALLS);
    setGameOver(false);
    setNewRecord(false);
    setPlungerOpen(false);
    setMission(createMission());
  }, [initTable]);

  const handleResize = useCallback(() => {
    const wrapper = wrapperRef.current;
    const canvas = canvasRef.current;
    const table = tableRef.current;
    if (!wrapper || !canvas || !table) return;
    const w = wrapper.clientWidth;
    const h = wrapper.clientHeight;
    if (w < 40 || h < 40) return;
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    canvas.width = Math.round(w * dpr);
    canvas.height = Math.round(h * dpr);
    const wide = w > h;
    let view: View;
    if (wide) {
      // 橫向：檯面放中間、盡量用滿高度，兩側放按鈕
      const scale = Math.min((w - SIDE_MIN * 2) / TABLE_W, (h - 12) / (TABLE_H + KNOB_BELOW));
      view = { w, h, dpr, scale, ox: (w - TABLE_W * scale) / 2, oy: 6 };
    } else {
      const availH = h - HUD_TOP - CONTROLS_H;
      const scale = Math.min(w / TABLE_W, availH / TABLE_H);
      view = {
        w,
        h,
        dpr,
        scale,
        ox: (w - TABLE_W * scale) / 2,
        oy: HUD_TOP + (availH - TABLE_H * scale) / 2,
      };
    }
    viewRef.current = view;
    spritesRef.current = buildSprites(view, table);
    const { scale, ox, oy } = view;
    layoutRef.current = {
      wide,
      flipZoneY: oy + table.flippers.left.py * scale,
      tableLeft: ox,
      tableRight: ox + TABLE_W * scale,
    };

    // 擋板按鈕：直向對齊各自擋板的正下方，橫向放在左右下角
    const size = wide
      ? FLIPPER_BTN_WIDE
      : Math.max(
          FLIPPER_BTN_MIN,
          Math.min(FLIPPER_BTN_MAX, (table.flippers.right.px - table.flippers.left.px) * 0.64 * scale - 6)
        );
    const place = (el: HTMLDivElement | null, f: Flipper) => {
      if (!el) return;
      let x: number;
      if (wide) x = f.side === "left" ? 16 + size / 2 : w - 16 - size / 2;
      else x = ox + (f.px + (Math.cos(f.restAngle) * f.length) / 2) * scale;
      el.style.left = `${x}px`;
      el.style.bottom = wide ? "16px" : "4px";
      el.style.width = `${size}px`;
      el.style.height = `${size}px`;
    };
    place(leftBtnRef.current, table.flippers.left);
    place(rightBtnRef.current, table.flippers.right);

    // 任務面板：直向放在檯面頂端的圓弧裡，橫向放在左邊返回鍵下面
    const panel = missionRef.current;
    if (panel) {
      panel.style.left = `${wide ? ox / 2 : ox + FIELD_CX * scale}px`;
      panel.style.top = `${wide ? 84 : oy + 25 * scale}px`;
    }
  }, []);

  // ---------- 主迴圈 ----------
  useEffect(() => {
    // 初始 state 已是新局的值，這裡只需要建立檯面
    initTable();
    handleResize();
    (window as unknown as { __debug: unknown }).__debug = { tableRef, fxRef }; // DEBUG-REMOVE
    const wrapper = wrapperRef.current;
    if (!wrapper) return;
    const ro = new ResizeObserver(() => handleResize());
    ro.observe(wrapper);

    const fx = fxRef.current;
    const popup = (x: number, y: number, text: string) => {
      fx.popups.push({ x, y, text, t: fx.time });
    };
    const syncMission = (table: Table) => {
      const m = table.mission;
      fx.goal = currentGoal(m).kind;
      setMission({ ...m });
    };

    const update = (dt: number) => {
      const table = tableRef.current;
      if (!table || overRef.current) return;
      // 鍵盤按住時拉桿慢慢往下
      if (keyPullRef.current) setPlungerPull(table, table.plunger.pull + 140 * dt);
      const events = stepTable(table, dt, inputRef.current);
      const before = scoreRef.current;
      for (const e of events) {
        if (e.type === "bumper") {
          scoreRef.current += e.score;
          fx.flash.set(e.id, fx.time);
          popup(e.x, e.y - 30, `+${e.score}`);
          fx.shake = 0.12;
          if (e.id.startsWith("planet")) audioManager.pop();
          else audioManager.bubble();
        } else if (e.type === "rollover") {
          scoreRef.current += e.score;
          popup(e.x, e.y - 20, `+${e.score}`);
          audioManager.ding();
        } else if (e.type === "bonus") {
          scoreRef.current += e.score;
          showBanner(`⭐ 星星全亮！+${e.score} ⭐`, 2000);
          audioManager.success();
        } else if (e.type === "multiball") {
          showBanner(`☄️ 流星雨！彈珠變 ${e.balls} 顆！`, 2200);
          playArpeggio(METEOR_NOTES, 0.07);
        } else if (e.type === "ballLost") {
          audioManager.bubble();
        } else if (e.type === "slingshot") {
          scoreRef.current += e.score;
          fx.flash.set(e.id, fx.time);
          audioManager.bubble();
        } else if (e.type === "target") {
          scoreRef.current += e.score;
          popup(e.x - 30, e.y, `+${e.score}`);
          audioManager.pop();
        } else if (e.type === "targetBank") {
          scoreRef.current += e.score;
          showBanner(`🎯 靶子全倒！+${e.score}`, 1800);
          audioManager.success();
        } else if (e.type === "wormhole") {
          scoreRef.current += e.score;
          popup(e.x, e.y - 26, `+${e.score}`);
          audioManager.whoosh();
        } else if (e.type === "warpOut") {
          audioManager.bubble();
        } else if (e.type === "ramp") {
          scoreRef.current += e.score;
          popup(e.x + 30, e.y - 10, `+${e.score}`);
          audioManager.ding();
        } else if (e.type === "kickback") {
          fx.flash.set(`kickback-${e.side}`, fx.time);
          showBanner("🛟 彈回去！");
          audioManager.whoosh();
        } else if (e.type === "missionProgress") {
          syncMission(table);
        } else if (e.type === "mission") {
          syncMission(table);
          const next = GOAL_INFO[currentGoal(table.mission).kind];
          showBanner(`✅ 很棒！下一個：${next.icon} ${next.label}`, 2200);
          audioManager.ding();
        } else if (e.type === "missionComplete") {
          scoreRef.current += e.score;
          syncMission(table);
          showBanner(`🎖️ 任務完成！+${e.score}　升到第 ${e.rank} 級`, 2600);
          if (e.rank === 2 || e.rank === 4) showBanner("🛰️ 小衛星出現了！撞它也有分數", 2200);
          else showBanner(`🚀 新任務：${missionForRank(e.rank).name}`, 2000);
          playArpeggio(RANK_UP_NOTES, 0.1, 0.18);
        } else if (e.type === "exitLane") {
          saveUntilRef.current = fx.time + BALL_SAVE_SECONDS;
        } else if (e.type === "drain") {
          const saved = fx.time < saveUntilRef.current;
          if (!saved) {
            ballsRef.current -= 1;
            setBallsLeft(ballsRef.current);
          }
          if (saved) {
            audioManager.bubble();
            showBanner("球還給你，再來一次！🛟");
          } else if (ballsRef.current <= 0) {
            overRef.current = true;
            const record = isNewBest(scoreRef.current, spaceBestStore.get());
            if (record) spaceBestStore.set(scoreRef.current);
            setNewRecord(record);
            setGameOver(true);
            audioManager.chime();
          } else {
            audioManager.wrong();
            showBanner("哎呀！再來一顆 🚀");
          }
          if (!overRef.current) {
            serveTimerRef.current = setTimeout(() => {
              const t = tableRef.current;
              if (t && !overRef.current && !t.ball) resetBall(t);
            }, 700);
          }
        }
      }
      // 分數一格最多更新一次畫面
      if (scoreRef.current !== before) setScore(scoreRef.current);

      // 彈珠停在拉桿上時顯示「往下拉」提示；拉桿畫面位置平滑跟上
      fx.ready = isBallOnPlunger(table);
      fx.pulling = pullRef.current.pointerId !== null || keyPullRef.current;
      fx.visPull += (table.plunger.pull - fx.visPull) * Math.min(1, dt * 45);
      recordTrails(fx, table);
      if (fx.popups.length > 0 && fx.time - fx.popups[0].t >= 0.9) {
        fx.popups = fx.popups.filter((p) => fx.time - p.t < 0.9);
      }
      if (fx.shake > 0) fx.shake = Math.max(0, fx.shake - dt);
    };

    let last = 0;
    const loop = (now: number) => {
      const canvas = canvasRef.current;
      const ctx = canvas?.getContext("2d");
      const view = viewRef.current;
      const table = tableRef.current;
      const sprites = spritesRef.current;
      if (ctx && view && table && sprites) {
        const dt = last ? Math.min(1 / 30, (now - last) / 1000) : 0;
        last = now;
        fx.time += dt;
        update(dt);
        drawFrame(ctx, view, table, fx, sprites);
      }
      animRef.current = requestAnimationFrame(loop);
    };
    animRef.current = requestAnimationFrame(loop);

    // 鍵盤（桌機）：← → 擋板；按住空白鍵或 ↓ 拉桿，放開發射
    const onKey = (down: boolean) => (e: KeyboardEvent) => {
      if (e.key === "ArrowLeft") keysRef.current.left = down;
      else if (e.key === "ArrowRight") keysRef.current.right = down;
      else if (e.key === " " || e.key === "ArrowDown") {
        if (down) keyPullRef.current = true;
        else if (keyPullRef.current) {
          keyPullRef.current = false;
          release();
        }
      } else return;
      e.preventDefault();
      syncInput();
    };
    const kd = onKey(true);
    const ku = onKey(false);
    window.addEventListener("keydown", kd);
    window.addEventListener("keyup", ku);

    return () => {
      ro.disconnect();
      window.removeEventListener("keydown", kd);
      window.removeEventListener("keyup", ku);
      if (animRef.current) cancelAnimationFrame(animRef.current);
      if (serveTimerRef.current) clearTimeout(serveTimerRef.current);
      if (bannerTimerRef.current) clearTimeout(bannerTimerRef.current);
    };
  }, [handleResize, initTable, release, showBanner, syncInput]);

  // ---------- 觸控 ----------
  // ◀ ▶ 按鈕和擋板以下（橫向是檯面兩側）按左半邊或右半邊都能打擋板；
  // 彈珠等發射時點右半邊畫面會跳出放大版拉桿
  const onPointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    const target = e.target as HTMLElement;
    if (target.closest("button") || target.closest("[data-plunger]")) return;
    audioManager.init();
    const setFlipper = (side: "left" | "right") => {
      pointersRef.current.set(e.pointerId, side);
      syncInput();
    };
    const flipper = target.closest<HTMLElement>("[data-flipper]")?.dataset.flipper;
    if (flipper === "left" || flipper === "right") {
      setFlipper(flipper);
      return;
    }
    // 拉桿視窗開著時點外面就關掉
    if (plungerOpen) {
      setPlungerOpen(false);
      return;
    }
    const table = tableRef.current;
    if (!table) return;
    const rightHalf = e.clientX >= window.innerWidth / 2;
    if (rightHalf && isBallOnPlunger(table)) {
      setPullRatio(0);
      setPlungerOpen(true);
      return;
    }
    const lay = layoutRef.current;
    if (lay.wide) {
      if (e.clientX < lay.tableLeft) setFlipper("left");
      else if (e.clientX > lay.tableRight) setFlipper("right");
    } else if (e.clientY > lay.flipZoneY) {
      setFlipper(rightHalf ? "right" : "left");
    }
  };

  const onPointerUp = (e: React.PointerEvent<HTMLDivElement>) => {
    if (pointersRef.current.delete(e.pointerId)) syncInput();
  };

  // ---------- 放大版拉桿：在視窗裡任何地方按住往下拖，放開就發射 ----------
  const onPlungerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (pullRef.current.pointerId !== null) return;
    pullRef.current = { pointerId: e.pointerId, startY: e.clientY };
    try {
      e.currentTarget.setPointerCapture(e.pointerId);
    } catch {
      // 指標已失效時略過，拖曳狀態已記錄
    }
  };

  const onPlungerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    const pull = pullRef.current;
    const table = tableRef.current;
    if (pull.pointerId !== e.pointerId || !table) return;
    const ratio = Math.max(0, Math.min(1, (e.clientY - pull.startY) / BIG_TRAVEL));
    setPlungerPull(table, ratio * PLUNGER_MAX_PULL);
    setPullRatio(ratio);
  };

  const onPlungerUp = (e: React.PointerEvent<HTMLDivElement>) => {
    if (pullRef.current.pointerId !== e.pointerId) return;
    pullRef.current.pointerId = null;
    setPullRatio(0);
    // 有拉到才會發射並關掉視窗；幾乎沒拉就放開，視窗留著可以再拉一次
    release();
  };

  const flipperBtnClass = (on: boolean) =>
    `fixed z-20 -translate-x-1/2 rounded-full flex items-center justify-center text-3xl font-black text-white border-4 border-[#FF80AB] transition-transform ${
      on ? "bg-[#FF4081] scale-90 shadow-[0_0_24px_#FF4081]" : "bg-[#FF4081]/50"
    }`;

  const missionDef = missionForRank(mission.rank);
  const remaining = goalRemaining(mission);
  const mult = rankMultiplier(mission.rank);

  return (
    <div
      className="fixed inset-0 bg-[#05071A] select-none"
      style={{ touchAction: "none" }}
      onPointerDown={onPointerDown}
      onPointerUp={onPointerUp}
      onPointerCancel={onPointerUp}
      onPointerLeave={onPointerUp}
    >
      <div ref={wrapperRef} className="absolute inset-0">
        <canvas ref={canvasRef} className="absolute inset-0 w-full h-full" />
      </div>

      {/* 分數與剩餘球數（橫向時疊在右邊） */}
      <div className="fixed top-3 left-20 right-4 z-20 flex justify-end items-center gap-3 pointer-events-none landscape:flex-col landscape:items-end landscape:gap-2">
        <div className="rounded-2xl px-4 py-1 bg-black/50 border border-[#00E5FF]/60 shadow-[0_0_12px_rgba(0,229,255,0.5)] text-right leading-tight">
          <div>
            <span className="text-xs font-bold text-[#80D8FF] mr-2">分數</span>
            <span className="text-2xl font-black text-[#FFEA00] tabular-nums">{score}</span>
          </div>
          {best > 0 && (
            <div className="text-[10px] font-bold text-[#80D8FF]/80 tabular-nums">🏆 最高 {best}</div>
          )}
        </div>
        <div className="rounded-2xl px-3 py-2 bg-black/50 border border-[#FF4081]/60 text-lg leading-none">
          {Array.from({ length: TOTAL_BALLS }).map((_, i) => (
            <span key={i} className={i < ballsLeft ? "" : "opacity-20"}>
              ⚪
            </span>
          ))}
        </div>
      </div>

      {/* 任務面板：任務名稱、三個目標（做完打勾、現在的發亮）、階級與分數倍率；位置在 handleResize 裡設定 */}
      <div
        ref={missionRef}
        className="fixed z-10 -translate-x-1/2 pointer-events-none rounded-2xl px-3 py-0.5 bg-[#0B0F2E]/70 border border-[#FFEA00]/50 text-center"
      >
        <div className="flex items-center justify-center gap-1.5 text-[11px] font-black text-[#FFE57F] whitespace-nowrap">
          <span>🎖️{mission.rank}</span>
          <span className="text-white">{missionDef.name}</span>
          {mult > 1 && (
            <span className="text-[#69F0AE]">
              ×{mult}
              {mult === MAX_MULTIPLIER ? "!" : ""}
            </span>
          )}
        </div>
        <div className="mt-0.5 flex items-center justify-center gap-1.5">
          {missionDef.goals.map((g, i) => {
            const done = i < mission.stage;
            const now = i === mission.stage;
            return (
              <div
                key={i}
                className={`relative w-6 h-6 rounded-full flex items-center justify-center text-sm leading-none border-2 ${
                  done
                    ? "bg-[#00C853]/70 border-[#69F0AE]"
                    : now
                      ? "bg-[#FFEA00]/25 border-[#FFEA00] animate-pulse"
                      : "bg-white/5 border-white/20 opacity-50"
                }`}
              >
                {done ? "✔" : GOAL_INFO[g.kind].icon}
                {now && remaining > 1 && (
                  <span className="absolute -right-1.5 -top-1.5 min-w-4 h-4 px-0.5 rounded-full bg-[#FF4081] text-[10px] font-black text-white leading-4">
                    {remaining}
                  </span>
                )}
              </div>
            );
          })}
        </div>
      </div>

      {/* 訊息橫幅（橫向時放在左邊任務面板下面，不蓋住檯面） */}
      {banner && (
        <div className="fixed top-36 landscape:top-40 left-0 right-0 landscape:right-auto landscape:w-[30%] z-30 flex justify-center pointer-events-none">
          <div
            key={banner}
            className="mx-4 rounded-2xl px-5 py-2 bg-black/75 border border-[#FFEA00] text-lg font-black text-[#FFEA00] text-center animate-bounce-in shadow-[0_0_18px_rgba(255,234,0,0.6)]"
          >
            {banner}
          </div>
        </div>
      )}

      {/* 擋板按鈕：位置和大小在 handleResize 裡設定 */}
      <div ref={leftBtnRef} data-flipper="left" className={flipperBtnClass(pressed.left)}>
        ◀
      </div>
      <div ref={rightBtnRef} data-flipper="right" className={flipperBtnClass(pressed.right)}>
        ▶
      </div>

      {/* 放大版拉桿視窗（橫向時放在右邊擋板按鈕的左邊） */}
      {plungerOpen && !gameOver && (
        <div
          data-plunger
          className="fixed right-2 bottom-24 landscape:right-[124px] landscape:bottom-2 z-30 w-[104px] rounded-3xl bg-black/85 border-2 border-[#00E5FF] shadow-[0_0_24px_rgba(0,229,255,0.6)] p-2 animate-bounce-in"
          style={{ touchAction: "none" }}
          onPointerDown={onPlungerDown}
          onPointerMove={onPlungerMove}
          onPointerUp={onPlungerUp}
          onPointerCancel={onPlungerUp}
        >
          <div className="text-center text-sm font-black text-[#FFEA00]">👇 往下拉</div>
          <div
            className="relative mx-auto mt-1 w-[72px] rounded-full bg-white/10 border border-white/20"
            style={{ height: BIG_KNOB + BIG_TRAVEL + 8 }}
          >
            {/* 彈簧：拉越深拉得越長 */}
            <div
              className="absolute left-1/2 -translate-x-1/2 top-1 w-4"
              style={{
                height: pullRatio * BIG_TRAVEL + BIG_KNOB / 2,
                background:
                  "repeating-linear-gradient(to bottom, #CFD8DC 0 3px, transparent 3px 8px)",
              }}
            />
            <div
              className="absolute left-[3px] rounded-full border-2 border-white/70"
              style={{
                top: 3 + pullRatio * BIG_TRAVEL,
                width: BIG_KNOB,
                height: BIG_KNOB,
                background: "radial-gradient(circle at 35% 35%, #FFCDD2, #FF5252 55%, #B71C1C)",
                boxShadow: `0 0 ${12 + pullRatio * 24}px #FF5252`,
              }}
            />
          </div>
        </div>
      )}

      {/* 結束畫面 */}
      {gameOver && (
        <div className="fixed inset-0 z-40 flex items-center justify-center bg-black/60 backdrop-blur-sm">
          <div className="bg-white rounded-3xl p-7 text-center shadow-2xl animate-celebrate max-w-sm mx-4">
            <div className="text-6xl mb-2">{newRecord ? "🏆" : "🪐"}</div>
            <h2 className="text-3xl font-black text-[#FF69B4] mb-1">
              {newRecord ? "新紀錄！" : "太空任務完成！"}
            </h2>
            <p className="text-lg text-gray-500">
              得到 <span className="font-black text-[#FFB74D]">{score}</span> 分
            </p>
            <p className="text-sm text-gray-400 mb-4">
              階級 {mission.rank}・最高分 {Math.max(best, score)}
            </p>
            <button
              type="button"
              onClick={startGame}
              className="px-8 py-4 rounded-2xl bg-[#4FC3F7] text-white font-bold text-xl active:scale-95 transition-transform"
            >
              再玩一次
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
