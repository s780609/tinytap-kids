"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { audioManager } from "@/lib/audio/AudioManager";
import { useSettings } from "@/lib/settings/SettingsContext";
import {
  TRACE_TEMPLATES,
  type TraceTemplate,
} from "@/lib/templates/traceTemplates";
import { COLORING_TEMPLATES } from "@/lib/templates/coloringTemplates";
import { rgbCss } from "@/lib/drawing/color";
import { floodFill, paintRegion, sameColorAt } from "@/lib/drawing/floodFill";
import {
  boundsToRect,
  canRedo,
  canUndo,
  createHistory,
  emptyBounds,
  growBounds,
  record,
  stepBack,
  stepForward,
  type Bounds,
  type History,
  type Patch,
  type Rect,
} from "@/lib/drawing/history";
import {
  GALLERY_MAX,
  GALLERY_THUMB_SIDE,
  addAndSave,
  containRect,
  fitWithin,
  loadGallery,
  removeFromGallery,
  saveGallery,
  type GalleryItem,
} from "@/lib/drawing/gallery";
import {
  drawCurve,
  drawDot,
  drawStamp,
  drawTemplate,
  inkRgb,
  RAINBOW,
  sprayGlitter,
  type Ink,
  type Pt,
} from "./drawing/brushes";
import GalleryPanel from "./drawing/GalleryPanel";

type Tool = "pen" | "spray" | "fill" | "eraser" | "stamp";
type Panel = "stamps" | "templates" | "bg" | "gallery" | null;

/** 一根正在畫的手指 */
interface Stroke {
  tool: Tool;
  ink: Ink;
  size: number;
  mirror: boolean;
  stamp: string;
  /** 最後一個取樣點 */
  last: Pt;
  /** 已經畫到的位置（前兩個取樣點的中點），下一段曲線從這裡接 */
  mid: Pt;
  /** 上一個印章蓋在哪裡 */
  stampAt: Pt;
}

interface Geometry {
  w: number;
  h: number;
  dpr: number;
}

const COLORS = [
  "#EF5350", "#FF69B4", "#CE93D8", "#5C6BC0", "#4FC3F7",
  "#81C784", "#FFD54F", "#FFB74D", "#8D6E63", "#333333",
];

const BRUSH_SIZES = [6, 14, 24];

const BG_COLORS = ["#FFFFFF", "#E3F2FD", "#E8F5E9", "#FCE4EC", "#FFF9C4", "#37474F"];
const DARK_BGS = new Set(["#37474F"]);

const STAMPS = [
  { emoji: "⭐", label: "星星" },
  { emoji: "❤️", label: "愛心" },
  { emoji: "🐱", label: "貓咪" },
  { emoji: "🐶", label: "小狗" },
  { emoji: "🌸", label: "花朵" },
  { emoji: "🦋", label: "蝴蝶" },
  { emoji: "🌈", label: "彩虹" },
  { emoji: "🚗", label: "車車" },
  { emoji: "🐟", label: "小魚" },
  { emoji: "🍎", label: "蘋果" },
  { emoji: "🌙", label: "月亮" },
  { emoji: "🎈", label: "氣球" },
];

const TEMPLATES = [...TRACE_TEMPLATES, ...COLORING_TEMPLATES];

const MAX_FINGERS = 5;
/** 撤銷紀錄的上限：只存被改到的那一塊，所以平常一筆只有幾十 KB */
const HISTORY_LIMITS = { maxEntries: 40, maxBytes: 48 * 1024 * 1024 };
const FILL_TOLERANCE = 48;
const SPRAY_INTERVAL_MS = 60;
const RAINBOW_HUE_PER_PX = 0.6;
const RAINBOW_HUE_PER_FILL = 47;

const eraserWidth = (size: number) => size * 1.8;
const sprayRadius = (size: number) => size * 1.6 + 8;
const stampSize = (size: number) => 20 + size * 2.4;
const dist = (a: Pt, b: Pt) => Math.hypot(a.x - b.x, a.y - b.y);
const midpoint = (a: Pt, b: Pt): Pt => ({ x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 });

/** 左右對稱的小圖示 */
function MirrorIcon() {
  return (
    <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="#546E7A" strokeWidth="2" strokeLinejoin="round">
      <path d="M12 2v20" strokeDasharray="2 3" strokeLinecap="round" />
      <path d="M9 6L3 18h6z" fill="#81D4FA" />
      <path d="M15 6l6 12h-6z" fill="#F8BBD0" />
    </svg>
  );
}

export default function DrawingBoard() {
  const { settings } = useSettings();
  const wrapperRef = useRef<HTMLDivElement>(null);
  /** 圖畫層（透明底，筆跡都在這裡） */
  const paintRef = useRef<HTMLCanvasElement>(null);
  /** 模板線稿層，蓋在圖畫層上面，著色時線不會被蓋掉 */
  const linesRef = useRef<HTMLCanvasElement>(null);

  const [tool, setTool] = useState<Tool>("pen");
  const [color, setColor] = useState<Ink>(COLORS[0]);
  const [brushSize, setBrushSize] = useState(BRUSH_SIZES[1]);
  const [bgColor, setBgColor] = useState(BG_COLORS[0]);
  const [stamp, setStamp] = useState(STAMPS[0].emoji);
  const [mirror, setMirror] = useState(false);
  const [template, setTemplate] = useState<TraceTemplate | null>(null);
  const [panel, setPanel] = useState<Panel>(null);
  const [historyState, setHistoryState] = useState({ undo: false, redo: false });
  const [gallery, setGallery] = useState<GalleryItem[]>([]);
  /** 存檔後跳出來的提示：存好了（附縮圖），或是存不下 */
  const [toast, setToast] = useState<{ thumb: string | null; text: string } | null>(null);

  const geomRef = useRef<Geometry | null>(null);
  /**
   * 跟圖畫層內容一樣的離屏備份（只會變大不會變小）：
   * 撤銷用的「改之前的樣子」和填色桶要讀的像素都從這裡拿，圖畫層本身就不用被讀回來；
   * 螢幕轉向、網址列收合讓畫布變小時，超出去的部分也留在這裡，變回來就還在。
   */
  const snapRef = useRef<HTMLCanvasElement | null>(null);
  const historyRef = useRef<History<ImageData>>(createHistory<ImageData>());
  const strokesRef = useRef<Map<number, Stroke>>(new Map());
  /** 從第一根手指按下到全部放開算一筆 */
  const gestureRef = useRef<{ active: boolean; bounds: Bounds }>({
    active: false,
    bounds: emptyBounds(),
  });
  const hueRef = useRef(0);
  const sprayTimerRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const toastTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const barrierRef = useRef<{ key: string; data: Uint8Array } | null>(null);
  const templateRef = useRef<TraceTemplate | null>(null);
  const bgRef = useRef(bgColor);

  useEffect(() => {
    audioManager.init();
    audioManager.setVolume(settings.volume);
  }, [settings.volume]);

  const paintCtx = () => paintRef.current?.getContext("2d") ?? null;
  const snapCtx = () =>
    snapRef.current?.getContext("2d", { willReadFrequently: true }) ?? null;

  const syncHistoryState = () => {
    const h = historyRef.current;
    const undo = canUndo(h);
    const redo = canRedo(h);
    setHistoryState((prev) =>
      prev.undo === undo && prev.redo === redo ? prev : { undo, redo }
    );
  };

  // ---------- 畫布大小與模板線稿 ----------

  const redrawLines = useCallback(() => {
    const lines = linesRef.current;
    const ctx = lines?.getContext("2d");
    const geom = geomRef.current;
    if (!lines || !ctx || !geom) return;
    ctx.clearRect(0, 0, lines.width, lines.height);
    const t = templateRef.current;
    if (!t) return;
    drawTemplate(
      ctx,
      t,
      lines.width,
      lines.height,
      geom.dpr,
      DARK_BGS.has(bgRef.current) ? "dark" : "light"
    );
  }, []);

  const layout = useCallback(() => {
    const wrapper = wrapperRef.current;
    const paint = paintRef.current;
    const lines = linesRef.current;
    if (!wrapper || !paint || !lines) return;
    const w = wrapper.clientWidth;
    const h = wrapper.clientHeight;
    if (w < 20 || h < 20) return;
    // 高解析度螢幕用 2 倍像素畫，筆跡才不會糊；再高的倍率只是多花記憶體
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    const W = Math.round(w * dpr);
    const H = Math.round(h * dpr);
    geomRef.current = { w, h, dpr };
    if (paint.width === W && paint.height === H && snapRef.current) return;

    const old = snapRef.current;
    if (!old || old.width < W || old.height < H) {
      const next = document.createElement("canvas");
      next.width = Math.max(W, old?.width ?? 0);
      next.height = Math.max(H, old?.height ?? 0);
      const nctx = next.getContext("2d", { willReadFrequently: true });
      if (old && nctx) nctx.drawImage(old, 0, 0);
      snapRef.current = next;
    }

    // 畫到一半畫布變了：這一筆就到這裡為止
    strokesRef.current.clear();
    gestureRef.current.active = false;

    paint.width = W;
    paint.height = H;
    const snap = snapRef.current;
    if (snap) paint.getContext("2d")?.drawImage(snap, 0, 0);
    lines.width = W;
    lines.height = H;
    redrawLines();
  }, [redrawLines]);

  useEffect(() => {
    layout();
    const wrapper = wrapperRef.current;
    if (!wrapper) return;
    const ro = new ResizeObserver(() => layout());
    ro.observe(wrapper);
    return () => ro.disconnect();
  }, [layout]);

  useEffect(() => {
    templateRef.current = template;
    bgRef.current = bgColor;
    redrawLines();
  }, [template, bgColor, redrawLines]);

  useEffect(
    () => () => {
      if (sprayTimerRef.current) clearInterval(sprayTimerRef.current);
      if (toastTimerRef.current) clearTimeout(toastTimerRef.current);
    },
    []
  );

  // ---------- 一筆的開始與結束（撤銷紀錄） ----------

  const beginGesture = () => {
    gestureRef.current = { active: true, bounds: emptyBounds() };
  };

  /** 把這一筆改到的那一塊「改之前的樣子」記下來，再把備份更新成現在的樣子 */
  const commitGesture = () => {
    const gesture = gestureRef.current;
    if (!gesture.active) return;
    gesture.active = false;
    const paint = paintRef.current;
    const sctx = snapCtx();
    const geom = geomRef.current;
    if (!paint || !sctx || !geom) return;
    const rect = boundsToRect(gesture.bounds, geom.dpr, paint.width, paint.height);
    if (!rect) return;
    const before = sctx.getImageData(rect.x, rect.y, rect.w, rect.h);
    record(
      historyRef.current,
      { ...rect, pixels: before, bytes: before.data.length },
      HISTORY_LIMITS
    );
    sctx.clearRect(rect.x, rect.y, rect.w, rect.h);
    sctx.drawImage(paint, rect.x, rect.y, rect.w, rect.h, rect.x, rect.y, rect.w, rect.h);
    syncHistoryState();
  };

  /** 整張畫布一次改掉（清除、載入作品）：當成一筆，可以撤銷 */
  const wholeCanvasGesture = (change: (ctx: CanvasRenderingContext2D, geom: Geometry) => void) => {
    const ctx = paintCtx();
    const geom = geomRef.current;
    if (!ctx || !geom || gestureRef.current.active) return;
    beginGesture();
    growBounds(gestureRef.current.bounds, 0, 0, 0);
    growBounds(gestureRef.current.bounds, geom.w, geom.h, 0);
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    change(ctx, geom);
    commitGesture();
  };

  // ---------- 筆刷 ----------

  /** 在 p 做一件事；開了對稱就在左右對稱的位置再做一次，並把範圍記進這一筆 */
  const eachSide = (s: Stroke, p: Pt, pad: number, fn: (q: Pt, flip: boolean) => void) => {
    const geom = geomRef.current;
    if (!geom) return;
    const bounds = gestureRef.current.bounds;
    fn(p, false);
    growBounds(bounds, p.x, p.y, pad);
    if (s.mirror) {
      const q = { x: geom.w - p.x, y: p.y };
      fn(q, true);
      growBounds(bounds, q.x, q.y, pad);
    }
  };

  const lineWidth = (s: Stroke) => (s.tool === "eraser" ? eraserWidth(s.size) : s.size);

  const strokeDown = (ctx: CanvasRenderingContext2D, s: Stroke) => {
    if (s.tool === "stamp") {
      const size = stampSize(s.size);
      eachSide(s, s.last, size, (q) =>
        drawStamp(ctx, s.stamp, q, size, (Math.random() - 0.5) * 0.5)
      );
      audioManager.pop();
    } else if (s.tool === "spray") {
      const radius = sprayRadius(s.size);
      eachSide(s, s.last, radius + 6, (q) =>
        sprayGlitter(ctx, q, radius, s.ink, hueRef.current, 16)
      );
    } else {
      const width = lineWidth(s);
      const css = rgbCss(inkRgb(s.ink, hueRef.current));
      eachSide(s, s.last, width, (q) => drawDot(ctx, q, width, css, s.tool === "eraser"));
    }
  };

  const strokeTo = (ctx: CanvasRenderingContext2D, s: Stroke, p: Pt) => {
    const geom = geomRef.current;
    if (!geom) return;
    const moved = dist(p, s.last);
    if (s.tool === "stamp") {
      // 拖著走會沿路蓋一排
      const size = stampSize(s.size);
      if (dist(p, s.stampAt) < size * 0.95) return;
      s.stampAt = p;
      s.last = p;
      eachSide(s, p, size, (q) =>
        drawStamp(ctx, s.stamp, q, size, (Math.random() - 0.5) * 0.5)
      );
      audioManager.pop();
      return;
    }
    if (s.tool === "spray") {
      const radius = sprayRadius(s.size);
      s.last = p;
      eachSide(s, p, radius + 6, (q) =>
        sprayGlitter(ctx, q, radius, s.ink, hueRef.current, Math.min(30, 6 + moved * 0.6))
      );
      return;
    }
    if (moved < 1) return;
    // 用取樣點當控制點、相鄰兩點的中點當端點，連起來的線就是圓滑的
    const width = lineWidth(s);
    const from = s.mid;
    const ctrl = s.last;
    const to = midpoint(s.last, p);
    if (s.ink === RAINBOW) hueRef.current += moved * RAINBOW_HUE_PER_PX;
    const css = rgbCss(inkRgb(s.ink, hueRef.current));
    const erase = s.tool === "eraser";
    const flip = (q: Pt): Pt => ({ x: geom.w - q.x, y: q.y });
    drawCurve(ctx, from, ctrl, to, width, css, erase);
    if (s.mirror) drawCurve(ctx, flip(from), flip(ctrl), flip(to), width, css, erase);
    const bounds = gestureRef.current.bounds;
    for (const q of [from, ctrl, to]) {
      growBounds(bounds, q.x, q.y, width);
      if (s.mirror) growBounds(bounds, geom.w - q.x, q.y, width);
    }
    s.mid = to;
    s.last = p;
  };

  /** 放開時把最後半段補上 */
  const strokeEnd = (ctx: CanvasRenderingContext2D, s: Stroke) => {
    if (s.tool !== "pen" && s.tool !== "eraser") return;
    const geom = geomRef.current;
    if (!geom || dist(s.mid, s.last) < 0.5) return;
    const width = lineWidth(s);
    const css = rgbCss(inkRgb(s.ink, hueRef.current));
    const erase = s.tool === "eraser";
    drawCurve(ctx, s.mid, s.mid, s.last, width, css, erase);
    if (s.mirror) {
      const a = { x: geom.w - s.mid.x, y: s.mid.y };
      const b = { x: geom.w - s.last.x, y: s.last.y };
      drawCurve(ctx, a, a, b, width, css, erase);
    }
  };

  /** 亮粉：手指按著不動也會一直撒 */
  const sprayTick = () => {
    const ctx = paintCtx();
    const geom = geomRef.current;
    let spraying = false;
    if (ctx && geom) {
      ctx.setTransform(geom.dpr, 0, 0, geom.dpr, 0, 0);
      for (const s of strokesRef.current.values()) {
        if (s.tool !== "spray") continue;
        spraying = true;
        const radius = sprayRadius(s.size);
        eachSide(s, s.last, radius + 6, (q) =>
          sprayGlitter(ctx, q, radius, s.ink, hueRef.current, 8)
        );
      }
    }
    if (!spraying && sprayTimerRef.current) {
      clearInterval(sprayTimerRef.current);
      sprayTimerRef.current = null;
    }
  };

  // ---------- 填色桶 ----------

  /** 模板線稿的實心遮罩（虛線的描繪模板也當成實線），填色才不會從線的縫漏出去 */
  const getBarrier = (W: number, H: number, dpr: number) => {
    if (!template) return null;
    const key = `${template.name}:${W}x${H}`;
    if (barrierRef.current?.key === key) return barrierRef.current.data;
    const off = document.createElement("canvas");
    off.width = W;
    off.height = H;
    const octx = off.getContext("2d", { willReadFrequently: true });
    if (!octx) return null;
    drawTemplate(octx, template, W, H, dpr, "mask");
    const rgba = octx.getImageData(0, 0, W, H).data;
    const data = new Uint8Array(W * H);
    for (let i = 0; i < data.length; i++) data[i] = rgba[i * 4 + 3] > 90 ? 1 : 0;
    barrierRef.current = { key, data };
    return data;
  };

  const fillAt = (p: Pt) => {
    const paint = paintRef.current;
    const pctx = paintCtx();
    const sctx = snapCtx();
    const geom = geomRef.current;
    if (!paint || !pctx || !sctx || !geom || gestureRef.current.active) return;
    const W = paint.width;
    const H = paint.height;
    const x = Math.floor(p.x * geom.dpr);
    const y = Math.floor(p.y * geom.dpr);
    if (x < 0 || y < 0 || x >= W || y >= H) return;
    const img = sctx.getImageData(0, 0, W, H);
    if (color === RAINBOW) hueRef.current += RAINBOW_HUE_PER_FILL;
    const [r, g, b] = inkRgb(color, hueRef.current);
    if (sameColorAt(img.data, W, x, y, r, g, b)) return;
    const region = floodFill(img.data, W, H, x, y, {
      tolerance: FILL_TOLERANCE,
      barrier: getBarrier(W, H, geom.dpr),
      grow: Math.ceil(1.5 * geom.dpr),
      seedSearch: Math.ceil(8 * geom.dpr),
    });
    if (!region) return;
    const rect: Rect = {
      x: region.x0,
      y: region.y0,
      w: region.x1 - region.x0 + 1,
      h: region.y1 - region.y0 + 1,
    };
    const before = sctx.getImageData(rect.x, rect.y, rect.w, rect.h);
    record(
      historyRef.current,
      { ...rect, pixels: before, bytes: before.data.length },
      HISTORY_LIMITS
    );
    paintRegion(img.data, W, region, r, g, b);
    pctx.putImageData(img, 0, 0, rect.x, rect.y, rect.w, rect.h);
    sctx.putImageData(img, 0, 0, rect.x, rect.y, rect.w, rect.h);
    syncHistoryState();
    audioManager.bubble();
  };

  // ---------- 指標事件（每根手指各畫各的） ----------

  const pointerPos = (e: React.PointerEvent<HTMLCanvasElement> | PointerEvent, el: HTMLCanvasElement): Pt => {
    const rect = el.getBoundingClientRect();
    return { x: e.clientX - rect.left, y: e.clientY - rect.top };
  };

  const onPointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const ctx = paintCtx();
    const geom = geomRef.current;
    if (!ctx || !geom) return;
    audioManager.init();
    if (panel) setPanel(null);
    const p = pointerPos(e, e.currentTarget);
    if (tool === "fill") {
      fillAt(p);
      return;
    }
    const strokes = strokesRef.current;
    if (strokes.size >= MAX_FINGERS) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    if (strokes.size === 0) beginGesture();
    const s: Stroke = {
      tool,
      ink: color,
      size: brushSize,
      mirror,
      stamp,
      last: p,
      mid: p,
      stampAt: p,
    };
    strokes.set(e.pointerId, s);
    ctx.setTransform(geom.dpr, 0, 0, geom.dpr, 0, 0);
    strokeDown(ctx, s);
    if (tool === "spray" && !sprayTimerRef.current) {
      sprayTimerRef.current = setInterval(sprayTick, SPRAY_INTERVAL_MS);
    }
  };

  const onPointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const s = strokesRef.current.get(e.pointerId);
    const ctx = paintCtx();
    const geom = geomRef.current;
    if (!s || !ctx || !geom) return;
    ctx.setTransform(geom.dpr, 0, 0, geom.dpr, 0, 0);
    // 一次事件裡可能合併了好幾個取樣點，全部用上線才會順
    const native = e.nativeEvent;
    const samples =
      typeof native.getCoalescedEvents === "function" ? native.getCoalescedEvents() : [];
    if (samples.length > 0) {
      for (const ev of samples) strokeTo(ctx, s, pointerPos(ev, e.currentTarget));
    } else {
      strokeTo(ctx, s, pointerPos(e, e.currentTarget));
    }
  };

  const onPointerUp = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const strokes = strokesRef.current;
    const s = strokes.get(e.pointerId);
    if (!s) return;
    const ctx = paintCtx();
    const geom = geomRef.current;
    if (ctx && geom) {
      ctx.setTransform(geom.dpr, 0, 0, geom.dpr, 0, 0);
      strokeEnd(ctx, s);
    }
    strokes.delete(e.pointerId);
    if (strokes.size === 0) commitGesture();
  };

  // ---------- 撤銷 / 重做 / 清除 ----------

  const applyPatch = (patch: Patch<ImageData> | null) => {
    const pctx = paintCtx();
    const sctx = snapCtx();
    if (!patch || !pctx || !sctx) return;
    pctx.putImageData(patch.pixels, patch.x, patch.y);
    sctx.putImageData(patch.pixels, patch.x, patch.y);
    syncHistoryState();
    audioManager.ding();
  };

  const capture = (rect: Rect): Patch<ImageData> => {
    const sctx = snapCtx() as CanvasRenderingContext2D;
    const pixels = sctx.getImageData(rect.x, rect.y, rect.w, rect.h);
    return { ...rect, pixels, bytes: pixels.data.length };
  };

  const handleUndo = () => {
    if (gestureRef.current.active || !snapCtx()) return;
    applyPatch(stepBack(historyRef.current, capture));
  };

  const handleRedo = () => {
    if (gestureRef.current.active || !snapCtx()) return;
    applyPatch(stepForward(historyRef.current, capture));
  };

  const handleClear = () => {
    wholeCanvasGesture((ctx) => {
      ctx.clearRect(0, 0, ctx.canvas.width, ctx.canvas.height);
      // 畫布變小時藏在外面的部分也一起清掉
      const snap = snapRef.current;
      snapCtx()?.clearRect(ctx.canvas.width, 0, snap?.width ?? 0, snap?.height ?? 0);
      snapCtx()?.clearRect(0, ctx.canvas.height, snap?.width ?? 0, snap?.height ?? 0);
    });
    audioManager.whoosh();
  };

  // ---------- 存檔與畫廊 ----------

  /** 把背景、圖畫、線稿疊成一張 width × height 的圖 */
  const compose = (width: number, height: number) => {
    const paint = paintRef.current;
    const lines = linesRef.current;
    if (!paint || !lines) return null;
    const out = document.createElement("canvas");
    out.width = width;
    out.height = height;
    const ctx = out.getContext("2d");
    if (!ctx) return null;
    ctx.fillStyle = bgColor;
    ctx.fillRect(0, 0, width, height);
    ctx.drawImage(paint, 0, 0, width, height);
    ctx.drawImage(lines, 0, 0, width, height);
    return out;
  };

  const handleSave = () => {
    const paint = paintRef.current;
    if (!paint) return;
    const size = fitWithin(paint.width, paint.height, GALLERY_THUMB_SIDE);
    const thumb = compose(size.w, size.h);
    if (!thumb) return;
    const data = thumb.toDataURL("image/jpeg", 0.82);
    const item: GalleryItem = {
      id: `${Date.now()}-${Math.floor(Math.random() * 1e6)}`,
      at: Date.now(),
      w: size.w,
      h: size.h,
      data,
    };
    const result = addAndSave(
      window.localStorage,
      loadGallery(window.localStorage),
      item,
      GALLERY_MAX
    );
    setGallery(result.items);
    setPanel(null);
    setToast(
      result.saved
        ? { thumb: data, text: "💾 存好了！" }
        : { thumb: null, text: "放不下了，可以按 ⬇️ 下載" }
    );
    if (toastTimerRef.current) clearTimeout(toastTimerRef.current);
    toastTimerRef.current = setTimeout(() => setToast(null), result.saved ? 1800 : 2600);
    if (result.saved) audioManager.success();
    else audioManager.pop();
  };

  const openGallery = () => {
    setGallery(loadGallery(window.localStorage));
    setPanel("gallery");
    audioManager.ding();
  };

  const handleGalleryDelete = (id: string) => {
    setGallery(
      saveGallery(window.localStorage, removeFromGallery(loadGallery(window.localStorage), id))
    );
    audioManager.whoosh();
  };

  const download = (href: string, ext: string) => {
    const d = new Date();
    const two = (n: number) => String(n).padStart(2, "0");
    const a = document.createElement("a");
    a.href = href;
    a.download = `畫畫-${d.getFullYear()}${two(d.getMonth() + 1)}${two(d.getDate())}-${two(d.getHours())}${two(d.getMinutes())}.${ext}`;
    document.body.appendChild(a);
    a.click();
    a.remove();
  };

  /** 下載現在畫布上的畫（原尺寸 PNG） */
  const handleDownloadCurrent = () => {
    const paint = paintRef.current;
    const out = paint ? compose(paint.width, paint.height) : null;
    if (!out) return;
    out.toBlob((blob) => {
      if (!blob) return;
      const url = URL.createObjectURL(blob);
      download(url, "png");
      setTimeout(() => URL.revokeObjectURL(url), 5000);
    }, "image/png");
    audioManager.ding();
  };

  /** 把存起來的畫拿回畫布（等比例放在正中間）；可以撤銷 */
  const handleGalleryLoad = (item: GalleryItem) => {
    const img = new Image();
    img.onload = () => {
      wholeCanvasGesture((ctx) => {
        const { width, height } = ctx.canvas;
        const r = containRect(img.width, img.height, width, height);
        ctx.clearRect(0, 0, width, height);
        ctx.drawImage(img, r.x, r.y, r.w, r.h);
      });
    };
    img.src = item.data;
    // 線稿已經畫在存起來的圖裡了
    setTemplate(null);
    setPanel(null);
    audioManager.chime();
  };

  // ---------- 工具列 ----------

  const togglePanel = (p: Panel) => setPanel((cur) => (cur === p ? null : p));

  const chooseTool = (t: Tool) => {
    setTool(t);
    setPanel(null);
  };

  const btn = "w-9 h-9 md:w-10 md:h-10 shrink-0 rounded-xl flex items-center justify-center text-lg transition-all";
  const tap = `${btn} bg-gray-50 active:scale-90`;
  const sep = <div className="w-px h-8 bg-gray-200 shrink-0" />;

  const toolBtn = (t: Tool, icon: string, label: string, on: string) => (
    <button
      className={`${btn} ${tool === t ? on : "bg-gray-50"}`}
      onClick={() => chooseTool(t)}
      aria-label={label}
      title={label}
    >
      {icon}
    </button>
  );

  return (
    <div className="fixed inset-0 flex flex-col bg-gray-100">
      <div
        ref={wrapperRef}
        className="flex-1 min-h-0 relative overflow-hidden"
        style={{ backgroundColor: bgColor }}
      >
        <canvas
          ref={paintRef}
          className="absolute inset-0 w-full h-full cursor-crosshair"
          style={{ touchAction: "none" }}
          onPointerDown={onPointerDown}
          onPointerMove={onPointerMove}
          onPointerUp={onPointerUp}
          onPointerCancel={onPointerUp}
        />
        <canvas
          ref={linesRef}
          className="absolute inset-0 w-full h-full pointer-events-none"
        />
        {/* 對稱畫的中線 */}
        {mirror && (
          <div className="absolute inset-y-0 left-1/2 border-l-2 border-dashed border-sky-300/70 pointer-events-none" />
        )}
        {/* 存好了：縮圖跳出來一下 */}
        {toast && (
          <div className="absolute inset-0 flex items-center justify-center pointer-events-none">
            <div className="bg-white rounded-3xl shadow-2xl p-3 flex flex-col items-center gap-2 animate-bounce-in">
              {toast.thumb && (
                // eslint-disable-next-line @next/next/no-img-element -- data URL 縮圖，不需要 next/image 最佳化
                <img src={toast.thumb} alt="" className="max-w-40 max-h-40 rounded-xl border border-gray-200" />
              )}
              <div className="font-bold text-gray-700">{toast.text}</div>
            </div>
          </div>
        )}
      </div>

      <div className="relative shrink-0">
        {/* 浮在工具列上面的選單 */}
        {(panel === "stamps" || panel === "templates" || panel === "bg") && (
          <div className="absolute bottom-full left-0 right-0 z-30 flex justify-center px-2 pb-2">
            <div className="bg-white rounded-2xl shadow-xl px-3 py-2 flex items-center gap-2 max-w-full overflow-x-auto">
              {panel === "stamps" &&
                STAMPS.map((s) => (
                  <button
                    key={s.emoji}
                    className={`w-10 h-10 shrink-0 rounded-xl flex items-center justify-center text-xl transition-all ${
                      tool === "stamp" && stamp === s.emoji
                        ? "bg-yellow-200 ring-2 ring-yellow-500 scale-110"
                        : "bg-gray-100"
                    }`}
                    onClick={() => {
                      setStamp(s.emoji);
                      setTool("stamp");
                      audioManager.ding();
                    }}
                    aria-label={`印章：${s.label}`}
                  >
                    {s.emoji}
                  </button>
                ))}
              {panel === "templates" && (
                <>
                  <button
                    className={`h-10 px-3 shrink-0 rounded-xl flex items-center justify-center text-sm font-bold transition-all ${
                      template === null
                        ? "bg-green-200 ring-2 ring-green-500"
                        : "bg-gray-100 text-gray-500"
                    }`}
                    onClick={() => setTemplate(null)}
                  >
                    自由畫
                  </button>
                  {TEMPLATES.map((t) => (
                    <button
                      key={t.name}
                      className={`h-10 px-3 shrink-0 rounded-xl flex items-center gap-1 justify-center text-sm font-bold whitespace-nowrap transition-all ${
                        template?.name === t.name
                          ? "bg-green-200 ring-2 ring-green-500"
                          : "bg-gray-100 text-gray-500"
                      }`}
                      onClick={() => {
                        setTemplate(template?.name === t.name ? null : t);
                        audioManager.ding();
                      }}
                    >
                      <span className="text-lg">{t.emoji}</span>
                      {t.label}
                    </button>
                  ))}
                </>
              )}
              {panel === "bg" &&
                BG_COLORS.map((c) => (
                  <button
                    key={c}
                    className={`w-10 h-10 shrink-0 rounded-full border-2 transition-transform ${
                      bgColor === c ? "border-gray-600 scale-110" : "border-gray-300"
                    }`}
                    style={{ backgroundColor: c }}
                    onClick={() => {
                      setBgColor(c);
                      setPanel(null);
                    }}
                    aria-label="背景顏色"
                  />
                ))}
            </div>
          </div>
        )}

        <div className="flex flex-col gap-1.5 p-2 bg-white shadow-[0_-2px_10px_rgba(0,0,0,0.1)]">
          {/* 第一排：顏色（最後一個是彩虹） */}
          <div className="flex items-center gap-1 justify-center">
            {[...COLORS, RAINBOW].map((c) => (
              <button
                key={c}
                className={`w-7 h-7 min-[420px]:w-8 min-[420px]:h-8 md:w-9 md:h-9 shrink-0 rounded-full border-3 transition-transform ${
                  color === c ? "border-gray-800 scale-115" : "border-transparent"
                }`}
                style={
                  c === RAINBOW
                    ? {
                        background:
                          "conic-gradient(#EF5350, #FFB74D, #FFD54F, #81C784, #4FC3F7, #5C6BC0, #CE93D8, #EF5350)",
                      }
                    : { backgroundColor: c }
                }
                onClick={() => {
                  setColor(c);
                  if (tool === "eraser" || tool === "stamp") setTool("pen");
                  setPanel(null);
                }}
                aria-label={c === RAINBOW ? "彩虹" : "顏色"}
              />
            ))}
          </div>

          {/* 第二、三排：畫筆和功能；橫向夠寬時排成一排 */}
          <div className="flex flex-wrap items-center justify-center gap-x-3 gap-y-1.5">
            <div className="flex items-center gap-1.5">
              {BRUSH_SIZES.map((s) => (
                <button
                  key={s}
                  className={`${btn} ${
                    brushSize === s ? "bg-gray-200 ring-2 ring-gray-400" : "bg-gray-50"
                  }`}
                  onClick={() => setBrushSize(s)}
                  aria-label={`粗細 ${s}`}
                >
                  <div className="rounded-full bg-gray-600" style={{ width: s, height: s }} />
                </button>
              ))}
              {sep}
              {toolBtn("pen", "🖌️", "畫筆", "bg-orange-100 ring-2 ring-orange-400")}
              {toolBtn("spray", "✨", "亮粉", "bg-purple-100 ring-2 ring-purple-400")}
              {toolBtn("fill", "🪣", "填色", "bg-sky-100 ring-2 ring-sky-400")}
              {toolBtn("eraser", "🧹", "橡皮擦", "bg-pink-100 ring-2 ring-pink-400")}
              <button
                className={`${btn} ${
                  tool === "stamp" ? "bg-yellow-100 ring-2 ring-yellow-400" : "bg-gray-50"
                }`}
                onClick={() => {
                  setTool("stamp");
                  togglePanel("stamps");
                }}
                aria-label="印章"
                title="印章"
              >
                {stamp}
              </button>
              <button
                className={`${btn} ${mirror ? "bg-sky-100 ring-2 ring-sky-400" : "bg-gray-50"}`}
                onClick={() => {
                  setMirror(!mirror);
                  audioManager.ding();
                }}
                aria-label="對稱畫"
                title="對稱畫"
              >
                <MirrorIcon />
              </button>
            </div>

            <div className="flex items-center gap-1.5">
              <button
                className={`${btn} ${
                  panel === "templates" || template
                    ? "bg-green-100 ring-2 ring-green-400"
                    : "bg-gray-50"
                }`}
                onClick={() => togglePanel("templates")}
                aria-label="描線與著色圖"
                title="描線與著色圖"
              >
                📃
              </button>
              <button
                className={`${btn} ${
                  panel === "bg" ? "bg-blue-100 ring-2 ring-blue-400" : "bg-gray-50"
                }`}
                onClick={() => togglePanel("bg")}
                aria-label="背景顏色"
                title="背景顏色"
              >
                🎨
              </button>
              {sep}
              <button
                className={`${tap} ${historyState.undo ? "" : "opacity-35"}`}
                onClick={handleUndo}
                aria-label="撤銷"
                title="撤銷"
              >
                ↩️
              </button>
              <button
                className={`${tap} ${historyState.redo ? "" : "opacity-35"}`}
                onClick={handleRedo}
                aria-label="重做"
                title="重做"
              >
                ↪️
              </button>
              <button className={tap} onClick={handleClear} aria-label="清除" title="清除">
                🗑️
              </button>
              {sep}
              <button className={tap} onClick={handleSave} aria-label="存起來" title="存起來">
                💾
              </button>
              <button
                className={tap}
                onClick={handleDownloadCurrent}
                aria-label="下載成圖片"
                title="下載成圖片"
              >
                ⬇️
              </button>
              <button className={tap} onClick={openGallery} aria-label="我的畫" title="我的畫">
                🖼️
              </button>
            </div>
          </div>
        </div>
      </div>

      {panel === "gallery" && (
        <GalleryPanel
          items={gallery}
          onClose={() => setPanel(null)}
          onLoad={handleGalleryLoad}
          onDelete={handleGalleryDelete}
          onDownload={(item) => download(item.data, "jpg")}
        />
      )}
    </div>
  );
}
