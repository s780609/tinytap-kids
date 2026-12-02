"use client";

import { memo, useEffect, useMemo, useRef, useState } from "react";
import { audioManager } from "@/lib/audio/AudioManager";
import { useSettings } from "@/lib/settings/SettingsContext";
import { ParticleEngine } from "@/lib/particles/ParticleEngine";
import ParticleCanvas from "@/components/baby/ParticleCanvas";
import {
  ART_SIZE,
  DEFAULT_LEVEL,
  HINT_REACH,
  LEVELS,
  TAB,
  isNearSlot,
  isUpright,
  layoutPuzzle,
  makeEdges,
  piecePath,
  pieceRect,
  randomTurns,
  shuffledOrder,
  type Edges,
  type Rect,
} from "@/lib/dino/puzzle";
import { parseLevel, parsePuzzleProgress, puzzleKey, recordPuzzle, type PuzzleProgress } from "@/lib/dino/progress";

/** 拼圖主題：恐龍、魚……換圖、名字、顏色與拼完的聲音，玩法共用 */
export interface PuzzleTheme {
  /** 存紀錄用的代號，例如 "dino" */
  id: string;
  title: string;
  items: { id: string; name: string; color: string }[];
  /** 整張圖或其中一塊（view 是要裁出來的範圍，座標同 0~ART_SIZE 的原圖） */
  Art: (props: { id: string; view?: Rect; className?: string; style?: React.CSSProperties }) => React.JSX.Element;
  /** 背景、標題與按鈕的主色、淺色按鈕上的字 */
  bg: string;
  accent: string;
  accentText: string;
  /** 難度按鈕的小圖示（4 / 6 / 8 / 12 / 16 片），不給就用 LEVELS 的 */
  levelIcons?: string[];
  /** 回選單與下一張的按鈕，例如「🦕 換一隻」「下一隻 ➡️」 */
  switchLabel: string;
  nextLabel: string;
  /** 要先載入的音檔 */
  preload?: string[];
  /** 拼完後（彩帶之後）的音效，例如恐龍吼一聲 */
  cheer: () => void;
}

/** 記住上次選的片數、轉轉模式，以及每張圖拼完過最多幾片 */
const LEVEL_KEY = "tinytap-puzzle-level";
const SPIN_KEY = "tinytap-puzzle-spin";
const PROGRESS_KEY = "tinytap-puzzle-progress";
/** 手指移動不到這麼遠（px）就放開，算是「點一下」 */
const TAP_SLOP = 10;
/** 碎片很小時，放到離正確位置這麼近（px）也算放對 */
const MIN_SNAP_PX = 28;
/** 轉轉模式的提示停留多久 */
const HINT_MS = 2600;

function save(key: string, value: string) {
  try {
    localStorage.setItem(key, value);
  } catch {
    // 無痕模式等存不了就算了
  }
}

interface Drag {
  piece: number;
  pointerId: number;
  /** 手指相對碎片左上角的位置 */
  dx: number;
  dy: number;
  x: number;
  y: number;
  /** 按下去的位置，用來分辨「點一下」和「拖」 */
  sx: number;
  sy: number;
  moved: boolean;
}

/** 碎片上的圖：只在換圖或換大小時重畫，拖曳時不用每一格都重建整張 SVG */
const PieceArt = memo(function PieceArt({
  Art,
  id,
  vx,
  vy,
  vw,
  vh,
}: {
  Art: PuzzleTheme["Art"];
  id: string;
  vx: number;
  vy: number;
  vw: number;
  vh: number;
}) {
  return <Art id={id} view={{ x: vx, y: vy, w: vw, h: vh }} className="w-full h-full" />;
});

interface PieceProps {
  piece: number;
  Art: PuzzleTheme["Art"];
  itemId: string;
  /** 碎片本體（不含榫頭）左上角的位置 */
  x: number;
  y: number;
  state: "tray" | "drag" | "placed";
  cellW: number;
  cellH: number;
  /** 榫頭凸出去的空間 */
  M: number;
  trayScale: number;
  /** 累計轉了幾個 90 度 */
  turn: number;
  /** 這一片的外形 */
  shape: string;
  /** 在原圖上要裁出來的範圍 */
  view: Rect;
  /** 每次放錯方向加一，讓碎片抖一下 */
  wobble: number;
}

/** 一片拼圖：只有自己的位置、狀態或方向變了才重畫 */
const Piece = memo(function Piece({
  piece,
  Art,
  itemId,
  x,
  y,
  state,
  cellW,
  cellH,
  M,
  trayScale,
  turn,
  shape,
  view,
  wobble,
}: PieceProps) {
  const isDrag = state === "drag";
  const isPlaced = state === "placed";
  return (
    <div
      className="absolute pointer-events-none"
      style={{
        left: x - M,
        top: y - M,
        width: cellW + 2 * M,
        height: cellH + 2 * M,
        zIndex: isDrag ? 30 : isPlaced ? 5 : 10,
        filter: isPlaced ? "none" : "drop-shadow(0 5px 6px rgba(0,0,0,0.3))",
        // 縮放以碎片本體的左上角為準，托盤上的位置才對得上
        transformOrigin: `${M}px ${M}px`,
        transform: isDrag ? "scale(1.06)" : state === "tray" ? `scale(${trayScale})` : "none",
        transition: isDrag ? "transform 0.15s" : "left 0.25s ease, top 0.25s ease, transform 0.15s",
      }}
    >
      {/* key 換了就重播抖一下的動畫 */}
      <div key={wobble} className={`w-full h-full ${wobble > 0 ? "animate-wobble" : ""}`}>
        <div
          className="relative w-full h-full"
          style={{
            // 轉轉模式：繞碎片本體的中心轉
            transformOrigin: `${M + cellW / 2}px ${M + cellH / 2}px`,
            transform: `rotate(${turn * 90}deg)`,
            transition: "transform 0.25s cubic-bezier(0.3, 1.4, 0.6, 1)",
          }}
        >
          <div
            data-piece={piece}
            className="w-full h-full"
            style={{
              clipPath: `path('${shape}')`,
              cursor: isPlaced ? "default" : "grab",
              pointerEvents: isPlaced ? "none" : "auto",
            }}
          >
            <PieceArt Art={Art} id={itemId} vx={view.x} vy={view.y} vw={view.w} vh={view.h} />
          </div>
          {!isPlaced && (
            <svg className="absolute inset-0 w-full h-full overflow-visible">
              <path d={shape} fill="none" stroke="white" strokeWidth={3} strokeLinejoin="round" />
            </svg>
          )}
        </div>
      </div>
    </div>
  );
});

/** 好幾種主題（恐龍、魚…）放在同一個拼圖遊戲裡，選單上方切換 */
export default function PuzzleGame({ themes }: { themes: PuzzleTheme[] }) {
  const { settings } = useSettings();
  const [themeIdx, setThemeIdx] = useState(0);
  const theme = themes[themeIdx];
  const areaRef = useRef<HTMLDivElement>(null);
  const engineRef = useRef<ParticleEngine | null>(null);
  const timersRef = useRef<ReturnType<typeof setTimeout>[]>([]);

  // 預設 8 片（12、16 片要自己選）
  const [level, setLevel] = useState(DEFAULT_LEVEL);
  /** 轉轉模式：碎片一開始是歪的，點一下轉 90 度，轉正才放得上去 */
  const [spin, setSpin] = useState(false);
  const [item, setItem] = useState<number | null>(null);
  const [area, setArea] = useState({ w: 0, h: 0 });
  /** order[托盤位置] = 碎片編號 */
  const [order, setOrder] = useState<number[]>([]);
  const [placed, setPlaced] = useState<boolean[]>([]);
  /** 每片四邊的公母頭 */
  const [edges, setEdges] = useState<Edges[]>([]);
  /** 每片累計轉了幾個 90 度（不是轉轉模式時都是 0） */
  const [turns, setTurns] = useState<number[]>([]);
  /** 每片放錯方向的次數（讓碎片抖一下） */
  const [wobbles, setWobbles] = useState<number[]>([]);
  const [drag, setDrag] = useState<Drag | null>(null);
  /** 拖著的碎片已經很靠近它的位置：那一格亮起來 */
  const [nearSlot, setNearSlot] = useState(false);
  /** 轉轉模式的提示（key 用來重播動畫） */
  const [hint, setHint] = useState<number | null>(null);
  const hintSeqRef = useRef(0);
  const [done, setDone] = useState(false);
  /** 每張圖拼完過最多幾片、有沒有用轉轉模式拼完 */
  const [progress, setProgress] = useState<PuzzleProgress>({});
  const progressRef = useRef<PuzzleProgress>({});
  /** 這一局是不是轉轉模式（開始時決定，中途在選單改了也不影響） */
  const [roundSpin, setRoundSpin] = useState(false);

  useEffect(() => {
    audioManager.init();
    audioManager.setVolume(settings.volume);
  }, [settings.volume]);

  useEffect(() => {
    theme.preload?.forEach((f) => audioManager.preload(f));
    const timers = timersRef;
    return () => timers.current.forEach(clearTimeout);
  }, [theme]);

  // 讀上次選的片數、轉轉模式與紀錄（讀不到就用預設）
  useEffect(() => {
    const id = setTimeout(() => {
      try {
        setLevel(parseLevel(localStorage.getItem(LEVEL_KEY), LEVELS.length, DEFAULT_LEVEL));
        setSpin(localStorage.getItem(SPIN_KEY) === "1");
        const p = parsePuzzleProgress(localStorage.getItem(PROGRESS_KEY));
        progressRef.current = p;
        setProgress(p);
      } catch {
        // 讀不到就用預設
      }
    }, 0);
    return () => clearTimeout(id);
  }, []);

  const playing = item !== null;
  useEffect(() => {
    const el = areaRef.current;
    if (!playing || !el) return;
    const ro = new ResizeObserver(() => setArea({ w: el.clientWidth, h: el.clientHeight }));
    ro.observe(el);
    return () => ro.disconnect();
  }, [playing]);

  const { cols, rows } = LEVELS[level];
  const n = cols * rows;
  const L = useMemo(() => layoutPuzzle(area.w, area.h, cols, rows, 12, true, roundSpin), [area.w, area.h, cols, rows, roundSpin]);
  /** 榫頭大小與凸出距離（px），每片的方塊要往外多留 M */
  const tab = TAB * Math.min(L.cellW, L.cellH);
  const M = L.margin;
  /** 原圖座標換成畫面 px 的比例 */
  const k = L.board.size / ART_SIZE;

  /** 每片的外形與在原圖上的範圍：只在換關卡或畫面大小變了才重算 */
  const shapes = useMemo(
    () => (edges.length === n ? edges.map((e) => piecePath(M, M, L.cellW, L.cellH, e, tab)) : []),
    [edges, n, M, L.cellW, L.cellH, tab]
  );
  const views = useMemo(() => {
    const m = k > 0 ? M / k : 0;
    return Array.from({ length: n }, (_, i) => {
      const r = pieceRect(i, cols, rows);
      return { x: r.x - m, y: r.y - m, w: r.w + 2 * m, h: r.h + 2 * m };
    });
  }, [n, cols, rows, M, k]);
  /** trayPos[碎片] = 它在托盤上的位置 */
  const trayPos = useMemo(() => {
    const out: { x: number; y: number }[] = [];
    order.forEach((piece, slot) => {
      if (L.tray[slot]) out[piece] = L.tray[slot];
    });
    return out;
  }, [order, L]);

  const showHint = () => {
    const key = ++hintSeqRef.current;
    setHint(key);
    audioManager.speak("點一下，轉一轉");
    timersRef.current.push(setTimeout(() => setHint((h) => (h === key ? null : h)), HINT_MS));
  };

  const start = (i: number) => {
    timersRef.current.forEach(clearTimeout);
    timersRef.current = [];
    audioManager.pop();
    setRoundSpin(spin);
    setItem(i);
    setOrder(shuffledOrder(n));
    setEdges(makeEdges(cols, rows));
    setPlaced(Array(n).fill(false));
    setTurns(spin ? randomTurns(n) : Array(n).fill(0));
    setWobbles(Array(n).fill(0));
    setDrag(null);
    setNearSlot(false);
    setHint(null);
    setDone(false);
    if (spin) showHint();
  };

  const backToPicker = () => {
    timersRef.current.forEach(clearTimeout);
    timersRef.current = [];
    setItem(null);
    setDrag(null);
    setNearSlot(false);
    setHint(null);
    setDone(false);
  };

  const chooseLevel = (i: number) => {
    audioManager.pop();
    setLevel(i);
    save(LEVEL_KEY, String(i));
  };

  const toggleSpin = () => {
    audioManager.pop();
    setSpin(!spin);
    save(SPIN_KEY, spin ? "0" : "1");
  };

  const celebrate = (i: number) => {
    const d = theme.items[i];
    const key = puzzleKey(theme.id, d.id);
    const next = recordPuzzle(progressRef.current, key, n, roundSpin);
    if (next !== progressRef.current) {
      progressRef.current = next;
      setProgress(next);
      save(PROGRESS_KEY, JSON.stringify(next));
    }
    timersRef.current.push(
      setTimeout(() => {
        setDone(true);
        setHint(null);
        audioManager.success();
        const r = areaRef.current?.getBoundingClientRect();
        if (r) {
          const cx = r.left + L.board.x + L.board.size / 2;
          const cy = r.top + L.board.y + L.board.size / 2;
          engineRef.current?.confetti(cx, cy, 50 + n * 2);
        }
      }, 350),
      setTimeout(theme.cheer, 900),
      setTimeout(() => audioManager.speak(`${d.name}！`), 1900)
    );
  };

  const toLocal = (e: React.PointerEvent) => {
    const r = areaRef.current!.getBoundingClientRect();
    return { x: e.clientX - r.left, y: e.clientY - r.top };
  };

  /** 碎片的中心離自己那一格的中心夠不夠近（reach 以格子大小為 1；碎片很小時至少放寬到 MIN_SNAP_PX） */
  const isNear = (d: Drag, reach: number) => {
    const s = L.slot(d.piece);
    return isNearSlot(d.x, d.y, s.x, s.y, L.cellW * reach * 2, L.cellH * reach * 2, MIN_SNAP_PX);
  };

  // 碎片的按下、拖、放都由拼圖區統一處理（碎片本身不用各自綁事件，重畫時比較省）
  const onDown = (e: React.PointerEvent<HTMLDivElement>) => {
    const el = (e.target as HTMLElement).closest<HTMLElement>("[data-piece]");
    if (!el || drag || done) return;
    const piece = Number(el.dataset.piece);
    const from = trayPos[piece];
    if (placed[piece] || !from) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    const p = toLocal(e);
    // 托盤上的碎片是縮小的，拿起來變回原大時，手指仍按在碎片上同一個位置
    const dx = (p.x - from.x) / L.trayScale;
    const dy = (p.y - from.y) / L.trayScale;
    setDrag({ piece, pointerId: e.pointerId, dx, dy, x: p.x - dx, y: p.y - dy, sx: p.x, sy: p.y, moved: false });
    audioManager.pop();
  };

  const onMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!drag || e.pointerId !== drag.pointerId) return;
    const p = toLocal(e);
    const moved = drag.moved || Math.hypot(p.x - drag.sx, p.y - drag.sy) > TAP_SLOP;
    const next = { ...drag, x: p.x - drag.dx, y: p.y - drag.dy, moved };
    setDrag(next);
    const near = moved && isUpright(turns[drag.piece]) && isNear(next, HINT_REACH);
    if (near !== nearSlot) setNearSlot(near);
  };

  const onUp = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!drag || e.pointerId !== drag.pointerId || item === null) return;
    const piece = drag.piece;
    setDrag(null);
    setNearSlot(false);

    // 轉轉模式下點一下（沒拖）：順時針轉 90 度
    if (!drag.moved) {
      if (roundSpin) {
        setTurns((t) => t.map((v, i) => (i === piece ? v + 1 : v)));
        audioManager.pop();
      }
      return;
    }

    // 放錯就自己滑回托盤，不扣分也不發出錯誤聲
    if (!isNear(drag, 0.5)) return;
    if (!isUpright(turns[piece])) {
      // 位置對了但還歪歪的：抖一下，提醒點一下可以轉
      setWobbles((w) => w.map((v, i) => (i === piece ? v + 1 : v)));
      showHint();
      return;
    }

    const next = placed.map((v, i) => v || i === piece);
    setPlaced(next);
    audioManager.ding();
    if (typeof navigator !== "undefined" && "vibrate" in navigator) navigator.vibrate(12);
    const s = L.slot(piece);
    const r = areaRef.current?.getBoundingClientRect();
    if (r) {
      engineRef.current?.burst(r.left + s.x + L.cellW / 2, r.top + s.y + L.cellH / 2, theme.items[item].color, 18);
    }
    if (next.every(Boolean)) celebrate(item);
  };

  const onCancel = () => {
    setDrag(null);
    setNearSlot(false);
  };

  /** 拼板上還沒拼的碎片虛線輪廓；拖著的碎片靠近時它的那一格亮起來 */
  const outlines = useMemo(() => {
    if (shapes.length !== n || placed.length !== n) return null;
    return Array.from({ length: n }, (_, i) => {
      if (placed[i]) return null;
      const r = pieceRect(i, cols, rows);
      const glow = nearSlot && drag?.piece === i;
      return (
        <path
          key={i}
          d={piecePath(r.x * k, r.y * k, L.cellW, L.cellH, edges[i], tab)}
          fill={glow ? "rgba(255,255,255,0.55)" : "none"}
          stroke={glow ? theme.accent : "#9E9E9E"}
          strokeWidth={glow ? 4 : 2}
          strokeDasharray={glow ? undefined : "8 6"}
        />
      );
    });
  }, [shapes.length, n, placed, cols, rows, nearSlot, drag?.piece, k, L.cellW, L.cellH, edges, tab, theme.accent]);

  // ---------- 選一張圖 ----------
  if (!playing) {
    return (
      <div className="flex flex-col items-center h-dvh overflow-y-auto p-6 pt-20 pb-10 gap-3 select-none">
        <h1 className="text-3xl md:text-4xl font-black animate-bounce-in" style={{ color: theme.accent }}>
          {themes.length > 1 ? "🧩 拼圖" : theme.title}
        </h1>

        {themes.length > 1 && (
          <div className="flex flex-wrap justify-center gap-2 rounded-full bg-white/70 p-1.5 shadow">
            {themes.map((t, i) => (
              <button
                key={t.title}
                type="button"
                aria-pressed={i === themeIdx}
                onClick={() => {
                  audioManager.pop();
                  setThemeIdx(i);
                }}
                className="px-5 py-2 rounded-full text-lg font-black active:scale-95 transition"
                style={i === themeIdx ? { backgroundColor: t.accent, color: "white" } : { color: t.accentText }}
              >
                {t.title}
              </button>
            ))}
          </div>
        )}

        <div className="flex flex-wrap justify-center gap-2 max-w-xl">
          {LEVELS.map((lv, i) => (
            <button
              key={lv.label}
              type="button"
              aria-pressed={level === i}
              onClick={() => chooseLevel(i)}
              className="px-3.5 py-2 rounded-full text-lg font-bold shadow active:scale-95 transition"
              style={level === i ? { backgroundColor: theme.accent, color: "white" } : { backgroundColor: "white", color: theme.accentText }}
            >
              {theme.levelIcons ? `${theme.levelIcons[i]} ${lv.cols * lv.rows} 片` : lv.label}
            </button>
          ))}
        </div>

        <button
          type="button"
          aria-pressed={spin}
          onClick={toggleSpin}
          className="flex items-center gap-2 px-4 py-2 rounded-full text-base font-black shadow active:scale-95 transition"
          style={spin ? { backgroundColor: theme.accent, color: "white" } : { backgroundColor: "rgba(255,255,255,0.8)", color: theme.accentText }}
        >
          <span className="text-xl" style={{ display: "inline-block", transform: spin ? "rotate(90deg)" : "none", transition: "transform 0.3s" }}>
            🔄
          </span>
          轉轉模式：{spin ? "開" : "關"}
        </button>

        <div className="grid grid-cols-2 md:grid-cols-3 gap-4 w-full max-w-2xl mt-1">
          {theme.items.map((d, i) => {
            const rec = progress[puzzleKey(theme.id, d.id)];
            return (
              <button
                key={d.id}
                type="button"
                onClick={() => start(i)}
                className="relative flex flex-col items-center rounded-3xl p-2 pb-3 shadow-lg active:scale-95 transition-transform"
                style={{ backgroundColor: d.color }}
              >
                <theme.Art id={d.id} className="w-full aspect-square rounded-2xl" />
                <span className="mt-2 text-2xl font-black text-white">{d.name}</span>
                {rec && (
                  <span className="absolute top-1 right-1 flex items-center gap-0.5 rounded-full bg-white/90 pl-1 pr-2 py-0.5 text-sm font-black shadow animate-bounce-in" style={{ color: d.color }}>
                    <span className="text-xl leading-none">⭐</span>
                    {rec.pieces} 片
                    {rec.spin && <span className="leading-none">🔄</span>}
                  </span>
                )}
              </button>
            );
          })}
        </div>
      </div>
    );
  }

  // ---------- 拼圖 ----------
  const d = theme.items[item];
  const ready = L.board.size > 0 && shapes.length === n && placed.length === n;
  // 拼完後按鈕放在原本的托盤區，不會蓋到圖
  const trayLeft = Math.min(...L.tray.map((p) => p.x));
  const trayTop = Math.min(...L.tray.map((p) => p.y));
  const trayBox = {
    left: trayLeft,
    top: trayTop,
    width: Math.max(...L.tray.map((p) => p.x)) + L.cellW * L.trayScale - trayLeft,
    height: Math.max(...L.tray.map((p) => p.y)) + L.cellH * L.trayScale - trayTop,
  };

  return (
    <div
      className="fixed inset-0 flex flex-col select-none overflow-hidden"
      style={{ touchAction: "none", backgroundColor: theme.bg }}
      onContextMenu={(e) => e.preventDefault()}
    >
      <ParticleCanvas engineRef={engineRef} />

      <div className="flex items-center pt-6 pb-2 pl-20 pr-4 gap-3">
        <h1 className="flex-1 text-2xl md:text-3xl font-black text-center" style={{ color: d.color }}>
          {done ? `${d.name}！🎉` : `拼出${d.name}`}
          {roundSpin && !done && <span className="ml-1 text-xl">🔄</span>}
        </h1>
        <button
          type="button"
          onClick={backToPicker}
          className="px-4 py-2 rounded-full bg-white text-lg font-bold shadow active:scale-95"
          style={{ color: theme.accentText }}
        >
          {theme.switchLabel}
        </button>
      </div>

      <div
        ref={areaRef}
        className="relative flex-1"
        onPointerDown={onDown}
        onPointerMove={onMove}
        onPointerUp={onUp}
        onPointerCancel={onCancel}
      >
        {ready && (
          <>
            {/* 拼板：淡淡的整張圖當提示，加上格線 */}
            <div
              className="absolute rounded-2xl bg-white shadow-lg"
              style={{ left: L.board.x - 6, top: L.board.y - 6, width: L.board.size + 12, height: L.board.size + 12 }}
            />
            {done ? (
              <theme.Art
                id={d.id}
                className="absolute animate-celebrate"
                style={{ left: L.board.x, top: L.board.y, width: L.board.size, height: L.board.size }}
              />
            ) : (
              <>
                <theme.Art
                  id={d.id}
                  className="absolute"
                  style={{
                    left: L.board.x,
                    top: L.board.y,
                    width: L.board.size,
                    height: L.board.size,
                    opacity: 0.3,
                    filter: "saturate(0.4)",
                  }}
                />
                <svg
                  className="absolute pointer-events-none"
                  style={{ left: L.board.x, top: L.board.y, width: L.board.size, height: L.board.size }}
                >
                  {outlines}
                </svg>

                {/* 碎片 */}
                {Array.from({ length: n }, (_, piece) => {
                  const isDrag = drag?.piece === piece;
                  const isPlaced = placed[piece];
                  const pos = isPlaced ? L.slot(piece) : isDrag ? drag : trayPos[piece];
                  if (!pos) return null;
                  return (
                    <Piece
                      key={piece}
                      piece={piece}
                      Art={theme.Art}
                      itemId={d.id}
                      x={pos.x}
                      y={pos.y}
                      state={isPlaced ? "placed" : isDrag ? "drag" : "tray"}
                      cellW={L.cellW}
                      cellH={L.cellH}
                      M={M}
                      trayScale={L.trayScale}
                      turn={turns[piece] ?? 0}
                      shape={shapes[piece]}
                      view={views[piece]}
                      wobble={wobbles[piece] ?? 0}
                    />
                  );
                })}
              </>
            )}

            {hint !== null && !done && (
              <div className="absolute inset-x-0 top-1 z-40 flex justify-center pointer-events-none">
                <span
                  key={hint}
                  className="animate-bounce-in rounded-full px-4 py-2 text-lg font-black text-white shadow-lg"
                  style={{ backgroundColor: theme.accent }}
                >
                  👆 點一下碎片，把它轉正
                </span>
              </div>
            )}

            {done && (
              <div
                className="absolute flex flex-wrap items-center justify-center content-center gap-4 animate-bounce-in"
                style={trayBox}
              >
                <button
                  type="button"
                  onClick={() => start(item)}
                  className="px-6 py-4 rounded-2xl text-white text-xl font-bold shadow-lg active:scale-95"
                  style={{ backgroundColor: theme.accent }}
                >
                  🔁 再拼一次
                </button>
                <button
                  type="button"
                  onClick={() => start((item + 1) % theme.items.length)}
                  className="px-6 py-4 rounded-2xl text-white text-xl font-bold shadow-lg active:scale-95"
                  style={{ backgroundColor: theme.items[(item + 1) % theme.items.length].color }}
                >
                  {theme.nextLabel}
                </button>
              </div>
            )}
          </>
        )}
      </div>
    </div>
  );
}
