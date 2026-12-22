/**
 * 動物樂團的舞台繪圖：五種佈景（靜態部分畫一次存成離屏畫布）、佈景的小動態、
 * 熱度特效（彩色聚光燈、亮燈地板）、火花。純 Canvas，不碰遊戲狀態。
 */

import type { Layout } from "@/lib/rhythm/playfield";
import type { HeatLevel } from "@/lib/rhythm/stage";

export const FONT = '"TinyTap", sans-serif';

export const LANE_COLORS = ["#4FC3F7", "#F48FB1", "#FFB74D"];
const PARTY_COLORS = ["#4FC3F7", "#F48FB1", "#FFB74D", "#AED581", "#FFF176", "#CE93D8"];

/** 固定的假亂數（同一個 i、salt 永遠同一個值），佈景上的星星、樹的位置用 */
function hash01(i: number, salt: number): number {
  const v = Math.sin(i * 12.9898 + salt * 78.233) * 43758.5453;
  return v - Math.floor(v);
}

export function starPath(ctx: CanvasRenderingContext2D, x: number, y: number, r: number) {
  ctx.beginPath();
  for (let i = 0; i < 10; i++) {
    const ang = -Math.PI / 2 + (i * Math.PI) / 5;
    const rr = i % 2 === 0 ? r : r * 0.48;
    const px = x + Math.cos(ang) * rr;
    const py = y + Math.sin(ang) * rr;
    if (i === 0) ctx.moveTo(px, py);
    else ctx.lineTo(px, py);
  }
  ctx.closePath();
}

// ---------- 佈景外觀 ----------

interface SceneLook {
  /** 天空漸層（由上到地板） */
  sky: [number, string][];
  floor: [string, string];
  curtain: string;
  curtainFold: string;
  /** 軌道區的底色 */
  field: string;
}

const LOOKS: Record<string, SceneLook> = {
  night: {
    sky: [
      [0, "#0D0B2E"],
      [1, "#3B2A7A"],
    ],
    floor: ["#A1887F", "#5D4037"],
    curtain: "#C62828",
    curtainFold: "#8E1B1B",
    field: "#1A1440",
  },
  beach: {
    sky: [
      [0, "#2E1A5E"],
      [0.5, "#C2477F"],
      [0.8, "#FF9E5E"],
      [1, "#FFD27A"],
    ],
    floor: ["#F5DDA9", "#D7AE6B"],
    curtain: "#E64A19",
    curtainFold: "#AC330F",
    field: "#22163F",
  },
  forest: {
    sky: [
      [0, "#041B24"],
      [1, "#0F4A44"],
    ],
    floor: ["#6BA33A", "#3C6E1F"],
    curtain: "#8E2443",
    curtainFold: "#641730",
    field: "#0E2230",
  },
  snow: {
    sky: [
      [0, "#06142E"],
      [1, "#16476B"],
    ],
    floor: ["#E6F6FF", "#8CCBEA"],
    curtain: "#1565C0",
    curtainFold: "#0D478A",
    field: "#0F1D3D",
  },
  space: {
    sky: [
      [0, "#02020F"],
      [1, "#1B1250"],
    ],
    floor: ["#B0BEC5", "#546E7A"],
    curtain: "#5E35B1",
    curtainFold: "#40237D",
    field: "#120E33",
  },
};

const lookOf = (scene: string): SceneLook => LOOKS[scene] ?? LOOKS.night;

export function fieldColor(scene: string): string {
  return lookOf(scene).field;
}

function pine(ctx: CanvasRenderingContext2D, x: number, baseY: number, h: number, color: string) {
  const w = h * 0.5;
  ctx.fillStyle = color;
  for (let k = 0; k < 3; k++) {
    const top = baseY - h + (k * h) / 4.2;
    const half = (w / 2) * (0.55 + k * 0.225);
    ctx.beginPath();
    ctx.moveTo(x, top);
    ctx.lineTo(x + half, top + h * 0.5);
    ctx.lineTo(x - half, top + h * 0.5);
    ctx.closePath();
    ctx.fill();
  }
}

function palm(ctx: CanvasRenderingContext2D, x: number, baseY: number, h: number, lean: number) {
  const topX = x + lean * h * 0.35;
  const topY = baseY - h;
  ctx.strokeStyle = "#2B1640";
  ctx.lineCap = "round";
  ctx.lineWidth = Math.max(4, h * 0.07);
  ctx.beginPath();
  ctx.moveTo(x, baseY);
  ctx.quadraticCurveTo(x + lean * h * 0.05, baseY - h * 0.55, topX, topY);
  ctx.stroke();
  ctx.fillStyle = "#2B1640";
  for (let k = 0; k < 6; k++) {
    const ang = -Math.PI * 0.95 + (k * Math.PI * 0.9) / 5;
    const len = h * 0.42;
    const ex = topX + Math.cos(ang) * len;
    const ey = topY + Math.sin(ang) * len * 0.6 + len * 0.28;
    ctx.beginPath();
    ctx.moveTo(topX, topY);
    ctx.quadraticCurveTo(topX + Math.cos(ang) * len * 0.6, topY + Math.sin(ang) * len * 0.9, ex, ey);
    ctx.quadraticCurveTo(topX + Math.cos(ang) * len * 0.45, topY + Math.sin(ang) * len * 0.35, topX, topY);
    ctx.fill();
  }
}

/** 每種佈景自己的遠景（天空以上、地板以下之外的東西） */
function paintBackdrop(ctx: CanvasRenderingContext2D, scene: string, L: Layout) {
  const { x, y, w } = L.stage;
  const floorY = L.floorY;
  const skyH = floorY - y;

  const dots = (count: number, salt: number, maxY: number, alpha: number) => {
    ctx.fillStyle = "#FFFDE7";
    ctx.globalAlpha = alpha;
    for (let i = 0; i < count; i++) {
      ctx.beginPath();
      ctx.arc(x + hash01(i, salt) * w, y + hash01(i, salt + 1) * maxY, 0.7 + hash01(i, salt + 2) * 1.3, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;
  };

  if (scene === "beach") {
    dots(14, 3, skyH * 0.35, 0.5);
    const horizon = floorY - skyH * 0.2;
    const cx = x + w / 2;
    const sunR = Math.min(56, w * 0.15);
    const glow = ctx.createRadialGradient(cx, horizon, sunR * 0.4, cx, horizon, sunR * 2.4);
    glow.addColorStop(0, "rgba(255,243,176,0.7)");
    glow.addColorStop(1, "rgba(255,243,176,0)");
    ctx.fillStyle = glow;
    ctx.fillRect(x, horizon - sunR * 2.4, w, sunR * 2.4);
    ctx.fillStyle = "#FFF3B0";
    ctx.beginPath();
    ctx.arc(cx, horizon, sunR, Math.PI, 0);
    ctx.fill();
    const sea = ctx.createLinearGradient(0, horizon, 0, floorY);
    sea.addColorStop(0, "#5B6BB5");
    sea.addColorStop(1, "#2A3572");
    ctx.fillStyle = sea;
    ctx.fillRect(x, horizon, w, floorY - horizon);
    ctx.fillStyle = "rgba(255,227,150,0.45)";
    for (let k = 0; k < 4; k++) {
      const yy = horizon + 3 + k * ((floorY - horizon) / 4.5);
      const half = sunR * (0.9 - k * 0.15);
      ctx.fillRect(cx - half, yy, half * 2, 2);
    }
    palm(ctx, x + w * 0.19, floorY, skyH * 0.55, 1);
    palm(ctx, x + w * 0.84, floorY, skyH * 0.45, -1);
  } else if (scene === "forest") {
    dots(22, 5, skyH * 0.5, 0.45);
    const mx = x + w * 0.76;
    const my = y + Math.min(96, skyH * 0.36);
    const glow = ctx.createRadialGradient(mx, my, 8, mx, my, 60);
    glow.addColorStop(0, "rgba(255,253,231,0.45)");
    glow.addColorStop(1, "rgba(255,253,231,0)");
    ctx.fillStyle = glow;
    ctx.fillRect(mx - 60, my - 60, 120, 120);
    ctx.fillStyle = "#FFFDE7";
    ctx.beginPath();
    ctx.arc(mx, my, 20, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = "#0B3A33";
    ctx.beginPath();
    ctx.moveTo(x, floorY);
    for (let i = 0; i <= 20; i++) {
      const px = x + (w * i) / 20;
      ctx.lineTo(px, floorY - skyH * (0.2 + 0.07 * Math.sin(i * 0.9) + 0.04 * Math.sin(i * 2.3)));
    }
    ctx.lineTo(x + w, floorY);
    ctx.closePath();
    ctx.fill();
    const back = Math.max(6, Math.round(w / 46));
    for (let i = 0; i < back; i++) {
      pine(ctx, x + ((i + 0.5) / back) * w, floorY, skyH * (0.32 + hash01(i, 7) * 0.16), "#082C28");
    }
    const front = Math.max(4, Math.round(w / 90));
    for (let i = 0; i < front; i++) {
      pine(ctx, x + ((i + hash01(i, 9) * 0.6) / front) * w, floorY, skyH * (0.42 + hash01(i, 11) * 0.2), "#051F1C");
    }
  } else if (scene === "snow") {
    dots(26, 13, skyH * 0.6, 0.5);
    const peaks = Math.max(3, Math.round(w / 150));
    for (let i = 0; i < peaks; i++) {
      const px = x + ((i + 0.5) / peaks) * w;
      const ph = skyH * (0.34 + hash01(i, 15) * 0.16);
      const half = ph * 0.9;
      ctx.fillStyle = "#27507A";
      ctx.beginPath();
      ctx.moveTo(px, floorY - ph);
      ctx.lineTo(px + half, floorY);
      ctx.lineTo(px - half, floorY);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = "#DCEFFB";
      ctx.beginPath();
      ctx.moveTo(px, floorY - ph);
      ctx.lineTo(px + half * 0.3, floorY - ph * 0.7);
      ctx.lineTo(px + half * 0.08, floorY - ph * 0.76);
      ctx.lineTo(px - half * 0.12, floorY - ph * 0.66);
      ctx.lineTo(px - half * 0.3, floorY - ph * 0.7);
      ctx.closePath();
      ctx.fill();
    }
    ctx.fillStyle = "#CFE8F7";
    for (let i = 0; i < 3; i++) {
      ctx.beginPath();
      ctx.ellipse(x + w * (0.15 + i * 0.35), floorY + 6, w * 0.3, skyH * 0.1, 0, Math.PI, 0);
      ctx.fill();
    }
    pine(ctx, x + w * 0.2, floorY, skyH * 0.3, "#3E7C8F");
    pine(ctx, x + w * 0.83, floorY, skyH * 0.36, "#3E7C8F");
  } else if (scene === "space") {
    dots(60, 17, skyH, 0.6);
    const px = x + w * 0.76;
    const py = y + Math.min(104, skyH * 0.4);
    ctx.strokeStyle = "#FFE0B2";
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.ellipse(px, py, 40, 10, -0.35, 0, Math.PI * 2);
    ctx.stroke();
    ctx.fillStyle = "#F6B26B";
    ctx.beginPath();
    ctx.arc(px, py, 22, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = "rgba(180,95,6,0.35)";
    ctx.fillRect(px - 20, py - 6, 40, 4);
    ctx.fillRect(px - 17, py + 6, 34, 3);
    ctx.strokeStyle = "#FFE0B2";
    ctx.beginPath();
    ctx.ellipse(px, py, 40, 10, -0.35, 0.1, Math.PI - 0.1);
    ctx.stroke();
    ctx.fillStyle = "#64B5F6";
    ctx.beginPath();
    ctx.arc(x + w * 0.2, y + Math.min(128, skyH * 0.5), 11, 0, Math.PI * 2);
    ctx.fill();
    // 月球表面
    ctx.fillStyle = "#6D6A8F";
    ctx.beginPath();
    ctx.ellipse(x + w / 2, floorY + skyH * 0.5, w * 0.75, skyH * 0.68, 0, Math.PI, 0);
    ctx.fill();
    ctx.fillStyle = "#56537A";
    for (let i = 0; i < 5; i++) {
      ctx.beginPath();
      ctx.ellipse(x + w * (0.14 + i * 0.18), floorY - skyH * (0.05 + hash01(i, 19) * 0.07), 12, 4, 0, 0, Math.PI * 2);
      ctx.fill();
    }
  } else {
    dots(30, 1, skyH - 48, 0.5);
    // 彎月
    const mx = x + w * 0.34;
    const my = y + Math.max(100, skyH * 0.42);
    ctx.fillStyle = "#FFF59D";
    ctx.beginPath();
    ctx.arc(mx, my, 20, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = "#1C1650";
    ctx.beginPath();
    ctx.arc(mx + 8, my - 6, 18, 0, Math.PI * 2);
    ctx.fill();
  }
}

/** 佈景裡不會動的部分：天空、遠景、白色聚光燈、地板、布幕。畫在以整個畫面為座標的 ctx 上 */
export function paintStage(ctx: CanvasRenderingContext2D, scene: string, L: Layout) {
  const look = lookOf(scene);
  const { x, y, w, h } = L.stage;
  const floorY = L.floorY;
  const bottom = y + h;

  const sky = ctx.createLinearGradient(0, y, 0, floorY);
  for (const [stop, color] of look.sky) sky.addColorStop(stop, color);
  ctx.fillStyle = sky;
  ctx.fillRect(x, y, w, floorY - y);

  paintBackdrop(ctx, scene, L);

  // 每隻動物頭上的白色聚光燈
  const coneTop = Math.max(y + 40, L.animalY - 260);
  const half = Math.min(L.laneW, w / L.animalX.length) * 0.42;
  for (const ax of L.animalX) {
    const grad = ctx.createLinearGradient(0, coneTop, 0, floorY);
    grad.addColorStop(0, "rgba(255,255,220,0)");
    grad.addColorStop(1, "rgba(255,255,220,0.18)");
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.moveTo(ax - 8, coneTop);
    ctx.lineTo(ax + 8, coneTop);
    ctx.lineTo(ax + half, floorY + 8);
    ctx.lineTo(ax - half, floorY + 8);
    ctx.closePath();
    ctx.fill();
  }

  const floor = ctx.createLinearGradient(0, floorY, 0, bottom);
  floor.addColorStop(0, look.floor[0]);
  floor.addColorStop(1, look.floor[1]);
  ctx.fillStyle = floor;
  ctx.fillRect(x, floorY, w, bottom - floorY);
  ctx.fillStyle = "rgba(255,255,255,0.25)";
  ctx.fillRect(x, floorY, w, 2);

  // 兩側布幕
  for (const side of [0, 1]) {
    const x0 = side === 0 ? x : x + w;
    const dir = side === 0 ? 1 : -1;
    ctx.fillStyle = look.curtain;
    ctx.beginPath();
    ctx.moveTo(x0, y);
    ctx.lineTo(x0 + dir * 46, y);
    ctx.quadraticCurveTo(x0 + dir * 18, y + (floorY - y) * 0.55, x0 + dir * 30, floorY);
    ctx.lineTo(x0, floorY);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = look.curtainFold;
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(x0 + dir * 22, y);
    ctx.quadraticCurveTo(x0 + dir * 6, y + (floorY - y) * 0.55, x0 + dir * 13, floorY);
    ctx.stroke();
  }
}

/** 軌道區不會動的部分：底色、每軌的漸層、分隔線、判定線 */
export function paintField(ctx: CanvasRenderingContext2D, scene: string, L: Layout, h: number) {
  const { lanesLeft, lanesW, laneW, fieldTop, lineY } = L;
  ctx.fillStyle = lookOf(scene).field;
  ctx.fillRect(lanesLeft, fieldTop, lanesW, h - fieldTop);
  const lanes = Math.round(lanesW / laneW);
  for (let lane = 0; lane < lanes; lane++) {
    const grad = ctx.createLinearGradient(0, fieldTop, 0, h);
    grad.addColorStop(0, "rgba(255,255,255,0.03)");
    grad.addColorStop(1, `${LANE_COLORS[lane % LANE_COLORS.length]}55`);
    ctx.fillStyle = grad;
    ctx.fillRect(lanesLeft + lane * laneW, fieldTop, laneW, h - fieldTop);
  }
  ctx.strokeStyle = "rgba(255,255,255,0.12)";
  ctx.lineWidth = 2;
  for (let i = 0; i <= lanes; i++) {
    const x = lanesLeft + i * laneW;
    ctx.beginPath();
    ctx.moveTo(x, fieldTop);
    ctx.lineTo(x, h);
    ctx.stroke();
  }
  ctx.fillStyle = "rgba(255,255,255,0.12)";
  ctx.fillRect(lanesLeft, lineY - 9, lanesW, 18);
  ctx.fillStyle = "rgba(255,255,255,0.9)";
  ctx.fillRect(lanesLeft, lineY - 2, lanesW, 4);
}

/** 佈景裡會動的小東西：閃爍的星星、海面波光、螢火蟲、極光與雪、流星 */
export function drawSceneFx(ctx: CanvasRenderingContext2D, scene: string, L: Layout, time: number) {
  const { x, y, w } = L.stage;
  const floorY = L.floorY;
  const skyH = floorY - y;

  const twinkles = (count: number, salt: number, maxY: number) => {
    ctx.fillStyle = "#FFFDE7";
    for (let i = 0; i < count; i++) {
      ctx.globalAlpha = 0.45 + 0.45 * Math.sin(time * 2 + i * 1.7);
      ctx.beginPath();
      ctx.arc(x + hash01(i, salt) * w, y + hash01(i, salt + 1) * maxY, 1.2 + hash01(i, salt + 2) * 1.2, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;
  };

  if (scene === "beach") {
    const horizon = floorY - skyH * 0.2;
    ctx.fillStyle = "#FFE9B0";
    for (let i = 0; i < 9; i++) {
      const drift = (time * (8 + hash01(i, 21) * 10) + hash01(i, 22) * w) % w;
      ctx.globalAlpha = 0.25 + 0.3 * Math.abs(Math.sin(time * 1.3 + i));
      ctx.fillRect(x + drift, horizon + 4 + hash01(i, 23) * (floorY - horizon - 8), 14, 2);
    }
    ctx.globalAlpha = 1;
  } else if (scene === "forest") {
    for (let i = 0; i < 14; i++) {
      const fx = x + hash01(i, 31) * w + Math.sin(time * 0.6 + i * 2.1) * 18;
      const fy = floorY - skyH * (0.08 + hash01(i, 32) * 0.5) + Math.cos(time * 0.8 + i) * 10;
      const blink = 0.5 + 0.5 * Math.sin(time * 2.4 + i * 1.3);
      ctx.globalAlpha = 0.18 * blink;
      ctx.fillStyle = "#E6FF8A";
      ctx.beginPath();
      ctx.arc(fx, fy, 6, 0, Math.PI * 2);
      ctx.fill();
      ctx.globalAlpha = 0.3 + 0.7 * blink;
      ctx.beginPath();
      ctx.arc(fx, fy, 2, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;
  } else if (scene === "snow") {
    // 極光：兩條慢慢擺動的光帶
    const bands = ["#69F0AE", "#B388FF"];
    bands.forEach((color, b) => {
      const baseY = y + skyH * (0.2 + b * 0.13);
      const thick = skyH * 0.13;
      ctx.globalAlpha = 0.2 + 0.08 * Math.sin(time * 0.7 + b * 2);
      ctx.fillStyle = color;
      ctx.beginPath();
      for (let i = 0; i <= 12; i++) {
        const px = x + (w * i) / 12;
        const py = baseY + Math.sin(i * 0.7 + time * 0.5 + b * 1.9) * skyH * 0.05;
        if (i === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      }
      for (let i = 12; i >= 0; i--) {
        const px = x + (w * i) / 12;
        ctx.lineTo(px, baseY + thick + Math.sin(i * 0.5 + time * 0.4 + b) * skyH * 0.04);
      }
      ctx.closePath();
      ctx.fill();
    });
    ctx.fillStyle = "#FFFFFF";
    for (let i = 0; i < 22; i++) {
      const fall = (time * (18 + hash01(i, 41) * 22) + hash01(i, 42) * skyH) % skyH;
      ctx.globalAlpha = 0.5 + hash01(i, 43) * 0.4;
      ctx.beginPath();
      ctx.arc(x + hash01(i, 44) * w + Math.sin(time + i) * 8, y + fall, 1.2 + hash01(i, 45) * 1.6, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;
  } else if (scene === "space") {
    twinkles(12, 51, skyH * 0.8);
    // 每 5 秒一顆流星
    const cycle = Math.floor(time / 5);
    const k = (time - cycle * 5) / 0.9;
    if (k < 1) {
      const sx = x + w * (0.2 + hash01(cycle, 53) * 0.5) + k * w * 0.3;
      const sy = y + skyH * (0.12 + hash01(cycle, 54) * 0.25) + k * skyH * 0.2;
      ctx.globalAlpha = Math.sin(k * Math.PI);
      ctx.strokeStyle = "#FFFFFF";
      ctx.lineWidth = 2;
      ctx.lineCap = "round";
      ctx.beginPath();
      ctx.moveTo(sx, sy);
      ctx.lineTo(sx - 26, sy - 17);
      ctx.stroke();
      ctx.globalAlpha = 1;
    }
  } else {
    twinkles(12, 61, skyH - 48);
  }
}

/**
 * 熱度特效（畫在佈景上、動物後面）。
 * 1 級：彩色聚光燈左右擺；2 級以上：地板跟著拍子亮燈。
 * beat 是從第一顆音符起算的拍數（可以是小數）。
 */
export function drawHeatFx(
  ctx: CanvasRenderingContext2D,
  L: Layout,
  level: HeatLevel,
  time: number,
  beat: number
) {
  if (level < 1) return;
  const { x, y, w, h } = L.stage;
  const floorY = L.floorY;
  const coneTop = Math.max(y + 24, L.animalY - 280);
  const half = Math.min(L.laneW, w / L.animalX.length) * 0.46;
  const swing = level >= 2 ? 34 : 20;

  L.animalX.forEach((ax, i) => {
    const sway = Math.sin(time * (1.4 + level * 0.3) + i * 2.1) * swing;
    ctx.globalAlpha = 0.14 + level * 0.05;
    ctx.fillStyle = PARTY_COLORS[(i + (level >= 3 ? Math.floor(Math.max(0, beat)) : 0)) % PARTY_COLORS.length];
    ctx.beginPath();
    ctx.moveTo(ax + sway - 6, coneTop);
    ctx.lineTo(ax + sway + 6, coneTop);
    ctx.lineTo(ax + half, floorY + 8);
    ctx.lineTo(ax - half, floorY + 8);
    ctx.closePath();
    ctx.fill();
  });

  if (level >= 2) {
    const tiles = Math.max(4, Math.round(w / 56));
    const tw = w / tiles;
    const beatIdx = Math.floor(Math.max(0, beat));
    const pulse = Math.pow(1 - (Math.max(0, beat) - beatIdx), 2);
    for (let i = 0; i < tiles; i++) {
      const lit = (i + beatIdx) % 3 === 0;
      ctx.globalAlpha = lit ? 0.3 + 0.45 * pulse : 0.12;
      ctx.fillStyle = PARTY_COLORS[(i + beatIdx) % PARTY_COLORS.length];
      ctx.fillRect(x + i * tw + 1, floorY + 3, tw - 2, y + h - floorY - 3);
    }
  }
  ctx.globalAlpha = 1;
}

// ---------- 火花（煙火、彩帶） ----------

export interface Spark {
  x: number;
  y: number;
  vx: number;
  vy: number;
  age: number;
  life: number;
  size: number;
  color: string;
  /** true = 彩帶（方塊、落得慢）；false = 煙火的光點 */
  confetti: boolean;
}

export const MAX_SPARKS = 140;

/** 在 (x, y) 放一發煙火 */
export function burstFirework(sparks: Spark[], x: number, y: number, seed: number) {
  const color = PARTY_COLORS[Math.floor(hash01(seed, 71) * PARTY_COLORS.length)];
  const count = 14;
  for (let i = 0; i < count && sparks.length < MAX_SPARKS; i++) {
    const ang = (i / count) * Math.PI * 2 + hash01(seed, 72);
    const speed = 70 + hash01(seed * 31 + i, 73) * 50;
    sparks.push({
      x,
      y,
      vx: Math.cos(ang) * speed,
      vy: Math.sin(ang) * speed,
      age: 0,
      life: 0.9,
      size: 3,
      color,
      confetti: false,
    });
  }
}

/** 打中的星星在線上碎開 */
export function burstHit(sparks: Spark[], x: number, y: number, color: string, count: number, seed: number) {
  for (let i = 0; i < count && sparks.length < MAX_SPARKS; i++) {
    const ang = -Math.PI * (0.08 + 0.84 * hash01(seed * 13 + i, 91));
    const speed = 130 + hash01(seed * 13 + i, 92) * 170;
    sparks.push({
      x,
      y,
      vx: Math.cos(ang) * speed,
      vy: Math.sin(ang) * speed,
      age: 0,
      life: 0.45,
      size: 4,
      color: i % 3 === 0 ? "#FFFFFF" : color,
      confetti: false,
    });
  }
}

/** 從舞台上方灑彩帶 */
export function dropConfetti(sparks: Spark[], L: Layout, count: number, seed: number) {
  const { x, y, w } = L.stage;
  for (let i = 0; i < count && sparks.length < MAX_SPARKS; i++) {
    const r = hash01(seed * 17 + i, 81);
    sparks.push({
      x: x + 40 + r * Math.max(10, w - 80),
      y: y + 40 + hash01(seed * 17 + i, 82) * 30,
      vx: (hash01(seed * 17 + i, 83) - 0.5) * 60,
      vy: 30 + hash01(seed * 17 + i, 84) * 50,
      age: 0,
      life: 1.6,
      size: 5,
      color: PARTY_COLORS[i % PARTY_COLORS.length],
      confetti: true,
    });
  }
}

/** 原地更新並移除過期的火花（不配置新陣列） */
export function updateSparks(sparks: Spark[], dt: number) {
  let keep = 0;
  for (const s of sparks) {
    s.age += dt;
    if (s.age >= s.life) continue;
    s.vy += (s.confetti ? 60 : 90) * dt;
    s.x += s.vx * dt;
    s.y += s.vy * dt;
    sparks[keep++] = s;
  }
  sparks.length = keep;
}

export function drawSparks(ctx: CanvasRenderingContext2D, sparks: Spark[]) {
  for (const s of sparks) {
    ctx.globalAlpha = Math.max(0, 1 - s.age / s.life);
    ctx.fillStyle = s.color;
    if (s.confetti) {
      const wob = Math.sin(s.age * 9 + s.x) * s.size * 0.5;
      ctx.fillRect(s.x - s.size / 2, s.y - s.size / 2, s.size, s.size * 0.6 + wob * 0.3);
    } else {
      ctx.beginPath();
      ctx.arc(s.x, s.y, s.size, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  ctx.globalAlpha = 1;
}
