"use client";

import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from "react";
import ArtCanvas from "@/components/toddler/ArtCanvas";
import { RoundButton, ResultCard, ToyButton } from "@/components/ui/kit";
import { audioManager } from "@/lib/audio/AudioManager";
import { useSettings } from "@/lib/settings/SettingsContext";
import { createCamera, pullRatio, snapCamera, stepCamera, type Camera } from "@/lib/pinball/camera";
import {
  PLUNGER_MAX_PULL,
  SLOT_SCORES,
  SLOT_TOP_Y,
  createTable,
  dropBall,
  isBallOnPlunger,
  releasePlunger,
  setPlungerPull,
  stepTable,
  type NightMarketTable,
} from "@/lib/pinball/nightMarketPhysics";
import {
  STICKER_BY_ID,
  addStickers,
  createRound,
  scoreLanding,
  stickerKinds,
  type RoundState,
} from "@/lib/pinball/nightMarketRewards";
import { buzz } from "@/lib/utils/haptics";
import Launcher from "./pinball/Launcher";
import StickerBook from "./pinball/StickerBook";
import { layoutBoard } from "./pinball/boardView";
import { BallPip } from "./pinball/missionIcons";
import {
  buildNightSprites,
  createNightFx,
  drawNightFrame,
  pruneNightFx,
  type NightSprites,
  type NightView,
} from "./pinball/nightRender";
import { COMBO_NOTES, RAINBOW_NOTES, STICKER_NOTES, playArpeggio } from "./pinball/sounds";
import { stickerDrawer } from "./pinball/stickerArt";
import { stickerBookStore } from "./pinball/stores";

const TOTAL_BALLS = 10;
/** 直向時檯面下面只要留一點邊 */
const BOTTOM_GAP = 16;
/** 檯面上沒有彈珠時，等這麼久（秒）自動投下一顆到拉桿上 */
const AUTO_DROP_DELAY = 0.6;
/** 獎品跳出來到飛進貼紙簿的時間，跟 globals.css 的 prize-pop 一致 */
const PRIZE_MS = 1900;
const TOP_SCORE = Math.max(...SLOT_SCORES);

/** 掉進格子拿到的獎品：從那一格跳出來，再飛進貼紙簿 */
interface Prize {
  key: number;
  ids: string[];
  fresh: string[];
  points: number;
  /** 那一格在畫面上的位置（px） */
  x: number;
  y: number;
}

export default function NightMarketPinballGame() {
  const { settings } = useSettings();
  const wrapperRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const bookBtnRef = useRef<HTMLDivElement>(null);

  const [score, setScore] = useState(0);
  const [ballsLeft, setBallsLeft] = useState(TOTAL_BALLS);
  const [gameOver, setGameOver] = useState(false);
  const [toast, setToast] = useState<string | null>(null);
  const [prize, setPrize] = useState<Prize | null>(null);
  const [bookOpen, setBookOpen] = useState(false);
  /** 這一局拿到的貼紙（結算畫面用） */
  const [gameStickers, setGameStickers] = useState<string[]>([]);
  const [ready, setReady] = useState(false);
  const [pull, setPull] = useState(0);
  const [pulling, setPulling] = useState(false);
  /** 上一次放開時拉了多少 */
  const [lastPull, setLastPull] = useState<number | null>(null);
  const book = useSyncExternalStore(stickerBookStore.subscribe, stickerBookStore.get, stickerBookStore.getServer);

  const tableRef = useRef<NightMarketTable | null>(null);
  const viewRef = useRef<NightView | null>(null);
  const spritesRef = useRef<NightSprites | null>(null);
  const cameraRef = useRef<Camera | null>(null);
  const fxRef = useRef(createNightFx());
  const scoreRef = useRef(0);
  const ballsRef = useRef(TOTAL_BALLS);
  const roundRef = useRef<RoundState>(createRound());
  const gameStickersRef = useRef<string[]>([]);
  /** 貼紙簿打開時暫停 */
  const pausedRef = useRef(false);
  /** 拉桿拖曳狀態：哪一根手指在拉、起點在哪 */
  const pullRef = useRef<{ pointerId: number | null; startY: number }>({ pointerId: null, startY: 0 });
  /** 檯面空著多久了，到 AUTO_DROP_DELAY 就自動投下一顆 */
  const autoDropRef = useRef(0);
  const keyPullRef = useRef(false);
  const readyRef = useRef(false);
  const overTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const toastTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const toastQueueRef = useRef<{ text: string; ms: number }[]>([]);
  const animRef = useRef<number | null>(null);

  useEffect(() => {
    audioManager.init();
    audioManager.setVolume(settings.volume);
  }, [settings.volume]);

  useEffect(() => {
    pausedRef.current = bookOpen;
  }, [bookOpen]);

  const showToast = useCallback((text: string, ms = 1600) => {
    const q = toastQueueRef.current;
    q.push({ text, ms });
    if (q.length > 3) q.shift();
    if (toastTimerRef.current) return;
    const step = () => {
      const item = toastQueueRef.current.shift();
      if (!item) {
        toastTimerRef.current = null;
        setToast(null);
        return;
      }
      setToast(item.text);
      toastTimerRef.current = setTimeout(step, item.ms);
    };
    step();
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
    // 檯面上先沒有彈珠，主迴圈會自動投第一顆
    tableRef.current = createTable();
    scoreRef.current = 0;
    ballsRef.current = TOTAL_BALLS;
    roundRef.current = createRound();
    gameStickersRef.current = [];
    pullRef.current.pointerId = null;
    autoDropRef.current = 0;
    fxRef.current = createNightFx();
  }, []);

  const startGame = useCallback(() => {
    if (overTimerRef.current) clearTimeout(overTimerRef.current);
    if (toastTimerRef.current) clearTimeout(toastTimerRef.current);
    toastTimerRef.current = null;
    toastQueueRef.current = [];
    setToast(null);
    setPrize(null);
    initTable();
    setScore(0);
    setBallsLeft(TOTAL_BALLS);
    setGameOver(false);
    setGameStickers([]);
  }, [initTable]);

  const handleResize = useCallback(() => {
    const wrapper = wrapperRef.current;
    const canvas = canvasRef.current;
    const table = tableRef.current;
    if (!wrapper || !canvas || !table) return;
    const board = layoutBoard(wrapper, canvas, BOTTOM_GAP, 0);
    if (!board) return;
    const cam = cameraRef.current ?? createCamera(board);
    cameraRef.current = cam;
    snapCamera(cam, board);
    const view = { ...board, cam: cam.y };
    viewRef.current = view;
    spritesRef.current = buildNightSprites(view, table);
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

    /** 這顆拿到的貼紙：貼進收集簿、從格子跳出來、唸出名字 */
    const collect = (ids: string[], points: number, x: number) => {
      const { book: next, fresh } = addStickers(stickerBookStore.get(), ids);
      stickerBookStore.set(next);
      gameStickersRef.current.push(...ids);
      const view = viewRef.current;
      if (view) {
        setPrize((p) => ({
          key: (p?.key ?? 0) + 1,
          ids,
          fresh,
          points,
          x: view.ox + x * view.scale,
          y: view.oy + (SLOT_TOP_Y + 26 - view.cam) * view.scale,
        }));
      }
      const name = STICKER_BY_ID.get(ids[0])?.name;
      if (name) audioManager.speak(name);
      if (fresh.length > 0) playArpeggio(STICKER_NOTES, 0.09);
    };

    const update = (dt: number) => {
      const table = tableRef.current;
      const fx = fxRef.current;
      if (!table || pausedRef.current) return;
      fx.time += dt;
      // 鍵盤按住時拉桿慢慢往下
      if (keyPullRef.current) {
        setPlungerPull(table, table.plunger.pull + 140 * dt);
        setPull(table.plunger.pull / PLUNGER_MAX_PULL);
      }
      let hitPin = false;
      for (const e of stepTable(table, dt)) {
        if (e.type === "pin") {
          hitPin = true;
          fx.pinHits.push({ x: e.x, y: e.y, t: fx.time });
        } else if (e.type === "nudge") {
          audioManager.bubble();
        } else if (e.type === "star") {
          fx.starFlash.set(e.index, fx.time);
          audioManager.ding();
          buzz();
        } else if (e.type === "lucky") {
          showToast("彩虹彈珠！這顆分數變兩倍", 2000);
          playArpeggio(RAINBOW_NOTES, 0.06);
          buzz("success");
        } else if (e.type === "slot") {
          const landing = scoreLanding(roundRef.current, e.slot, e.score, e.lucky);
          scoreRef.current += landing.points;
          setScore(scoreRef.current);
          fx.popups.push({
            x: e.x,
            y: SLOT_TOP_Y - 14,
            text: `+${landing.points}`,
            t: fx.time,
            big: landing.mult > 1 || e.score === TOP_SCORE,
          });
          fx.slotFlash.set(e.slot, fx.time);
          buzz("success");
          if (landing.streak >= 2) {
            showToast(`又進同一格！分數 ×${landing.streak >= 3 ? 3 : 2}`, 1700);
            playArpeggio(COMBO_NOTES, 0.08);
          } else if (e.score === TOP_SCORE) audioManager.success();
          else audioManager.ding();
          collect(landing.stickers, landing.points, e.x);
          ballsRef.current -= 1;
          setBallsLeft(ballsRef.current);
          // 還有彈珠的話，主迴圈會自動投下一顆；最後一顆等獎品飛完再結算
          if (ballsRef.current === 0) {
            overTimerRef.current = setTimeout(() => {
              setGameStickers([...gameStickersRef.current]);
              setGameOver(true);
              audioManager.chime();
            }, PRIZE_MS);
          }
        }
      }
      if (hitPin) audioManager.pop();
      pruneNightFx(fx);

      // 檯面上沒有彈珠、還有沒打的：等一下自動從投珠口投一顆，掉到拉桿上等發射
      if (!table.ball && ballsRef.current > 0) {
        autoDropRef.current += dt;
        if (autoDropRef.current >= AUTO_DROP_DELAY) {
          autoDropRef.current = 0;
          if (dropBall(table)) audioManager.pop();
        }
      } else {
        autoDropRef.current = 0;
      }

      // 彈珠停在拉桿上時跳出大拉桿；拉桿畫面位置平滑跟上
      const now = isBallOnPlunger(table);
      if (now !== readyRef.current) {
        readyRef.current = now;
        setReady(now);
      }
      fx.visPull += (table.plunger.pull - fx.visPull) * Math.min(1, dt * 45);
      const view = viewRef.current;
      const cam = cameraRef.current;
      if (view && cam) {
        stepCamera(cam, view, table.ball ? [table.ball] : [], dt);
        view.cam = cam.y;
      }
    };

    let last = 0;
    const loop = (now: number) => {
      const ctx = canvasRef.current?.getContext("2d");
      const view = viewRef.current;
      const table = tableRef.current;
      const sprites = spritesRef.current;
      if (ctx && view && table && sprites) {
        const dt = last ? Math.min(1 / 30, (now - last) / 1000) : 0;
        last = now;
        update(dt);
        drawNightFrame(ctx, view, table, roundRef.current, fxRef.current, sprites);
      }
      animRef.current = requestAnimationFrame(loop);
    };
    animRef.current = requestAnimationFrame(loop);

    // 鍵盤（桌機）：按住空白鍵或 ↓ 拉桿，放開發射
    const onKey = (down: boolean) => (e: KeyboardEvent) => {
      if (e.key !== " " && e.key !== "ArrowDown") return;
      if (pausedRef.current || ballsRef.current === 0) return;
      if (down) keyPullRef.current = true;
      else if (keyPullRef.current) {
        keyPullRef.current = false;
        release();
      }
      e.preventDefault();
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
      if (overTimerRef.current) clearTimeout(overTimerRef.current);
      if (toastTimerRef.current) clearTimeout(toastTimerRef.current);
    };
  }, [handleResize, initTable, release, showToast]);

  // ---------- 觸控 ----------
  // 彈珠會自己掉到拉桿上；等發射時在畫面任何地方按住往下拖就是拉拉桿，放開發射
  const onPointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if ((e.target as HTMLElement).closest("button")) return;
    audioManager.init();
    const table = tableRef.current;
    if (!table || pullRef.current.pointerId !== null || !isBallOnPlunger(table)) return;
    pullRef.current = { pointerId: e.pointerId, startY: e.clientY };
    setPulling(true);
    try {
      e.currentTarget.setPointerCapture(e.pointerId);
    } catch {
      // 指標已失效時略過，拖曳狀態已記錄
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
    if (pullRef.current.pointerId !== e.pointerId) return;
    pullRef.current.pointerId = null;
    setPulling(false);
    // 有拉到才會發射；幾乎沒拉就放開，拉桿彈回原位可以再拉一次
    release();
  };

  /** 貼紙簿按鈕的中心：獎品最後飛到這裡 */
  const bookSpot = () => {
    const r = bookBtnRef.current?.getBoundingClientRect();
    return r ? { x: r.left + r.width / 2, y: r.top + r.height / 2 } : { x: window.innerWidth, y: 0 };
  };

  /** 結算畫面：這局拿到的貼紙，同一種只列一次 */
  const earned = [...new Set(gameStickers)];

  return (
    <>
      <div
        className="fixed inset-0 bg-[#1A1035] text-white select-none"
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

        {/* 分數與還沒打的彈珠 */}
        <div className="night-score board-panel border-[#FFCA3A]/60">
          <span className="text-3xl font-black leading-none text-[#FFE057] tabular-nums" aria-label={`分數 ${score}`}>
            {score.toLocaleString()}
          </span>
          <span className="grid grid-cols-5 gap-0.5" role="img" aria-label={`還有 ${ballsLeft} 顆彈珠`}>
            {Array.from({ length: TOTAL_BALLS }, (_, i) => (
              <BallPip key={i} on={i < ballsLeft} size={16} />
            ))}
          </span>
        </div>
        <div ref={bookBtnRef} className="night-book">
          <RoundButton label="貼紙簿" icon="book" tone="orange" onClick={() => setBookOpen(true)} />
          <span
            key={stickerKinds(book)}
            className="absolute -right-1 -top-1 min-w-6 rounded-full bg-white px-1 text-center text-sm font-black leading-6 text-ink tabular-nums animate-bounce-in pointer-events-none"
          >
            {stickerKinds(book)}
          </span>
        </div>

        {toast && !gameOver && (
          <div className="board-banner">
            <div
              key={toast}
              className="rounded-2xl border-2 border-[#FFCA3A] bg-[#4B1B52]/95 px-4 py-2 text-center text-lg font-black leading-snug text-[#FFF0B0] text-balance animate-bounce-in"
            >
              {toast}
            </div>
          </div>
        )}

        {prize && !gameOver && <PrizePop key={prize.key} prize={prize} target={bookSpot} />}

        {ready && !gameOver && <Launcher warm ratio={pull} last={lastPull} pulling={pulling || pull > 0} />}

        {gameOver && (
          <ResultCard
            dark
            title="彈珠打完了！"
            message={`拿到 ${earned.length} 種貼紙`}
            art={<ArtCanvas draw={stickerDrawer("lantern")} size={104} className="mx-auto" />}
            actions={
              <>
                <ToyButton tone="white" size="lg" icon="book" onClick={() => setBookOpen(true)}>
                  貼紙簿
                </ToyButton>
                <ToyButton tone="yellow" size="lg" icon="restart" onClick={startGame}>
                  再玩一次
                </ToyButton>
              </>
            }
          >
            <div className="text-5xl font-black leading-none text-[#FFE057] tabular-nums">{score.toLocaleString()}</div>
            <div className="mt-3 flex flex-wrap justify-center gap-1.5">
              {earned.map((id) => (
                <span key={id} className="rounded-xl bg-white p-1">
                  <ArtCanvas draw={stickerDrawer(id)} size={40} />
                </span>
              ))}
            </div>
          </ResultCard>
        )}
      </div>

      {/* 放在全螢幕那層外面，才能蓋過返回鍵 */}
      {bookOpen && <StickerBook book={book} onClose={() => setBookOpen(false)} />}
    </>
  );
}

/** 獎品從格子跳到畫面中間、報出名字，再飛進貼紙簿 */
function PrizePop({ prize, target }: { prize: Prize; target: () => { x: number; y: number } }) {
  const [style] = useState<React.CSSProperties>(() => {
    const to = target();
    const mid = { x: window.innerWidth / 2, y: window.innerHeight * 0.42 };
    return {
      "--from": `${prize.x - mid.x}px, ${prize.y - mid.y}px`,
      "--to": `${to.x - mid.x}px, ${to.y - mid.y}px`,
      left: mid.x,
      top: mid.y,
      animationDuration: `${PRIZE_MS}ms`,
    } as React.CSSProperties;
  });
  const main = STICKER_BY_ID.get(prize.ids[0]);
  return (
    <div className="prize-pop" style={style} aria-live="polite">
      <div className="flex items-center gap-2">
        {prize.ids.map((id) => (
          <span key={id} className="relative">
            <ArtCanvas draw={stickerDrawer(id)} size={prize.ids.length > 1 ? 76 : 108} />
            {prize.fresh.includes(id) && (
              <span className="absolute -left-2 -top-2 -rotate-12 rounded-full bg-[#F0629B] px-2 text-sm font-black leading-6 text-white">新的！</span>
            )}
          </span>
        ))}
      </div>
      <span className="text-2xl font-black leading-tight">{main?.name}</span>
    </div>
  );
}
