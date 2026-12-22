/**
 * 彩色沙瓶的畫布：按住倒沙、棒子畫花紋、搖一搖、蓋蓋子。
 * 規則在 lib/sand/bottle，圖在 bottleSprites；React 只負責按鈕和選單。
 */
import { audioManager } from "@/lib/audio/AudioManager";
import {
  BOTTLE_COLS,
  BOTTLE_ROWS,
  createBottle,
  decodeSand,
  encodeSand,
  fillOf,
  pourBottle,
  SAND_DYES,
  settleBottle,
  SHAKE_TICKS,
  shakeBottle,
  spoutAt,
  stepBottle,
  STICK_STEP,
  stirBottle,
  type Bottle,
  type BottleShape,
} from "@/lib/sand/bottle";
import { buzz } from "@/lib/utils/haptics";
import { drawCap, drawGlassBack, drawGlassFront, drawSandImage, drawStick, drawStraw, grainColor, HEAD_ROOM, paintSand, SIDE_ROOM } from "./bottleSprites";
import { drawSparkle } from "./sandSprites";

/** 手上拿的東西：第幾個顏色，或畫花紋的棒子 */
export type BottleTool = number | "stick";

export interface BottleCallbacks {
  /** 裝了幾成、有沒有上一步可以回去 */
  onChange: (fill: number, canUndo: boolean) => void;
  /** 蓋子蓋好了 */
  onDone: (sand: string) => void;
}

const TICK_MS = 1000 / 60;
const MAX_TICKS_PER_FRAME = 3;
const MAX_UNDO = 20;
const REPORT_EVERY = 12;
/** 倒沙聲隔多久一次 */
const SOUND_EVERY = 11;
/** 蓋子掉下來、停一下讓小朋友看 */
const CAP_DROP = 24;
const CAP_WAIT = 70;
const TOP_ROW = 80;

export class BottleView {
  tool: BottleTool = 0;
  private bottle: Bottle;
  private undoStack: string[] = [];
  /** sx、sy 是棒子上次推到哪裡 */
  private finger: { id: number; x: number; y: number; sx: number; sy: number } | null = null;
  /** 這一筆還沒真的改到沙之前先不記上一步 */
  private before: string | null = null;
  private pouring = false;
  private capAge = -1;
  private sparkles: { x: number; y: number; vx: number; vy: number; life: number; color: string }[] = [];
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
    private callbacks: BottleCallbacks,
    shape: BottleShape,
    sand?: string
  ) {
    this.bottle = createBottle(shape);
    if (sand) decodeSand(this.bottle, sand);
    this.sand = document.createElement("canvas");
    this.sand.width = BOTTLE_COLS;
    this.sand.height = BOTTLE_ROWS;
    this.sandCtx = this.sand.getContext("2d");
    this.image = new ImageData(BOTTLE_COLS, BOTTLE_ROWS);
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
    const cols = BOTTLE_COLS + SIDE_ROOM * 2;
    const rows = BOTTLE_ROWS + HEAD_ROOM + SIDE_ROOM;
    const fit = (top: number) => Math.min((w - 12) / cols, (h - top - 8) / rows);
    // 橫拿時按鈕在瓶子兩旁，上面不用留位子
    const top = (w - fit(4) * cols) / 2 > TOP_ROW ? 4 : TOP_ROW;
    this.k = fit(top);
    this.ox = (w - this.k * BOTTLE_COLS) / 2;
    this.oy = top + (h - top - 8 - this.k * rows) / 2 + this.k * HEAD_ROOM;
  }

  // ---------- 按鈕 ----------

  private get busy() {
    return this.capAge >= 0 || this.bottle.shaking > 0;
  }

  private remember(sand: string) {
    this.undoStack.push(sand);
    if (this.undoStack.length > MAX_UNDO) this.undoStack.shift();
  }

  private report() {
    this.callbacks.onChange(fillOf(this.bottle), this.undoStack.length > 0);
  }

  undo() {
    if (this.busy) return;
    const sand = this.undoStack.pop();
    if (sand === undefined) return;
    this.stop();
    decodeSand(this.bottle, sand);
    audioManager.pop();
    this.report();
  }

  shake() {
    if (this.busy || fillOf(this.bottle) === 0) return;
    this.stop();
    this.remember(encodeSand(this.bottle));
    shakeBottle(this.bottle);
    audioManager.whoosh();
    buzz("bump");
    this.report();
  }

  /** 正在搖或已經蓋了就回傳 false */
  cap(): boolean {
    if (this.busy) return false;
    this.stop();
    settleBottle(this.bottle, Math.random);
    this.capAge = 0;
    audioManager.pop();
    return true;
  }

  /** 現在瓶子裡的沙（做到一半存起來用） */
  get current() {
    return encodeSand(this.bottle);
  }

  // ---------- 手指 ----------

  private toCell = (x: number, y: number): [number, number] => [(x - this.ox) / this.k, (y - this.oy) / this.k];

  private stop() {
    this.finger = null;
    this.pouring = false;
    this.before = null;
  }

  down(id: number, px: number, py: number): boolean {
    if (this.finger || this.busy) return false;
    const [x, y] = this.toCell(px, py);
    this.finger = { id, x, y, sx: x, sy: y };
    this.before = encodeSand(this.bottle);
    this.pouring = this.tool !== "stick";
    return true;
  }

  move(id: number, px: number, py: number) {
    const f = this.finger;
    if (!f || f.id !== id) return;
    const [x, y] = this.toCell(px, py);
    if (this.tool === "stick" && !this.busy && Math.hypot(x - f.sx, y - f.sy) >= STICK_STEP) {
      stirBottle(this.bottle, f.sx, f.sy, x, y);
      f.sx = x;
      f.sy = y;
      if (this.before !== null && encodeSand(this.bottle) !== this.before) {
        this.remember(this.before);
        this.before = null;
      }
    }
    f.x = x;
    f.y = y;
  }

  up(id: number) {
    if (this.finger?.id !== id) return;
    this.stop();
    this.report();
  }

  // ---------- 模擬 ----------

  private tick() {
    const b = this.bottle;
    if (this.pouring && this.finger && typeof this.tool === "number") {
      const added = pourBottle(b, this.finger.x, this.tool, Math.random);
      if (added > 0) {
        if (this.before !== null) {
          this.remember(this.before);
          this.before = null;
        }
        if (b.tick % SOUND_EVERY === 0) audioManager.sand();
      }
    }
    stepBottle(b, Math.random);
    if (b.tick % REPORT_EVERY === 0) this.report();
    if (b.shaking > 0 && b.shaking % 20 === 0) audioManager.sand();
    if (this.capAge >= 0) {
      this.capAge++;
      if (this.capAge === CAP_DROP) {
        audioManager.success();
        buzz("success");
        for (let i = 0; i < 30; i++) {
          const a = Math.random() * Math.PI * 2;
          const v = 0.3 + Math.random() * 1.2;
          this.sparkles.push({ x: 50, y: b.tops[50], vx: Math.cos(a) * v, vy: Math.sin(a) * v - 0.4, life: 50, color: SAND_DYES[i % SAND_DYES.length].hex });
        }
      }
      if (this.capAge === CAP_DROP + CAP_WAIT) this.callbacks.onDone(encodeSand(b));
    }
    for (const s of this.sparkles) {
      s.x += s.vx;
      s.y += s.vy;
      s.vy += 0.025;
      s.life--;
    }
    this.sparkles = this.sparkles.filter((s) => s.life > 0);
  }

  // ---------- 繪製 ----------

  private draw(ctx: CanvasRenderingContext2D) {
    const { w, h, k, ox, oy, bottle: b } = this;
    ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
    const wall = ctx.createLinearGradient(0, 0, 0, h);
    wall.addColorStop(0, "#8FD3D0");
    wall.addColorStop(1, "#D8F2EA");
    ctx.fillStyle = wall;
    ctx.fillRect(0, 0, w, h);
    const table = oy + k * (BOTTLE_ROWS - 14);
    ctx.fillStyle = "#D9A36C";
    ctx.fillRect(0, table, w, h - table);
    ctx.fillStyle = "#E8BC8A";
    ctx.fillRect(0, table, w, 8);

    ctx.setTransform(this.dpr * k, 0, 0, this.dpr * k, this.dpr * ox, this.dpr * oy);
    ctx.fillStyle = "rgba(80,45,20,0.22)";
    ctx.beginPath();
    ctx.ellipse(50, BOTTLE_ROWS - 2, 42, 4.5, 0, 0, Math.PI * 2);
    ctx.fill();

    ctx.save();
    if (b.shaking > 0) {
      // 以瓶底為中心左右搖
      const ease = Math.min(1, b.shaking / 12, (SHAKE_TICKS - b.shaking) / 6);
      ctx.translate(50, BOTTLE_ROWS - 4);
      ctx.rotate(Math.sin(b.shaking * 0.62) * 0.07 * ease);
      ctx.translate(-50, -(BOTTLE_ROWS - 4) - Math.abs(Math.sin(b.shaking * 0.31)) * 3 * ease);
    }
    drawGlassBack(ctx, b.shape);
    if (this.sandCtx) paintSand(this.sandCtx, this.image, b);
    drawSandImage(ctx, b.shape, this.sand);
    for (const p of b.grains) {
      ctx.fillStyle = grainColor(p.cell);
      ctx.fillRect(p.x - 0.5, p.y - 0.5, 1, 1);
    }
    drawGlassFront(ctx, b.shape);
    ctx.restore();

    if (this.capAge >= 0) {
      const t = Math.min(1, this.capAge / CAP_DROP);
      drawCap(ctx, b.tops[50] - (1 - t * t) * 40);
    } else if (typeof this.tool === "number" && b.shaking === 0) {
      const at = spoutAt(b, this.finger?.x ?? 50);
      const dye = SAND_DYES[this.tool] ?? SAND_DYES[Math.floor(b.tick / 45) % SAND_DYES.length];
      drawStraw(ctx, at.x, at.y - 1, dye.hex);
    } else if (this.tool === "stick" && this.finger) drawStick(ctx, this.finger.x, this.finger.y);
    for (const s of this.sparkles) drawSparkle(ctx, s.x, s.y, 1.2 + s.life / 32, s.color, Math.min(1, s.life / 16));
  }

  private loop = (now: number) => {
    const ctx = this.canvas.getContext("2d");
    if (ctx && this.w > 0) {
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
