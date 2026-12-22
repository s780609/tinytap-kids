/**
 * 沙畫的畫布：手指、耙子畫線，壓印，撒彩色沙，擺石頭貝殼。
 * 規則在 lib/sand/zen，圖在 zenSprites；React 只負責按鈕。
 */
import { audioManager } from "@/lib/audio/AudioManager";
import {
  createZen,
  dropStone,
  freshSand,
  onTray,
  PROP_LIMIT,
  propAt,
  propInfo,
  sprinkle,
  stampZen,
  stepZen,
  strokeZen,
  TRAY_COLS,
  TRAY_ROWS,
  type Pen,
  type Prop,
  type PropId,
  type StampId,
  type Zen,
} from "@/lib/sand/zen";
import { buzz } from "@/lib/utils/haptics";
import { drawPen, drawProp, drawTray, drawTrayShade, FRAME, shadeSand } from "./zenSprites";

export type ZenTool = { kind: "pen"; pen: Pen } | { kind: "stamp"; id: StampId } | { kind: "sand"; color: number } | { kind: "prop"; id: PropId };

export interface ZenCallbacks {
  /** 有沒有上一步可以回去 */
  onChange: (canUndo: boolean) => void;
  /** 盤子左邊放得下切換鈕（橫拿），上面就不用留一排 */
  onRoomy: (roomy: boolean) => void;
}

interface Finger {
  tool: ZenTool;
  x: number;
  y: number;
  /** 上次真的畫到的地方 */
  sx: number;
  sy: number;
  dx: number;
  dy: number;
  /** 手上的擺飾；這時 dx、dy 是它離手指多遠 */
  prop: Prop | null;
}
interface Snapshot {
  height: Float32Array;
  color: Uint8Array;
  props: Prop[];
}

const TICK_MS = 1000 / 60;
const MAX_TICKS_PER_FRAME = 2;
const MAX_UNDO = 10;
const MAX_FINGERS = 4;
/** 手指走這麼多格才畫一次 */
const PEN_STEP = 1.5;
const SPRINKLE_PER_TICK = 26;
const SOUND_EVERY = 14;
const TOP_ROW = 80;
/** 左邊切換鈕要的寬度（px），跟 .zen-roomy 的寬度一起改 */
const SIDE_ROOM = 138;
/** 手指點擺飾多寬鬆（px） */
const GRAB_PX = 8;
const SAVE_SCALE = 2;

export class ZenView {
  tool: ZenTool = { kind: "pen", pen: "finger" };
  /** 切去玩別的時候整個停住 */
  paused = false;
  private zen: Zen = createZen(Math.random);
  private props: Prop[] = [];
  private undoStack: Snapshot[] = [];
  private fingers = new Map<number, Finger>();
  private tickCount = 0;
  private raf = 0;
  private lastTime = 0;
  private acc = 0;
  private w = 0;
  private h = 0;
  private dpr = 1;
  private ox = 0;
  private oy = 0;
  private k = 1;
  private sand: HTMLCanvasElement;
  private sandCtx: CanvasRenderingContext2D | null;
  private image: ImageData;

  constructor(
    private canvas: HTMLCanvasElement,
    private callbacks: ZenCallbacks
  ) {
    this.sand = document.createElement("canvas");
    this.sand.width = TRAY_COLS;
    this.sand.height = TRAY_ROWS;
    this.sandCtx = this.sand.getContext("2d");
    this.image = new ImageData(TRAY_COLS, TRAY_ROWS);
    this.raf = requestAnimationFrame(this.loop);
  }

  dispose() {
    cancelAnimationFrame(this.raf);
  }

  resize(w: number, h: number) {
    if (w < 40 || h < 40) return;
    this.dpr = Math.min(2, window.devicePixelRatio || 1);
    this.w = w;
    this.h = h;
    this.canvas.width = Math.round(w * this.dpr);
    this.canvas.height = Math.round(h * this.dpr);
    const cols = TRAY_COLS + FRAME * 2;
    const rows = TRAY_ROWS + FRAME * 2;
    const fit = (top: number) => Math.min((w - 12) / cols, (h - top - 10) / rows);
    const roomy = (w - fit(10) * cols) / 2 >= SIDE_ROOM;
    this.callbacks.onRoomy(roomy);
    const top = roomy ? 10 : TOP_ROW;
    this.k = fit(top);
    this.ox = (w - this.k * TRAY_COLS) / 2;
    this.oy = top + (h - top - 10 - this.k * rows) / 2 + this.k * FRAME;
  }

  // ---------- 按鈕 ----------

  private remember() {
    this.undoStack.push({ height: this.zen.height.slice(), color: this.zen.color.slice(), props: this.props.map((p) => ({ ...p })) });
    if (this.undoStack.length > MAX_UNDO) this.undoStack.shift();
    this.callbacks.onChange(true);
  }

  undo() {
    const last = this.undoStack.pop();
    if (!last) return;
    this.fingers.clear();
    this.zen.height.set(last.height);
    this.zen.color.set(last.color);
    this.zen.ripples.length = 0;
    this.zen.dirty = { c0: 0, r0: 0, c1: TRAY_COLS - 1, r1: TRAY_ROWS - 1 };
    this.zen.loose = { ...this.zen.dirty };
    this.props = last.props;
    audioManager.pop();
    this.callbacks.onChange(this.undoStack.length > 0);
  }

  /** 換一盤新的沙（可以按上一步拿回來） */
  fresh() {
    this.fingers.clear();
    this.remember();
    freshSand(this.zen, Math.random);
    this.props = [];
    audioManager.whoosh();
    buzz("bump");
  }

  /** 現在這盤沙拍成一張照片 */
  photo(): { data: string; w: number; h: number } | null {
    const out = document.createElement("canvas");
    out.width = (TRAY_COLS + FRAME * 2) * SAVE_SCALE;
    out.height = (TRAY_ROWS + FRAME * 2) * SAVE_SCALE;
    const ctx = out.getContext("2d");
    if (!ctx) return null;
    ctx.fillStyle = "#A8744A";
    ctx.fillRect(0, 0, out.width, out.height);
    ctx.setTransform(SAVE_SCALE, 0, 0, SAVE_SCALE, FRAME * SAVE_SCALE, FRAME * SAVE_SCALE);
    this.drawScene(ctx);
    return { data: out.toDataURL("image/jpeg", 0.85), w: out.width, h: out.height };
  }

  // ---------- 手指 ----------

  private toCell = (x: number, y: number): [number, number] => [(x - this.ox) / this.k, (y - this.oy) / this.k];

  down(id: number, px: number, py: number): boolean {
    if (this.fingers.size >= MAX_FINGERS) return false;
    const [x, y] = this.toCell(px, py);
    if (!onTray(x, y)) return false;
    const tool = this.tool;
    // 幾根手指一起畫算同一步
    if (this.fingers.size === 0) this.remember();
    const f: Finger = { tool, x, y, sx: x, sy: y, dx: 0, dy: 0, prop: null };
    this.fingers.set(id, f);
    if (tool.kind === "stamp") {
      stampZen(this.zen, tool.id, x, y);
      audioManager.pop();
      buzz();
    } else if (tool.kind === "prop") {
      const i = propAt(this.props, x, y, GRAB_PX / this.k);
      // 點到擺好的就拿起來，不然放一個新的
      f.prop = i >= 0 ? this.props.splice(i, 1)[0] : { id: tool.id, x, y, turn: (Math.random() - 0.5) * 1.6 };
      f.dx = f.prop.x - x;
      f.dy = f.prop.y - y;
      audioManager.pop();
      buzz();
    } else if (tool.kind === "pen" && tool.pen !== "rake") {
      strokeZen(this.zen, tool.pen, x, y, x, y, 0, 1, Math.random);
      audioManager.sand();
    }
    return true;
  }

  move(id: number, px: number, py: number) {
    const f = this.fingers.get(id);
    if (!f) return;
    [f.x, f.y] = this.toCell(px, py);
    if (f.prop) {
      f.prop.x = f.x + f.dx;
      f.prop.y = f.y + f.dy;
      return;
    }
    if (f.tool.kind !== "pen") return;
    const mx = f.x - f.sx;
    const my = f.y - f.sy;
    const dist = Math.hypot(mx, my);
    if (dist < PEN_STEP) return;
    if (f.dx === 0 && f.dy === 0) {
      // 剛下筆：直接朝著手指走的方向
      f.dx = mx / dist;
      f.dy = my / dist;
    }
    // 耙子慢慢轉向手指走的方向；往回拉的時候不用掉頭
    const flip = mx * f.dx + my * f.dy < 0 ? -1 : 1;
    const turn = Math.min(1, dist / 8);
    const nx = f.dx * (1 - turn) + ((mx * flip) / dist) * turn;
    const ny = f.dy * (1 - turn) + ((my * flip) / dist) * turn;
    const len = Math.hypot(nx, ny) || 1;
    strokeZen(this.zen, f.tool.pen, f.sx, f.sy, f.x, f.y, nx / len, ny / len, Math.random, f.dx, f.dy);
    f.dx = nx / len;
    f.dy = ny / len;
    f.sx = f.x;
    f.sy = f.y;
    if (this.tickCount % SOUND_EVERY === 0) audioManager.sand();
  }

  up(id: number) {
    const f = this.fingers.get(id);
    if (!f) return;
    this.fingers.delete(id);
    const p = f.prop;
    if (!p) return;
    if (!onTray(p.x, p.y)) {
      // 拖到盤子外面就是收起來
      audioManager.whoosh();
      return;
    }
    this.props.push(p);
    if (this.props.length > PROP_LIMIT) this.props.shift();
    const { rx, ry, ripple } = propInfo(p.id);
    if (ripple) dropStone(this.zen, p.x, p.y, rx, ry);
    audioManager.ding();
    buzz();
  }

  // ---------- 模擬與繪製 ----------

  private tick() {
    this.tickCount++;
    for (const f of this.fingers.values()) {
      if (f.tool.kind !== "sand") continue;
      // 手指移動得快時沿路撒，不要一坨一坨的
      const steps = Math.max(1, Math.ceil(Math.hypot(f.x - f.sx, f.y - f.sy) / 6));
      for (let s = 1; s <= steps; s++) {
        sprinkle(this.zen, f.sx + ((f.x - f.sx) * s) / steps, f.sy + ((f.y - f.sy) * s) / steps, f.tool.color, SPRINKLE_PER_TICK, Math.random);
      }
      f.sx = f.x;
      f.sy = f.y;
      if (this.tickCount % SOUND_EVERY === 0) audioManager.sand();
    }
    stepZen(this.zen);
  }

  /** 盤子裡的東西；ctx 已經縮放成一格 = 1 */
  private drawScene(ctx: CanvasRenderingContext2D) {
    const { dirty } = this.zen;
    if (dirty && this.sandCtx) {
      const c0 = Math.max(0, dirty.c0 - 1);
      const r0 = Math.max(0, dirty.r0 - 1);
      const area = { c0, r0, c1: Math.min(TRAY_COLS - 1, dirty.c1 + 1), r1: Math.min(TRAY_ROWS - 1, dirty.r1 + 1) };
      shadeSand(this.zen, this.image, area);
      this.sandCtx.putImageData(this.image, 0, 0, c0, r0, area.c1 - c0 + 1, area.r1 - r0 + 1);
      this.zen.dirty = null;
    }
    ctx.imageSmoothingEnabled = true;
    ctx.drawImage(this.sand, 0, 0);
    drawTrayShade(ctx);
    ctx.save();
    ctx.beginPath();
    ctx.rect(0, 0, TRAY_COLS, TRAY_ROWS);
    ctx.clip();
    for (const p of this.props) drawProp(ctx, p);
    ctx.restore();
  }

  private draw(ctx: CanvasRenderingContext2D) {
    const { w, h, k, ox, oy, dpr } = this;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    const back = ctx.createLinearGradient(0, 0, 0, h);
    back.addColorStop(0, "#A9D8B8");
    back.addColorStop(1, "#D9EFC9");
    ctx.fillStyle = back;
    ctx.fillRect(0, 0, w, h);
    ctx.setTransform(dpr * k, 0, 0, dpr * k, dpr * ox, dpr * oy);
    drawTray(ctx);
    this.drawScene(ctx);
    for (const f of this.fingers.values()) {
      if (f.prop) drawProp(ctx, f.prop, 1);
      else if (f.tool.kind === "pen") drawPen(ctx, f.tool.pen, f.x, f.y, f.dx, f.dy || (f.dx ? 0 : 1));
    }
  }

  private loop = (now: number) => {
    const ctx = this.canvas.getContext("2d");
    if (this.paused) this.lastTime = 0;
    else if (ctx && this.w > 0) {
      this.acc += Math.min(100, this.lastTime ? now - this.lastTime : TICK_MS);
      this.lastTime = now;
      let ticks = 0;
      while (this.acc >= TICK_MS && ticks < MAX_TICKS_PER_FRAME) {
        this.tick();
        this.acc -= TICK_MS;
        ticks++;
      }
      if (this.acc > TICK_MS) this.acc = 0;
      this.draw(ctx);
    }
    this.raf = requestAnimationFrame(this.loop);
  };
}
