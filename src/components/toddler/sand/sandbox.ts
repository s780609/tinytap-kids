/**
 * 玩沙沙的沙盤：管格子沙、手指、裝飾、螃蟹、天氣和海浪，固定 60 tick/秒模擬、每幀畫一次。
 * React 只負責下面的工具列；沙子的規則在 lib/sand，圖在 sandSprites。
 */

import { audioManager } from "@/lib/audio/AudioManager";
import { buzz } from "@/lib/utils/haptics";
import {
  clearRegion,
  clearWall,
  createSandGrid,
  displace,
  DYE_COUNT,
  EMPTY,
  fillPacked,
  kindOf,
  LOOSE,
  makeRegion,
  markAll,
  PACKED,
  packBelow,
  pourWater,
  regionIsEmpty,
  resizeCol,
  resizeGrid,
  resizeRow,
  stampWall,
  stepRegion,
  TINT_COUNT,
  TOOL_PROFILES,
  unionRegion,
  WATER,
  weatherStep,
  WET,
  type SandGrid,
  type ToolProfile,
} from "@/lib/sand/sandGrid";
import {
  buryTreasures,
  CRAB_HOP_TICKS,
  createCrab,
  placeToy,
  pokeCrab,
  stepCrab,
  stepToy,
  TOY_SIZES,
  updateToyHidden,
  type Crab,
  type Toy,
} from "@/lib/sand/sandToys";
import { launch, settle, stepSpray, type Grain } from "@/lib/sand/spray";
import { createWave, stepWave, waveCol, waveFront, waveRising, type Wave } from "@/lib/sand/sandWave";
import {
  drawCloud,
  drawCrab,
  drawMold,
  drawPouringPail,
  drawRainbow,
  drawShovel,
  drawSparkle,
  drawSun,
  drawToy,
  drawWateringCan,
  DYE_COLORS,
} from "./sandSprites";
import type { Action, Mode } from "./tools";

interface Geometry {
  w: number;
  h: number;
  dpr: number;
  tableTop: number;
  /** 格子左上角（px） */
  sandLeft: number;
  gridTop: number;
}

/** 把格子畫到小張的離屏 canvas，再放大貼到畫面上 */
interface SandImage {
  canvas: HTMLCanvasElement;
  ctx: CanvasRenderingContext2D;
  imageData: ImageData;
  px: Uint32Array;
}

/** 工具本體佔住的格子範圍 */
interface ToolShape {
  c0: number;
  r0: number;
  c1: number;
  r1: number;
  inside: (col: number, row: number) => boolean;
}

/** 一根按在沙盤上的手指 */
interface Finger {
  x: number;
  y: number;
  procX: number;
  procY: number;
  /** 剛按下、還沒處理過 */
  fresh: boolean;
  /** 手指的速度（格／tick），揚起來的沙會跟著這個方向飛 */
  vx: number;
  vy: number;
  tickX: number;
  tickY: number;
}

interface Sparkle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  life: number;
  color: string;
}

const CELL = 3; // 每粒沙的邊長（px）
const HAND_RADIUS = 20;
const RIM_W = 14; // 沙盤兩側木邊寬度
const MOLD_WALL = 8; // 模具杯壁厚度
const TABLE_H = 26; // 沙盤底下的木板厚度，其他高度全部留給沙
const TICK_MS = 1000 / 60; // 模擬固定 60 tick/秒，跟螢幕更新率無關
const MAX_TICKS_PER_FRAME = 3;
const STEPS_PER_TICK = 3; // 每個 tick 模擬幾步（落下速度）
const POUR_GRAINS = 6; // 倒沙時每個 tick 落下的沙粒數
const THROW_MAX = 5; // 揚起來的沙最快多快（格／tick）
const WATER_DROPS = 1; // 澆水時每步落下的水滴數（太多會一下子淹成湖）
const RAIN_CHANCE = 0.5; // 下雨時每步落下一滴的機率
const POUR_SPREAD = 4; // 桶口寬度（格）
const MAX_FINGERS = 4;
const MAX_TOYS = 14;
const MAX_CRABS = 4;
const TREASURES = 3;
const CRAB_SIZE = 26;
const EVAPORATE_RATE = 1 / 2500; // 平常每步每格水蒸發的機率
const SUNNY_RATE = 1 / 150; // 出大太陽時每步每格曬乾的機率
const SUN_TICKS = 360;
const RAIN_TICKS = 260;
const SPARKLE_TICKS = 40;
/** 下過雨之後多久內出太陽會有彩虹 */
const RAINBOW_AFTER_TICKS = 900;
const RAINBOW_TICKS = 480;

const SAND_COLORS = ["#E9CB96", "#DDBB83", "#F3DCAE", "#D6B27C"];
const WATER_COLORS = ["#4FC3F7", "#42A5F5", "#64B5F6", "#29B6F6"];
const PACKED_SHADE = 0.9; // 紮實沙顏色深一點
const DYE_SHADES = [1, 0.93, 1.08, 0.87];
const WET_SHADE = [0.74, 0.66, 0.6]; // 濕沙：變深、偏棕
const WATER_ALPHA = 205;
const SPARKLE_COLORS = ["#FFF59D", "#FFFFFF", "#FFD54F", "#81D4FA"];

/** 格子位元組 → 像素顏色（ImageData 的 little-endian ABGR）；空格與牆為透明 */
const PALETTE = (() => {
  const pal = new Uint32Array(256);
  const abgr = (r: number, g: number, b: number, a: number) =>
    ((a << 24) | (b << 16) | (g << 8) | r) >>> 0;
  const kinds: [number, number][] = [
    [LOOSE, 1],
    [PACKED, PACKED_SHADE],
  ];
  for (let tint = 0; tint < TINT_COUNT; tint++) {
    const hex = parseInt(SAND_COLORS[tint].slice(1), 16);
    for (const [kind, k] of kinds) {
      const r = ((hex >> 16) & 255) * k;
      const g = ((hex >> 8) & 255) * k;
      const b = (hex & 255) * k;
      pal[kind | (tint << 3)] = abgr(Math.round(r), Math.round(g), Math.round(b), 255);
      pal[kind | (tint << 3) | WET] = abgr(
        Math.round(r * WET_SHADE[0]),
        Math.round(g * WET_SHADE[1]),
        Math.round(b * WET_SHADE[2]),
        255
      );
      // 染色沙：四種深淺都從同一個顏色調出來
      DYE_COLORS.forEach((color, i) => {
        const dye = parseInt(color.slice(1), 16);
        const shade = k * DYE_SHADES[tint];
        const c = [(dye >> 16) & 255, (dye >> 8) & 255, dye & 255].map((v) => Math.min(255, Math.round(v * shade)));
        const cell = kind | (tint << 3) | ((i + 1) << 6);
        pal[cell] = abgr(c[0], c[1], c[2], 255);
        pal[cell | WET] = abgr(Math.round(c[0] * 0.72), Math.round(c[1] * 0.72), Math.round(c[2] * 0.76), 255);
      });
    }
    const water = parseInt(WATER_COLORS[tint].slice(1), 16);
    pal[WATER | (tint << 3)] = abgr(
      (water >> 16) & 255,
      (water >> 8) & 255,
      water & 255,
      WATER_ALPHA
    );
  }
  return pal;
})();

/** 飛在空中的沙用的 CSS 顏色，跟格子裡同一種沙一模一樣 */
const GRAIN_CSS = Array.from(PALETTE, (c) => `rgb(${c & 255},${(c >> 8) & 255},${(c >> 16) & 255})`);

/** 工具塑形面最深處（px，相對底緣），用來避免工具壓穿桌面；倒扣模具為 0 */
const TOOL_MAX_DEPTH = new Map(
  TOOL_PROFILES.map((tool) => {
    let m = 0;
    for (let dx = -tool.halfWidth; dx <= tool.halfWidth; dx += 2) {
      m = Math.max(m, tool.profile(dx));
    }
    return [tool.id, m];
  })
);
const toolMaxDepth = (tool: ToolProfile) => TOOL_MAX_DEPTH.get(tool.id) ?? 0;

/** 埋超過這麼多格的沙就揚不起來 */
const DIG_BURIED = 22;
/** 拱高的範圍：埋得越深，上面拱起來的地方越寬 */
const MOUND_SPREAD = 0.9;

const clamp = (v: number, max: number) => Math.max(-max, Math.min(max, v));

/** 超出沙盤的欄從邊緣折回來，沙才不會在牆邊疊成一根柱子 */
const inBounds = (col: number, cols: number) => {
  const c = Math.abs(col) % (2 * cols);
  return c < cols ? c : 2 * cols - 1 - c;
};

const cellX = (g: Geometry, c: number) => g.sandLeft + (c + 0.5) * CELL;
const cellY = (g: Geometry, r: number) => g.gridTop + (r + 0.5) * CELL;
const xToCol = (g: Geometry, x: number) => Math.floor((x - g.sandLeft) / CELL);
const yToRow = (g: Geometry, y: number) => Math.floor((y - g.gridTop) / CELL);

const handShape = (g: Geometry, x: number, y: number): ToolShape => ({
  c0: xToCol(g, x - HAND_RADIUS),
  r0: yToRow(g, y - HAND_RADIUS),
  c1: xToCol(g, x + HAND_RADIUS),
  r1: yToRow(g, y + HAND_RADIUS),
  inside: (c, r) => {
    const dx = cellX(g, c) - x;
    const dy = cellY(g, r) - y;
    return dx * dx + dy * dy <= HAND_RADIUS * HAND_RADIUS;
  },
});

/** 模具：杯壁到底緣、中間到塑形面，以上全部算工具本體（沙不會留在模具上方） */
const moldShape = (
  g: Geometry,
  tool: ToolProfile,
  x: number,
  y: number
): ToolShape => {
  const hw = tool.halfWidth;
  return {
    c0: xToCol(g, x - hw - MOLD_WALL),
    r0: 0,
    c1: xToCol(g, x + hw + MOLD_WALL),
    r1: yToRow(g, y + toolMaxDepth(tool)),
    inside: (c, r) => {
      const dx = Math.abs(cellX(g, c) - x);
      if (dx > hw + MOLD_WALL) return false;
      return cellY(g, r) < (dx > hw ? y : y + tool.profile(cellX(g, c) - x));
    },
  };
};

/** 會推沙的工具（手指 / 模具）的形狀；其他模式沒有本體 */
const toolShape = (g: Geometry, m: Mode, x: number, y: number) =>
  m.kind === "mold"
    ? moldShape(g, m.tool, x, y)
    : m.kind === "hand"
      ? handShape(g, x, y)
      : null;

/** 天上可以點的東西：太陽和兩朵雲。左上、右上是按鈕，讓開 */
const skyLayout = (g: Geometry) =>
  g.w > 480
    ? {
        sun: { x: g.w - 150, y: 66 },
        clouds: [
          { x: g.w * 0.24, y: 88, s: 1 },
          { x: g.w * 0.5, y: 52, s: 0.8 },
        ],
      }
    : {
        sun: { x: g.w * 0.55, y: 64 },
        clouds: [
          { x: g.w * 0.16, y: 138, s: 1 },
          { x: g.w * 0.68, y: 152, s: 0.8 },
        ],
      };

export class Sandbox {
  mode: Mode = { kind: "hand" };
  private grid: SandGrid | null = null;
  private geom: Geometry | null = null;
  private image: SandImage | null = null;
  private backdrop: HTMLCanvasElement | null = null;
  /** 下一步模擬要掃的範圍 / 還沒畫到畫面上的範圍 */
  private sim = makeRegion();
  private drawn = makeRegion();
  private scratch = makeRegion();
  private fingers = new Map<number, Finger>();
  private toys: Toy[] = [];
  private crabs: Crab[] = [];
  private sparkles: Sparkle[] = [];
  /** 鏟子揚起來、桶子倒出來，還在空中的沙 */
  private spray: Grain[] = [];
  private weather = { sunny: 0, rain: [0, 0], sinceRain: Infinity, rainbow: 0 };
  /** 正在打上來或退回去的海浪；下一道浪從另一邊來 */
  private wave: Wave | null = null;
  private waveDir: 1 | -1 = 1;
  private nextId = 1;
  private lastSound = 0;
  private raf = 0;
  private lastTime = 0;
  private acc = 0;
  private tickCount = 0;
  /** 彩色沙每按一次、每倒一陣子就換一種顏色 */
  private dye = 0;

  constructor(private canvas: HTMLCanvasElement) {
    this.raf = requestAnimationFrame(this.loop);
  }

  dispose() {
    cancelAnimationFrame(this.raf);
  }

  // ---------- 沙盤 ----------

  /** 新的一盤沙：沙裡埋幾個寶物，放一隻螃蟹 */
  private populate(f: SandGrid) {
    this.toys = buryTreasures(f, TREASURES, Math.random, this.nextId);
    this.nextId += TREASURES;
    this.crabs = [createCrab(f, Math.floor(f.cols * (0.2 + Math.random() * 0.6)), 0, this.nextId++, Math.random)];
    this.sparkles = [];
    this.spray = [];
    this.weather = { sunny: 0, rain: [0, 0], sinceRain: Infinity, rainbow: 0 };
    this.wave = null;
    this.wakeAll(f);
  }

  private wakeAll(f: SandGrid) {
    for (const region of [this.sim, this.drawn]) {
      clearRegion(region);
      markAll(region, f);
    }
  }

  reset() {
    if (!this.grid) return;
    this.grid = createSandGrid(this.grid.cols, this.grid.rows);
    this.fingers.clear();
    this.populate(this.grid);
    audioManager.whoosh();
  }

  resize(w: number, h: number) {
    if (w < 40 || h < 40) return;
    const canvas = this.canvas;
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    canvas.width = Math.round(w * dpr);
    canvas.height = Math.round(h * dpr);

    const tableTop = h - TABLE_H;
    const cols = Math.max(2, Math.floor((w - RIM_W * 2) / CELL));
    const rows = Math.max(2, Math.floor(tableTop / CELL));
    this.geom = {
      w,
      h,
      dpr,
      tableTop,
      sandLeft: Math.round((w - cols * CELL) / 2),
      gridTop: tableTop - rows * CELL,
    };

    const old = this.grid;
    if (!old) {
      this.grid = createSandGrid(cols, rows);
      this.populate(this.grid);
    } else if (old.cols !== cols || old.rows !== rows) {
      this.grid = resizeGrid(old, cols, rows);
      this.spray = [];
      // 裝飾和螃蟹跟著沙一起搬
      for (const thing of [...this.toys, ...this.crabs]) {
        thing.col = resizeCol(thing.col, old.cols, cols);
        thing.row = resizeRow(thing.row, old.rows, rows);
      }
      this.fingers.clear();
      this.wakeAll(this.grid);
    }

    if (this.image?.canvas.width !== cols || this.image.canvas.height !== rows) {
      const off = document.createElement("canvas");
      off.width = cols;
      off.height = rows;
      const ctx = off.getContext("2d");
      if (ctx) {
        const imageData = ctx.createImageData(cols, rows);
        this.image = { canvas: off, ctx, imageData, px: new Uint32Array(imageData.data.buffer) };
      }
    }
    this.drawBackdrop(this.geom);
  }

  /** 不會動的背景（天空、海、木板）先畫好存起來，每幀只要貼一次 */
  private drawBackdrop({ w, h, dpr, tableTop }: Geometry) {
    const backdrop = this.backdrop ?? document.createElement("canvas");
    this.backdrop = backdrop;
    backdrop.width = this.canvas.width;
    backdrop.height = this.canvas.height;
    const ctx = backdrop.getContext("2d");
    if (!ctx) return;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    const sky = ctx.createLinearGradient(0, 0, 0, tableTop);
    sky.addColorStop(0, "#9FD8FF");
    sky.addColorStop(0.55, "#E3F5FF");
    ctx.fillStyle = sky;
    ctx.fillRect(0, 0, w, h);
    // 遠遠的海，看得出這裡是沙灘
    const sea = tableTop * 0.56;
    ctx.fillStyle = "#7CCBEF";
    ctx.fillRect(0, sea, w, tableTop - sea);
    ctx.fillStyle = "#A4DFF5";
    for (let x = 0; x < w + 40; x += 40) {
      ctx.beginPath();
      ctx.ellipse(x, sea + 1, 22, 4, 0, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.fillStyle = "#A0714F";
    ctx.fillRect(0, tableTop, w, h - tableTop);
    ctx.fillStyle = "#B98A66";
    ctx.fillRect(0, tableTop, w, 5);
    ctx.fillStyle = "#754E33";
    ctx.fillRect(0, h - 4, w, 4);
  }

  private playSound(now: number, gap: number, sound: "sand" | "bubble" | "pop") {
    if (now - this.lastSound > gap) {
      this.lastSound = now;
      audioManager[sound]();
    }
  }

  private burst(x: number, y: number, count: number, colors = SPARKLE_COLORS) {
    for (let k = 0; k < count; k++) {
      const a = Math.random() * Math.PI * 2;
      const v = 0.6 + Math.random() * 1.8;
      this.sparkles.push({
        x,
        y,
        vx: Math.cos(a) * v,
        vy: Math.sin(a) * v - 1,
        life: SPARKLE_TICKS,
        color: colors[k % colors.length],
      });
    }
  }

  // ---------- 互動：手指 / 模具 ----------
  private applyToolAt(
    g: Geometry,
    f: SandGrid,
    m: Mode,
    x: number,
    y: number,
    dir: number,
    filled: boolean,
    p: Finger
  ) {
    const s = toolShape(g, m, x, y);
    if (!s) return 0;
    const sim = this.sim;
    const moved =
      m.kind === "hand"
        ? displace(f, s.c0, s.r0, s.c1, s.r1, s.inside, dir, Math.random, sim, (cell, col, row, buried, fromCol) => {
            // 靠近沙面的沙跟著鏟子飛出去；埋得越深越飛不起來，只會把上面的沙拱高
            const free = Math.max(0, 1 - buried / DIG_BURIED);
            const side = col > fromCol ? 1 : -1;
            if (Math.random() > free) {
              const spread = Math.round(side * Math.random() * buried * MOUND_SPREAD);
              settle(f, inBounds(col + spread, f.cols), row, LOOSE | (cell & ~7), 0, sim);
              return;
            }
            const rnd = Math.random();
            launch(
              this.spray,
              f,
              {
                x: col + 0.5,
                y: row + 0.5,
                vx: clamp(p.vx * (0.35 + 0.4 * rnd), THROW_MAX) * (0.3 + 0.7 * free) + side * (0.15 + Math.random() * 0.35),
                vy: clamp(Math.min(0, p.vy) * 0.6 - Math.abs(p.vx) * 0.45 * rnd, THROW_MAX) * free - 0.3 - Math.random() * 0.6,
                cell,
              },
              sim
            );
          })
        : displace(f, s.c0, s.r0, s.c1, s.r1, s.inside, dir, Math.random, sim);
    if (m.kind === "mold") {
      const hw = m.tool.halfWidth;
      if (filled) {
        // 模具剛拿出來時凹槽裡裝滿紮實沙（像裝滿沙再倒扣的水桶），點在沙面上就有形狀
        fillPacked(
          f,
          xToCol(g, x - hw),
          yToRow(g, y - m.tool.bodyHeight),
          xToCol(g, x + hw),
          yToRow(g, y),
          (c, r) => {
            const dx = cellX(g, c) - x;
            const cy = cellY(g, r);
            return Math.abs(dx) <= hw && cy < y && cy >= y + m.tool.profile(dx);
          },
          Math.random,
          sim
        );
      }
      // 塑形面底下碰到的沙壓成紮實，拿起模具後才留得住形狀
      for (let c = xToCol(g, x - hw); c <= xToCol(g, x + hw); c++) {
        const dx = cellX(g, c) - x;
        if (Math.abs(dx) > hw) continue;
        const faceY = y + m.tool.profile(dx);
        packBelow(f, c, Math.ceil((faceY - g.gridTop) / CELL - 0.5), sim);
      }
    }
    return moved;
  }

  private processFinger(now: number, g: Geometry, f: SandGrid, p: Finger) {
    const m = this.mode;
    if (m.kind !== "hand" && m.kind !== "mold") return; // 倒沙 / 倒水在模擬裡跟著步數加

    // 工具最低只能碰到桌面
    const floor =
      g.tableTop - (m.kind === "mold" ? toolMaxDepth(m.tool) : HAND_RADIUS);
    if (p.y > floor) p.y = floor;
    if (p.procY > floor) p.procY = floor;

    // 把上一幀到這一幀的位移切成小步，快速滑動也不會跳格
    const dx = p.x - p.procX;
    const dy = p.y - p.procY;
    const dist = Math.hypot(dx, dy);
    const steps = Math.max(1, Math.ceil(dist / CELL));
    const dir = dist > 0.5 ? dx / dist : 0;
    let movedTotal = 0;
    for (let s = 1; s <= steps; s++) {
      const t = s / steps;
      movedTotal += this.applyToolAt(
        g,
        f,
        m,
        p.procX + dx * t,
        p.procY + dy * t,
        dir,
        p.fresh && s === 1,
        p
      );
    }
    p.fresh = false;
    if (movedTotal > 2) this.playSound(now, 140, "sand");
    p.procX = p.x;
    p.procY = p.y;
  }

  private processFingers(now: number, g: Geometry, f: SandGrid) {
    for (const p of this.fingers.values()) this.processFinger(now, g, f, p);
  }

  /** 模擬一個 tick：工具本體當成牆讓沙靠著，倒沙 / 倒水 / 下雨每步加一點 */
  private simulate(now: number, g: Geometry, f: SandGrid) {
    const m = this.mode;
    const fingers = this.fingers;
    const weather = this.weather;
    const sky = skyLayout(g);
    const shapes: ToolShape[] = [];
    for (const p of fingers.values()) {
      p.vx = p.vx * 0.5 + ((p.x - p.tickX) / CELL) * 0.5;
      p.vy = p.vy * 0.5 + ((p.y - p.tickY) / CELL) * 0.5;
      p.tickX = p.x;
      p.tickY = p.y;
      const s = toolShape(g, m, p.x, p.y);
      if (s) {
        stampWall(f, s.c0, s.r0, s.c1, s.r1, s.inside);
        shapes.push(s);
      }
    }
    if (this.tickCount % 50 === 0) this.dye = (this.dye % DYE_COUNT) + 1;
    const dye = m.kind === "pour" && m.dyed ? this.dye : 0;
    let poured = 0;
    let rained = 0;
    const sim = this.sim;
    const wave = this.wave;
    if (wave) {
      // 浪頭經過的螃蟹會跳起來往前跑
      if (waveRising(wave)) {
        const frontCol = waveCol(f, wave, waveFront(f, wave));
        for (const crab of this.crabs) {
          if (crab.hurry === 0 && Math.abs(crab.col - frontCol) < 4) pokeCrab(crab, wave.dir);
        }
        if (this.tickCount % 20 === 0) this.playSound(now, 200, "bubble");
      }
      if (!stepWave(f, wave, Math.random, sim)) this.wave = null;
    }
    if (m.kind === "pour") {
      for (const p of fingers.values()) {
        const x = (p.x - g.sandLeft) / CELL;
        const y = (p.y + 6 - g.gridTop) / CELL;
        const col = Math.floor(x);
        const row = Math.floor(y);
        // 桶口埋在沙裡時倒不出來
        if (col < 0 || col >= f.cols || (row >= 0 && (row >= f.rows || kindOf(f.cells[row * f.cols + col]) !== EMPTY))) continue;
        for (let k = 0; k < POUR_GRAINS; k++) {
          launch(
            this.spray,
            f,
            {
              x: clamp(x + (Math.random() - 0.5) * POUR_SPREAD - f.cols / 2, f.cols / 2 - 0.01) + f.cols / 2,
              y: y + Math.random(),
              vx: (Math.random() - 0.5) * 0.35 + clamp(p.vx, THROW_MAX) * 0.3,
              vy: 0.6 + Math.random() * 0.8,
              cell: LOOSE | (Math.floor(Math.random() * TINT_COUNT) << 3) | (dye << 6),
            },
            sim
          );
          poured++;
        }
      }
    }
    stepSpray(this.spray, f, Math.random, sim);
    for (let k = 0; k < STEPS_PER_TICK; k++) {
      if (m.kind === "water") {
        for (const p of fingers.values()) {
          poured += pourWater(f, xToCol(g, p.x), yToRow(g, p.y + 6), WATER_DROPS, POUR_SPREAD, Math.random, sim);
        }
      }
      sky.clouds.forEach((cloud, idx) => {
        if (weather.rain[idx] <= 0 || Math.random() > RAIN_CHANCE) return;
        rained += pourWater(
          f,
          xToCol(g, cloud.x + 20 * cloud.s),
          yToRow(g, cloud.y + 20 * cloud.s),
          1,
          (44 * cloud.s) / CELL,
          Math.random,
          sim
        );
      });
      weatherStep(
        f,
        weather.sunny > 0 ? SUNNY_RATE : EVAPORATE_RATE,
        weather.sunny > 0,
        Math.random,
        sim
      );
      // 這一步之前動過的都要重畫；模擬完換成這一步有變化的範圍
      unionRegion(this.drawn, sim);
      clearRegion(this.scratch);
      stepRegion(f, sim, Math.random, this.scratch);
      clearRegion(sim);
      unionRegion(sim, this.scratch);
    }
    for (const s of shapes) clearWall(f, s.c0, s.r0, s.c1, s.r1, sim);
    if (poured > 0) this.playSound(now, 260, m.kind === "water" ? "bubble" : "sand");
    else if (rained > 0) this.playSound(now, 320, "bubble");

    if (weather.sunny > 0) weather.sunny--;
    if (weather.rainbow > 0) weather.rainbow--;
    weather.sinceRain = weather.rain.some((n) => n > 0) ? 0 : weather.sinceRain + 1;
    for (let i = 0; i < weather.rain.length; i++) {
      if (weather.rain[i] > 0) weather.rain[i]--;
    }

    // 裝飾：腳下沒沙就往下掉；被埋住的挖出來時閃一下
    const checkHidden = this.tickCount % 6 === 0;
    for (const toy of this.toys) {
      if (stepToy(f, toy)) stepToy(f, toy);
      if (checkHidden && updateToyHidden(f, toy) === "found") {
        const size = TOY_SIZES[toy.kind];
        this.burst(cellX(g, toy.col), g.gridTop + (toy.row + 1 - size.height / 2) * CELL, 12);
        audioManager.chime();
      }
    }

    // 螃蟹：自己走，手指靠近就跳開
    for (const crab of this.crabs) {
      stepCrab(f, crab, Math.random);
      if (crab.hurry > 0 || shapes.length === 0) continue;
      const cx = cellX(g, crab.col);
      const cy = g.gridTop + (crab.row + 1) * CELL - CRAB_SIZE * 0.4;
      for (const p of fingers.values()) {
        if (Math.abs(p.x - cx) < 34 && Math.abs(p.y - cy) < 38) {
          pokeCrab(crab, p.x > cx ? -1 : 1);
          this.playSound(now, 200, "pop");
          break;
        }
      }
    }

    const sparkles = this.sparkles;
    for (let i = sparkles.length - 1; i >= 0; i--) {
      const s = sparkles[i];
      s.x += s.vx;
      s.y += s.vy;
      s.vy += 0.06;
      if (--s.life <= 0) sparkles.splice(i, 1);
    }
    this.tickCount++;
  }

  // ---------- 繪製 ----------
  private drawTool(ctx: CanvasRenderingContext2D, m: Mode, p: Finger) {
    if (m.kind === "hand") drawShovel(ctx, p.x, p.y, HAND_RADIUS);
    else if (m.kind === "pour") drawPouringPail(ctx, p.x, p.y, m.dyed);
    else if (m.kind === "water") drawWateringCan(ctx, p.x, p.y);
    else if (m.kind === "mold") drawMold(ctx, m.tool, p.x, p.y, MOLD_WALL);
  }

  private draw(ctx: CanvasRenderingContext2D, g: Geometry, f: SandGrid, now: number) {
    const { w, tableTop } = g;
    const t = now / 1000;
    const weather = this.weather;
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    const backdrop = this.backdrop;
    if (backdrop) ctx.drawImage(backdrop, 0, 0);
    ctx.setTransform(g.dpr, 0, 0, g.dpr, 0, 0);

    // 太陽和雲：點得到，所以會輕輕動，讓小朋友想去點
    const sky = skyLayout(g);
    if (weather.rainbow > 0) {
      const alpha = Math.min(1, weather.rainbow / 60, (RAINBOW_TICKS - weather.rainbow) / 40);
      drawRainbow(ctx, w / 2, tableTop * 0.62, Math.min(w * 0.42, tableTop * 0.42), alpha);
    }
    drawSun(ctx, sky.sun.x, sky.sun.y, t, Math.min(1, weather.sunny / 40));
    sky.clouds.forEach((cloud, idx) => {
      const rain = Math.min(1, weather.rain[idx] / 30);
      const bob = Math.sin(t * 1.2 + idx * 2) * (2 + rain * 2);
      drawCloud(ctx, cloud.x, cloud.y + bob, cloud.s, rain);
    });

    // 裝飾畫在沙的後面：被沙蓋住就看不到
    for (const toy of this.toys) {
      const size = TOY_SIZES[toy.kind];
      drawToy(
        ctx,
        toy.kind,
        cellX(g, toy.col),
        g.gridTop + (toy.row + 1) * CELL,
        (size.halfW * 2 + 1) * CELL,
        size.height * CELL,
        t
      );
    }

    // 沙子：一格一個像素，只更新有變化的範圍；放大時不做平滑才看得到顆粒
    const img = this.image;
    if (img && img.px.length === f.cells.length) {
      const dirty = this.drawn;
      unionRegion(dirty, this.sim);
      if (!regionIsEmpty(dirty)) {
        const c0 = Math.max(0, dirty.c0);
        const c1 = Math.min(f.cols - 1, dirty.c1);
        const r0 = Math.max(0, dirty.r0);
        const r1 = Math.min(f.rows - 1, dirty.r1);
        const cells = f.cells;
        const px = img.px;
        for (let r = r0; r <= r1; r++) {
          const base = r * f.cols;
          for (let i = base + c0; i <= base + c1; i++) px[i] = PALETTE[cells[i]];
        }
        img.ctx.putImageData(img.imageData, 0, 0, c0, r0, c1 - c0 + 1, r1 - r0 + 1);
        clearRegion(dirty);
      }
      ctx.imageSmoothingEnabled = false;
      ctx.drawImage(
        img.canvas,
        g.sandLeft,
        g.gridTop,
        f.cols * CELL,
        f.rows * CELL
      );
    }

    // 還在空中的沙：位置不對齊格子，飛起來才順
    for (const p of this.spray) {
      ctx.fillStyle = GRAIN_CSS[p.cell];
      ctx.fillRect(g.sandLeft + p.x * CELL - CELL / 2, g.gridTop + p.y * CELL - CELL / 2, CELL, CELL);
    }

    // 浪花：浪頭最上面一圈白白的泡泡
    const wave = this.wave;
    if (wave && waveRising(wave)) {
      const front = waveFront(f, wave);
      ctx.fillStyle = "rgba(255,255,255,0.85)";
      ctx.beginPath();
      for (let d = Math.max(0, front - 5); d <= front && d < f.cols; d++) {
        const c = waveCol(f, wave, d);
        let r = 0;
        while (r < f.rows && f.cells[r * f.cols + c] === EMPTY) r++;
        if (r >= f.rows || kindOf(f.cells[r * f.cols + c]) !== WATER) continue;
        const x = cellX(g, c);
        const y = g.gridTop + r * CELL;
        const rad = 2.5 + ((d * 7 + Math.floor(t * 12)) % 3);
        ctx.moveTo(x + rad, y);
        ctx.arc(x, y, rad, 0, Math.PI * 2);
      }
      ctx.fill();
    }

    // 沙盤木邊
    ctx.fillStyle = "#A0714F";
    ctx.beginPath();
    ctx.roundRect(-6, tableTop - 26, RIM_W + 5, 40, 6);
    ctx.roundRect(w - RIM_W + 1, tableTop - 26, RIM_W + 5, 40, 6);
    ctx.fill();

    for (const crab of this.crabs) {
      const lift = Math.sin((crab.hop / CRAB_HOP_TICKS) * Math.PI) * 16;
      drawCrab(
        ctx,
        cellX(g, crab.col),
        g.gridTop + (crab.row + 1) * CELL,
        CRAB_SIZE,
        crab.phase,
        lift
      );
    }

    const m = this.mode;
    for (const p of this.fingers.values()) this.drawTool(ctx, m, p);

    for (const s of this.sparkles) {
      drawSparkle(ctx, s.x, s.y, 3 + 4 * (s.life / SPARKLE_TICKS), s.color, s.life / 16);
    }
  }

  private loop = (now: number) => {
    const ctx = this.canvas.getContext("2d");
    const { geom: g, grid: f } = this;
    if (ctx && g && f) {
      // 切到背景再回來時不要一次補太多
      this.acc += Math.min(100, this.lastTime ? now - this.lastTime : TICK_MS);
      this.lastTime = now;
      this.processFingers(now, g, f);
      let ticks = 0;
      while (this.acc >= TICK_MS && ticks < MAX_TICKS_PER_FRAME) {
        this.simulate(now, g, f);
        this.acc -= TICK_MS;
        ticks++;
      }
      if (this.acc > TICK_MS) this.acc = 0;
      this.draw(ctx, g, f, now);
    }
    this.raf = requestAnimationFrame(this.loop);
  };

  // ---------- 按鈕與手指 ----------

  act(action: Action) {
    if (!this.grid) return;
    if (action === "sun") {
      this.shine();
    } else if (action === "rain") {
      this.weather.rain = [RAIN_TICKS, RAIN_TICKS];
      audioManager.bubble();
    } else if (this.wave) {
      // 浪還沒退完：只回應一聲，不疊第二道
      audioManager.bubble();
    } else {
      this.wave = createWave(this.waveDir);
      this.waveDir = this.waveDir === 1 ? -1 : 1;
      audioManager.whoosh();
    }
  }

  private shine() {
    const w = this.weather;
    w.sunny = SUN_TICKS;
    // 剛下過雨又出太陽：有彩虹
    if (w.sinceRain < RAINBOW_AFTER_TICKS && w.rainbow === 0) {
      w.rainbow = RAINBOW_TICKS;
      audioManager.success();
      buzz("success");
    } else {
      audioManager.chime();
    }
  }

  /** 點到天上的東西或螃蟹：有反應就回傳 true（這次按下不算用工具） */
  private tapSpecial(g: Geometry, x: number, y: number) {
    const sky = skyLayout(g);
    if (Math.hypot(x - sky.sun.x, y - sky.sun.y) < 50) {
      this.shine();
      return true;
    }
    for (let i = 0; i < sky.clouds.length; i++) {
      const c = sky.clouds[i];
      if (x > c.x - 24 * c.s && x < c.x + 64 * c.s && y > c.y - 34 * c.s && y < c.y + 24 * c.s) {
        this.weather.rain[i] = RAIN_TICKS;
        audioManager.bubble();
        return true;
      }
    }
    for (const crab of this.crabs) {
      const cx = cellX(g, crab.col);
      const cy = g.gridTop + (crab.row + 1) * CELL - CRAB_SIZE * 0.4;
      if (Math.abs(x - cx) < 30 && Math.abs(y - cy) < 30) {
        pokeCrab(crab, x > cx ? -1 : 1);
        audioManager.pop();
        buzz();
        return true;
      }
    }
    return false;
  }

  /** 手指按下；回傳 true 代表要追著這根手指 */
  down(id: number, x: number, y: number): boolean {
    const { geom: g, grid: f, mode: m, fingers } = this;
    if (!g || !f || this.tapSpecial(g, x, y)) return false;
    if (m.kind === "toy") {
      this.toys.push(placeToy(f, m.toy, xToCol(g, x), yToRow(g, y), this.nextId++));
      if (this.toys.length > MAX_TOYS) this.toys.shift();
      audioManager.pop();
      buzz();
      return false;
    }
    if (m.kind === "crab") {
      this.crabs.push(createCrab(f, xToCol(g, x), yToRow(g, y), this.nextId++, Math.random));
      if (this.crabs.length > MAX_CRABS) this.crabs.shift();
      audioManager.pop();
      buzz();
      return false;
    }
    if (fingers.size >= MAX_FINGERS) return false;
    if (m.kind === "pour" && m.dyed) this.dye = (this.dye % DYE_COUNT) + 1;
    fingers.set(id, { x, y, procX: x, procY: y, fresh: true, vx: 0, vy: 0, tickX: x, tickY: y });
    // 立即處理，避免快速點放在同一幀內被漏掉
    this.processFingers(performance.now(), g, f);
    return true;
  }

  move(id: number, x: number, y: number) {
    const p = this.fingers.get(id);
    const { geom: g, grid: f } = this;
    if (!p || !g || !f) return;
    p.x = x;
    p.y = y;
    this.processFingers(performance.now(), g, f);
  }

  up(id: number) {
    const p = this.fingers.get(id);
    this.fingers.delete(id);
    const m = this.mode;
    // 模具拿起來：沙的形狀露出來了
    if (p && m.kind === "mold" && toolMaxDepth(m.tool) === 0) {
      this.burst(p.x - m.tool.halfWidth, p.y - 8, 6, SAND_COLORS);
      this.burst(p.x + m.tool.halfWidth, p.y - 8, 6, SAND_COLORS);
      audioManager.pop();
      buzz();
    }
  }
}
