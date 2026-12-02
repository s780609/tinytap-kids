"use client";

import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from "react";
import { audioManager } from "@/lib/audio/AudioManager";
import { useSettings } from "@/lib/settings/SettingsContext";
import {
  BALL_R,
  DROP_X,
  DROP_Y,
  FIELD_LEFT,
  FLOOR_Y,
  LANE_X,
  PIN_R,
  PLUNGER_MAX_PULL,
  PLUNGER_REST_Y,
  SLOT_COUNT,
  SLOT_SCORES,
  SLOT_TOP_Y,
  SLOT_W,
  STAR_PINS,
  TABLE_H,
  TABLE_W,
  createTable,
  dropBall,
  isBallOnPlunger,
  releasePlunger,
  setPlungerPull,
  stepTable,
  type NightMarketTable,
} from "@/lib/pinball/nightMarketPhysics";
import {
  ALL_STICKERS,
  SLOT_STICKERS,
  STICKER_BY_ID,
  addStickers,
  createRound,
  scoreLanding,
  stickerKinds,
  type RoundState,
} from "@/lib/pinball/nightMarketRewards";
import {
  COMBO_NOTES,
  RAINBOW_NOTES,
  STICKER_NOTES,
  playArpeggio,
} from "./pinball/sounds";
import { stickerBookStore } from "./pinball/stores";

const TOTAL_BALLS = 10;
// 直向（手機）：上面留給分數，下面留給拉桿把手與珠盤
const HUD_TOP = 48;
const CONTROLS_H = 64;
/** 橫向：檯面放中間、兩側放分數，檯面下方要留珠盤和拉桿把手的高度 */
const BELOW_TABLE = 95;
const SIDE_MIN = 96;
const KNOB_R = 20;
/** 手指往下拖這麼多 px 就算拉到底 */
const PULL_TRAVEL = 120;
/** 珠盤（檯面座標）：在機台正下方、拉桿把手左邊，裝著還沒打的彈珠 */
const TRAY_X = FIELD_LEFT + 6;
const TRAY_Y = TABLE_H + 14;
const TRAY_W = 300;
const TRAY_H = 34;
/** 檯面上沒有彈珠時，等這麼久（秒）自動投下一顆到拉桿上 */
const AUTO_DROP_DELAY = 0.6;

/** 最高分的格子：分數牌用紅字、進球時播比較熱鬧的音效 */
const TOP_SCORE = Math.max(...SLOT_SCORES);

const RAINBOW = ["#F44336", "#FFEB3B", "#4CAF50", "#2196F3", "#9C27B0"];
/** 檯面上淡淡的卡通圖案：[圖案, x, y, 大小] */
const DECORATIONS: [string, number, number, number][] = [
  ["🎈", 110, 150, 46],
  ["⭐", 262, 140, 40],
  ["🐻", 185, 330, 84],
  ["🍡", 78, 430, 44],
  ["🍭", 292, 430, 44],
];

/** 跑馬燈燈泡的位置（檯面座標）：左邊由下往上、沿頂弧、右邊由上往下 */
const BULBS: [number, number][] = (() => {
  const side: number[] = [];
  for (let y = 245; y < TABLE_H; y += 45) side.push(y);
  const bulbs: [number, number][] = side.map((y) => [5, y]);
  bulbs.reverse();
  for (let i = 0; i <= 20; i++) {
    const a = Math.PI + (Math.PI * i) / 20;
    bulbs.push([200 + 195 * Math.cos(a), 200 + 195 * Math.sin(a)]);
  }
  for (const y of side) bulbs.push([395, y]);
  return bulbs;
})();

interface View {
  w: number;
  h: number;
  dpr: number;
  scale: number;
  ox: number;
  oy: number;
}

interface Popup {
  x: number;
  y: number;
  text: string;
  t: number;
  /** 大一點、黃色的字（連發、彩虹） */
  big?: boolean;
}

/** 畫面上方輪流出現的訊息：一般文字，或拿到新貼紙 */
type Toast = { kind: "text"; text: string } | { kind: "sticker"; id: string };

function starPath(ctx: CanvasRenderingContext2D, x: number, y: number, r: number) {
  ctx.beginPath();
  for (let i = 0; i < 10; i++) {
    const a = -Math.PI / 2 + (i * Math.PI) / 5;
    const rr = i % 2 === 0 ? r : r * 0.45;
    if (i === 0) ctx.moveTo(x + Math.cos(a) * rr, y + Math.sin(a) * rr);
    else ctx.lineTo(x + Math.cos(a) * rr, y + Math.sin(a) * rr);
  }
  ctx.closePath();
}

export default function NightMarketPinballGame() {
  const { settings } = useSettings();
  const wrapperRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);

  const [score, setScore] = useState(0);
  const [ballsLeft, setBallsLeft] = useState(TOTAL_BALLS);
  const [gameOver, setGameOver] = useState(false);
  const [toast, setToast] = useState<Toast | null>(null);
  const [bookOpen, setBookOpen] = useState(false);
  /** 這一局拿到的貼紙（結算畫面用） */
  const [gameStickers, setGameStickers] = useState<string[]>([]);
  const book = useSyncExternalStore(
    stickerBookStore.subscribe,
    stickerBookStore.get,
    stickerBookStore.getServer
  );

  const tableRef = useRef<NightMarketTable | null>(null);
  const viewRef = useRef<View | null>(null);
  const staticRef = useRef<HTMLCanvasElement | null>(null);
  const ballSpriteRef = useRef<HTMLCanvasElement | null>(null);
  const scoreRef = useRef(0);
  const ballsRef = useRef(TOTAL_BALLS);
  const roundRef = useRef<RoundState>(createRound());
  const gameStickersRef = useRef<string[]>([]);
  /** 貼紙簿打開時暫停 */
  const pausedRef = useRef(false);
  /** 拉桿拖曳狀態：哪一根手指在拉、起點在哪 */
  const pullRef = useRef<{ pointerId: number | null; startY: number }>({
    pointerId: null,
    startY: 0,
  });
  /** 檯面空著多久了，到 AUTO_DROP_DELAY 就自動投下一顆 */
  const autoDropRef = useRef(0);
  const keyPullRef = useRef(false);
  const readyRef = useRef(false);
  const visPullRef = useRef(0);
  /** 剛進球的格子（格子編號 → 時間），用來閃一下 */
  const flashRef = useRef(new Map<number, number>());
  /** 幸運星釘剛被點亮的時間（索引 → 時間） */
  const starFlashRef = useRef(new Map<number, number>());
  const popupsRef = useRef<Popup[]>([]);
  const timeRef = useRef(0);
  const serveTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const toastTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const toastQueueRef = useRef<{ toast: Toast; ms: number }[]>([]);
  const animRef = useRef<number | null>(null);

  useEffect(() => {
    audioManager.init();
    audioManager.setVolume(settings.volume);
  }, [settings.volume]);

  useEffect(() => {
    pausedRef.current = bookOpen;
  }, [bookOpen]);

  const showToast = useCallback((t: Toast, ms = 1600) => {
    const q = toastQueueRef.current;
    q.push({ toast: t, ms });
    if (q.length > 3) q.shift();
    if (toastTimerRef.current) return;
    const step = () => {
      const item = toastQueueRef.current.shift();
      if (!item) {
        toastTimerRef.current = null;
        setToast(null);
        return;
      }
      setToast(item.toast);
      toastTimerRef.current = setTimeout(step, item.ms);
    };
    step();
  }, []);

  /** 放開拉桿：依下拉深度把彈珠打出去 */
  const release = useCallback(() => {
    const table = tableRef.current;
    if (!table) return;
    if (releasePlunger(table) > 0) audioManager.whoosh();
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
    popupsRef.current = [];
    flashRef.current.clear();
    starFlashRef.current.clear();
  }, []);

  const startGame = useCallback(() => {
    if (serveTimerRef.current) clearTimeout(serveTimerRef.current);
    if (toastTimerRef.current) clearTimeout(toastTimerRef.current);
    toastTimerRef.current = null;
    toastQueueRef.current = [];
    setToast(null);
    initTable();
    setScore(0);
    setBallsLeft(TOTAL_BALLS);
    setGameOver(false);
    setGameStickers([]);
  }, [initTable]);

  // ---------- 靜態底圖（夜空、機身、檯面、釘子、格子）只在尺寸改變時重畫 ----------
  const buildStatic = useCallback((view: View, table: NightMarketTable) => {
    const off = document.createElement("canvas");
    off.width = Math.round(view.w * view.dpr);
    off.height = Math.round(view.h * view.dpr);
    const ctx = off.getContext("2d");
    if (!ctx) return null;
    ctx.setTransform(view.dpr, 0, 0, view.dpr, 0, 0);

    // 夜市的夜空與遠處的燈火
    const bg = ctx.createLinearGradient(0, 0, 0, view.h);
    bg.addColorStop(0, "#1A1035");
    bg.addColorStop(1, "#3B1F4A");
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, view.w, view.h);
    let seed = 11;
    const rand = () => {
      seed = (seed * 1664525 + 1013904223) % 4294967296;
      return seed / 4294967296;
    };
    for (let i = 0; i < 26; i++) {
      const x = rand() * view.w;
      const y = rand() * view.h;
      const r = 18 + rand() * 36;
      const g = ctx.createRadialGradient(x, y, 0, x, y, r);
      g.addColorStop(0, i % 2 === 0 ? "rgba(255,183,77,0.22)" : "rgba(255,112,67,0.18)");
      g.addColorStop(1, "rgba(255,183,77,0)");
      ctx.fillStyle = g;
      ctx.fillRect(x - r, y - r, r * 2, r * 2);
    }

    // 以下用檯面座標
    ctx.setTransform(
      view.dpr * view.scale,
      0,
      0,
      view.dpr * view.scale,
      view.dpr * view.ox,
      view.dpr * view.oy
    );

    // 黃色機身
    const body = ctx.createLinearGradient(0, 0, 0, TABLE_H);
    body.addColorStop(0, "#FFD54F");
    body.addColorStop(1, "#F9A825");
    ctx.fillStyle = body;
    ctx.beginPath();
    ctx.roundRect(-4, -4, TABLE_W + 8, TABLE_H + 8, 16);
    ctx.fill();

    // 彩虹邊框：沿著檯面外緣的五條色帶
    ctx.lineWidth = 2.2;
    ctx.lineCap = "butt";
    RAINBOW.forEach((color, k) => {
      const r = 199 - k * 2;
      ctx.strokeStyle = color;
      ctx.beginPath();
      ctx.moveTo(200 - r, TABLE_H);
      ctx.lineTo(200 - r, 200);
      ctx.arc(200, 200, r, Math.PI, Math.PI * 2);
      ctx.lineTo(200 + r, TABLE_H);
      ctx.stroke();
    });

    // 機身上方兩角的燈籠
    ctx.font = "34px serif";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillStyle = "#000";
    ctx.fillText("🏮", 36, 44);
    ctx.fillText("🏮", 364, 44);

    // 粉紫色檯面
    ctx.beginPath();
    ctx.moveTo(FIELD_LEFT, TABLE_H);
    ctx.lineTo(FIELD_LEFT, 200);
    ctx.arc(200, 200, 190, Math.PI, Math.PI * 2);
    ctx.lineTo(390, TABLE_H);
    ctx.closePath();
    const field = ctx.createLinearGradient(0, 0, 0, TABLE_H);
    field.addColorStop(0, "#F8BBD0");
    field.addColorStop(1, "#CE93D8");
    ctx.fillStyle = field;
    ctx.fill();

    ctx.save();
    ctx.clip();
    // 檯面上的卡通圖案
    ctx.globalAlpha = 0.4;
    ctx.fillStyle = "#000";
    for (const [emoji, x, y, size] of DECORATIONS) {
      ctx.font = `${size}px serif`;
      ctx.fillText(emoji, x, y);
    }
    ctx.globalAlpha = 1;
    // 發射軌道
    ctx.fillStyle = "rgba(74,20,140,0.3)";
    ctx.fillRect(LANE_X, 170, 390 - LANE_X, TABLE_H - 170);
    // 格子：隔一格上一點白，比較看得出一格一格；每格上方畫那一格的小獎品
    for (let i = 0; i < SLOT_COUNT; i += 2) {
      ctx.fillStyle = "rgba(255,255,255,0.22)";
      ctx.fillRect(FIELD_LEFT + SLOT_W * i, SLOT_TOP_Y, SLOT_W, FLOOR_Y - SLOT_TOP_Y);
    }
    ctx.globalAlpha = 0.75;
    ctx.font = "26px serif";
    ctx.fillStyle = "#000";
    for (let i = 0; i < SLOT_COUNT; i++) {
      ctx.fillText(SLOT_STICKERS[i].emoji, FIELD_LEFT + SLOT_W * (i + 0.5), SLOT_TOP_Y + 22);
    }
    ctx.globalAlpha = 1;
    // 分數牌
    ctx.fillStyle = "#FFF176";
    ctx.fillRect(FIELD_LEFT, FLOOR_Y, LANE_X - FIELD_LEFT, TABLE_H - FLOOR_Y);
    ctx.font = "bold 17px Arial";
    for (let i = 0; i < SLOT_COUNT; i++) {
      ctx.fillStyle = SLOT_SCORES[i] === TOP_SCORE ? "#D50000" : "#5D4037";
      ctx.fillText(
        `${SLOT_SCORES[i]}`,
        FIELD_LEFT + SLOT_W * (i + 0.5),
        (FLOOR_Y + TABLE_H) / 2 + 1
      );
    }
    ctx.restore();

    // 牆
    ctx.lineCap = "round";
    ctx.lineJoin = "round";
    ctx.strokeStyle = "#FFF8E1";
    ctx.lineWidth = 3;
    ctx.beginPath();
    for (const w of table.walls) {
      ctx.moveTo(w.ax, w.ay);
      ctx.lineTo(w.bx, w.by);
    }
    ctx.stroke();

    // 橘色的格子隔板
    ctx.strokeStyle = "#FB8C00";
    ctx.lineWidth = 5;
    ctx.beginPath();
    for (let i = 1; i < SLOT_COUNT; i++) {
      const x = FIELD_LEFT + SLOT_W * i;
      ctx.moveTo(x, SLOT_TOP_Y);
      ctx.lineTo(x, FLOOR_Y);
    }
    ctx.stroke();

    // 金屬釘子（幸運星釘每一格另外畫，會亮）
    for (const p of table.pins) {
      ctx.fillStyle = "rgba(74,20,140,0.3)";
      ctx.beginPath();
      ctx.arc(p.x + 1.5, p.y + 2.5, PIN_R, 0, Math.PI * 2);
      ctx.fill();
      if (p.star !== undefined) continue;
      const g = ctx.createRadialGradient(p.x - 1.2, p.y - 1.2, 0.4, p.x, p.y, PIN_R);
      g.addColorStop(0, "#FFFFFF");
      g.addColorStop(0.5, "#B0BEC5");
      g.addColorStop(1, "#546E7A");
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(p.x, p.y, PIN_R, 0, Math.PI * 2);
      ctx.fill();
    }

    return off;
  }, []);

  /** 彈珠的小圖：每一格貼上去就好，不用每顆彈珠都建漸層 */
  const buildBallSprite = useCallback((view: View) => {
    const k = view.dpr * view.scale;
    const size = Math.ceil((BALL_R * 2 + 2) * k);
    const c = document.createElement("canvas");
    c.width = size;
    c.height = size;
    const ctx = c.getContext("2d");
    if (!ctx) return null;
    ctx.setTransform(k, 0, 0, k, size / 2, size / 2);
    const g = ctx.createRadialGradient(-3, -3, 1, 0, 0, BALL_R);
    g.addColorStop(0, "#FFFFFF");
    g.addColorStop(0.6, "#CFD8DC");
    g.addColorStop(1, "#607D8B");
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(0, 0, BALL_R, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = "rgba(55,71,79,0.6)";
    ctx.lineWidth = 1;
    ctx.stroke();
    return c;
  }, []);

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
    let view: View;
    if (w > h) {
      // 橫向：檯面放中間、盡量用滿高度（含下方的珠盤和拉桿），分數放兩側
      const scale = Math.min((w - SIDE_MIN * 2) / TABLE_W, (h - 12) / (TABLE_H + BELOW_TABLE));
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
    staticRef.current = buildStatic(view, table);
    ballSpriteRef.current = buildBallSprite(view);
  }, [buildStatic, buildBallSprite]);

  // ---------- 主迴圈 ----------
  useEffect(() => {
    // 初始 state 已是新局的值，這裡只需要建立檯面
    initTable();
    handleResize();
    (window as unknown as { __debug: unknown }).__debug = { tableRef, ballsRef }; // DEBUG-REMOVE
    const wrapper = wrapperRef.current;
    if (!wrapper) return;
    const ro = new ResizeObserver(() => handleResize());
    ro.observe(wrapper);

    /** 把這顆拿到的貼紙貼進收集簿；第一次拿到的跳出大大的貼紙 */
    const collect = (ids: string[], x: number) => {
      const { book: next, fresh } = addStickers(stickerBookStore.get(), ids);
      stickerBookStore.set(next);
      gameStickersRef.current.push(...ids);
      for (const id of fresh) showToast({ kind: "sticker", id }, 1900);
      if (fresh.length > 0) playArpeggio(STICKER_NOTES, 0.09);
      // 已經有的貼紙：在格子上方飄一個小小的
      const old = ids.filter((id) => !fresh.includes(id));
      old.forEach((id, i) => {
        const s = STICKER_BY_ID.get(id);
        if (s) {
          popupsRef.current.push({
            x: x + (i - (old.length - 1) / 2) * 30,
            y: SLOT_TOP_Y - 48,
            text: s.emoji,
            t: timeRef.current,
          });
        }
      });
    };

    const update = (dt: number) => {
      const table = tableRef.current;
      if (!table || pausedRef.current) return;
      // 鍵盤按住時拉桿慢慢往下
      if (keyPullRef.current) setPlungerPull(table, table.plunger.pull + 140 * dt);
      const events = stepTable(table, dt);
      let hitPin = false;
      for (const e of events) {
        if (e.type === "pin") {
          hitPin = true;
        } else if (e.type === "nudge") {
          audioManager.bubble();
        } else if (e.type === "star") {
          starFlashRef.current.set(e.index, timeRef.current);
          audioManager.ding();
        } else if (e.type === "lucky") {
          showToast({ kind: "text", text: "🌈 彩虹彈珠！這顆分數 ×2" }, 2000);
          playArpeggio(RAINBOW_NOTES, 0.06);
        } else if (e.type === "slot") {
          const landing = scoreLanding(roundRef.current, e.slot, e.score, e.lucky);
          scoreRef.current += landing.points;
          setScore(scoreRef.current);
          popupsRef.current.push({
            x: e.x,
            y: SLOT_TOP_Y - 14,
            text: `+${landing.points}`,
            t: timeRef.current,
            big: landing.mult > 1,
          });
          flashRef.current.set(e.slot, timeRef.current);
          if (landing.streak >= 2) {
            showToast({ kind: "text", text: `🎆 又進同一格！連發 ×${landing.streak >= 3 ? 3 : 2}` }, 1700);
            playArpeggio(COMBO_NOTES, 0.08);
          } else if (e.score === TOP_SCORE) audioManager.success();
          else audioManager.ding();
          collect(landing.stickers, e.x);
          ballsRef.current -= 1;
          setBallsLeft(ballsRef.current);
          // 還有彈珠的話，主迴圈會自動投下一顆
          if (ballsRef.current === 0) {
            // 等最後一顆的分數跳完再結算
            serveTimerRef.current = setTimeout(() => {
              setGameStickers([...gameStickersRef.current]);
              setGameOver(true);
              audioManager.chime();
            }, 1200);
          }
        }
      }
      if (hitPin) audioManager.pop();

      // 檯面上沒有彈珠、珠盤還有：等一下自動從投珠口投一顆，掉到拉桿上等發射
      if (!table.ball && ballsRef.current > 0) {
        autoDropRef.current += dt;
        if (autoDropRef.current >= AUTO_DROP_DELAY) {
          autoDropRef.current = 0;
          if (dropBall(table)) audioManager.pop();
        }
      } else {
        autoDropRef.current = 0;
      }

      // 彈珠停在拉桿上時顯示「往下拉」提示；拉桿畫面位置平滑跟上
      readyRef.current = isBallOnPlunger(table);
      visPullRef.current += (table.plunger.pull - visPullRef.current) * Math.min(1, dt * 45);
      const popups = popupsRef.current;
      if (popups.length > 0 && timeRef.current - popups[0].t >= 1) {
        popupsRef.current = popups.filter((p) => timeRef.current - p.t < 1);
      }
    };

    const drawBall = (ctx: CanvasRenderingContext2D, x: number, y: number) => {
      const sprite = ballSpriteRef.current;
      if (!sprite) return;
      const s = BALL_R + 1;
      ctx.drawImage(sprite, x - s, y - s, s * 2, s * 2);
    };

    /** 彩虹彈珠：七彩的球加上一圈閃光 */
    const drawRainbowBall = (ctx: CanvasRenderingContext2D, x: number, y: number, time: number) => {
      const glow = 0.35 + Math.sin(time * 10) * 0.15;
      ctx.fillStyle = `rgba(255,255,255,${glow})`;
      ctx.beginPath();
      ctx.arc(x, y, BALL_R + 5, 0, Math.PI * 2);
      ctx.fill();
      for (let i = 0; i < RAINBOW.length; i++) {
        const a0 = time * 6 + (i * Math.PI * 2) / RAINBOW.length;
        ctx.fillStyle = RAINBOW[i];
        ctx.beginPath();
        ctx.moveTo(x, y);
        ctx.arc(x, y, BALL_R, a0, a0 + (Math.PI * 2) / RAINBOW.length);
        ctx.closePath();
        ctx.fill();
      }
      ctx.fillStyle = "rgba(255,255,255,0.8)";
      ctx.beginPath();
      ctx.arc(x - 3, y - 3, 2.5, 0, Math.PI * 2);
      ctx.fill();
    };

    const draw = (ctx: CanvasRenderingContext2D, view: View, table: NightMarketTable) => {
      const time = timeRef.current;
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      if (staticRef.current) ctx.drawImage(staticRef.current, 0, 0);
      ctx.setTransform(
        view.dpr * view.scale,
        0,
        0,
        view.dpr * view.scale,
        view.dpr * view.ox,
        view.dpr * view.oy
      );

      // 跑馬燈：每三顆亮一顆，一直往前跑；彩虹彈珠在跑的時候全部一起閃
      const phase = Math.floor(time * 6);
      const party = table.lucky && Math.floor(time * 8) % 2 === 0;
      for (let i = 0; i < BULBS.length; i++) {
        const [x, y] = BULBS[i];
        const lit = party || (((i - phase) % 3) + 3) % 3 === 0;
        if (lit) {
          ctx.fillStyle = party ? "rgba(255,241,118,0.55)" : "rgba(255,255,255,0.35)";
          ctx.beginPath();
          ctx.arc(x, y, 6.5, 0, Math.PI * 2);
          ctx.fill();
        }
        ctx.fillStyle = lit ? (party ? RAINBOW[i % RAINBOW.length] : "#FFFDE7") : "#8D6E63";
        ctx.beginPath();
        ctx.arc(x, y, 3.2, 0, Math.PI * 2);
        ctx.fill();
      }

      // 剛進球的格子閃一下
      for (const [slot, at] of flashRef.current) {
        const flash = 1 - (time - at) / 0.4;
        if (flash <= 0) continue;
        ctx.fillStyle = `rgba(255,255,255,${flash * 0.7})`;
        ctx.fillRect(FIELD_LEFT + SLOT_W * slot, SLOT_TOP_Y, SLOT_W, FLOOR_Y - SLOT_TOP_Y);
      }

      // 連發中：剛剛那一格外面有一圈跳動的框，提醒「再進這一格會更多分」
      const round = roundRef.current;
      if (round.lastSlot !== null && round.streak >= 2) {
        const p = (Math.sin(time * 6) + 1) / 2;
        ctx.strokeStyle = `rgba(255,111,0,${0.5 + p * 0.5})`;
        ctx.lineWidth = 3;
        ctx.strokeRect(
          FIELD_LEFT + SLOT_W * round.lastSlot + 3,
          SLOT_TOP_Y + 2,
          SLOT_W - 6,
          FLOOR_Y - SLOT_TOP_Y - 4
        );
      }

      // 幸運星釘：沒亮是淡淡的金星，亮了是會轉的大金星
      for (let i = 0; i < STAR_PINS.length; i++) {
        const [x, y] = STAR_PINS[i];
        const lit = table.starLit[i];
        const at = starFlashRef.current.get(i);
        const pop = at !== undefined ? Math.max(0, 1 - (time - at) / 0.5) : 0;
        if (lit) {
          ctx.fillStyle = `rgba(255,235,59,${0.35 + pop * 0.4})`;
          ctx.beginPath();
          ctx.arc(x, y, 14 + pop * 10, 0, Math.PI * 2);
          ctx.fill();
        }
        ctx.save();
        ctx.translate(x, y);
        ctx.rotate(lit ? time * 2 : 0);
        starPath(ctx, 0, 0, (lit ? 11 : 9) + pop * 6);
        ctx.fillStyle = lit ? "#FFD600" : "rgba(255,214,0,0.45)";
        ctx.fill();
        ctx.strokeStyle = lit ? "#FF6F00" : "rgba(230,81,0,0.6)";
        ctx.lineWidth = 1.5;
        ctx.stroke();
        ctx.restore();
        // 中間的釘子
        ctx.fillStyle = lit ? "#FFFDE7" : "#FFF59D";
        ctx.beginPath();
        ctx.arc(x, y, PIN_R, 0, Math.PI * 2);
        ctx.fill();
      }

      // 單向門（彈珠進檯面後關上）
      if (table.ball && !table.ball.inLane) {
        const g = table.gate;
        ctx.strokeStyle = "#FFF8E1";
        ctx.lineWidth = 3;
        ctx.lineCap = "round";
        ctx.beginPath();
        ctx.moveTo(g.ax, g.ay);
        ctx.lineTo(g.bx, g.by);
        ctx.stroke();
      }

      // 拉桿：頂板、彈簧、拉桿與把手
      {
        const px = (LANE_X + 390) / 2;
        const tipY = PLUNGER_REST_Y + visPullRef.current;
        const baseY = TABLE_H - 4;
        const knobY = tipY + 86;
        // 彈簧（拉越深壓得越扁）
        ctx.strokeStyle = "#ECEFF1";
        ctx.lineWidth = 2.5;
        ctx.lineJoin = "round";
        ctx.beginPath();
        const coils = 7;
        ctx.moveTo(px, tipY + 5);
        for (let i = 1; i <= coils * 2; i++) {
          const y = tipY + 5 + ((baseY - tipY - 5) * i) / (coils * 2);
          ctx.lineTo(px + (i % 2 === 0 ? -8 : 8), y);
        }
        ctx.stroke();
        // 底座
        ctx.fillStyle = "#6D4C41";
        ctx.fillRect(LANE_X + 2, baseY, 390 - LANE_X - 4, 5);
        // 拉桿
        ctx.strokeStyle = "#B0BEC5";
        ctx.lineWidth = 5;
        ctx.lineCap = "round";
        ctx.beginPath();
        ctx.moveTo(px, baseY + 4);
        ctx.lineTo(px, knobY);
        ctx.stroke();
        // 頂板
        ctx.fillStyle = "#FFFFFF";
        ctx.beginPath();
        ctx.roundRect(px - 12, tipY, 24, 6, 3);
        ctx.fill();
        // 把手（按著拉的時候外面多一圈光）
        const pulling = pullRef.current.pointerId !== null || keyPullRef.current;
        if (pulling) {
          ctx.fillStyle = "rgba(255,82,82,0.35)";
          ctx.beginPath();
          ctx.arc(px, knobY, KNOB_R + 8, 0, Math.PI * 2);
          ctx.fill();
        }
        ctx.fillStyle = "#B71C1C";
        ctx.beginPath();
        ctx.arc(px, knobY, KNOB_R, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = "#FF5252";
        ctx.beginPath();
        ctx.arc(px - 1.5, knobY - 1.5, KNOB_R - 3, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = "rgba(255,205,210,0.9)";
        ctx.beginPath();
        ctx.arc(px - 6, knobY - 6, 5, 0, Math.PI * 2);
        ctx.fill();
        // 提示：彈珠就緒時，把手外有一圈跳動的光環，旁邊有一隻往下比的手
        if (readyRef.current && !pulling) {
          const pulse = (Math.sin(time * 6) + 1) / 2;
          ctx.strokeStyle = `rgba(255,234,0,${0.9 - pulse * 0.6})`;
          ctx.lineWidth = 3;
          ctx.beginPath();
          ctx.arc(px, knobY, KNOB_R + 4 + pulse * 8, 0, Math.PI * 2);
          ctx.stroke();
          ctx.font = "34px serif";
          ctx.textAlign = "center";
          ctx.textBaseline = "middle";
          ctx.fillStyle = "#000";
          ctx.fillText("👇", px - 46, knobY - 10 + pulse * 12);
        }
      }

      // 投珠口：發射軌道上方的小洞，彈珠從這裡掉到拉桿上
      ctx.fillStyle = "#4A148C";
      ctx.beginPath();
      ctx.arc(DROP_X, DROP_Y, BALL_R + 3, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = "#FFD54F";
      ctx.lineWidth = 2.5;
      ctx.stroke();

      // 珠盤與裡面還沒打的彈珠
      const inTray = Math.max(0, ballsRef.current - (table.ball ? 1 : 0));
      const trayY = TRAY_Y + TRAY_H / 2;
      const trayBallX = (i: number) => TRAY_X + 22 + i * (BALL_R * 2 + 8);
      ctx.fillStyle = "#6D4C41";
      ctx.beginPath();
      ctx.roundRect(TRAY_X, TRAY_Y, TRAY_W, TRAY_H, TRAY_H / 2);
      ctx.fill();
      ctx.fillStyle = "#3E2723";
      ctx.beginPath();
      ctx.roundRect(TRAY_X + 4, TRAY_Y + 4, TRAY_W - 8, TRAY_H - 8, (TRAY_H - 8) / 2);
      ctx.fill();
      for (let i = 0; i < inTray; i++) drawBall(ctx, trayBallX(i), trayY);

      // 彈珠：格子裡的和正在跑的
      for (const s of table.settled) drawBall(ctx, s.x, s.y);
      if (table.ball) {
        if (table.lucky) drawRainbowBall(ctx, table.ball.x, table.ball.y, time);
        else drawBall(ctx, table.ball.x, table.ball.y);
      }

      // 分數跳字（貼紙是 emoji，不描邊）
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.lineWidth = 4;
      ctx.lineJoin = "round";
      for (const p of popupsRef.current) {
        const age = (time - p.t) / 1;
        const alpha = Math.max(0, 1 - age);
        const y = p.y - age * 30;
        if (p.text.startsWith("+")) {
          ctx.font = p.big ? "bold 28px Arial" : "bold 22px Arial";
          ctx.strokeStyle = `rgba(106,27,154,${alpha})`;
          ctx.fillStyle = p.big ? `rgba(255,234,0,${alpha})` : `rgba(255,255,255,${alpha})`;
          ctx.strokeText(p.text, p.x, y);
          ctx.fillText(p.text, p.x, y);
        } else {
          ctx.globalAlpha = alpha;
          ctx.font = "26px serif";
          ctx.fillStyle = "#000";
          ctx.fillText(p.text, p.x, y);
          ctx.globalAlpha = 1;
        }
      }
    };

    let last = 0;
    const loop = (now: number) => {
      const canvas = canvasRef.current;
      const ctx = canvas?.getContext("2d");
      const view = viewRef.current;
      const table = tableRef.current;
      if (ctx && view && table) {
        const dt = last ? Math.min(1 / 30, (now - last) / 1000) : 0;
        last = now;
        if (!pausedRef.current) timeRef.current += dt;
        update(dt);
        draw(ctx, view, table);
      }
      animRef.current = requestAnimationFrame(loop);
    };
    animRef.current = requestAnimationFrame(loop);

    // 鍵盤（桌機）：按住空白鍵或 ↓ 拉桿，放開發射
    const onKey = (down: boolean) => (e: KeyboardEvent) => {
      if (e.key !== " " && e.key !== "ArrowDown") return;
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
      if (serveTimerRef.current) clearTimeout(serveTimerRef.current);
      if (toastTimerRef.current) clearTimeout(toastTimerRef.current);
    };
  }, [handleResize, initTable, release, showToast]);

  // ---------- 觸控 ----------
  // 彈珠會自己掉到拉桿上；等發射時在畫面任何地方按住往下拖就是拉拉桿，放開發射

  const capture = (e: React.PointerEvent<HTMLDivElement>) => {
    try {
      e.currentTarget.setPointerCapture(e.pointerId);
    } catch {
      // 指標已失效時略過，拖曳狀態已記錄
    }
  };

  const onPointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    const target = e.target as HTMLElement;
    if (target.closest("button") || target.closest("[data-overlay]")) return;
    audioManager.init();
    const table = tableRef.current;
    if (!table || pullRef.current.pointerId !== null || !isBallOnPlunger(table)) return;
    pullRef.current = { pointerId: e.pointerId, startY: e.clientY };
    capture(e);
  };

  const onPointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    const pull = pullRef.current;
    const table = tableRef.current;
    if (pull.pointerId !== e.pointerId || !table) return;
    const ratio = Math.max(0, Math.min(1, (e.clientY - pull.startY) / PULL_TRAVEL));
    setPlungerPull(table, ratio * PLUNGER_MAX_PULL);
  };

  const onPointerUp = (e: React.PointerEvent<HTMLDivElement>) => {
    if (pullRef.current.pointerId !== e.pointerId) return;
    pullRef.current.pointerId = null;
    // 有拉到才會發射；幾乎沒拉就放開，拉桿彈回原位可以再拉一次
    release();
  };

  const toastSticker = toast?.kind === "sticker" ? STICKER_BY_ID.get(toast.id) : undefined;
  const kinds = stickerKinds(book);
  /** 結算畫面：這局拿到的貼紙，同一種只列一次 */
  const earned = [...new Set(gameStickers)];

  return (
    <div
      className="fixed inset-0 bg-[#1A1035] select-none"
      style={{ touchAction: "none" }}
      onPointerDown={onPointerDown}
      onPointerMove={onPointerMove}
      onPointerUp={onPointerUp}
      onPointerCancel={onPointerUp}
    >
      <div ref={wrapperRef} className="absolute inset-0">
        <canvas ref={canvasRef} className="absolute inset-0 w-full h-full" />
      </div>

      {/* 分數、剩餘球數、貼紙簿（橫向時疊在右邊） */}
      <div className="fixed top-3 left-20 right-3 z-20 flex justify-end items-center gap-2 pointer-events-none landscape:flex-col landscape:items-end">
        <div className="rounded-2xl px-3 py-1.5 bg-black/50 border border-[#FFD54F]/70 shadow-[0_0_12px_rgba(255,213,79,0.5)]">
          <span className="text-xs font-bold text-[#FFE082] mr-1.5">分數</span>
          <span className="text-2xl font-black text-[#FFEA00] tabular-nums">{score}</span>
        </div>
        <div className="rounded-2xl px-3 py-2 bg-black/50 border border-[#FF80AB]/70 text-lg font-black text-white leading-none tabular-nums">
          ⚪ × {ballsLeft}
        </div>
        <button
          type="button"
          onClick={() => setBookOpen(true)}
          aria-label="貼紙收集簿"
          className="pointer-events-auto relative w-12 h-12 rounded-2xl bg-[#FFF3E0] border-2 border-[#FB8C00] text-2xl leading-none flex items-center justify-center shadow-[0_0_12px_rgba(251,140,0,0.6)] active:scale-90 transition-transform"
        >
          📒
          <span className="absolute -right-1.5 -bottom-1.5 min-w-5 h-5 px-1 rounded-full bg-[#E91E63] text-[11px] font-black text-white leading-5 tabular-nums">
            {kinds}
          </span>
        </button>
      </div>

      {/* 訊息：一般文字或新貼紙（橫向時放在左邊，不蓋住檯面） */}
      {toast && (
        <div className="fixed top-28 landscape:top-24 left-0 right-0 landscape:right-auto landscape:w-[30%] z-30 flex justify-center pointer-events-none">
          {toastSticker ? (
            <div
              key={toastSticker.id}
              className="mx-4 rounded-3xl px-6 py-3 bg-white/95 border-4 border-[#FB8C00] text-center shadow-[0_0_24px_rgba(255,213,79,0.8)] animate-bounce-in"
            >
              <div className="text-sm font-black text-[#E91E63]">新貼紙！</div>
              <div className="text-6xl leading-tight">{toastSticker.emoji}</div>
              <div className="text-base font-black text-[#5D4037]">{toastSticker.name}</div>
            </div>
          ) : (
            toast.kind === "text" && (
              <div
                key={toast.text}
                className="mx-4 rounded-2xl px-5 py-2 bg-[#4A148C]/85 border-2 border-[#FFD54F] text-lg font-black text-[#FFF59D] text-center animate-bounce-in shadow-[0_0_18px_rgba(255,213,79,0.6)]"
              >
                {toast.text}
              </div>
            )
          )}
        </div>
      )}

      {/* 貼紙收集簿 */}
      {bookOpen && (
        <div
          data-overlay
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-sm"
          onClick={() => setBookOpen(false)}
        >
          <div
            className="bg-[#FFF8E1] rounded-3xl p-5 landscape:p-4 mx-4 max-w-md landscape:max-w-2xl w-full max-h-[92vh] overflow-y-auto border-4 border-[#FB8C00] shadow-2xl animate-bounce-in"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between mb-3">
              <h2 className="text-2xl font-black text-[#E65100]">📒 貼紙收集簿</h2>
              <span className="text-sm font-bold text-[#8D6E63] tabular-nums">
                {kinds} / {ALL_STICKERS.length}
              </span>
            </div>
            <div className="grid grid-cols-5 landscape:grid-cols-10 gap-2">
              {ALL_STICKERS.map((s) => {
                const n = book[s.id] ?? 0;
                return (
                  <div
                    key={s.id}
                    className={`relative aspect-square rounded-2xl flex flex-col items-center justify-center border-2 ${
                      n > 0 ? "bg-white border-[#FFB74D]" : "bg-[#EFEBE9] border-dashed border-[#BCAAA4]"
                    }`}
                  >
                    <span className={`text-3xl leading-none ${n > 0 ? "" : "grayscale opacity-25"}`}>
                      {s.emoji}
                    </span>
                    <span className="mt-0.5 text-[10px] font-bold text-[#6D4C41] leading-tight text-center">
                      {n > 0 ? s.name : "？"}
                    </span>
                    {n > 1 && (
                      <span className="absolute -right-1 -top-1 min-w-5 h-5 px-1 rounded-full bg-[#E91E63] text-[10px] font-black text-white leading-5 tabular-nums">
                        {n}
                      </span>
                    )}
                  </div>
                );
              })}
            </div>
            <p className="mt-3 text-xs text-[#8D6E63] leading-relaxed">
              彈珠掉進哪一格就拿到那一格的貼紙。連續進同一格有 🎆、碰亮三顆金星釘有 🌈、一局七格都進過有 🏮。
            </p>
            <button
              type="button"
              onClick={() => setBookOpen(false)}
              className="mt-3 w-full py-3 rounded-2xl bg-[#FB8C00] text-white font-black text-xl active:scale-95 transition-transform"
            >
              繼續玩
            </button>
          </div>
        </div>
      )}

      {/* 結束畫面 */}
      {gameOver && (
        <div className="fixed inset-0 z-40 flex items-center justify-center bg-black/60 backdrop-blur-sm">
          <div className="bg-white rounded-3xl p-7 text-center shadow-2xl animate-celebrate max-w-sm mx-4">
            <div className="text-6xl mb-2">🏮</div>
            <h2 className="text-3xl font-black text-[#FF69B4] mb-1">彈珠打完了！</h2>
            <p className="text-lg text-gray-500 mb-2">
              得到 <span className="font-black text-[#FFB74D]">{score}</span> 分
            </p>
            {earned.length > 0 && (
              <div className="mb-4">
                <div className="text-sm font-bold text-gray-400 mb-1">這一局拿到的貼紙</div>
                <div className="flex flex-wrap justify-center gap-1 text-3xl">
                  {earned.map((id) => (
                    <span key={id}>{STICKER_BY_ID.get(id)?.emoji}</span>
                  ))}
                </div>
              </div>
            )}
            <div className="flex gap-2 justify-center">
              <button
                type="button"
                onClick={() => setBookOpen(true)}
                className="px-4 py-4 rounded-2xl bg-[#FFF3E0] border-2 border-[#FB8C00] text-[#E65100] font-bold text-lg active:scale-95 transition-transform"
              >
                📒 貼紙簿
              </button>
              <button
                type="button"
                onClick={startGame}
                className="px-6 py-4 rounded-2xl bg-[#4FC3F7] text-white font-bold text-xl active:scale-95 transition-transform"
              >
                再玩一次
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
