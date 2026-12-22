"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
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
} from "@/lib/dino/puzzle";
import { DRAG_HINT_MS, HINT_SHOW_MS, IDLE_HINT_MS, MISS_HINT, hintPiece, nearestPiece, onBoard } from "@/lib/dino/assist";
import { parseLevel, parsePuzzleProgress, puzzleKey, recordPuzzle, type PuzzleProgress } from "@/lib/dino/progress";
import { buzz } from "@/lib/utils/haptics";
import { RoundButton, ToyButton } from "@/components/ui/kit";
import { TONES, toneVars } from "@/components/ui/tones";
import PuzzleMenu from "@/components/toddler/puzzle/PuzzleMenu";
import PuzzlePiece from "@/components/toddler/puzzle/PuzzlePiece";
import type { PuzzleTheme } from "@/components/toddler/puzzle/theme";

/** 記住上次選的片數、轉轉模式，以及每張圖拼完過最多幾片 */
const LEVEL_KEY = "tinytap-puzzle-level";
const SPIN_KEY = "tinytap-puzzle-spin";
const PROGRESS_KEY = "tinytap-puzzle-progress";
/** 手指移動不到這麼遠（px）就放開，算是「點一下」 */
const TAP_SLOP = 10;
/** 碎片很小時，放到離正確位置這麼近（px）也算放對 */
const MIN_SNAP_PX = 28;
/** 按在碎片旁邊這麼近（px）也算拿到 */
const GRAB_REACH = 12;
/** 拼板、碎片之間的間距（px） */
const GAP = 8;
/** 「看圖」點一下就放開時，至少讓圖停這麼久（ms） */
const PEEK_MIN_MS = 1200;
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
  /** 每片放錯位置幾次；太多次的下次一拿起來就提示 */
  const [misses, setMisses] = useState<number[]>([]);
  /** 正在提示哪一片的位置；idle 是太久沒動的提示，碎片也會晃一下 */
  const [guide, setGuide] = useState<{ piece: number; idle: boolean } | null>(null);
  /** 按著「看圖」：整張圖蓋在拼板上 */
  const [peek, setPeek] = useState(false);
  const peekRef = useRef<{ at: number; timer: ReturnType<typeof setTimeout> | null }>({ at: 0, timer: null });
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
    const peeking = peekRef.current;
    return () => {
      timers.current.forEach(clearTimeout);
      if (peeking.timer) clearTimeout(peeking.timer);
    };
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
  const L = useMemo(() => layoutPuzzle(area.w, area.h, cols, rows, GAP, true, roundSpin), [area.w, area.h, cols, rows, roundSpin]);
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

  // 太久沒動作：挑一片晃一下，把它的位置亮起來；一直沒動就隔一陣子再提示一次
  const holding = drag?.piece ?? null;
  const idle = playing && !done && holding === null && !guide;
  useEffect(() => {
    if (!idle) return;
    const id = setTimeout(() => {
      const piece = hintPiece(order, placed, misses);
      if (piece !== null) setGuide({ piece, idle: true });
    }, IDLE_HINT_MS);
    return () => clearTimeout(id);
  }, [idle, order, placed, misses]);
  useEffect(() => {
    if (!guide?.idle) return;
    const id = setTimeout(() => setGuide(null), HINT_SHOW_MS);
    return () => clearTimeout(id);
  }, [guide]);

  // 拿在手上找不到位置：亮起來。之前放錯過好幾次的，一拿起來就亮
  const stuck = holding !== null && (misses[holding] ?? 0) >= MISS_HINT;
  useEffect(() => {
    if (holding === null) return;
    const id = setTimeout(() => setGuide({ piece: holding, idle: false }), stuck ? 0 : DRAG_HINT_MS);
    return () => clearTimeout(id);
  }, [holding, stuck]);

  const startPeek = () => {
    if (peekRef.current.timer) clearTimeout(peekRef.current.timer);
    peekRef.current = { at: performance.now(), timer: null };
    audioManager.pop();
    setPeek(true);
  };
  /** 小朋友常常只是點一下：至少讓圖停一會兒，看得清楚 */
  const endPeek = useCallback(() => {
    const p = peekRef.current;
    if (p.timer) return;
    p.timer = setTimeout(
      () => {
        p.timer = null;
        setPeek(false);
      },
      Math.max(0, PEEK_MIN_MS - (performance.now() - p.at))
    );
  }, []);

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
    setMisses(Array(n).fill(0));
    setGuide(null);
    setPeek(false);
    setDrag(null);
    setNearSlot(false);
    setHint(null);
    setDone(false);
    if (spin) showHint();
  };

  const backToPicker = () => {
    timersRef.current.forEach(clearTimeout);
    timersRef.current = [];
    audioManager.pop();
    setItem(null);
    setGuide(null);
    setPeek(false);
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

  const chooseSpin = (on: boolean) => {
    audioManager.pop();
    setSpin(on);
    save(SPIN_KEY, on ? "1" : "0");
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
        buzz("success");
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
    if (drag || done) return;
    const p = toLocal(e);
    // 碎片縮小後不好按準：按在旁邊一點點也算拿到最近的那片
    const el = (e.target as HTMLElement).closest<HTMLElement>("[data-piece]");
    const piece = el
      ? Number(el.dataset.piece)
      : nearestPiece(p.x, p.y, trayPos, placed, L.cellW * L.trayScale, L.cellH * L.trayScale, GRAB_REACH);
    if (piece === null) return;
    const from = trayPos[piece];
    if (placed[piece] || !from) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    setGuide(null);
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
    setGuide(null);

    // 轉轉模式下點一下（沒拖）：順時針轉 90 度
    if (!drag.moved) {
      if (roundSpin) {
        setTurns((t) => t.map((v, i) => (i === piece ? v + 1 : v)));
        audioManager.pop();
      }
      return;
    }

    // 放錯就自己滑回托盤，不扣分也不發出錯誤聲
    if (!isNear(drag, 0.5)) {
      if (onBoard(drag.x + L.cellW / 2, drag.y + L.cellH / 2, L.board)) {
        setMisses((m) => m.map((v, i) => (i === piece ? v + 1 : v)));
      }
      return;
    }
    if (!isUpright(turns[piece])) {
      // 位置對了但還歪歪的：抖一下，提醒點一下可以轉
      setWobbles((w) => w.map((v, i) => (i === piece ? v + 1 : v)));
      showHint();
      return;
    }

    const next = placed.map((v, i) => v || i === piece);
    setPlaced(next);
    audioManager.ding();
    buzz();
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
    setGuide(null);
  };

  const accent = TONES[theme.tone].edge;
  const guidePiece = guide?.piece ?? null;
  /** 拼板上還沒拼的碎片虛線輪廓；拖著的碎片靠近時它的那一格亮起來 */
  const outlines = useMemo(() => {
    if (shapes.length !== n || placed.length !== n) return null;
    return Array.from({ length: n }, (_, i) => {
      if (placed[i]) return null;
      const r = pieceRect(i, cols, rows);
      const glow = nearSlot && holding === i;
      const hinted = guidePiece === i;
      return (
        <path
          key={i}
          className={hinted && !glow ? "puzzle-guide" : undefined}
          d={piecePath(r.x * k, r.y * k, L.cellW, L.cellH, edges[i], tab)}
          fill={glow ? "rgb(255 255 255 / 0.6)" : hinted ? TONES.yellow.face : "none"}
          stroke={glow ? accent : hinted ? TONES.orange.face : "rgb(36 48 94 / 0.4)"}
          strokeWidth={glow || hinted ? 5 : 2}
          strokeDasharray={glow || hinted ? undefined : "8 6"}
        />
      );
    });
  }, [shapes.length, n, placed, cols, rows, nearSlot, holding, guidePiece, k, L.cellW, L.cellH, edges, tab, accent]);

  // ---------- 選一張圖 ----------
  if (!playing) {
    return (
      <PuzzleMenu
        themes={themes}
        themeIdx={themeIdx}
        level={level}
        spin={spin}
        progress={progress}
        onTheme={(i) => {
          audioManager.pop();
          setThemeIdx(i);
        }}
        onLevel={chooseLevel}
        onSpin={chooseSpin}
        onStart={start}
      />
    );
  }

  // ---------- 拼圖 ----------
  const d = theme.items[item];
  const ready = L.board.size > 0 && shapes.length === n && placed.length === n;
  // 拼完後按鈕放在原本的托盤區，不會蓋到圖
  const trayLeft = Math.min(...L.tray.map((p) => p.x)) - M;
  const trayTop = Math.min(...L.tray.map((p) => p.y)) - M;
  const trayBox = {
    left: trayLeft,
    top: trayTop,
    width: Math.max(...L.tray.map((p) => p.x)) + L.cellW * L.trayScale + M - trayLeft,
    height: Math.max(...L.tray.map((p) => p.y)) + L.cellH * L.trayScale + M - trayTop,
  };
  const boardBox = { left: L.board.x, top: L.board.y, width: L.board.size, height: L.board.size };

  return (
    <div
      className={`play-frame puzzle-play scene-${theme.scene} select-none`}
      onContextMenu={(e) => e.preventDefault()}
    >
      <div className="play-hud">
        <h1 className="play-hud-main text-xl leading-tight font-black">{d.name}</h1>
        {!done && (
          <button
            type="button"
            aria-label="按住看完整的圖"
            className="toy puzzle-peek"
            style={{ ...toneVars("white"), touchAction: "none" }}
            onPointerDown={(e) => {
              e.currentTarget.setPointerCapture(e.pointerId);
              startPeek();
            }}
            onPointerUp={endPeek}
            onPointerCancel={endPeek}
            onClick={(e) => {
              // 鍵盤按的（detail 是 0）沒有「放開」，看一下就收起來
              if (e.detail !== 0) return;
              startPeek();
              endPeek();
            }}
          >
            <theme.Art id={d.id} className="h-11 w-11 rounded-xl" />
            <span>看圖</span>
          </button>
        )}
        <RoundButton label="換一張圖" icon="grid" onClick={backToPicker} />
      </div>

      <div
        ref={areaRef}
        className="relative min-h-0 min-w-0"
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
              style={{ left: L.board.x - 5, top: L.board.y - 5, width: L.board.size + 10, height: L.board.size + 10 }}
            />
            {done ? (
              <theme.Art id={d.id} className="absolute animate-celebrate rounded-xl" style={boardBox} />
            ) : (
              <>
                <theme.Art id={d.id} className="absolute" style={{ ...boardBox, opacity: 0.3, filter: "saturate(0.4)" }} />
                <svg className="absolute pointer-events-none" style={boardBox}>
                  {outlines}
                </svg>

                {/* 碎片 */}
                {Array.from({ length: n }, (_, piece) => {
                  const isDrag = drag?.piece === piece;
                  const isPlaced = placed[piece];
                  const pos = isPlaced ? L.slot(piece) : isDrag ? drag : trayPos[piece];
                  if (!pos) return null;
                  return (
                    <PuzzlePiece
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
                      nudge={!!guide?.idle && guide.piece === piece}
                    />
                  );
                })}

                {/* 按著「看圖」：整張圖蓋上來 */}
                {peek && (
                  <theme.Art id={d.id} className="absolute z-20 rounded-xl animate-bounce-in pointer-events-none" style={boardBox} />
                )}
              </>
            )}

            {hint !== null && !done && (
              <div className="absolute inset-x-0 top-2 z-40 flex justify-center pointer-events-none">
                <span
                  key={hint}
                  className="animate-bounce-in rounded-full px-5 py-2.5 text-lg font-black text-white shadow-lg"
                  style={{ backgroundColor: accent }}
                >
                  點一下碎片，把它轉正
                </span>
              </div>
            )}

            {done && (
              <div className="absolute flex flex-col items-center justify-center gap-3 animate-bounce-in" style={trayBox}>
                <p className="text-4xl leading-tight font-black">{d.name}！</p>
                <ToyButton size="lg" tone={theme.tone} icon="next" onClick={() => start((item + 1) % theme.items.length)}>
                  {theme.nextLabel}
                </ToyButton>
                <ToyButton icon="restart" onClick={() => start(item)}>
                  再拼一次
                </ToyButton>
              </div>
            )}
          </>
        )}
      </div>
      <ParticleCanvas engineRef={engineRef} />
    </div>
  );
}
