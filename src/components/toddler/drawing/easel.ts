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
import { rgbCss } from "@/lib/drawing/color";
import { floodFill, paintRegion, sameColorAt } from "@/lib/drawing/floodFill";
import { containRect } from "@/lib/drawing/gallery";
import { placePaper, type Placement } from "@/lib/drawing/paper";
import type { TraceTemplate } from "@/lib/templates/traceTemplates";
import {
  drawBubble,
  drawCrayon,
  drawCurve,
  drawDot,
  drawStamp,
  drawTemplate,
  inkRgb,
  RAINBOW,
  sprayGlitter,
  type BrushKind,
  type Ink,
  type Pt,
} from "./brushes";
import { isDarkPaper } from "./palette";

export type Tool = BrushKind | "fill" | "eraser" | "stamp";

/** 現在手上拿的東西 */
export interface Hold {
  tool: Tool;
  ink: Ink;
  size: number;
  stamp: string;
  mirror: boolean;
}

/** 一根正在畫的手指 */
interface Stroke extends Hold {
  /** 最後一個取樣點 */
  last: Pt;
  /** 已經畫到的位置（前兩個取樣點的中點），下一段曲線從這裡接 */
  mid: Pt;
  /** 上一個印章或泡泡在哪裡 */
  dabAt: Pt;
}

/** 一張紙：大小在第一筆之前跟著畫面，畫過就固定 */
export interface Paper {
  w: number;
  h: number;
  dpr: number;
  /**
   * 跟圖畫層內容一樣的離屏備份：撤銷用的「改之前的樣子」和填色桶要讀的像素都從這裡拿，
   * 圖畫層本身就不用被讀回來。
   */
  snap: HTMLCanvasElement;
  history: History<ImageData>;
  drawn: boolean;
  /** 紙的顏色和上面印的線稿跟著紙走：復原拿回舊紙時才會是原本的樣子 */
  color: string;
  template: TraceTemplate | null;
}

const MAX_FINGERS = 5;
/** 撤銷紀錄的上限：只存被改到的那一塊，所以平常一筆只有幾十 KB */
const HISTORY_LIMITS = { maxEntries: 40, maxBytes: 32 * 1024 * 1024 };
const FILL_TOLERANCE = 48;
const SPRAY_INTERVAL_MS = 60;
const RAINBOW_HUE_PER_PX = 0.6;
const RAINBOW_HUE_PER_DAB = 47;
/** 填色從手指那裡暈開要多久 */
const SPREAD_MS = 260;

const sprayRadius = (size: number) => size * 1.6 + 8;
const stampSize = (size: number) => 24 + size * 2.4;
const bubbleRadius = (size: number) => 4 + size * (0.35 + Math.random() * 0.55);
const dist = (a: Pt, b: Pt) => Math.hypot(a.x - b.x, a.y - b.y);
const midpoint = (a: Pt, b: Pt): Pt => ({ x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 });

function blankPaper(w: number, h: number, color: string, template: TraceTemplate | null): Paper {
  // 高解析度螢幕用 2 倍像素畫，筆跡才不會糊；再高的倍率只是多花記憶體
  const dpr = Math.min(2, window.devicePixelRatio || 1);
  const snap = document.createElement("canvas");
  snap.width = Math.round(w * dpr);
  snap.height = Math.round(h * dpr);
  return { w, h, dpr, snap, history: createHistory<ImageData>(), drawn: false, color, template };
}

/**
 * 畫架：管紙、筆跡、填色和撤銷。React 只負責工具列，畫的時候不會重新 render。
 * 圖畫層是透明底（紙的顏色在底下），模板線稿是另一層蓋在上面，著色時線不會被蓋掉。
 */
export class Easel {
  private view = { w: 0, h: 0 };
  private paper: Paper | null = null;
  /** 換新紙之前的那一張：按復原可以拿回來 */
  private before: Paper | null = null;
  /** 按復原拿回舊紙時，剛剛那張先放這裡給重做用 */
  private after: Paper | null = null;
  private strokes = new Map<number, Stroke>();
  /** 從第一根手指按下到全部放開算一筆 */
  private gesture: Bounds | null = null;
  private hue = 0;
  private sprayTimer: ReturnType<typeof setInterval> | null = null;
  private spread: { raf: number; finish: () => void } | null = null;
  private barrier: { key: string; data: Uint8Array } | null = null;

  constructor(
    private paint: HTMLCanvasElement,
    private lines: HTMLCanvasElement,
    /** 桌上的紙換了，或是在畫面上的位置變了 */
    private onShow: (paper: Paper, place: Placement) => void,
    private onHistory: (state: { undo: boolean; redo: boolean }) => void,
    /** 上次離開時留在桌上的紙；沒有就是新的白紙 */
    kept: Paper | null,
    private firstColor: string
  ) {
    this.paper = kept;
  }

  dispose() {
    if (this.sprayTimer) clearInterval(this.sprayTimer);
    this.spread?.finish();
    this.commit();
  }

  get current() {
    return this.paper;
  }

  private pctx() {
    return this.paint.getContext("2d");
  }

  private sctx() {
    return this.paper?.snap.getContext("2d", { willReadFrequently: true }) ?? null;
  }

  // ---------- 紙 ----------

  /** 畫面大小變了：還沒畫過就換一張剛好的紙，畫過的整張縮放放進來 */
  setView(w: number, h: number) {
    if (w < 20 || h < 20) return;
    this.view = { w, h };
    const old = this.paper;
    this.show(old?.drawn ? old : blankPaper(w, h, old?.color ?? this.firstColor, old?.template ?? null));
  }

  private show(paper: Paper) {
    this.spread?.finish();
    this.strokes.clear();
    this.gesture = null;
    this.paper = paper;
    const { width, height } = paper.snap;
    if (this.paint.width !== width || this.paint.height !== height) {
      for (const c of [this.paint, this.lines]) {
        c.width = width;
        c.height = height;
      }
    }
    const ctx = this.pctx();
    ctx?.setTransform(1, 0, 0, 1, 0, 0);
    ctx?.clearRect(0, 0, width, height);
    ctx?.drawImage(paper.snap, 0, 0);
    this.redrawLines();
    this.onShow(paper, placePaper(paper.w, paper.h, this.view.w, this.view.h));
    this.syncHistory();
  }

  setTemplate(template: TraceTemplate | null) {
    if (!this.paper) return;
    this.paper.template = template;
    this.redrawLines();
  }

  setColor(color: string) {
    if (!this.paper) return;
    this.paper.color = color;
    this.redrawLines();
  }

  private redrawLines() {
    const ctx = this.lines.getContext("2d");
    if (!ctx || !this.paper) return;
    const { width, height } = this.lines;
    const { template, color, dpr } = this.paper;
    ctx.clearRect(0, 0, width, height);
    if (template) drawTemplate(ctx, template, width, height, dpr, isDarkPaper(color) ? "dark" : "light");
  }

  /** 換一張新的紙（舊的按復原拿得回來）；給了 img 就把它放在紙的正中間 */
  newPaper(img?: HTMLImageElement) {
    const old = this.paper;
    if (!old || this.gesture) return;
    const paper = blankPaper(this.view.w, this.view.h, old.color, null);
    if (img) {
      const { width, height } = paper.snap;
      const r = containRect(img.width, img.height, width, height);
      paper.snap.getContext("2d", { willReadFrequently: true })?.drawImage(img, r.x, r.y, r.w, r.h);
      paper.drawn = true;
    }
    if (old.drawn) this.before = old;
    this.after = null;
    this.show(paper);
  }

  /** 把紙的顏色、圖畫、線稿疊成一張圖 */
  compose(width = this.paint.width, height = this.paint.height) {
    this.spread?.finish();
    const out = document.createElement("canvas");
    out.width = width;
    out.height = height;
    const ctx = out.getContext("2d");
    if (!ctx) return null;
    ctx.fillStyle = this.paper?.color ?? "#FFFFFF";
    ctx.fillRect(0, 0, width, height);
    ctx.drawImage(this.paint, 0, 0, width, height);
    ctx.drawImage(this.lines, 0, 0, width, height);
    return out;
  }

  // ---------- 復原與重做 ----------

  private syncHistory() {
    const h = this.paper?.history;
    if (!h) return;
    this.onHistory({ undo: canUndo(h) || this.before !== null, redo: canRedo(h) || this.after !== null });
  }

  private capture = (rect: Rect): Patch<ImageData> => {
    const pixels = (this.sctx() as CanvasRenderingContext2D).getImageData(rect.x, rect.y, rect.w, rect.h);
    return { ...rect, pixels, bytes: pixels.data.length };
  };

  private remember(rect: Rect) {
    const paper = this.paper;
    if (!paper) return;
    record(paper.history, this.capture(rect), HISTORY_LIMITS);
    paper.drawn = true;
    this.after = null;
  }

  private apply(patch: Patch<ImageData>) {
    this.pctx()?.putImageData(patch.pixels, patch.x, patch.y);
    this.sctx()?.putImageData(patch.pixels, patch.x, patch.y);
    this.syncHistory();
  }

  undo(): boolean {
    const paper = this.paper;
    if (!paper || this.gesture) return false;
    this.spread?.finish();
    const patch = stepBack(paper.history, this.capture);
    if (patch) {
      this.apply(patch);
      return true;
    }
    if (!this.before) return false;
    const old = this.before;
    this.before = null;
    this.after = paper;
    this.show(old);
    return true;
  }

  redo(): boolean {
    const paper = this.paper;
    if (!paper || this.gesture) return false;
    this.spread?.finish();
    // 舊紙是「換新紙」那一刻的樣子，還有自己的重做紀錄時先做完
    const patch = stepForward(paper.history, this.capture);
    if (patch) {
      this.apply(patch);
      return true;
    }
    if (!this.after) return false;
    const next = this.after;
    this.after = null;
    this.before = paper;
    this.show(next);
    return true;
  }

  /** 把這一筆改到的那一塊「改之前的樣子」記下來，再把備份更新成現在的樣子 */
  private commit() {
    const bounds = this.gesture;
    const paper = this.paper;
    const sctx = this.sctx();
    this.gesture = null;
    if (!bounds || !paper || !sctx) return;
    const rect = boundsToRect(bounds, paper.dpr, this.paint.width, this.paint.height);
    if (!rect) return;
    this.remember(rect);
    sctx.clearRect(rect.x, rect.y, rect.w, rect.h);
    sctx.drawImage(this.paint, rect.x, rect.y, rect.w, rect.h, rect.x, rect.y, rect.w, rect.h);
    this.syncHistory();
  }

  // ---------- 每一種筆 ----------

  /** 在 p 做一件事；開了對稱就在左右對稱的位置再做一次，並把範圍記進這一筆 */
  private eachSide(s: Stroke, p: Pt, pad: number, fn: (q: Pt) => void) {
    if (!this.paper || !this.gesture) return;
    fn(p);
    growBounds(this.gesture, p.x, p.y, pad);
    if (!s.mirror) return;
    const q = { x: this.paper.w - p.x, y: p.y };
    fn(q);
    growBounds(this.gesture, q.x, q.y, pad);
  }

  private lineWidth(s: Stroke) {
    return s.tool === "eraser" ? s.size * 1.8 : s.size;
  }

  /** 一段平滑的線（畫筆、蠟筆、橡皮擦） */
  private segment(ctx: CanvasRenderingContext2D, s: Stroke, from: Pt, ctrl: Pt, to: Pt) {
    if (!this.paper || !this.gesture) return;
    const width = this.lineWidth(s);
    const rgb = inkRgb(s.ink, this.hue);
    const one = (a: Pt, c: Pt, b: Pt) => {
      if (s.tool === "crayon") drawCrayon(ctx, a, c, b, width, rgb);
      else drawCurve(ctx, a, c, b, width, rgbCss(rgb), s.tool === "eraser");
    };
    const w = this.paper.w;
    const flip = (q: Pt): Pt => ({ x: w - q.x, y: q.y });
    one(from, ctrl, to);
    if (s.mirror) one(flip(from), flip(ctrl), flip(to));
    for (const q of [from, ctrl, to]) {
      growBounds(this.gesture, q.x, q.y, width);
      if (s.mirror) growBounds(this.gesture, w - q.x, q.y, width);
    }
  }

  /** 蓋一個印章或吹一顆泡泡 */
  private dab(ctx: CanvasRenderingContext2D, s: Stroke, p: Pt) {
    s.dabAt = p;
    if (s.tool === "stamp") {
      const size = stampSize(s.size);
      this.eachSide(s, p, size, (q) => drawStamp(ctx, s.stamp, q, size, (Math.random() - 0.5) * 0.5));
      return;
    }
    if (s.ink === RAINBOW) this.hue += RAINBOW_HUE_PER_DAB;
    const r = bubbleRadius(s.size);
    const j = s.size * 0.5;
    const at = { x: p.x + (Math.random() - 0.5) * j, y: p.y + (Math.random() - 0.5) * j };
    this.eachSide(s, at, r * 1.2, (q) => drawBubble(ctx, q, r, inkRgb(s.ink, this.hue)));
  }

  private spray(ctx: CanvasRenderingContext2D, s: Stroke, count: number) {
    const radius = sprayRadius(s.size);
    this.eachSide(s, s.last, radius + 6, (q) => sprayGlitter(ctx, q, radius, s.ink, this.hue, count));
  }

  /** 亮粉：手指按著不動也會一直撒 */
  private sprayTick = () => {
    const ctx = this.ready();
    let spraying = false;
    if (ctx) {
      for (const s of this.strokes.values()) {
        if (s.tool !== "spray") continue;
        spraying = true;
        this.spray(ctx, s, 8 + s.size / 4);
      }
    }
    if (!spraying && this.sprayTimer) {
      clearInterval(this.sprayTimer);
      this.sprayTimer = null;
    }
  };

  /** 圖畫層，座標已經換成紙上的 px */
  private ready() {
    const ctx = this.pctx();
    const paper = this.paper;
    if (!ctx || !paper) return null;
    ctx.setTransform(paper.dpr, 0, 0, paper.dpr, 0, 0);
    return ctx;
  }

  // ---------- 手指 ----------

  /** 手指按下；回傳有沒有真的動到紙（填色填到一樣的顏色就沒有） */
  down(id: number, p: Pt, hold: Hold): boolean {
    this.spread?.finish();
    if (hold.tool === "fill") return this.fill(p, hold.ink);
    const ctx = this.ready();
    if (!ctx || this.strokes.size >= MAX_FINGERS) return false;
    this.gesture ??= emptyBounds();
    const s: Stroke = { ...hold, last: p, mid: p, dabAt: p };
    this.strokes.set(id, s);
    if (s.tool === "stamp" || s.tool === "bubble") {
      this.dab(ctx, s, p);
    } else if (s.tool === "spray") {
      this.spray(ctx, s, 16);
      this.sprayTimer ??= setInterval(this.sprayTick, SPRAY_INTERVAL_MS);
    } else if (s.tool === "crayon") {
      this.segment(ctx, s, p, p, { x: p.x + 0.1, y: p.y });
    } else {
      const width = this.lineWidth(s);
      const css = rgbCss(inkRgb(s.ink, this.hue));
      this.eachSide(s, p, width, (q) => drawDot(ctx, q, width, css, s.tool === "eraser"));
    }
    return true;
  }

  /** 手指移動；回傳這一下有沒有蓋出新的印章（要出聲音） */
  move(id: number, points: Pt[]): boolean {
    const s = this.strokes.get(id);
    const ctx = this.ready();
    if (!s || !ctx) return false;
    let dabbed = false;
    for (const p of points) {
      const moved = dist(p, s.last);
      if (s.tool === "stamp" || s.tool === "bubble") {
        s.last = p;
        const gap = s.tool === "stamp" ? stampSize(s.size) * 0.95 : s.size * 0.8 + 5;
        if (dist(p, s.dabAt) < gap) continue;
        this.dab(ctx, s, p);
        dabbed = true;
      } else if (s.tool === "spray") {
        s.last = p;
        if (s.ink === RAINBOW) this.hue += moved * RAINBOW_HUE_PER_PX;
        this.spray(ctx, s, Math.min(30, 6 + moved * 0.6));
      } else if (moved >= 1) {
        // 用取樣點當控制點、相鄰兩點的中點當端點，連起來的線就是圓滑的
        if (s.ink === RAINBOW) this.hue += moved * RAINBOW_HUE_PER_PX;
        const to = midpoint(s.last, p);
        this.segment(ctx, s, s.mid, s.last, to);
        s.mid = to;
        s.last = p;
      }
    }
    return dabbed && s.tool === "stamp";
  }

  up(id: number) {
    const s = this.strokes.get(id);
    if (!s) return;
    const ctx = this.ready();
    // 放開時把最後半段補上
    const line = s.tool === "pen" || s.tool === "crayon" || s.tool === "eraser";
    if (ctx && line && dist(s.mid, s.last) >= 0.5) this.segment(ctx, s, s.mid, s.mid, s.last);
    this.strokes.delete(id);
    if (this.strokes.size === 0) this.commit();
  }

  // ---------- 填色桶 ----------

  /** 模板線稿的實心遮罩（虛線的描線模板也當成實線），填色才不會從線的縫漏出去 */
  private getBarrier({ template, dpr }: Paper, W: number, H: number) {
    if (!template) return null;
    const key = `${template.name}:${W}x${H}`;
    if (this.barrier?.key === key) return this.barrier.data;
    const off = document.createElement("canvas");
    off.width = W;
    off.height = H;
    const ctx = off.getContext("2d", { willReadFrequently: true });
    if (!ctx) return null;
    drawTemplate(ctx, template, W, H, dpr, "mask");
    const rgba = ctx.getImageData(0, 0, W, H).data;
    const data = new Uint8Array(W * H);
    for (let i = 0; i < data.length; i++) data[i] = rgba[i * 4 + 3] > 90 ? 1 : 0;
    this.barrier = { key, data };
    return data;
  }

  private fill(p: Pt, ink: Ink): boolean {
    const sctx = this.sctx();
    const paper = this.paper;
    if (!sctx || !paper || this.gesture) return false;
    const { width: W, height: H } = paper.snap;
    const x = Math.floor(p.x * paper.dpr);
    const y = Math.floor(p.y * paper.dpr);
    if (x < 0 || y < 0 || x >= W || y >= H) return false;
    const img = sctx.getImageData(0, 0, W, H);
    if (ink === RAINBOW) this.hue += RAINBOW_HUE_PER_DAB;
    const [r, g, b] = inkRgb(ink, this.hue);
    if (sameColorAt(img.data, W, x, y, r, g, b)) return false;
    const region = floodFill(img.data, W, H, x, y, {
      tolerance: FILL_TOLERANCE,
      barrier: this.getBarrier(paper, W, H),
      grow: Math.ceil(1.5 * paper.dpr),
      seedSearch: Math.ceil(8 * paper.dpr),
    });
    if (!region) return false;
    const rect: Rect = {
      x: region.x0,
      y: region.y0,
      w: region.x1 - region.x0 + 1,
      h: region.y1 - region.y0 + 1,
    };
    this.remember(rect);
    paintRegion(img.data, W, region, r, g, b);
    sctx.putImageData(img, 0, 0, rect.x, rect.y, rect.w, rect.h);
    this.syncHistory();
    this.spreadFrom(paper.snap, x, y, rect);
    return true;
  }

  /** 顏色從手指那裡暈開：備份已經填好了，把它用越來越大的圓露出來 */
  private spreadFrom(snap: HTMLCanvasElement, x: number, y: number, rect: Rect) {
    const ctx = this.pctx();
    if (!ctx) return;
    const reach = Math.hypot(
      Math.max(x - rect.x, rect.x + rect.w - x),
      Math.max(y - rect.y, rect.y + rect.h - y)
    );
    const start = performance.now();
    const stamp = (radius: number) => {
      ctx.save();
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.beginPath();
      if (radius >= reach) ctx.rect(rect.x, rect.y, rect.w, rect.h);
      else ctx.arc(x, y, radius, 0, Math.PI * 2);
      ctx.clip();
      ctx.clearRect(rect.x, rect.y, rect.w, rect.h);
      ctx.drawImage(snap, rect.x, rect.y, rect.w, rect.h, rect.x, rect.y, rect.w, rect.h);
      ctx.restore();
    };
    const finish = () => {
      if (this.spread) cancelAnimationFrame(this.spread.raf);
      this.spread = null;
      stamp(reach);
    };
    const tick = (now: number) => {
      const t = Math.min(1, (now - start) / SPREAD_MS);
      if (t >= 1 || !this.spread) {
        finish();
        return;
      }
      stamp(Math.max(1, reach * t));
      this.spread.raf = requestAnimationFrame(tick);
    };
    this.spread = { raf: requestAnimationFrame(tick), finish };
  }
}
