"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { audioManager } from "@/lib/audio/AudioManager";
import { useSettings } from "@/lib/settings/SettingsContext";
import {
  clearRegion,
  clearWall,
  createSandGrid,
  displace,
  EMPTY,
  fillPacked,
  kindOf,
  LOOSE,
  makeRegion,
  markAll,
  PACKED,
  packBelow,
  pourGrid,
  pourWater,
  regionIsEmpty,
  stampWall,
  stepRegion,
  TINT_COUNT,
  TOOL_PROFILES,
  unionRegion,
  WATER,
  weatherStep,
  WET,
  type Region,
  type SandGrid,
  type ToolProfile,
} from "@/lib/sand/sandGrid";
import {
  buryTreasures,
  CRAB_HOP_TICKS,
  createCrab,
  PLACEABLE_TOYS,
  placeToy,
  pokeCrab,
  stepCrab,
  stepToy,
  TOY_SIZES,
  updateToyHidden,
  type Crab,
  type Toy,
  type ToyKind,
} from "@/lib/sand/sandToys";
import {
  createWave,
  stepWave,
  waveCol,
  waveFront,
  waveRising,
  type Wave,
} from "@/lib/sand/sandWave";
import {
  drawCloud,
  drawCrab,
  drawSparkle,
  drawSun,
  drawToy,
  drawWateringCan,
} from "./sand/sandSprites";

type Mode =
  | { kind: "hand" }
  | { kind: "pour" }
  | { kind: "water" }
  | { kind: "mold"; tool: ToolProfile }
  | { kind: "toy"; toy: ToyKind }
  | { kind: "crab" };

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
const TABLE_H = 72; // 桌面 + 桌腳高度
const TABLE_H_SHORT = 40; // 畫面很矮（手機橫放）時桌腳短一點，把空間留給沙
const TICK_MS = 1000 / 60; // 模擬固定 60 tick/秒，跟螢幕更新率無關
const MAX_TICKS_PER_FRAME = 3;
const STEPS_PER_TICK = 3; // 每個 tick 模擬幾步（落下速度）
const POUR_GRAINS = 2; // 倒沙時每步落下的沙粒數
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

const SAND_COLORS = ["#E9CB96", "#DDBB83", "#F3DCAE", "#D6B27C"];
const WATER_COLORS = ["#4FC3F7", "#42A5F5", "#64B5F6", "#29B6F6"];
const PACKED_SHADE = 0.9; // 紮實沙顏色深一點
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

/** 畫面大小改變時保留原本的沙：欄位就近對應，從底部對齊 */
function resizeGrid(old: SandGrid, cols: number, rows: number): SandGrid {
  if (old.cols === cols && old.rows === rows) return old;
  const g: SandGrid = { cols, rows, cells: new Uint8Array(cols * rows) };
  const keep = Math.min(rows, old.rows);
  for (let c = 0; c < cols; c++) {
    const src = Math.round((c * (old.cols - 1)) / Math.max(1, cols - 1));
    for (let k = 0; k < keep; k++) {
      g.cells[(rows - 1 - k) * cols + c] =
        old.cells[(old.rows - 1 - k) * old.cols + src];
    }
  }
  return g;
}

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

/** 天上可以點的東西：太陽和兩朵雲 */
const skyLayout = (g: Geometry) => ({
  sun: { x: g.w - 64, y: 72 },
  clouds: [
    { x: g.w * 0.24, y: 92, s: 1 },
    { x: g.w * 0.55, y: 52, s: 0.75 },
  ],
});

/** 海浪按鈕的圖示：捲起來的浪 */
function WaveIcon() {
  return (
    <svg width="26" height="22" viewBox="0 0 26 22" fill="none">
      <path
        d="M1 17c3 0 4-2 6-2s3 2 6 2 4-2 6-2 3 2 6 2v4H1z"
        fill="#4FC3F7"
      />
      <path
        d="M3 16C4 8 10 3 16 4c4 .7 6 4 4 6-1.5 1.5-4 .5-4-1.5 0-1 .8-1.6 1.6-1.4"
        stroke="#1E88E5"
        strokeWidth="2.2"
        strokeLinecap="round"
      />
      <circle cx="21" cy="14" r="1.4" fill="#fff" />
      <circle cx="8" cy="13" r="1.2" fill="#fff" />
    </svg>
  );
}

/** 工具列上用 Canvas 畫的小圖示（裝飾和螃蟹跟沙盤裡長得一樣） */
function SpriteIcon({ sprite }: { sprite: ToyKind | "crab" }) {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const canvas = ref.current;
    const ctx = canvas?.getContext("2d");
    if (!canvas || !ctx) return;
    ctx.setTransform(2, 0, 0, 2, 0, 0);
    ctx.clearRect(0, 0, 24, 24);
    if (sprite === "crab") {
      drawCrab(ctx, 12, 21, 15, 0.6, 0);
    } else {
      const { halfW, height } = TOY_SIZES[sprite];
      const k = Math.min(20 / (halfW * 2 + 1), 20 / height);
      drawToy(ctx, sprite, 12, 22, (halfW * 2 + 1) * k, height * k, 0);
    }
  }, [sprite]);
  return <canvas ref={ref} width={48} height={48} className="w-6 h-6" />;
}

export default function SandGame() {
  const { settings } = useSettings();
  const wrapperRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [mode, setMode] = useState<Mode>({ kind: "hand" });

  const modeRef = useRef<Mode>({ kind: "hand" });
  const gridRef = useRef<SandGrid | null>(null);
  const geomRef = useRef<Geometry | null>(null);
  const imageRef = useRef<SandImage | null>(null);
  const backdropRef = useRef<HTMLCanvasElement | null>(null);
  /** 下一步模擬要掃的範圍 / 還沒畫到畫面上的範圍 */
  const simRef = useRef<Region>(makeRegion());
  const drawnRef = useRef<Region>(makeRegion());
  const fingersRef = useRef<Map<number, Finger>>(new Map());
  const toysRef = useRef<Toy[]>([]);
  const crabsRef = useRef<Crab[]>([]);
  const sparklesRef = useRef<Sparkle[]>([]);
  const weatherRef = useRef({ sunny: 0, rain: [0, 0] });
  /** 正在打上來或退回去的海浪；下一道浪從另一邊來 */
  const waveRef = useRef<Wave | null>(null);
  const waveDirRef = useRef<1 | -1>(1);
  const nextIdRef = useRef(1);
  const lastSoundRef = useRef(0);
  const animRef = useRef<number | null>(null);
  const processRef = useRef<(now: number) => void>(() => {});

  const selectMode = (m: Mode) => {
    setMode(m);
    audioManager.ding();
  };

  useEffect(() => {
    modeRef.current = mode;
  }, [mode]);

  useEffect(() => {
    audioManager.init();
    audioManager.setVolume(settings.volume);
  }, [settings.volume]);

  /** 新的一盤沙：沙裡埋幾個寶物，放一隻螃蟹 */
  const populate = useCallback((f: SandGrid) => {
    toysRef.current = buryTreasures(f, TREASURES, Math.random, nextIdRef.current);
    nextIdRef.current += TREASURES;
    crabsRef.current = [
      createCrab(f, Math.floor(f.cols * (0.2 + Math.random() * 0.6)), 0, nextIdRef.current++, Math.random),
    ];
    sparklesRef.current = [];
    weatherRef.current = { sunny: 0, rain: [0, 0] };
    waveRef.current = null;
    clearRegion(simRef.current);
    markAll(simRef.current, f);
    clearRegion(drawnRef.current);
    markAll(drawnRef.current, f);
  }, []);

  const handleResize = useCallback(() => {
    const wrapper = wrapperRef.current;
    const canvas = canvasRef.current;
    if (!wrapper || !canvas) return;
    const w = wrapper.clientWidth;
    const h = wrapper.clientHeight;
    if (w < 40 || h < 40) return;
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    canvas.width = Math.round(w * dpr);
    canvas.height = Math.round(h * dpr);

    const tableH = h < 340 ? TABLE_H_SHORT : TABLE_H;
    const tableTop = h - tableH;
    const cols = Math.max(2, Math.floor((w - RIM_W * 2) / CELL));
    const rows = Math.max(2, Math.floor(tableTop / CELL));
    const sandLeft = Math.round((w - cols * CELL) / 2);
    const gridTop = tableTop - rows * CELL;
    geomRef.current = { w, h, dpr, tableTop, sandLeft, gridTop };

    const old = gridRef.current;
    if (!old || old.cols < 2) {
      const f = createSandGrid(cols, rows);
      gridRef.current = f;
      populate(f);
    } else if (old.cols !== cols || old.rows !== rows) {
      const f = resizeGrid(old, cols, rows);
      gridRef.current = f;
      // 裝飾和螃蟹跟著沙一起搬：欄位等比例、列從底部對齊
      const moveCol = (c: number) =>
        Math.max(0, Math.min(cols - 1, Math.round((c * (cols - 1)) / Math.max(1, old.cols - 1))));
      const moveRow = (r: number) => Math.max(0, Math.min(rows - 1, r + rows - old.rows));
      for (const t of toysRef.current) {
        t.col = moveCol(t.col);
        t.row = moveRow(t.row);
      }
      for (const c of crabsRef.current) {
        c.col = moveCol(c.col);
        c.row = moveRow(c.row);
      }
      fingersRef.current.clear();
      clearRegion(simRef.current);
      markAll(simRef.current, f);
      clearRegion(drawnRef.current);
      markAll(drawnRef.current, f);
    }

    const img = imageRef.current;
    if (!img || img.canvas.width !== cols || img.canvas.height !== rows) {
      const off = document.createElement("canvas");
      off.width = cols;
      off.height = rows;
      const offCtx = off.getContext("2d");
      if (offCtx) {
        const imageData = offCtx.createImageData(cols, rows);
        imageRef.current = {
          canvas: off,
          ctx: offCtx,
          imageData,
          px: new Uint32Array(imageData.data.buffer),
        };
      }
    }

    // 不會動的背景（天空、桌子）先畫好存起來，每幀只要貼一次
    const backdrop = backdropRef.current ?? document.createElement("canvas");
    backdropRef.current = backdrop;
    backdrop.width = canvas.width;
    backdrop.height = canvas.height;
    const bctx = backdrop.getContext("2d");
    if (bctx) {
      bctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      const sky = bctx.createLinearGradient(0, 0, 0, tableTop);
      sky.addColorStop(0, "#BDE3FF");
      sky.addColorStop(1, "#FFF6E5");
      bctx.fillStyle = sky;
      bctx.fillRect(0, 0, w, h);
      // 桌腳
      bctx.fillStyle = "#8D6E63";
      const legW = 18;
      bctx.fillRect(w * 0.14, tableTop + 16, legW, h - tableTop - 16);
      bctx.fillRect(w * 0.86 - legW, tableTop + 16, legW, h - tableTop - 16);
      // 桌面
      bctx.fillStyle = "#A1887F";
      bctx.beginPath();
      bctx.roundRect(2, tableTop, w - 4, 20, 6);
      bctx.fill();
      bctx.fillStyle = "#BCAAA4";
      bctx.fillRect(6, tableTop + 2, w - 12, 3);
    }
  }, [populate]);

  useEffect(() => {
    handleResize();
    const wrapper = wrapperRef.current;
    if (!wrapper) return;
    const ro = new ResizeObserver(() => handleResize());
    ro.observe(wrapper);

    const scratch = makeRegion();
    let lastTime = 0;
    let acc = 0;
    let tickCount = 0;

    const playSound = (now: number, gap: number, sound: "sand" | "bubble" | "pop") => {
      if (now - lastSoundRef.current > gap) {
        lastSoundRef.current = now;
        audioManager[sound]();
      }
    };

    const burst = (x: number, y: number, count: number) => {
      for (let k = 0; k < count; k++) {
        const a = Math.random() * Math.PI * 2;
        const v = 0.6 + Math.random() * 1.8;
        sparklesRef.current.push({
          x,
          y,
          vx: Math.cos(a) * v,
          vy: Math.sin(a) * v - 1,
          life: SPARKLE_TICKS,
          color: SPARKLE_COLORS[k % SPARKLE_COLORS.length],
        });
      }
    };

    // ---------- 互動：手指 / 模具 ----------
    const applyToolAt = (
      g: Geometry,
      f: SandGrid,
      m: Mode,
      x: number,
      y: number,
      dir: number,
      filled: boolean
    ) => {
      const s = toolShape(g, m, x, y);
      if (!s) return 0;
      const sim = simRef.current;
      const moved = displace(f, s.c0, s.r0, s.c1, s.r1, s.inside, dir, Math.random, sim);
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
    };

    const processFinger = (now: number, g: Geometry, f: SandGrid, p: Finger) => {
      const m = modeRef.current;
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
        movedTotal += applyToolAt(
          g,
          f,
          m,
          p.procX + dx * t,
          p.procY + dy * t,
          dir,
          p.fresh && s === 1
        );
      }
      p.fresh = false;
      if (movedTotal > 2) playSound(now, 140, "sand");
      p.procX = p.x;
      p.procY = p.y;
    };

    const processFingers = (now: number, g: Geometry, f: SandGrid) => {
      for (const p of fingersRef.current.values()) processFinger(now, g, f, p);
    };

    /** 模擬一個 tick：工具本體當成牆讓沙靠著，倒沙 / 倒水 / 下雨每步加一點 */
    const simulate = (now: number, g: Geometry, f: SandGrid) => {
      const m = modeRef.current;
      const fingers = fingersRef.current;
      const weather = weatherRef.current;
      const sky = skyLayout(g);
      const shapes: ToolShape[] = [];
      for (const p of fingers.values()) {
        const s = toolShape(g, m, p.x, p.y);
        if (s) {
          stampWall(f, s.c0, s.r0, s.c1, s.r1, s.inside);
          shapes.push(s);
        }
      }
      const pouring = m.kind === "pour" || m.kind === "water";
      let poured = 0;
      let rained = 0;
      const sim = simRef.current;
      const wave = waveRef.current;
      if (wave) {
        // 浪頭經過的螃蟹會跳起來往前跑
        if (waveRising(wave)) {
          const frontCol = waveCol(f, wave, waveFront(f, wave));
          for (const crab of crabsRef.current) {
            if (crab.hurry === 0 && Math.abs(crab.col - frontCol) < 4) pokeCrab(crab, wave.dir);
          }
          if (tickCount % 20 === 0) playSound(now, 200, "bubble");
        }
        if (!stepWave(f, wave, Math.random, sim)) waveRef.current = null;
      }
      for (let k = 0; k < STEPS_PER_TICK; k++) {
        if (pouring) {
          for (const p of fingers.values()) {
            const col = xToCol(g, p.x);
            const row = yToRow(g, p.y + 6);
            poured +=
              m.kind === "water"
                ? pourWater(f, col, row, WATER_DROPS, POUR_SPREAD, Math.random, sim)
                : pourGrid(f, col, row, POUR_GRAINS, POUR_SPREAD, Math.random, sim);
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
        unionRegion(drawnRef.current, sim);
        clearRegion(scratch);
        stepRegion(f, sim, Math.random, scratch);
        clearRegion(sim);
        unionRegion(sim, scratch);
      }
      for (const s of shapes) clearWall(f, s.c0, s.r0, s.c1, s.r1, sim);
      if (poured > 0) playSound(now, 260, m.kind === "water" ? "bubble" : "sand");
      else if (rained > 0) playSound(now, 320, "bubble");

      if (weather.sunny > 0) weather.sunny--;
      for (let i = 0; i < weather.rain.length; i++) {
        if (weather.rain[i] > 0) weather.rain[i]--;
      }

      // 裝飾：腳下沒沙就往下掉；被埋住的挖出來時閃一下
      const checkHidden = tickCount % 6 === 0;
      for (const toy of toysRef.current) {
        if (stepToy(f, toy)) stepToy(f, toy);
        if (checkHidden && updateToyHidden(f, toy) === "found") {
          const size = TOY_SIZES[toy.kind];
          burst(cellX(g, toy.col), g.gridTop + (toy.row + 1 - size.height / 2) * CELL, 12);
          audioManager.chime();
        }
      }

      // 螃蟹：自己走，手指靠近就跳開
      for (const crab of crabsRef.current) {
        stepCrab(f, crab, Math.random);
        if (crab.hurry > 0 || shapes.length === 0) continue;
        const cx = cellX(g, crab.col);
        const cy = g.gridTop + (crab.row + 1) * CELL - CRAB_SIZE * 0.4;
        for (const p of fingers.values()) {
          if (Math.abs(p.x - cx) < 34 && Math.abs(p.y - cy) < 38) {
            pokeCrab(crab, p.x > cx ? -1 : 1);
            playSound(now, 200, "pop");
            break;
          }
        }
      }

      const sparkles = sparklesRef.current;
      for (let i = sparkles.length - 1; i >= 0; i--) {
        const s = sparkles[i];
        s.x += s.vx;
        s.y += s.vy;
        s.vy += 0.06;
        if (--s.life <= 0) sparkles.splice(i, 1);
      }
      tickCount++;
    };

    // ---------- 繪製 ----------
    const drawTool = (ctx: CanvasRenderingContext2D, m: Mode, p: Finger) => {
      if (m.kind === "hand") {
        ctx.fillStyle = "rgba(255,255,255,0.35)";
        ctx.strokeStyle = "rgba(255,255,255,0.8)";
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.arc(p.x, p.y, HAND_RADIUS, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
      } else if (m.kind === "pour") {
        // 桶子傾斜，桶口朝向手指位置，看起來才像在倒沙
        ctx.save();
        ctx.translate(p.x - 18, p.y - 18);
        ctx.rotate((125 * Math.PI) / 180);
        ctx.fillStyle = "#000";
        ctx.font = "44px serif";
        ctx.textAlign = "center";
        ctx.textBaseline = "middle";
        ctx.fillText("🪣", 0, 0);
        ctx.restore();
      } else if (m.kind === "water") {
        drawWateringCan(ctx, p.x, p.y);
      } else if (m.kind === "mold") {
        // 模具剖面：外側是杯壁，底緣在 p.y，凹槽沿 profile 描出（透明，看得到沙填進去）
        const tool = m.tool;
        const hw = tool.halfWidth;
        const wall = MOLD_WALL;
        const top = p.y - tool.bodyHeight;
        ctx.beginPath();
        ctx.moveTo(p.x - hw - wall, p.y);
        ctx.lineTo(p.x - hw - wall, top);
        ctx.lineTo(p.x + hw + wall, top);
        ctx.lineTo(p.x + hw + wall, p.y);
        ctx.lineTo(p.x + hw, p.y);
        for (let dx = hw; dx >= -hw; dx -= 2) {
          ctx.lineTo(p.x + dx, p.y + tool.profile(dx));
        }
        ctx.lineTo(p.x - hw, p.y);
        ctx.closePath();
        ctx.fillStyle = tool.color;
        ctx.fill();
        ctx.strokeStyle = "rgba(0,0,0,0.25)";
        ctx.lineWidth = 2;
        ctx.lineJoin = "round";
        ctx.stroke();
        // 把手
        ctx.beginPath();
        ctx.roundRect(p.x - 14, top - 18, 28, 20, 8);
        ctx.fill();
        ctx.stroke();
      }
    };

    const draw = (ctx: CanvasRenderingContext2D, g: Geometry, f: SandGrid, now: number) => {
      const { w, tableTop } = g;
      const t = now / 1000;
      const weather = weatherRef.current;
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      const backdrop = backdropRef.current;
      if (backdrop) ctx.drawImage(backdrop, 0, 0);
      ctx.setTransform(g.dpr, 0, 0, g.dpr, 0, 0);

      // 太陽和雲：點得到，所以會輕輕動，讓小朋友想去點
      const sky = skyLayout(g);
      drawSun(ctx, sky.sun.x, sky.sun.y, t, Math.min(1, weather.sunny / 40));
      sky.clouds.forEach((cloud, idx) => {
        const rain = Math.min(1, weather.rain[idx] / 30);
        const bob = Math.sin(t * 1.2 + idx * 2) * (2 + rain * 2);
        drawCloud(ctx, cloud.x, cloud.y + bob, cloud.s, rain);
      });

      // 裝飾畫在沙的後面：被沙蓋住就看不到
      for (const toy of toysRef.current) {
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
      const img = imageRef.current;
      if (img && img.px.length === f.cells.length) {
        const dirty = drawnRef.current;
        unionRegion(dirty, simRef.current);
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

      // 浪花：浪頭最上面一圈白白的泡泡
      const wave = waveRef.current;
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
      ctx.fillStyle = "#8D6E63";
      ctx.beginPath();
      ctx.roundRect(0, tableTop - 18, RIM_W, 20, 4);
      ctx.roundRect(w - RIM_W, tableTop - 18, RIM_W, 20, 4);
      ctx.fill();

      for (const crab of crabsRef.current) {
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

      const m = modeRef.current;
      for (const p of fingersRef.current.values()) drawTool(ctx, m, p);

      for (const s of sparklesRef.current) {
        drawSparkle(ctx, s.x, s.y, 3 + 4 * (s.life / SPARKLE_TICKS), s.color, s.life / 16);
      }
    };

    // 指標事件發生時立即處理，避免快速點放在同一幀內被漏掉
    processRef.current = (now: number) => {
      const g = geomRef.current;
      const f = gridRef.current;
      if (g && f) processFingers(now, g, f);
    };

    // ---------- 主迴圈 ----------
    const loop = (now: number) => {
      const canvas = canvasRef.current;
      const ctx = canvas?.getContext("2d");
      const g = geomRef.current;
      const f = gridRef.current;
      if (ctx && g && f) {
        // 切到背景再回來時不要一次補太多
        acc += Math.min(100, lastTime ? now - lastTime : TICK_MS);
        lastTime = now;
        processFingers(now, g, f);
        let ticks = 0;
        while (acc >= TICK_MS && ticks < MAX_TICKS_PER_FRAME) {
          simulate(now, g, f);
          acc -= TICK_MS;
          ticks++;
        }
        if (acc > TICK_MS) acc = 0;
        draw(ctx, g, f, now);
      }
      animRef.current = requestAnimationFrame(loop);
    };
    animRef.current = requestAnimationFrame(loop);

    return () => {
      ro.disconnect();
      if (animRef.current) cancelAnimationFrame(animRef.current);
    };
  }, [handleResize]);

  // ---------- 指標事件 ----------
  const getPos = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    return { x: e.clientX - rect.left, y: e.clientY - rect.top };
  };

  /** 點到天上的東西或螃蟹：有反應就回傳 true（這次按下不算用工具） */
  const tapSpecial = (g: Geometry, x: number, y: number) => {
    const weather = weatherRef.current;
    const sky = skyLayout(g);
    if (Math.hypot(x - sky.sun.x, y - sky.sun.y) < 50) {
      weather.sunny = SUN_TICKS;
      audioManager.chime();
      return true;
    }
    for (let i = 0; i < sky.clouds.length; i++) {
      const c = sky.clouds[i];
      if (x > c.x - 24 * c.s && x < c.x + 64 * c.s && y > c.y - 34 * c.s && y < c.y + 24 * c.s) {
        weather.rain[i] = RAIN_TICKS;
        audioManager.bubble();
        return true;
      }
    }
    for (const crab of crabsRef.current) {
      const cx = cellX(g, crab.col);
      const cy = g.gridTop + (crab.row + 1) * CELL - CRAB_SIZE * 0.4;
      if (Math.abs(x - cx) < 26 && Math.abs(y - cy) < 26) {
        pokeCrab(crab, x > cx ? -1 : 1);
        audioManager.pop();
        return true;
      }
    }
    return false;
  };

  const onPointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const g = geomRef.current;
    const f = gridRef.current;
    if (!g || !f) return;
    const { x, y } = getPos(e);
    audioManager.init();
    if (tapSpecial(g, x, y)) return;

    const m = modeRef.current;
    if (m.kind === "toy") {
      const toys = toysRef.current;
      toys.push(placeToy(f, m.toy, xToCol(g, x), yToRow(g, y), nextIdRef.current++));
      if (toys.length > MAX_TOYS) toys.shift();
      audioManager.pop();
      return;
    }
    if (m.kind === "crab") {
      const crabs = crabsRef.current;
      crabs.push(createCrab(f, xToCol(g, x), yToRow(g, y), nextIdRef.current++, Math.random));
      if (crabs.length > MAX_CRABS) crabs.shift();
      audioManager.pop();
      return;
    }

    const fingers = fingersRef.current;
    if (fingers.size >= MAX_FINGERS) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    fingers.set(e.pointerId, { x, y, procX: x, procY: y, fresh: true });
    processRef.current(performance.now());
  };

  const onPointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const p = fingersRef.current.get(e.pointerId);
    if (!p) return;
    const { x, y } = getPos(e);
    p.x = x;
    p.y = y;
    processRef.current(performance.now());
  };

  const onPointerUp = (e: React.PointerEvent<HTMLCanvasElement>) => {
    fingersRef.current.delete(e.pointerId);
  };

  /** 海浪：從沙盤的一邊打上來再退回去，每次換一邊 */
  const handleWave = () => {
    audioManager.init();
    if (!gridRef.current) return;
    // 浪還沒退完：只回應一聲，不疊第二道
    if (waveRef.current) {
      audioManager.bubble();
      return;
    }
    waveRef.current = createWave(waveDirRef.current);
    waveDirRef.current = waveDirRef.current === 1 ? -1 : 1;
    audioManager.whoosh();
  };

  const handleReset = () => {
    const f = gridRef.current;
    if (!f) return;
    const fresh = createSandGrid(f.cols, f.rows);
    gridRef.current = fresh;
    fingersRef.current.clear();
    populate(fresh);
    audioManager.whoosh();
  };

  const toolBtn = (
    key: string,
    selected: boolean,
    icon: React.ReactNode,
    label: string,
    onClick: () => void
  ) => (
    <button
      key={key}
      className={`h-12 w-full max-w-14 justify-self-center rounded-2xl flex flex-col items-center justify-center transition-all active:scale-90 ${
        selected ? "bg-amber-100 ring-2 ring-amber-400 scale-105" : "bg-gray-50"
      }`}
      onClick={onClick}
    >
      <span className="text-xl leading-none h-6 flex items-center">{icon}</span>
      <span className="text-[10px] font-bold text-gray-600 mt-0.5 whitespace-nowrap">{label}</span>
    </button>
  );

  return (
    <div className="fixed inset-0 flex flex-col bg-[#BDE3FF]">
      <div ref={wrapperRef} className="flex-1 relative min-h-0">
        <canvas
          ref={canvasRef}
          className="absolute inset-0 w-full h-full"
          style={{ touchAction: "none" }}
          onPointerDown={onPointerDown}
          onPointerMove={onPointerMove}
          onPointerUp={onPointerUp}
          onPointerCancel={onPointerUp}
        />
      </div>

      {/* 直向兩排（9 + 8 個）、橫向一排 17 個，全部看得到不用捲 */}
      <div className="shrink-0 bg-white shadow-[0_-2px_10px_rgba(0,0,0,0.1)] px-2 pt-2 pb-3">
        <div className="grid grid-cols-9 landscape:grid-cols-[repeat(17,minmax(0,1fr))] gap-1 max-w-4xl mx-auto">
          {toolBtn("hand", mode.kind === "hand", "👆", "推沙", () =>
            selectMode({ kind: "hand" })
          )}
          {toolBtn("pour", mode.kind === "pour", "🪣", "倒沙", () =>
            selectMode({ kind: "pour" })
          )}
          {toolBtn("water", mode.kind === "water", "💧", "澆水", () =>
            selectMode({ kind: "water" })
          )}
          {toolBtn("wave", false, <WaveIcon />, "海浪", handleWave)}
          {PLACEABLE_TOYS.map((t) =>
            toolBtn(
              t.kind,
              mode.kind === "toy" && mode.toy === t.kind,
              <SpriteIcon sprite={t.kind} />,
              t.label,
              () => selectMode({ kind: "toy", toy: t.kind })
            )
          )}
          {toolBtn("crab", mode.kind === "crab", <SpriteIcon sprite="crab" />, "螃蟹", () =>
            selectMode({ kind: "crab" })
          )}
          {TOOL_PROFILES.map((t) =>
            toolBtn(
              t.id,
              mode.kind === "mold" && mode.tool.id === t.id,
              t.emoji,
              t.label,
              () => selectMode({ kind: "mold", tool: t })
            )
          )}
          {toolBtn("reset", false, "🔄", "重來", handleReset)}
        </div>
      </div>
    </div>
  );
}
