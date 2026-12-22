"use client";

import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from "react";
import { audioManager } from "@/lib/audio/AudioManager";
import { useSettings } from "@/lib/settings/SettingsContext";
import { Icon } from "@/components/ui/icons";
import { ResultCard, ToyButton } from "@/components/ui/kit";
import { createCamera, pullRatio, snapCamera, stepCamera, type Camera } from "@/lib/pinball/camera";
import { GOAL_TEXT, almostMission, almostRecord } from "@/lib/pinball/feedback";
import {
  createMission,
  currentGoal,
  goalRemaining,
  missionForRank,
  rankMultiplier,
  type MissionState,
} from "@/lib/pinball/missions";
import {
  PLUNGER_MAX_PULL,
  createTable,
  isBallOnPlunger,
  releasePlunger,
  resetBall,
  setPlungerPull,
  stepTable,
  type Ball,
  type Table,
} from "@/lib/pinball/pinballPhysics";
import { isNewBest } from "@/lib/pinball/records";
import { buzz } from "@/lib/utils/haptics";
import Launcher from "./pinball/Launcher";
import { controlsHeight, layoutBoard } from "./pinball/boardView";
import { BallPip, GoalIcon } from "./pinball/missionIcons";
import { PLANET_COLORS, addImpact, createFx, type SpaceFx, type SpaceSprites, type View } from "./pinball/spaceKit";
import { drawFrame, recordTrails, updateImpacts } from "./pinball/spaceRender";
import { buildSprites } from "./pinball/spaceSprites";
import { METEOR_NOTES, RANK_UP_NOTES, playArpeggio } from "./pinball/sounds";
import { spaceBestStore } from "./pinball/stores";

const TOTAL_BALLS = 5;
/** 進檯面後這段時間內掉球會免費還一顆，避免一發射就沒了 */
const BALL_SAVE_SECONDS = 8;
/** 按鈕可以蓋住檯面最下面這麼高（檯面座標）：擋板底下只是掉球的地方 */
const TABLE_OVERLAP = 34;
/** 重重撞到時畫面停多久（秒），以及兩次之間至少隔多久 */
const HIT_STOP = 0.035;
const HIT_STOP_GAP = 0.3;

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
  /** 彈珠在拉桿上等發射：右下角換成大拉桿 */
  const [ready, setReady] = useState(false);
  const [pull, setPull] = useState(0);
  const [pulling, setPulling] = useState(false);
  /** 上一次放開時拉了多少 */
  const [lastPull, setLastPull] = useState<number | null>(null);
  const best = useSyncExternalStore(
    spaceBestStore.subscribe,
    spaceBestStore.get,
    spaceBestStore.getServer
  );
  const tableRef = useRef<Table | null>(null);
  const viewRef = useRef<View | null>(null);
  const spritesRef = useRef<SpaceSprites | null>(null);
  const fxRef = useRef<SpaceFx>(createFx());
  const cameraRef = useRef<Camera | null>(null);
  const inputRef = useRef({ left: false, right: false });
  const pointersRef = useRef(new Map<number, "left" | "right">());
  const keysRef = useRef({ left: false, right: false });
  const scoreRef = useRef(0);
  const ballsRef = useRef(TOTAL_BALLS);
  const overRef = useRef(false);
  /** 拉桿拖曳狀態：哪一根手指在拉、起點在哪 */
  const pullRef = useRef<{ pointerId: number | null; startY: number }>({ pointerId: null, startY: 0 });
  const readyRef = useRef(false);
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
      if ((left && !prev.left) || (right && !prev.right)) {
        audioManager.pop();
        buzz();
      }
      inputRef.current = { left, right };
      setPressed({ left, right });
    }
  }, []);

  /** 放開拉桿：依下拉深度把彈珠打出去 */
  const release = useCallback(() => {
    const table = tableRef.current;
    if (!table) return;
    const ratio = table.plunger.pull / PLUNGER_MAX_PULL;
    setPull(0);
    if (releasePlunger(table) > 0) {
      audioManager.whoosh();
      buzz("bump");
      setLastPull(ratio);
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
    fx.sparks = [];
    fx.ripples = [];
    fx.flashAll = null;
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
    setPull(0);
    setMission(createMission());
  }, [initTable]);

  const handleResize = useCallback(() => {
    const wrapper = wrapperRef.current;
    const canvas = canvasRef.current;
    const table = tableRef.current;
    if (!wrapper || !canvas || !table) return;
    const controls = controlsHeight(wrapper.clientHeight);
    const board = layoutBoard(wrapper, canvas, controls, TABLE_OVERLAP);
    if (!board) return;
    wrapper.parentElement?.style.setProperty("--controls", `${controls}px`);
    const cam = cameraRef.current ?? createCamera(board);
    cameraRef.current = cam;
    snapCamera(cam, board);

    // 小地圖：橫向放大時放在右邊分數和按鈕之間
    const { w, h, insets } = board;
    const mapTop = insets.top + 100;
    const mapH = Math.min(150, h - insets.bottom - mapTop - Math.min(112, h * 0.31) - 24);
    const mapW = mapH * 0.588;
    const map = board.follow && mapH > 60 ? { x: w - insets.right - 16 - mapW, y: mapTop, w: mapW, h: mapH } : null;
    const view = { ...board, cam: cam.y, map };
    viewRef.current = view;
    spritesRef.current = buildSprites(view, table);
  }, []);

  // ---------- 主迴圈 ----------
  useEffect(() => {
    // 初始 state 已是新局的值，這裡只需要建立檯面
    initTable();
    handleResize();
    const wrapper = wrapperRef.current;
    if (!wrapper) return;
    const ro = new ResizeObserver(() => handleResize());
    ro.observe(wrapper);

    const fx = fxRef.current;
    const popup = (x: number, y: number, text: string) => {
      fx.popups.push({ x, y, text, t: fx.time });
    };
    // 使用者的裝置設了「減少動態效果」就不震動畫面、不停頓
    const calm = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    let lastStop = 0;
    const impact = (x: number, y: number, r: number, color: string, power: number) => {
      addImpact(fx, x, y, r, color, power);
      if (calm) fx.shake = 0;
      else if (power >= 0.6 && fx.time - lastStop > HIT_STOP_GAP) {
        lastStop = fx.time;
        fx.freeze = HIT_STOP;
      }
    };
    const flashAll = (color: string) => {
      if (!calm) fx.flashAll = { t: fx.time, color };
    };
    const balls: Ball[] = [];
    const syncMission = (table: Table) => {
      const m = table.mission;
      fx.goal = currentGoal(m).kind;
      setMission({ ...m });
    };

    const update = (dt: number) => {
      const table = tableRef.current;
      if (!table || overRef.current) return;
      updateImpacts(fx, dt);
      if (fx.freeze > 0) {
        fx.freeze -= dt;
        return;
      }
      // 鍵盤按住時拉桿慢慢往下
      if (keyPullRef.current) {
        setPlungerPull(table, table.plunger.pull + 140 * dt);
        setPull(table.plunger.pull / PLUNGER_MAX_PULL);
      }
      const events = stepTable(table, dt, inputRef.current);
      const before = scoreRef.current;
      for (const e of events) {
        if (e.type === "bumper") {
          scoreRef.current += e.score;
          fx.flash.set(e.id, fx.time);
          popup(e.x, e.y - 30, `+${e.score}`);
          const planet = PLANET_COLORS[e.id];
          impact(e.x, e.y, planet ? 26 : 13, planet ? planet[0] : "#B388FF", planet ? 0.7 : 0.4);
          buzz();
          if (planet) audioManager.pop();
          else audioManager.bubble();
        } else if (e.type === "rollover") {
          scoreRef.current += e.score;
          popup(e.x, e.y - 20, `+${e.score}`);
          impact(e.x, e.y, 12, "#FFD740", 0.1);
          audioManager.ding();
        } else if (e.type === "bonus") {
          scoreRef.current += e.score;
          showBanner(`星星全亮！+${e.score}`, 2000);
          audioManager.success();
        } else if (e.type === "multiball") {
          showBanner(`流星雨！彈珠變 ${e.balls} 顆！`, 2200);
          flashAll("#FFD740");
          buzz("success");
          playArpeggio(METEOR_NOTES, 0.07);
        } else if (e.type === "ballLost") {
          audioManager.bubble();
        } else if (e.type === "slingshot") {
          scoreRef.current += e.score;
          fx.flash.set(e.id, fx.time);
          impact(e.x, e.y, 6, "#EFB7FF", 0.3);
          buzz();
          audioManager.bubble();
        } else if (e.type === "target") {
          scoreRef.current += e.score;
          popup(e.x - 30, e.y, `+${e.score}`);
          impact(e.x - 4, e.y, 4, "#FFB74D", 0.4);
          buzz();
          audioManager.pop();
        } else if (e.type === "targetBank") {
          scoreRef.current += e.score;
          showBanner(`靶子全倒！+${e.score}`, 1800);
          audioManager.success();
        } else if (e.type === "wormhole") {
          scoreRef.current += e.score;
          popup(e.x, e.y - 26, `+${e.score}`);
          impact(e.x, e.y, 14, "#EA80FC", 0.3);
          buzz();
          audioManager.whoosh();
        } else if (e.type === "warpOut") {
          audioManager.bubble();
        } else if (e.type === "ramp") {
          scoreRef.current += e.score;
          popup(e.x + 30, e.y - 10, `+${e.score}`);
          audioManager.ding();
        } else if (e.type === "kickback") {
          fx.flash.set(`kickback-${e.side}`, fx.time);
          impact(e.x, e.y, 10, "#69F0AE", 0.5);
          buzz("bump");
          showBanner("救回來了！");
          audioManager.whoosh();
        } else if (e.type === "missionProgress") {
          syncMission(table);
        } else if (e.type === "mission") {
          syncMission(table);
          showBanner(`很棒！接著${GOAL_TEXT[currentGoal(table.mission).kind]}`, 2200);
          buzz("success");
          audioManager.ding();
        } else if (e.type === "missionComplete") {
          scoreRef.current += e.score;
          syncMission(table);
          showBanner(`任務完成！升到第 ${e.rank} 級`, 2600);
          flashAll("#69F0AE");
          buzz("success");
          if (e.rank === 2 || e.rank === 4) showBanner("小衛星出現了，撞撞看！", 2200);
          else showBanner(`新任務：${missionForRank(e.rank).name}`, 2000);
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
            showBanner("球還給你，再來一次！");
          } else if (ballsRef.current <= 0) {
            overRef.current = true;
            const record = isNewBest(scoreRef.current, spaceBestStore.get());
            if (record) spaceBestStore.set(scoreRef.current);
            setNewRecord(record);
            setGameOver(true);
            buzz("success");
            audioManager.chime();
          } else {
            audioManager.wrong();
            buzz("bump");
            showBanner(almostMission(table.mission) ?? "哎呀！再來一顆", 2200);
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

      // 彈珠停在拉桿上時跳出大拉桿；拉桿畫面位置平滑跟上
      fx.ready = isBallOnPlunger(table);
      if (fx.ready !== readyRef.current) {
        readyRef.current = fx.ready;
        setReady(fx.ready);
      }
      fx.visPull += (table.plunger.pull - fx.visPull) * Math.min(1, dt * 45);
      recordTrails(fx, table);
      if (fx.popups.length > 0 && fx.time - fx.popups[0].t >= 0.9) {
        fx.popups = fx.popups.filter((p) => fx.time - p.t < 0.9);
      }
      const view = viewRef.current;
      const cam = cameraRef.current;
      if (view && cam) {
        balls.length = 0;
        if (table.ball) balls.push(table.ball, ...table.extras);
        stepCamera(cam, view, balls, dt);
        view.cam = cam.y;
      }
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
  // 彈珠等發射時，在畫面任何地方往下拖就是拉拉桿；打的時候按畫面左半邊、右半邊都能打擋板
  const onPointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    const target = e.target as HTMLElement;
    if (gameOver || target.closest("button")) return;
    audioManager.init();
    const table = tableRef.current;
    if (!table) return;
    const flipper = target.closest<HTMLElement>("[data-flipper]")?.dataset.flipper;
    if (!flipper && pullRef.current.pointerId === null && isBallOnPlunger(table)) {
      pullRef.current = { pointerId: e.pointerId, startY: e.clientY };
      setPulling(true);
    } else if (pullRef.current.pointerId === null || flipper) {
      pointersRef.current.set(e.pointerId, (flipper ?? (e.clientX < window.innerWidth / 2 ? "left" : "right")) as "left" | "right");
      syncInput();
    }
    try {
      e.currentTarget.setPointerCapture(e.pointerId);
    } catch {
      // 指標已失效時略過，狀態已記錄
    }
  };

  const onPointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    const table = tableRef.current;
    if (pullRef.current.pointerId !== e.pointerId || !table) return;
    const ratio = pullRatio(pullRef.current.startY, e.clientY, window.innerHeight);
    setPlungerPull(table, ratio * PLUNGER_MAX_PULL);
    setPull(ratio);
  };

  const onPointerUp = (e: React.PointerEvent<HTMLDivElement>) => {
    if (pullRef.current.pointerId === e.pointerId) {
      pullRef.current.pointerId = null;
      setPulling(false);
      // 有拉到才會發射；幾乎沒拉就放開，拉桿彈回原位可以再拉一次
      release();
    }
    if (pointersRef.current.delete(e.pointerId)) syncInput();
  };

  const missionDef = missionForRank(mission.rank);
  const goal = currentGoal(mission);
  const remaining = goalRemaining(mission);
  const mult = rankMultiplier(mission.rank);
  const gap = gameOver && !newRecord ? almostRecord(score, best) : null;

  return (
    <div
      className="fixed inset-0 bg-[#05071A] text-white select-none"
      style={{ touchAction: "none" }}
      onPointerDown={onPointerDown}
      onPointerMove={onPointerMove}
      onPointerUp={onPointerUp}
      onPointerCancel={onPointerUp}
      onContextMenu={(e) => e.preventDefault()}
    >
      <div ref={wrapperRef} className="board-canvas">
        <canvas ref={canvasRef} className="absolute inset-0 w-full h-full" />
      </div>

      {/* 任務：三個目標照順序做，做完的打勾、現在的發亮 */}
      <div className="board-mission board-panel border-[#FFD740]/50">
        <div className="flex items-baseline gap-1.5 whitespace-nowrap">
          <span className="truncate text-sm font-black leading-tight">{missionDef.name}</span>
          <span className="text-xs font-black leading-tight text-[#69F0AE]">{mult > 1 ? `分數×${mult}` : ""}</span>
        </div>
        <div className="flex items-center gap-1.5">
          {missionDef.goals.map((g, i) => {
            const now = i === mission.stage;
            return (
              <div
                key={i}
                className={`relative flex h-7 w-7 items-center justify-center rounded-full ${
                  i < mission.stage
                    ? "bg-[#22A861]"
                    : now
                      ? "bg-[#FFD740]/25 ring-2 ring-[#FFD740]"
                      : "bg-white/10 opacity-50"
                }`}
              >
                {i < mission.stage ? <Icon name="check" size={18} /> : <GoalIcon kind={g.kind} size={20} />}
                {now && remaining > 1 && (
                  <span className="absolute -right-2 -top-2 min-w-5 rounded-full bg-[#F0629B] px-1 text-center text-xs font-black leading-5">
                    {remaining}
                  </span>
                )}
              </div>
            );
          })}
        </div>
        <p className="hidden landscape:block text-sm font-bold leading-tight text-[#FFE57F]">{GOAL_TEXT[goal.kind]}</p>
      </div>

      {/* 分數與剩下的彈珠 */}
      <div className="board-score board-panel border-[#00E5FF]/50">
        <span className="text-2xl font-black leading-none text-[#FFEA00] tabular-nums" aria-label={`分數 ${score}`}>
          {score.toLocaleString()}
        </span>
        <span className="flex gap-0.5" role="img" aria-label={`還有 ${ballsLeft} 顆彈珠`}>
          {Array.from({ length: TOTAL_BALLS }, (_, i) => (
            <BallPip key={i} on={i < ballsLeft} />
          ))}
        </span>
      </div>

      {banner && !gameOver && (
        <div className="board-banner">
          <div
            key={banner}
            className="rounded-2xl border-2 border-[#FFD740] bg-[#10123D]/90 px-4 py-2 text-center text-lg font-black leading-snug text-[#FFE57F] text-balance landscape:max-lg:px-2 landscape:max-lg:py-0.5 landscape:max-lg:text-base animate-bounce-in"
          >
            {banner}
          </div>
        </div>
      )}

      {/* 擋板按鈕；等發射時右邊讓給大拉桿 */}
      {(["left", "right"] as const).map((side) => (
        <div
          key={side}
          data-flipper={side}
          data-on={pressed[side] || undefined}
          className={`flipper-btn flipper-${side} ${side === "right" && ready ? "invisible" : ""}`}
        >
          <svg viewBox="0 0 64 40" className="w-[min(64px,60%)]" aria-hidden>
            <g transform={side === "right" ? "matrix(-1 0 0 1 64 0)" : undefined}>
              <path d="M12 38a10 10 0 0 1-5-18.5L52 3.4a5 5 0 0 1 4 9.2L17 36.5A10 10 0 0 1 12 38z" fill="#fff" />
              <circle cx="12" cy="28" r="4" fill="#F0629B" />
              {/* 往上彈的箭頭：單看擋板的形狀看不出要做什麼 */}
              <path d="M54 36V22M48 27l6-6 6 6" fill="none" stroke="#FFE057" strokeWidth="4" strokeLinecap="round" strokeLinejoin="round" />
            </g>
          </svg>
        </div>
      ))}

      {ready && !gameOver && <Launcher ratio={pull} last={lastPull} pulling={pulling || pull > 0} />}

      {gameOver && (
        <ResultCard
          dark
          title={newRecord ? "新紀錄！" : "太空任務結束"}
          message={gap !== null ? `只差 ${gap.toLocaleString()} 分就破紀錄，再試一次！` : mission.rank > 1 ? `升到第 ${mission.rank} 級` : "完成任務就能升級喔！"}
          art={<ResultPlanet record={newRecord} />}
          actions={
            <ToyButton tone="yellow" size="lg" icon="restart" onClick={startGame}>
              再玩一次
            </ToyButton>
          }
        >
          <div className="text-5xl font-black leading-none text-[#FFEA00] tabular-nums">{score.toLocaleString()}</div>
          <div className="mt-2 text-base font-bold opacity-75">最高分 {Math.max(best, score).toLocaleString()}</div>
        </ResultCard>
      )}
    </div>
  );
}

/** 結算的圖：戴著光環的星球；破紀錄時多一頂皇冠 */
function ResultPlanet({ record }: { record: boolean }) {
  return (
    <svg viewBox="0 0 160 120" className="mx-auto w-40" aria-hidden>
      <g fill="#FFE57F">
        <path d="M20 24l3 7 7 3-7 3-3 7-3-7-7-3 7-3zM142 74l2 5 5 2-5 2-2 5-2-5-5-2 5-2z" />
        <circle cx="136" cy="22" r="3" />
        <circle cx="30" cy="88" r="2.5" />
      </g>
      <path d="M14 78c-6-10 18-24 66-34" fill="none" stroke="#B9A5F5" strokeWidth="7" strokeLinecap="round" />
      <circle cx="80" cy="66" r="38" fill="#FF80AB" />
      <path d="M46 50a38 38 0 0 0 62 42 44 44 0 0 1-62-42z" fill="#E0578A" />
      <circle cx="68" cy="60" r="4.5" fill="#24305E" />
      <circle cx="94" cy="60" r="4.5" fill="#24305E" />
      <path d="M72 72q9 9 18 0" fill="none" stroke="#24305E" strokeWidth="4" strokeLinecap="round" />
      <circle cx="58" cy="70" r="5" fill="#FFC2D9" />
      <circle cx="104" cy="70" r="5" fill="#FFC2D9" />
      <path d="M14 78c8 12 50 8 88-8s50-34 42-44" fill="none" stroke="#D9CCFF" strokeWidth="7" strokeLinecap="round" />
      {record && (
        <path
          d="M58 30l-4-24 14 11 12-15 12 15 14-11-4 24z"
          fill="#FFCA3A"
          stroke="#DB9E10"
          strokeWidth="3"
          strokeLinejoin="round"
        />
      )}
    </svg>
  );
}
