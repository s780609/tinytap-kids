/**
 * 沙子機關的畫布：管手指畫木板、放零件，固定 60 tick/秒模擬、每幀畫一次。
 * 規則在 lib/sand/machine，圖在 machineSprites；React 只負責按鈕和選單。
 */
import { audioManager } from "@/lib/audio/AudioManager";
import {
  addPart,
  BOARD_COLS,
  BOARD_ROWS,
  bucketRect,
  createMachine,
  DYES,
  emptyBucket,
  fitPlank,
  HOPPER_MOUTH,
  plankAt,
  rebuild,
  removePartAt,
  stepMachine,
  turnPartAt,
  type Machine,
  type MachineParts,
  type PartKind,
  type Plank,
} from "@/lib/sand/machine";
import { clearRegion, regionIsEmpty } from "@/lib/sand/sandGrid";
import { buzz } from "@/lib/utils/haptics";
import { drawBadLine, drawBoard, drawPartsBack, drawPartsFront, drawPlank } from "./machineSprites";
import { GRAIN_CSS, PALETTE } from "./sandPalette";
import { DYE_COLORS, drawCloud, drawSparkle } from "./sandSprites";

/** 手上拿的東西：關卡裡永遠是木板，自己蓋的時候可以換 */
export type BuildTool = "plank" | PartKind | "erase";

export interface MachineCallbacks {
  /** 木板或零件有變 */
  onChange: (planks: number) => void;
  onWin: (planks: number) => void;
}

interface Drag {
  id: number;
  x1: number;
  y1: number;
  x2: number;
  y2: number;
  /** 正在調整的舊木板；放不下就還回去 */
  old: { plank: Plank; index: number } | null;
}

interface Sparkle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  life: number;
  color: string;
}

const TICK_MS = 1000 / 60;
const MAX_TICKS_PER_FRAME = 3;
/** 手指移動不到這麼多格算「點一下」 */
const TAP_CELLS = 4;
/** 點木板、抓木板頭尾的容許範圍（px），換算成格子再用 */
const TAP_PX = 22;
const GRAB_PX = 20;
const HINT_TICKS = 260;
const GATE_TICKS = 24;
const SPARKLE_TICKS = 50;
/** 自己蓋的桶子滿了之後，隔多久倒空 */
const EMPTY_AFTER = 110;
/** 過關後讓小朋友看一下桶子開心的樣子再跳出成績 */
const WIN_DELAY = 70;
const BUTTON_ROW = 80;
const FRAME = 4;
const PARTY = ["#FFD54F", "#FFFFFF", "#FF8A4C", ...DYE_COLORS];

export class MachineView {
  tool: BuildTool = "plank";
  private machine: Machine;
  private maxPlanks = 1;
  private build = false;
  private drag: Drag | null = null;
  private gates: number[] = [];
  private sparkles: Sparkle[] = [];
  private hint: Plank[] = [];
  private hintLeft = 0;
  private emptying = new Map<number, number>();
  private winIn = -1;
  private dye = 0;
  private lastWrong = 0;
  private raf = 0;
  private lastTime = 0;
  private acc = 0;
  private w = 0;
  private h = 0;
  private dpr = 1;
  /** 盤面左上角（px）和一格多大 */
  private ox = 0;
  private oy = 0;
  private k = 1;
  private sand: HTMLCanvasElement;
  private sandCtx: CanvasRenderingContext2D | null;
  private image: ImageData;
  private px: Uint32Array;

  constructor(
    private canvas: HTMLCanvasElement,
    private callbacks: MachineCallbacks,
    parts: MachineParts,
    planks: Plank[],
    options: { maxPlanks: number; build: boolean }
  ) {
    this.machine = createMachine(parts, planks);
    this.maxPlanks = options.maxPlanks;
    this.build = options.build;
    this.gates = (parts.gates ?? []).map(() => 0);
    this.sand = document.createElement("canvas");
    this.sand.width = BOARD_COLS;
    this.sand.height = BOARD_ROWS;
    this.sandCtx = this.sand.getContext("2d");
    this.image = new ImageData(BOARD_COLS, BOARD_ROWS);
    this.px = new Uint32Array(this.image.data.buffer);
    this.raf = requestAnimationFrame(this.loop);
  }

  dispose() {
    cancelAnimationFrame(this.raf);
  }

  get parts() {
    return this.machine.parts;
  }
  get planks() {
    return this.machine.planks;
  }

  resize(w: number, h: number) {
    if (w < 40 || h < 40) return;
    this.dpr = Math.min(2, window.devicePixelRatio || 1);
    this.w = w;
    this.h = h;
    this.canvas.width = Math.round(w * this.dpr);
    this.canvas.height = Math.round(h * this.dpr);
    const fit = (top: number) => Math.min((w - 12) / (BOARD_COLS + FRAME * 2), (h - top - 8) / (BOARD_ROWS + FRAME * 2));
    // 橫拿時按鈕在盤面兩旁，上面不用留位子
    const wide = (w - fit(8) * (BOARD_COLS + FRAME * 2)) / 2 > BUTTON_ROW;
    const top = wide ? 8 : BUTTON_ROW;
    this.k = fit(top);
    this.ox = (w - this.k * BOARD_COLS) / 2;
    this.oy = top + (h - top - 8 - this.k * (BOARD_ROWS + FRAME * 2)) / 2 + this.k * FRAME;
  }

  // ---------- 按鈕 ----------

  undo() {
    if (this.machine.won || this.machine.planks.length === 0) return;
    this.setPlanks(this.machine.planks.slice(0, -1));
    audioManager.pop();
  }

  /** 清掉沙和木板，同一關重新開始 */
  restart() {
    this.replace({ parts: this.machine.parts, planks: [] });
  }

  /** 換成另一個機關 */
  replace({ parts, planks }: { parts: MachineParts; planks: Plank[] }) {
    this.machine = createMachine(parts, planks);
    this.gates = (parts.gates ?? []).map(() => 0);
    this.drag = null;
    this.pull = null;
    this.emptying.clear();
    this.winIn = -1;
    this.callbacks.onChange(planks.length);
  }

  showHint(planks: Plank[]) {
    this.hint = planks;
    this.hintLeft = HINT_TICKS;
  }

  private setPlanks(planks: Plank[]) {
    this.machine.planks = planks;
    rebuild(this.machine);
    this.callbacks.onChange(planks.length);
  }

  // ---------- 手指 ----------

  private toCell = (x: number, y: number): [number, number] => [(x - this.ox) / this.k, (y - this.oy) / this.k];

  down(id: number, px: number, py: number): boolean {
    const m = this.machine;
    if (this.drag || this.pull || m.won) return false;
    const [x, y] = this.toCell(px, py);
    if (x < -FRAME || x > BOARD_COLS + FRAME || y < -FRAME || y > BOARD_ROWS + FRAME) return false;
    const reach = TAP_PX / this.k;

    const hopper = y < HOPPER_MOUTH + 3 ? m.parts.hoppers.find((o) => Math.abs(o.x - x) < 16) : undefined;
    if (hopper) {
      // 點漏斗：開關倒沙；自己蓋的時候還可以左右拖
      if (this.build) this.pull = { id, from: x, moved: false };
      else this.togglePour();
      return this.build;
    }
    if (this.build && this.tool === "erase") {
      const i = plankAt(m.planks, x, y, reach);
      if (i >= 0) this.setPlanks(m.planks.filter((_, k) => k !== i));
      else if (removePartAt(m, x, y)) this.callbacks.onChange(m.planks.length);
      else return false;
      audioManager.whoosh();
      buzz();
      return false;
    }
    // 點一下風扇或彈簧床：換方向
    if (this.build && turnPartAt(m, x, y)) {
      rebuild(m);
      audioManager.pop();
      buzz();
      this.callbacks.onChange(m.planks.length);
      return false;
    }
    if (this.build && this.tool !== "plank" && this.tool !== "erase") {
      if (this.tool === "dyer") this.dye = (this.dye % DYES.length) + 1;
      if (addPart(m, this.tool, x, y, this.dye || 1)) {
        audioManager.ding();
        buzz();
        this.emptying.clear();
        this.callbacks.onChange(m.planks.length);
      } else audioManager.bubble();
      return false;
    }

    // 抓到木板的頭或尾：拿起來重新擺
    const grab = GRAB_PX / this.k;
    for (let i = m.planks.length - 1; i >= 0; i--) {
      const p = m.planks[i];
      const near1 = Math.hypot(p.x1 - x, p.y1 - y) < grab;
      const near2 = Math.hypot(p.x2 - x, p.y2 - y) < grab;
      if (!near1 && !near2) continue;
      const [ax, ay, bx, by] = near2 ? [p.x1, p.y1, p.x2, p.y2] : [p.x2, p.y2, p.x1, p.y1];
      this.drag = { id, x1: ax, y1: ay, x2: bx, y2: by, old: { plank: p, index: i } };
      this.startX = x;
      this.startY = y;
      return true;
    }
    this.drag = { id, x1: x, y1: y, x2: x, y2: y, old: null };
    this.startX = x;
    this.startY = y;
    return true;
  }
  private startX = 0;
  private startY = 0;
  /** 正在左右拖的漏斗（只有自己蓋的時候） */
  private pull: { id: number; from: number; moved: boolean } | null = null;

  private togglePour() {
    this.machine.pouring = !this.machine.pouring;
    audioManager.pop();
    buzz();
  }

  move(id: number, px: number, py: number) {
    if (this.pull?.id === id) {
      const [x] = this.toCell(px, py);
      if (Math.abs(x - this.pull.from) > TAP_CELLS) this.pull.moved = true;
      if (this.pull.moved) this.machine.parts.hoppers[0].x = Math.round(Math.max(14, Math.min(BOARD_COLS - 14, x)));
      return;
    }
    const d = this.drag;
    if (!d || d.id !== id) return;
    [d.x2, d.y2] = this.toCell(px, py);
  }

  up(id: number, cancelled = false) {
    if (this.pull?.id === id) {
      if (this.pull.moved) this.callbacks.onChange(this.machine.planks.length);
      else if (!cancelled) this.togglePour();
      this.pull = null;
      return;
    }
    const d = this.drag;
    if (!d || d.id !== id) return;
    this.drag = null;
    const m = this.machine;
    if (cancelled || m.won) return;
    const moved = Math.hypot(d.x2 - this.startX, d.y2 - this.startY);
    if (moved < TAP_CELLS) {
      // 點一下木板：拿掉
      const i = plankAt(m.planks, this.startX, this.startY, TAP_PX / this.k);
      if (i < 0) return;
      this.setPlanks(m.planks.filter((_, k) => k !== i));
      audioManager.whoosh();
      buzz();
      return;
    }
    const plank = fitPlank(m.parts, d.x1, d.y1, d.x2, d.y2);
    if (!plank) {
      audioManager.bubble();
      return;
    }
    const rest = d.old ? m.planks.filter((_, k) => k !== d.old!.index) : m.planks;
    // 用完了再畫：換掉最早放的那一條
    this.setPlanks([...rest, plank].slice(-this.maxPlanks));
    audioManager.pop();
    buzz();
  }

  // ---------- 模擬 ----------

  private burst(x: number, y: number, count: number, colors = PARTY) {
    for (let i = 0; i < count; i++) {
      const a = Math.random() * Math.PI * 2;
      const v = 0.2 + Math.random() * 0.9;
      this.sparkles.push({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v - 0.5, life: SPARKLE_TICKS, color: colors[i % colors.length] });
    }
  }

  private tick() {
    const m = this.machine;
    stepMachine(m, Math.random);
    for (const e of m.events) {
      if (e.type === "wheel") {
        const w = m.parts.wheels![e.index];
        this.burst(w.x, w.y, 14);
        audioManager.chime();
        buzz("success");
      } else if (e.type === "bucket") {
        const b = m.parts.buckets[e.index];
        this.burst(b.x, bucketRect(b).r0, 18);
        audioManager.ding();
        buzz("success");
        if (this.build) this.emptying.set(e.index, EMPTY_AFTER);
      } else if (e.type === "wrong") {
        // 顏色不對：偶爾冒一聲，不要一直響
        if (m.tick - this.lastWrong > 90) {
          this.lastWrong = m.tick;
          audioManager.bubble();
        }
      } else if (!this.build) {
        m.pouring = false;
        this.winIn = WIN_DELAY;
        this.drag = null;
      }
    }
    if (this.build) m.won = false;
    for (const [i, left] of this.emptying) {
      if (left > 0) this.emptying.set(i, left - 1);
      else {
        this.emptying.delete(i);
        if (m.parts.buckets[i]) {
          emptyBucket(m, i);
          audioManager.whoosh();
        }
      }
    }
    if (this.winIn > 0 && --this.winIn === 0) this.callbacks.onWin(m.planks.length);
    m.parts.gates?.forEach((g, i) => {
      if (m.wheels[g.wheel].done) this.gates[i] = Math.min(1, this.gates[i] + 1 / GATE_TICKS);
    });
    if (this.hintLeft > 0) this.hintLeft--;
    let keep = 0;
    for (const s of this.sparkles) {
      s.x += s.vx;
      s.y += s.vy;
      s.vy += 0.025;
      if (--s.life > 0) this.sparkles[keep++] = s;
    }
    this.sparkles.length = keep;
  }

  // ---------- 繪製 ----------

  private draw(ctx: CanvasRenderingContext2D, now: number) {
    const { w, h, k, ox, oy, machine: m } = this;
    const t = now / 1000;
    ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
    const sky = ctx.createLinearGradient(0, 0, 0, h);
    sky.addColorStop(0, "#9FD8FF");
    sky.addColorStop(1, "#E3F5FF");
    ctx.fillStyle = sky;
    ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = "#F3DCAE";
    ctx.beginPath();
    ctx.ellipse(w / 2, h + 10, w * 0.8, 70, 0, 0, Math.PI * 2);
    ctx.fill();
    drawCloud(ctx, w * 0.05, h * (w > h ? 0.55 : 0.8) + Math.sin(t) * 3, 0.9, 0);
    drawCloud(ctx, w * 0.84, h * (w > h ? 0.4 : 0.84) + Math.sin(t + 2) * 3, 0.8, 0);

    ctx.setTransform(this.dpr * k, 0, 0, this.dpr * k, this.dpr * ox, this.dpr * oy);
    drawBoard(ctx);
    drawPartsBack(ctx, m.parts, t);

    const dirty = m.dirty;
    if (!regionIsEmpty(dirty) && this.sandCtx) {
      const c0 = Math.max(0, dirty.c0);
      const c1 = Math.min(BOARD_COLS - 1, dirty.c1);
      const r0 = Math.max(0, dirty.r0);
      const r1 = Math.min(BOARD_ROWS - 1, dirty.r1);
      for (let r = r0; r <= r1; r++) {
        for (let i = r * BOARD_COLS + c0; i <= r * BOARD_COLS + c1; i++) this.px[i] = PALETTE[m.grid.cells[i]];
      }
      this.sandCtx.putImageData(this.image, 0, 0, c0, r0, c1 - c0 + 1, r1 - r0 + 1);
      clearRegion(dirty);
    }
    ctx.imageSmoothingEnabled = false;
    ctx.drawImage(this.sand, 0, 0);
    for (const p of m.grains) {
      ctx.fillStyle = GRAIN_CSS[p.cell];
      ctx.fillRect(p.x - 0.5, p.y - 0.5, 1, 1);
    }

    m.planks.forEach((p, i) => {
      if (this.drag?.old?.index === i && this.drag.old.plank === p) drawPlank(ctx, p, true);
      else drawPlank(ctx, p);
    });
    drawPartsFront(ctx, m.parts, { wheels: m.wheels, buckets: m.buckets, gates: this.gates, pouring: m.pouring, squash: Math.max(0, 1 - (m.tick - m.bounced) / 10), t });

    if (this.hintLeft > 0) {
      ctx.save();
      ctx.globalAlpha = Math.min(1, this.hintLeft / 30) * (0.65 + 0.35 * Math.sin(t * 5));
      for (const p of this.hint) {
        ctx.setLineDash([4, 5]);
        ctx.lineCap = "round";
        ctx.strokeStyle = "#FFF59D";
        ctx.lineWidth = 2.6;
        ctx.beginPath();
        ctx.moveTo(p.x1, p.y1);
        ctx.lineTo(p.x2, p.y2);
        ctx.stroke();
      }
      ctx.restore();
    }
    const d = this.drag;
    if (d && Math.hypot(d.x2 - this.startX, d.y2 - this.startY) >= TAP_CELLS) {
      const fit = fitPlank(m.parts, d.x1, d.y1, d.x2, d.y2);
      if (fit) drawPlank(ctx, fit, true);
      else drawBadLine(ctx, d);
    }
    for (const s of this.sparkles) drawSparkle(ctx, s.x, s.y, 1.2 + 1.6 * (s.life / SPARKLE_TICKS), s.color, s.life / 16);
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
      this.draw(ctx, now);
    }
    this.raf = requestAnimationFrame(this.loop);
  };
}
