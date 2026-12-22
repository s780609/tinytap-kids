/**
 * 小精靈純 canvas 繪圖（不含 React）。
 * u = 每格幾個裝置像素；模擬裡的座標是格子中心（整數），畫的時候 +0.5。
 */
import { COLS, DX, DY, FRUIT_TILE, HOUSE_EXIT, ROWS, charAt } from "@/lib/pacman/maze";
import type { Dir, Maze } from "@/lib/pacman/maze";
import { BONUS_PERFECT, MAGNET_RANGE } from "@/lib/pacman/levels";
import type { FruitKind, ItemKind } from "@/lib/pacman/levels";
import { DYING_FREEZE, DYING_TICKS, FLASH_TICKS, ITEM_BLINK_TICKS, ghostPos, isFrozen, plannedTurn, posOf } from "@/lib/pacman/sim";
import type { GameState, Ghost, GhostId } from "@/lib/pacman/sim";

type Ctx = CanvasRenderingContext2D;

/** 水果與獎品：r 是半徑，自己畫才不會每台手機長得不一樣 */
export function drawFruit(ctx: Ctx, kind: FruitKind, cx: number, cy: number, r: number): void {
  const blob = (color: string, x: number, y: number, rx: number, ry = rx) => {
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.ellipse(x, y, rx, ry, 0, 0, Math.PI * 2);
    ctx.fill();
  };
  const shape = (color: string, pts: readonly number[]) => {
    ctx.fillStyle = color;
    ctx.beginPath();
    for (let i = 0; i < pts.length; i += 2) ctx.lineTo(pts[i], pts[i + 1]);
    ctx.closePath();
    ctx.fill();
  };
  const line = (color: string, width: number, pts: readonly number[]) => {
    ctx.strokeStyle = color;
    ctx.lineWidth = width;
    ctx.beginPath();
    for (let i = 0; i < pts.length; i += 2) ctx.lineTo(pts[i], pts[i + 1]);
    ctx.stroke();
  };
  ctx.save();
  ctx.translate(cx, cy);
  ctx.scale(r / 10, r / 10);
  ctx.lineCap = "round";
  ctx.lineJoin = "round";
  switch (kind) {
    case "cherry":
      line("#7BC96F", 1.6, [-4, 3, 4, -8, 5, 4]);
      blob("#E8353F", -4.5, 4.5, 4.5);
      blob("#E8353F", 5, 5, 4.5);
      blob("#FFB3B8", -6, 3, 1.3);
      blob("#FFB3B8", 3.5, 3.5, 1.3);
      break;
    case "strawberry":
      ctx.fillStyle = "#EF4358";
      ctx.beginPath();
      ctx.moveTo(0, 9);
      ctx.bezierCurveTo(-13, -1, -7, -8, 0, -5);
      ctx.bezierCurveTo(7, -8, 13, -1, 0, 9);
      ctx.fill();
      shape("#5DBB55", [-6, -7, 0, -4, 6, -7, 1, -9]);
      for (const [x, y] of [[-4, -1], [0, 1], [4, -1], [-2, 4], [2, 4]]) blob("#FFE08A", x, y, 0.9);
      break;
    case "orange":
      blob("#FF9A2E", 0, 1, 8.5);
      blob("#FFC37A", -3, -2, 2);
      blob("#5DBB55", 3, -7.5, 3.5, 1.8);
      break;
    case "apple":
      blob("#E8353F", -3, 1.5, 5.5, 7);
      blob("#E8353F", 3, 1.5, 5.5, 7);
      line("#8A5A34", 1.6, [0, -4, 1, -9]);
      blob("#5DBB55", 4.5, -7.5, 3, 1.6);
      blob("#FFB3B8", -4.5, -1.5, 1.6);
      break;
    case "melon":
      blob("#6CC46A", 0, 1, 9);
      line("#D9F5C0", 1.2, [-7, -2, 0, 0, 7, -2]);
      line("#D9F5C0", 1.2, [-7, 5, 0, 4, 7, 5]);
      line("#D9F5C0", 1.2, [0, -7, 0, 9]);
      line("#4A8F49", 1.8, [-2.5, -9, 2.5, -9, 0, -9, 0, -7.5]);
      break;
    case "rocket":
      shape("#FF6B6B", [-7, 7, -3, 0, 3, 0, 7, 7]);
      shape("#FFB52E", [-2.5, 6, 0, 10, 2.5, 6]);
      blob("#EDF1FB", 0, -1, 4, 8);
      blob("#3D8BFD", 0, -2.5, 1.9);
      break;
    case "bell":
      ctx.fillStyle = "#FFCA3A";
      ctx.beginPath();
      ctx.moveTo(-8, 5);
      ctx.bezierCurveTo(-4, 1, -7, -8, 0, -8);
      ctx.bezierCurveTo(7, -8, 4, 1, 8, 5);
      ctx.closePath();
      ctx.fill();
      blob("#DB9E10", 0, 7, 2.2);
      blob("#FFF0B8", -2.5, -3, 1.3, 2);
      break;
    case "key":
      ctx.strokeStyle = "#7FD6FF";
      ctx.lineWidth = 2.6;
      ctx.beginPath();
      ctx.arc(0, -5, 3.6, 0, Math.PI * 2);
      ctx.stroke();
      line("#7FD6FF", 2.6, [0, -1, 0, 8.5, 4, 8.5, 0, 8.5, 0, 4.5, 3.2, 4.5]);
      break;
  }
  ctx.restore();
}

export const ITEM_INFO: Record<ItemKind, { label: string; color: string }> = {
  speed: { label: "加速鞋", color: "#FFD23F" },
  freeze: { label: "冰凍", color: "#8FE3FF" },
  magnet: { label: "磁鐵", color: "#FF6B6B" },
};

const C = {
  wallFlash: "#FFFFFF",
  pac: "#FFE600",
  frightBody: "#2337FF",
  frightFace: "#FFB8AE",
  flashBody: "#F5F5F5",
  flashFace: "#FF2A2A",
  iceBody: "#CDF3FF",
  iceEdge: "#FFFFFF",
  eyeWhite: "#FFFFFF",
  pupil: "#1A2BD6",
  popup: "#00FFFF",
  ready: "#FFE600",
};

const GHOST_COLOR: Record<GhostId, string> = {
  red: "#FF2A2A",
  pink: "#FFB8FF",
  cyan: "#00F0FF",
  orange: "#FFB852",
};

// ───────── 迷宮（每張迷宮、每種大小畫一次存在離屏 canvas） ─────────

/** 牆線離格子邊緣多遠（格） */
const INSET = 0.32;

type Seg = [number, number, number, number];
type Corner = { ax: number; ay: number; px: number; py: number; bx: number; by: number };
type WallShapes = { segs: Seg[]; corners: Corner[] };

/** 牆邊線段與內凹轉角（格座標） */
function buildWallShapes(m: Maze): WallShapes {
  const isWall = (c: number, r: number) => charAt(m, c, r) === "#";
  /** 牆的這一側要不要畫線：迷宮範圍外和 _ 都不畫 */
  const isSpace = (c: number, r: number) => {
    if (c < 0 || c >= COLS || r < 0 || r >= ROWS) return false;
    const ch = m.rows[r][c];
    return ch !== "#" && ch !== "_";
  };
  const segs: Seg[] = [];
  const corners: Corner[] = [];
  const i = INSET;
  for (let r = 0; r < ROWS; r++) {
    for (let c = 0; c < COLS; c++) {
      if (!isWall(c, r)) continue;
      const L = isSpace(c - 1, r);
      const R = isSpace(c + 1, r);
      const U = isSpace(c, r - 1);
      const D = isSpace(c, r + 1);
      const x0 = c + (L ? i : 0);
      const x1 = c + 1 - (R ? i : 0);
      const y0 = r + (U ? i : 0);
      const y1 = r + 1 - (D ? i : 0);
      if (U) segs.push([x0, r + i, x1, r + i]);
      if (D) segs.push([x0, r + 1 - i, x1, r + 1 - i]);
      if (L) segs.push([c + i, y0, c + i, y1]);
      if (R) segs.push([c + 1 - i, y0, c + 1 - i, y1]);
      for (const dx of [-1, 1]) {
        for (const dy of [-1, 1]) {
          if (isSpace(c + dx, r) || isSpace(c, r + dy) || !isSpace(c + dx, r + dy)) continue;
          const px = c + (dx < 0 ? i : 1 - i);
          const py = r + (dy < 0 ? i : 1 - i);
          corners.push({ ax: c + (dx < 0 ? 0 : 1), ay: py, px, py, bx: px, by: r + (dy < 0 ? 0 : 1) });
        }
      }
    }
  }
  return { segs, corners };
}

const wallCache = new Map<string, WallShapes>();
function wallsOf(m: Maze): WallShapes {
  let w = wallCache.get(m.def.id);
  if (!w) {
    w = buildWallShapes(m);
    wallCache.set(m.def.id, w);
  }
  return w;
}

export interface RenderCache {
  maze: HTMLCanvasElement | null;
  flash: HTMLCanvasElement | null;
  /** 目前快取的是哪一張迷宮、多大 */
  key: string;
}

export function createRenderCache(): RenderCache {
  return { maze: null, flash: null, key: "" };
}

function drawMaze(m: Maze, u: number, color: string): HTMLCanvasElement {
  const c = document.createElement("canvas");
  c.width = COLS * u;
  c.height = ROWS * u;
  const ctx = c.getContext("2d");
  if (!ctx) return c;
  const walls = wallsOf(m);
  ctx.strokeStyle = color;
  ctx.lineWidth = Math.max(1.5, u * 0.14);
  ctx.lineCap = "round";
  ctx.lineJoin = "round";
  ctx.beginPath();
  for (const [x0, y0, x1, y1] of walls.segs) {
    ctx.moveTo(x0 * u, y0 * u);
    ctx.lineTo(x1 * u, y1 * u);
  }
  for (const k of walls.corners) {
    ctx.moveTo(k.ax * u, k.ay * u);
    ctx.arcTo(k.px * u, k.py * u, k.bx * u, k.by * u, INSET * u);
    ctx.lineTo(k.bx * u, k.by * u);
  }
  ctx.stroke();
  // 鬼屋門
  ctx.fillStyle = m.def.theme.door;
  for (let r = 0; r < ROWS; r++) {
    const col = m.rows[r].indexOf("-");
    if (col >= 0) ctx.fillRect(col * u, (r + 0.42) * u, u, Math.max(2, u * 0.16));
  }
  return c;
}

// ───────── 小東西 ─────────

/** 四角星：r 外半徑、k 內縮比例 */
function star(ctx: Ctx, cx: number, cy: number, r: number, k: number, rot: number): void {
  ctx.beginPath();
  for (let i = 0; i < 8; i++) {
    const a = rot + (i * Math.PI) / 4;
    const rr = i % 2 === 0 ? r : r * k;
    if (i === 0) ctx.moveTo(cx + Math.cos(a) * rr, cy + Math.sin(a) * rr);
    else ctx.lineTo(cx + Math.cos(a) * rr, cy + Math.sin(a) * rr);
  }
  ctx.closePath();
  ctx.fill();
}

/** 道具圖示（原創造型）：r = 半徑 */
export function drawItemIcon(ctx: Ctx, kind: ItemKind, cx: number, cy: number, r: number): void {
  const color = ITEM_INFO[kind].color;
  ctx.save();
  ctx.lineCap = "round";
  ctx.lineJoin = "round";
  switch (kind) {
    case "speed": {
      // 閃電
      ctx.fillStyle = color;
      ctx.beginPath();
      ctx.moveTo(cx + r * 0.25, cy - r);
      ctx.lineTo(cx - r * 0.55, cy + r * 0.12);
      ctx.lineTo(cx - r * 0.02, cy + r * 0.12);
      ctx.lineTo(cx - r * 0.25, cy + r);
      ctx.lineTo(cx + r * 0.55, cy - r * 0.15);
      ctx.lineTo(cx + r * 0.02, cy - r * 0.15);
      ctx.closePath();
      ctx.fill();
      break;
    }
    case "freeze": {
      // 雪花：三條線加小叉
      ctx.strokeStyle = color;
      ctx.lineWidth = Math.max(1.5, r * 0.22);
      ctx.beginPath();
      for (let i = 0; i < 3; i++) {
        const a = (i * Math.PI) / 3 + Math.PI / 2;
        const dx = Math.cos(a) * r;
        const dy = Math.sin(a) * r;
        ctx.moveTo(cx - dx, cy - dy);
        ctx.lineTo(cx + dx, cy + dy);
        for (const sgn of [-1, 1]) {
          const bx = cx + sgn * dx * 0.6;
          const by = cy + sgn * dy * 0.6;
          for (const t of [-1, 1]) {
            const b = a + t * 0.7 + (sgn < 0 ? Math.PI : 0);
            ctx.moveTo(bx, by);
            ctx.lineTo(bx + Math.cos(b) * r * 0.35, by + Math.sin(b) * r * 0.35);
          }
        }
      }
      ctx.stroke();
      break;
    }
    case "magnet": {
      // 馬蹄形磁鐵，開口朝上
      const w = Math.max(2, r * 0.42);
      ctx.strokeStyle = color;
      ctx.lineWidth = w;
      ctx.lineCap = "butt";
      ctx.beginPath();
      ctx.moveTo(cx - r * 0.6, cy - r * 0.45);
      ctx.lineTo(cx - r * 0.6, cy + r * 0.05);
      ctx.arc(cx, cy + r * 0.05, r * 0.6, Math.PI, 0, true);
      ctx.lineTo(cx + r * 0.6, cy - r * 0.45);
      ctx.stroke();
      ctx.fillStyle = "#FFFFFF";
      ctx.fillRect(cx - r * 0.6 - w / 2, cy - r * 0.95, w, r * 0.45);
      ctx.fillRect(cx + r * 0.6 - w / 2, cy - r * 0.95, w, r * 0.45);
      break;
    }
  }
  ctx.restore();
}

// ───────── 角色 ─────────

/** 小精靈；mouth = 嘴巴張開的半角（弧度），dying 時張到 π 就消失 */
function drawPac(ctx: Ctx, u: number, x: number, y: number, dir: Dir, mouth: number): void {
  const cx = (x + 0.5) * u;
  const cy = (y + 0.5) * u;
  const r = u * 0.65;
  const facing = [-Math.PI / 2, 0, Math.PI / 2, Math.PI][dir];
  if (mouth >= Math.PI - 0.01) return;
  ctx.beginPath();
  ctx.moveTo(cx, cy);
  ctx.arc(cx, cy, r, facing + mouth, facing - mouth + Math.PI * 2);
  ctx.closePath();
  ctx.fill();
}

function ghostBody(ctx: Ctx, cx: number, cy: number, r: number, frame: number): void {
  ctx.beginPath();
  ctx.arc(cx, cy - r * 0.15, r, Math.PI, 0);
  const bottom = cy + r;
  ctx.lineTo(cx + r, bottom);
  const n = 6;
  for (let k = 1; k <= n; k++) {
    const px = cx + r - (2 * r * k) / n;
    const up = (k + frame) % 2 === 1;
    ctx.lineTo(px, up ? bottom - r * 0.28 : bottom);
  }
  ctx.closePath();
  ctx.fill();
}

function ghostEyes(ctx: Ctx, cx: number, cy: number, r: number, dir: Dir): void {
  const ex = r * 0.38;
  const ey = cy - r * 0.2;
  const ox = DX[dir] * r * 0.14;
  const oy = DY[dir] * r * 0.14;
  for (const s of [-1, 1]) {
    ctx.fillStyle = C.eyeWhite;
    ctx.beginPath();
    ctx.ellipse(cx + s * ex + ox * 0.5, ey + oy * 0.5, r * 0.26, r * 0.32, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = C.pupil;
    ctx.beginPath();
    ctx.arc(cx + s * ex + ox * 1.3, ey + oy * 1.3, r * 0.15, 0, Math.PI * 2);
    ctx.fill();
  }
}

function drawGhost(ctx: Ctx, u: number, s: GameState, g: Ghost): void {
  const frozen = isFrozen(s, g);
  const { x, y: gy } = ghostPos(g);
  const y = g.state === "house" && !frozen ? gy + Math.sin(s.tick / 8 + x) * 0.25 : gy;
  const cx = (x + 0.5) * u;
  const cy = (y + 0.5) * u;
  const r = u * 0.65;
  const frame = frozen ? 0 : Math.floor(s.tick / 8) % 2;
  if (g.state === "eaten" || g.state === "entering") {
    ghostEyes(ctx, cx, cy, r, g.dir);
    return;
  }
  if (g.fright) {
    const flashing = s.frightTicks < FLASH_TICKS && Math.floor(s.frightTicks / 12) % 2 === 0;
    ctx.fillStyle = flashing ? C.flashBody : C.frightBody;
    ghostBody(ctx, cx, cy, r, frame);
    const face = flashing ? C.flashFace : C.frightFace;
    ctx.fillStyle = face;
    const e = r * 0.2;
    ctx.fillRect(cx - r * 0.42, cy - r * 0.42, e, e);
    ctx.fillRect(cx + r * 0.22, cy - r * 0.42, e, e);
    ctx.strokeStyle = face;
    ctx.lineWidth = Math.max(1, r * 0.1);
    ctx.beginPath();
    for (let k = 0; k <= 6; k++) {
      const px = cx - r * 0.6 + (r * 1.2 * k) / 6;
      const py = cy + r * 0.32 + (k % 2 === 0 ? 0 : -r * 0.16);
      if (k === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    ctx.stroke();
    return;
  }
  // 冰凍：快結束前在冰塊與原色之間閃
  const ending = frozen && (s.power?.ticks ?? 0) < FLASH_TICKS && Math.floor((s.power?.ticks ?? 0) / 10) % 2 === 0;
  if (frozen && !ending) {
    ctx.fillStyle = C.iceBody;
    ghostBody(ctx, cx, cy, r, 0);
    ctx.strokeStyle = C.iceEdge;
    ctx.lineWidth = Math.max(1, r * 0.12);
    ctx.strokeRect(cx - r * 1.05, cy - r * 1.2, r * 2.1, r * 2.3);
    ghostEyes(ctx, cx, cy, r, 2);
    return;
  }
  ctx.fillStyle = GHOST_COLOR[g.id];
  ghostBody(ctx, cx, cy, r, frame);
  ghostEyes(ctx, cx, cy, r, g.dir);
}

/** 說明、資訊列用的小圖：size×size 的畫布裡一隻小精靈 / 一隻鬼 */
export function drawPacIcon(ctx: Ctx, size: number): void {
  ctx.fillStyle = C.pac;
  drawPac(ctx, size / 1.4, 0.2, 0.2, 1, 0.6);
}

export function drawGhostIcon(ctx: Ctx, size: number, blue: boolean): void {
  const c = size / 2;
  const r = size * 0.42;
  ctx.fillStyle = blue ? C.frightBody : GHOST_COLOR.red;
  ghostBody(ctx, c, c, r, 0);
  if (!blue) return ghostEyes(ctx, c, c, r, 3);
  ctx.fillStyle = C.frightFace;
  ctx.fillRect(c - r * 0.42, c - r * 0.42, r * 0.22, r * 0.22);
  ctx.fillRect(c + r * 0.22, c - r * 0.42, r * 0.22, r * 0.22);
}

// ───────── 主畫面 ─────────

/** 剩下多久開始倒數（3 秒） */
const COUNT_FROM = 180;

function centerText(ctx: Ctx, u: number, text: string, row: number, size: number, color: string): void {
  ctx.font = `800 ${Math.round(u * size)}px "TinyTap", sans-serif`;
  const w = ctx.measureText(text).width;
  ctx.fillStyle = "rgba(0,0,0,0.75)";
  ctx.fillRect((COLS * u - w) / 2 - u * 0.3, (row + 0.5 - size * 0.62) * u, w + u * 0.6, size * 1.24 * u);
  ctx.fillStyle = color;
  ctx.fillText(text, (COLS * u) / 2, (row + 0.5) * u);
}

export function drawGame(ctx: Ctx, u: number, s: GameState, cache: RenderCache): void {
  const m = s.maze;
  const theme = m.def.theme;
  const key = `${m.def.id}|${u}`;
  if (cache.key !== key || !cache.maze || !cache.flash) {
    cache.maze = drawMaze(m, u, theme.wall);
    cache.flash = drawMaze(m, u, C.wallFlash);
    cache.key = key;
  }
  ctx.fillStyle = "#000";
  ctx.fillRect(0, 0, COLS * u, ROWS * u);

  const flash = s.phase === "cleared" && !s.bonus && s.phaseTicks < 120 && Math.floor(s.phaseTicks / 15) % 2 === 0;
  ctx.drawImage(flash ? cache.flash : cache.maze, 0, 0);

  // 豆子與大力丸（獎勵關是星星）
  const blinkOff = s.phase === "playing" && Math.floor(s.tick / 12) % 2 === 1;
  ctx.fillStyle = theme.dot;
  const d = Math.max(2, Math.round(u * 0.22));
  const spin = s.tick * 0.05;
  for (let r = 0; r < ROWS; r++) {
    for (let c = 0; c < COLS; c++) {
      const v = s.dots[r * COLS + c];
      if (v === 0) continue;
      const cx = (c + 0.5) * u;
      const cy = (r + 0.5) * u;
      if (s.bonus) {
        if (v === 1) star(ctx, cx, cy, u * 0.3, 0.4, ((c + r) % 2) * 0.4);
        else star(ctx, cx, cy, u * (0.62 + Math.sin(s.tick * 0.15) * 0.08), 0.42, spin);
      } else if (v === 1) {
        ctx.fillRect(Math.round(cx - d / 2), Math.round(cy - d / 2), d, d);
      } else if (!blinkOff) {
        ctx.beginPath();
        ctx.arc(cx, cy, u * 0.4, 0, Math.PI * 2);
        ctx.fill();
      }
    }
  }

  ctx.textAlign = "center";
  ctx.textBaseline = "middle";

  if (s.fruit) drawFruit(ctx, s.fruit.kind, (FRUIT_TILE.col + 0.5) * u, (FRUIT_TILE.row + 0.5) * u, u * 0.72);

  // 道具：上下浮動，快消失時閃爍
  const it = s.item;
  if (it && !(it.ticks < ITEM_BLINK_TICKS && Math.floor(it.ticks / 8) % 2 === 0)) {
    const cx = (it.col + 0.5) * u;
    const cy = (it.row + 0.5 + Math.sin(s.tick * 0.12) * 0.1) * u;
    ctx.fillStyle = "rgba(255,255,255,0.18)";
    ctx.beginPath();
    ctx.arc(cx, cy, u * 0.72, 0, Math.PI * 2);
    ctx.fill();
    drawItemIcon(ctx, it.kind, cx, cy, u * 0.5);
  }

  if (s.phase === "ready") {
    // 一般關卡：迷宮名字在鬼屋正下方、「準備！」再下面兩列；先畫字再畫角色，才不會蓋住小精靈
    if (s.bonus) centerText(ctx, u, `獎勵關・${m.def.name}`, HOUSE_EXIT.row, 0.8, theme.wall);
    else centerText(ctx, u, m.def.name, FRUIT_TILE.row, 0.75, theme.wall);
    centerText(ctx, u, s.bonus ? "收集星星！" : "準備！", FRUIT_TILE.row + 2, 0.95, C.ready);
  }

  const dyingAnim = s.phase === "dying" && s.phaseTicks <= DYING_TICKS - DYING_FREEZE;
  const showGhosts = s.phase !== "cleared" && s.phase !== "over" && !dyingAnim;
  if (showGhosts) for (const g of s.ghosts) drawGhost(ctx, u, s, g);

  // 小精靈：吃到鬼定格時讓分數顯示在那裡
  if (s.phase !== "over" && s.freezeTicks === 0) {
    const p = posOf(s.pac);
    let mouth: number;
    if (dyingAnim) {
      const k = 1 - s.phaseTicks / (DYING_TICKS - DYING_FREEZE);
      mouth = Math.min(Math.PI, 0.2 + k * 1.15 * Math.PI);
    } else if (s.phase === "ready") {
      mouth = 0.35;
    } else {
      mouth = s.pac.moving ? 0.05 + Math.abs(Math.sin(s.tick * 0.35)) * 0.75 : 0.35;
    }
    const power = s.phase === "playing" ? s.power : null;
    if (power?.kind === "magnet") {
      // 磁力圈
      ctx.strokeStyle = "rgba(255,107,107,0.55)";
      ctx.lineWidth = Math.max(1, u * 0.08);
      ctx.setLineDash([u * 0.35, u * 0.25]);
      ctx.lineDashOffset = -s.tick * 0.3;
      ctx.beginPath();
      ctx.arc((p.x + 0.5) * u, (p.y + 0.5) * u, (MAGNET_RANGE + 0.5) * u, 0, Math.PI * 2);
      ctx.stroke();
      ctx.setLineDash([]);
    } else if (power?.kind === "speed" && s.pac.moving) {
      // 殘影
      for (let k = 2; k >= 1; k--) {
        ctx.globalAlpha = 0.18 * (3 - k);
        ctx.fillStyle = C.pac;
        drawPac(ctx, u, p.x - DX[s.pac.dir] * k * 0.45, p.y - DY[s.pac.dir] * k * 0.45, s.pac.dir, 0.35);
      }
      ctx.globalAlpha = 1;
    }
    ctx.fillStyle = C.pac;
    drawPac(ctx, u, p.x, p.y, s.pac.dir, mouth);
  }

  // 預約的轉彎：在會轉的那個路口畫一個跳動的箭頭
  const turn = s.phase === "playing" || s.phase === "ready" ? plannedTurn(s) : null;
  if (turn) {
    const k = 0.5 + Math.sin(s.tick * 0.2) * 0.12;
    const cx = (turn.col + 0.5 + DX[turn.dir] * k) * u;
    const cy = (turn.row + 0.5 + DY[turn.dir] * k) * u;
    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate((turn.dir * Math.PI) / 2);
    ctx.strokeStyle = C.pac;
    ctx.lineWidth = Math.max(2, u * 0.2);
    ctx.lineCap = "round";
    ctx.lineJoin = "round";
    ctx.beginPath();
    ctx.moveTo(-u * 0.38, u * 0.2);
    ctx.lineTo(0, -u * 0.2);
    ctx.lineTo(u * 0.38, u * 0.2);
    ctx.stroke();
    ctx.restore();
  }

  // 大力丸、冰凍快結束了：小精靈頭上倒數 3、2、1，提醒該跑了
  const left = s.frightTicks > 0 ? s.frightTicks : s.power?.kind === "freeze" ? s.power.ticks : 0;
  if (s.phase === "playing" && s.freezeTicks === 0 && left > 0 && left <= COUNT_FROM) {
    const p = posOf(s.pac);
    const beat = (left % 60) / 60;
    ctx.font = `800 ${Math.round(u * (1.1 + beat * 0.5))}px "TinyTap", sans-serif`;
    ctx.lineJoin = "round";
    ctx.lineWidth = u * 0.3;
    ctx.strokeStyle = "#000";
    ctx.fillStyle = left <= 60 ? "#FF6B6B" : "#FFFFFF";
    const n = String(Math.ceil(left / 60));
    const y = (p.y < 2 ? p.y + 1.9 : p.y - 0.9) * u;
    ctx.strokeText(n, (p.x + 0.5) * u, y);
    ctx.fillText(n, (p.x + 0.5) * u, y);
  }

  if (s.popup) {
    ctx.fillStyle = C.popup;
    ctx.font = `800 ${Math.round(u * 0.75)}px "TinyTap", sans-serif`;
    ctx.fillText(String(s.popup.points), (s.popup.x + 0.5) * u, (s.popup.y + 0.5) * u);
  }

  if (s.phase === "cleared" && s.bonus && s.bonusResult) {
    const res = s.bonusResult;
    centerText(ctx, u, `星星 ${res.got} / ${res.total}`, 7, 0.9, theme.dot);
    if (res.perfect) centerText(ctx, u, `全部收集！ +${BONUS_PERFECT}`, 13, 0.85, C.popup);
  }
}
