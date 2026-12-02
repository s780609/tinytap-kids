/**
 * 城市狂飆純 canvas 繪圖（不含 React）。全部用程式畫：海島上俯視角的街道、
 * 有透視感的大樓（牆面隨鏡頭傾斜）、車子、行人、樹、錢幣、胎痕、紅綠燈與路燈、
 * 工作的目標光圈與方向箭頭、警用直升機、晚上的燈光，還有小地圖。
 */
import {
  BLOCK,
  MAP_N,
  ROADS,
  T,
  TILE,
  WORLD,
  entryPoint,
  hasLights,
  isLampTile,
  isRoadIndex,
  lightFor,
  tileAt,
  type Building,
  type Dir,
  type SpotKind,
} from "@/lib/city/map";
import { CAR_SPECS, darkness, findCar, forwardSpeed, hasSiren, type Car, type GameState, type Ped } from "@/lib/city/sim";

type Ctx = CanvasRenderingContext2D;

export interface Camera {
  x: number;
  y: number;
  zoom: number;
}

export interface Fx {
  kind: "smoke" | "spark" | "text" | "drop";
  x: number;
  y: number;
  vx: number;
  vy: number;
  life: number;
  max: number;
  text?: string;
  color?: string;
}

/** 調亮（amt > 0）或調暗（amt < 0）顏色 */
export function shade(hex: string, amt: number): string {
  const n = parseInt(hex.slice(1), 16);
  let r = (n >> 16) & 255;
  let g = (n >> 8) & 255;
  let b = n & 255;
  if (amt >= 0) {
    r += (255 - r) * amt;
    g += (255 - g) * amt;
    b += (255 - b) * amt;
  } else {
    r *= 1 + amt;
    g *= 1 + amt;
    b *= 1 + amt;
  }
  return `rgb(${Math.round(r)},${Math.round(g)},${Math.round(b)})`;
}

/** 每格固定的小亂數（草地紋路用） */
function hash(x: number, y: number): number {
  let h = (x * 374761393 + y * 668265263) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}

/** 鏡頭跟著玩家，開車時往前看一點、開越快拉越遠 */
export function updateCamera(cam: Camera, s: GameState, dt: number): void {
  const car = findCar(s, s.player.car);
  let tx = s.player.x;
  let ty = s.player.y;
  let zoom = 1.45;
  if (car) {
    tx = car.x + car.vx * 0.45;
    ty = car.y + car.vy * 0.45;
    const ratio = Math.min(1, Math.abs(forwardSpeed(car)) / CAR_SPECS[car.kind].maxSpeed);
    zoom = 1.2 - ratio * 0.45;
  }
  const k = Math.min(1, dt * 4);
  cam.x += (tx - cam.x) * k;
  cam.y += (ty - cam.y) * k;
  cam.zoom += (zoom - cam.zoom) * Math.min(1, dt * 1.6);
}

export function cameraScale(cam: Camera, w: number, h: number): number {
  return (Math.min(w, h) / 440) * cam.zoom;
}

// ---------- 地面 ----------

function drawGround(ctx: Ctx, s: GameState, x0: number, y0: number, x1: number, y1: number) {
  const m = s.map;
  for (let ty = y0; ty <= y1; ty++) {
    for (let tx = x0; tx <= x1; tx++) {
      const t = tileAt(m, tx, ty);
      const px = tx * TILE;
      const py = ty * TILE;
      switch (t) {
        case T.Road:
          ctx.fillStyle = "#44484f";
          break;
        case T.Sidewalk:
          ctx.fillStyle = "#cbc4b6";
          break;
        case T.Grass:
        case T.Tree:
          ctx.fillStyle = "#6aad4c";
          break;
        case T.Parking:
          ctx.fillStyle = "#5c6068";
          break;
        default:
          ctx.fillStyle = "#3b3f46";
      }
      ctx.fillRect(px, py, TILE + 0.5, TILE + 0.5);

      if (t === T.Sidewalk) {
        ctx.strokeStyle = "rgba(0,0,0,0.07)";
        ctx.lineWidth = 1;
        ctx.strokeRect(px + 0.5, py + 0.5, TILE / 2, TILE / 2);
        ctx.strokeRect(px + TILE / 2 + 0.5, py + TILE / 2 + 0.5, TILE / 2, TILE / 2);
        // 路緣石
        ctx.fillStyle = "#9d968a";
        if (tileAt(m, tx, ty - 1) === T.Road) ctx.fillRect(px, py, TILE, 3);
        if (tileAt(m, tx, ty + 1) === T.Road) ctx.fillRect(px, py + TILE - 3, TILE, 3);
        if (tileAt(m, tx - 1, ty) === T.Road) ctx.fillRect(px, py, 3, TILE);
        if (tileAt(m, tx + 1, ty) === T.Road) ctx.fillRect(px + TILE - 3, py, 3, TILE);
      } else if (t === T.Grass || t === T.Tree) {
        ctx.fillStyle = "rgba(40,90,30,0.35)";
        for (let k = 0; k < 3; k++) {
          const hx = hash(tx * 3 + k, ty);
          const hy = hash(ty * 5 + k, tx);
          ctx.fillRect(px + hx * 28, py + hy * 28, 3, 2);
        }
      } else if (t === T.Parking) {
        ctx.fillStyle = "rgba(255,255,255,0.75)";
        if (tileAt(m, tx, ty - 1) !== T.Parking) ctx.fillRect(px, py, 2, 24);
        if (tileAt(m, tx, ty + 1) !== T.Parking) ctx.fillRect(px, py + 8, 2, 24);
      } else if (t === T.Road) {
        drawRoadMarks(ctx, tx, ty, px, py);
      }
    }
  }
}

function drawRoadMarks(ctx: Ctx, tx: number, ty: number, px: number, py: number) {
  const hRoad = isRoadIndex(ty);
  const vRoad = isRoadIndex(tx);
  if (hRoad && vRoad) return; // 路口
  if (hRoad) {
    const lx = tx % BLOCK;
    if (ty % BLOCK === 0) {
      // 中線（黃色虛線）
      ctx.fillStyle = "#F2C94C";
      ctx.fillRect(px + 2, py + TILE - 1, 12, 2);
      ctx.fillRect(px + 18, py + TILE - 1, 12, 2);
      ctx.fillStyle = "rgba(255,255,255,0.5)";
      ctx.fillRect(px, py + 2, TILE, 1.5);
    } else {
      ctx.fillStyle = "rgba(255,255,255,0.5)";
      ctx.fillRect(px, py + TILE - 3.5, TILE, 1.5);
    }
    if (lx === 2 || lx === BLOCK - 1) {
      // 斑馬線
      ctx.fillStyle = "rgba(255,255,255,0.85)";
      for (let k = 0; k < 5; k++) ctx.fillRect(px + 6, py + 1 + k * 6.4, 20, 3.4);
    }
  } else if (vRoad) {
    const ly = ty % BLOCK;
    if (tx % BLOCK === 0) {
      ctx.fillStyle = "#F2C94C";
      ctx.fillRect(px + TILE - 1, py + 2, 2, 12);
      ctx.fillRect(px + TILE - 1, py + 18, 2, 12);
      ctx.fillStyle = "rgba(255,255,255,0.5)";
      ctx.fillRect(px + 2, py, 1.5, TILE);
    } else {
      ctx.fillStyle = "rgba(255,255,255,0.5)";
      ctx.fillRect(px + TILE - 3.5, py, 1.5, TILE);
    }
    if (ly === 2 || ly === BLOCK - 1) {
      ctx.fillStyle = "rgba(255,255,255,0.85)";
      for (let k = 0; k < 5; k++) ctx.fillRect(px + 1 + k * 6.4, py + 6, 3.4, 20);
    }
  }
}

// ---------- 大樓（透視） ----------

/** 牆面上的一排排窗戶；晚上會亮燈 */
function windows(ctx: Ctx, ax: number, ay: number, bx: number, by: number, ax2: number, ay2: number, bx2: number, by2: number, rows: number[], dark: number) {
  ctx.strokeStyle = `rgba(255,${Math.round(236 - dark * 16)},${Math.round(170 - dark * 40)},${0.5 + dark * 0.5})`;
  ctx.lineWidth = 2;
  ctx.setLineDash([4, 4]);
  ctx.beginPath();
  for (const t of rows) {
    ctx.moveTo(ax + (ax2 - ax) * t, ay + (ay2 - ay) * t);
    ctx.lineTo(bx + (bx2 - bx) * t, by + (by2 - by) * t);
  }
  ctx.stroke();
  ctx.setLineDash([]);
}

const ROWS_LOW = [0.3, 0.62];
const ROWS_TOWER = [0.16, 0.38, 0.6, 0.82];
const ROWS_HOUSE = [0.5];

function drawBuilding(ctx: Ctx, b: Building, cam: Camera, time: number, dark: number) {
  const x0 = b.x * TILE;
  const y0 = b.y * TILE;
  const x1 = (b.x + b.w) * TILE;
  const y1 = (b.y + b.h) * TILE;
  const k = 1 + b.height * 0.55;
  const rx = (x: number) => cam.x + (x - cam.x) * k;
  const ry = (y: number) => cam.y + (y - cam.y) * k;
  const X0 = rx(x0);
  const Y0 = ry(y0);
  const X1 = rx(x1);
  const Y1 = ry(y1);
  const quad = (pts: number[], color: string) => {
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.moveTo(pts[0], pts[1]);
    for (let i = 2; i < pts.length; i += 2) ctx.lineTo(pts[i], pts[i + 1]);
    ctx.closePath();
    ctx.fill();
  };
  const wall = b.style === "house" ? "#E8DCC4" : b.color;
  const rows = b.style === "tower" ? ROWS_TOWER : b.style === "house" ? ROWS_HOUSE : ROWS_LOW;
  // 地面上的影子
  ctx.fillStyle = "rgba(0,0,0,0.25)";
  ctx.fillRect(x0 + 4, y0 + 6, x1 - x0, y1 - y0);
  // 看得到的牆
  if (cam.y < y0) {
    quad([x0, y0, x1, y0, X1, Y0, X0, Y0], shade(wall, -0.42));
    if (b.style !== "warehouse") windows(ctx, x0 + 4, y0, x1 - 4, y0, X0 + 4, Y0, X1 - 4, Y0, rows, dark);
  }
  if (cam.y > y1) {
    quad([x0, y1, x1, y1, X1, Y1, X0, Y1], shade(wall, -0.3));
    if (b.style !== "warehouse") windows(ctx, x0 + 4, y1, x1 - 4, y1, X0 + 4, Y1, X1 - 4, Y1, rows, dark);
  }
  if (cam.x < x0) {
    quad([x0, y0, x0, y1, X0, Y1, X0, Y0], shade(wall, -0.36));
    if (b.style !== "warehouse") windows(ctx, x0, y0 + 4, x0, y1 - 4, X0, Y0 + 4, X0, Y1 - 4, rows, dark);
  }
  if (cam.x > x1) {
    quad([x1, y0, x1, y1, X1, Y1, X1, Y0], shade(wall, -0.24));
    if (b.style !== "warehouse") windows(ctx, x1, y0 + 4, x1, y1 - 4, X1, Y0 + 4, X1, Y1 - 4, rows, dark);
  }
  // 屋頂
  const w = X1 - X0;
  const h = Y1 - Y0;
  const cx = X0 + w / 2;
  const cy = Y0 + h / 2;

  if (b.style === "house") {
    // 斜屋頂：屋脊沿著長邊，兩面一亮一暗，一排排屋瓦
    const alongX = w >= h;
    ctx.fillStyle = shade(b.color, 0.12);
    ctx.fillRect(X0, Y0, w, h);
    ctx.fillStyle = shade(b.color, -0.18);
    if (alongX) ctx.fillRect(X0, cy, w, h / 2);
    else ctx.fillRect(cx, Y0, w / 2, h);
    ctx.strokeStyle = "rgba(0,0,0,0.13)";
    ctx.lineWidth = 1;
    ctx.beginPath();
    if (alongX) {
      for (let y = Y0 + 7; y < Y1 - 2; y += 7) {
        ctx.moveTo(X0, y);
        ctx.lineTo(X1, y);
      }
    } else {
      for (let x = X0 + 7; x < X1 - 2; x += 7) {
        ctx.moveTo(x, Y0);
        ctx.lineTo(x, Y1);
      }
    }
    ctx.stroke();
    ctx.strokeStyle = shade(b.color, 0.4);
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    if (alongX) {
      ctx.moveTo(X0, cy);
      ctx.lineTo(X1, cy);
    } else {
      ctx.moveTo(cx, Y0);
      ctx.lineTo(cx, Y1);
    }
    ctx.stroke();
    ctx.strokeStyle = shade(b.color, -0.4);
    ctx.lineWidth = 1.5;
    ctx.strokeRect(X0 + 0.5, Y0 + 0.5, w - 1, h - 1);
    // 煙囪
    ctx.fillStyle = "#6D4C41";
    ctx.fillRect(X0 + w * 0.68, Y0 + h * 0.2, 8, 8);
    ctx.fillStyle = "#3E2723";
    ctx.fillRect(X0 + w * 0.68 + 2, Y0 + h * 0.2 + 2, 4, 4);
    return;
  }

  ctx.fillStyle = b.color;
  ctx.fillRect(X0, Y0, w, h);
  ctx.strokeStyle = shade(b.color, -0.2);
  ctx.lineWidth = 4;
  ctx.strokeRect(X0 + 2, Y0 + 2, w - 4, h - 4);
  ctx.strokeStyle = shade(b.color, 0.25);
  ctx.lineWidth = 1;
  ctx.strokeRect(X0 + 0.5, Y0 + 0.5, w - 1, h - 1);

  if (b.sign) {
    // 屋頂上的大招牌
    ctx.fillStyle = shade(b.color, -0.55);
    ctx.fillRect(X0 + 8, Y0 + 8, w - 16, h - 16);
    ctx.fillStyle = "#FFFFFF";
    const size = Math.min(26, h * 0.34, (w - 28) / b.sign.length);
    ctx.font = `bold ${size}px sans-serif`;
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText(b.sign, cx, cy);
    if (b.police) {
      // 屋頂的紅藍警示燈
      const on = Math.floor(time * 3) % 2 === 0;
      ctx.fillStyle = on ? "#FF1744" : "#7f0f20";
      ctx.beginPath();
      ctx.arc(X0 + 14, Y0 + 14, 5, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = on ? "#0d2a6b" : "#2979FF";
      ctx.beginPath();
      ctx.arc(X1 - 14, Y0 + 14, 5, 0, Math.PI * 2);
      ctx.fill();
    }
    return;
  }

  if (b.style === "warehouse") {
    // 鐵皮浪板屋頂、幾扇天窗
    ctx.strokeStyle = shade(b.color, -0.16);
    ctx.lineWidth = 1;
    ctx.beginPath();
    for (let x = X0 + 9; x < X1 - 4; x += 9) {
      ctx.moveTo(x, Y0 + 5);
      ctx.lineTo(x, Y1 - 5);
    }
    ctx.stroke();
    ctx.fillStyle = dark > 0.5 ? "rgba(255,224,150,0.85)" : "rgba(190,225,240,0.8)";
    for (let i = 0; i < Math.floor(w / 70); i++) {
      ctx.fillRect(X0 + 26 + i * 70, cy - 9, 22, 18);
    }
    return;
  }

  if (b.style === "tower") {
    // 高樓：屋頂再縮一層女兒牆
    ctx.fillStyle = shade(b.color, 0.16);
    ctx.fillRect(X0 + 9, Y0 + 9, w - 18, h - 18);
    ctx.strokeStyle = shade(b.color, -0.3);
    ctx.lineWidth = 1.5;
    ctx.strokeRect(X0 + 9, Y0 + 9, w - 18, h - 18);
  }

  switch (b.roof) {
    case "ac":
      for (let i = 0; i < 2 + ((b.x + b.y) % 2); i++) {
        const ax = X0 + 14 + i * 24;
        const ay = Y0 + 14 + (i % 2) * (h - 46);
        if (ax + 18 > X1 - 10) break;
        ctx.fillStyle = "#B0BEC5";
        ctx.fillRect(ax, ay, 18, 18);
        ctx.strokeStyle = "#607D8B";
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.arc(ax + 9, ay + 9, 6, 0, Math.PI * 2);
        ctx.stroke();
        ctx.beginPath();
        ctx.moveTo(ax + 3, ay + 9);
        ctx.lineTo(ax + 15, ay + 9);
        ctx.moveTo(ax + 9, ay + 3);
        ctx.lineTo(ax + 9, ay + 15);
        ctx.stroke();
      }
      break;
    case "tank":
      ctx.fillStyle = "rgba(0,0,0,0.25)";
      ctx.beginPath();
      ctx.arc(cx + 4, cy + 5, 14, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = "#78909C";
      ctx.beginPath();
      ctx.arc(cx, cy, 14, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = "#546E7A";
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(cx, cy, 9, 0, Math.PI * 2);
      ctx.stroke();
      break;
    case "garden":
      ctx.fillStyle = "#7CB342";
      ctx.fillRect(X0 + 12, Y0 + 12, w - 24, h - 24);
      for (const [fx, fy] of [
        [0.3, 0.35],
        [0.7, 0.6],
        [0.45, 0.75],
      ]) {
        ctx.fillStyle = "#33691E";
        ctx.beginPath();
        ctx.arc(X0 + w * fx, Y0 + h * fy, 7, 0, Math.PI * 2);
        ctx.fill();
      }
      break;
    case "helipad": {
      const r = Math.min(w, h) * 0.3;
      ctx.fillStyle = "#37474F";
      ctx.beginPath();
      ctx.arc(cx, cy, r, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = "#FFD600";
      ctx.lineWidth = 2;
      ctx.stroke();
      ctx.fillStyle = "#FFFFFF";
      ctx.font = `bold ${r * 1.1}px sans-serif`;
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillText("H", cx, cy + 1);
      break;
    }
    default:
      ctx.fillStyle = shade(b.color, 0.35);
      ctx.fillRect(cx - 10, cy - 6, 20, 12);
      ctx.strokeStyle = shade(b.color, -0.25);
      ctx.lineWidth = 1;
      ctx.strokeRect(cx - 10, cy - 6, 20, 12);
      if (b.style === "tower") {
        // 天線頂端的航空警示燈
        ctx.strokeStyle = "#CFD8DC";
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.moveTo(cx, cy);
        ctx.lineTo(cx + (cx - cam.x) * 0.03, cy + (cy - cam.y) * 0.03);
        ctx.stroke();
        ctx.fillStyle = Math.floor(time * 1.5 + b.x) % 2 === 0 ? "#FF1744" : "#7f0f20";
        ctx.beginPath();
        ctx.arc(cx + (cx - cam.x) * 0.03, cy + (cy - cam.y) * 0.03, 2.5, 0, Math.PI * 2);
        ctx.fill();
      }
  }
}

// ---------- 車子 ----------

function drawCar(ctx: Ctx, c: Car, time: number) {
  const spec = CAR_SPECS[c.kind];
  const L = spec.length;
  const W = spec.width;
  ctx.save();
  ctx.translate(c.x, c.y);
  ctx.rotate(c.angle);
  // 影子
  ctx.fillStyle = "rgba(0,0,0,0.35)";
  ctx.beginPath();
  ctx.roundRect(-L / 2 + 3, -W / 2 + 4, L, W, 6);
  ctx.fill();

  const body = c.wrecked ? "#3a3a3a" : c.color;
  // 車身
  ctx.fillStyle = body;
  ctx.beginPath();
  ctx.roundRect(-L / 2, -W / 2, L, W, c.kind === "sports" ? 8 : c.kind === "bus" || c.kind === "firetruck" ? 4 : 5);
  ctx.fill();
  ctx.strokeStyle = shade(c.wrecked ? "#3a3a3a" : c.color, -0.35);
  ctx.lineWidth = 1.2;
  ctx.stroke();

  if (c.kind === "police" && !c.wrecked) {
    // 黑色引擎蓋與後車廂
    ctx.fillStyle = "#212121";
    ctx.beginPath();
    ctx.roundRect(L / 2 - 10, -W / 2, 10, W, [0, 5, 5, 0]);
    ctx.fill();
    ctx.beginPath();
    ctx.roundRect(-L / 2, -W / 2, 8, W, [5, 0, 0, 5]);
    ctx.fill();
  }
  if (c.kind === "sports" && !c.wrecked) {
    ctx.fillStyle = "rgba(255,255,255,0.85)";
    ctx.fillRect(-L / 2 + 2, -3, L - 4, 2);
    ctx.fillRect(-L / 2 + 2, 1, L - 4, 2);
  }

  const glass = c.wrecked ? "#78909C" : "#263845";
  if (c.kind === "van") {
    // 駕駛艙在前面，後面是貨箱
    ctx.fillStyle = glass;
    ctx.fillRect(L / 2 - 13, -W / 2 + 2, 6, W - 4);
    ctx.fillStyle = shade(body, 0.15);
    ctx.fillRect(-L / 2 + 3, -W / 2 + 2, L - 18, W - 4);
    ctx.strokeStyle = shade(body, -0.2);
    ctx.lineWidth = 1;
    for (let x = -L / 2 + 9; x < L / 2 - 16; x += 7) {
      ctx.beginPath();
      ctx.moveTo(x, -W / 2 + 3);
      ctx.lineTo(x, W / 2 - 3);
      ctx.stroke();
    }
  } else if (c.kind === "pickup") {
    // 小貨卡：前面是駕駛艙，後面是敞開的貨斗
    ctx.fillStyle = glass;
    ctx.fillRect(L * 0.17, -W / 2 + 2.5, 6, W - 5);
    ctx.fillRect(-L * 0.1, -W / 2 + 3.5, 3, W - 7);
    ctx.fillStyle = shade(body, 0.12);
    ctx.fillRect(-L * 0.04, -W / 2 + 3, L * 0.21, W - 6);
    ctx.fillStyle = shade(body, -0.5);
    ctx.fillRect(-L / 2 + 3, -W / 2 + 3, L * 0.34, W - 6);
    ctx.strokeStyle = "rgba(255,255,255,0.14)";
    ctx.lineWidth = 1;
    for (let x = -L / 2 + 7; x < -L / 2 + L * 0.34; x += 5) {
      ctx.beginPath();
      ctx.moveTo(x, -W / 2 + 4);
      ctx.lineTo(x, W / 2 - 4);
      ctx.stroke();
    }
  } else if (c.kind === "bus") {
    // 公車：兩側一整排車窗，車頂有兩個通風口
    ctx.fillStyle = glass;
    ctx.fillRect(L / 2 - 9, -W / 2 + 2.5, 5, W - 5);
    ctx.fillRect(-L / 2 + 6, -W / 2 + 1, L - 20, 2.6);
    ctx.fillRect(-L / 2 + 6, W / 2 - 3.6, L - 20, 2.6);
    ctx.fillStyle = shade(body, 0.2);
    ctx.fillRect(-L / 2 + 3, -W / 2 + 4.5, L - 15, W - 9);
    ctx.fillStyle = "rgba(255,255,255,0.85)";
    ctx.fillRect(-L / 2 + 3, -1.5, L - 15, 3);
    ctx.fillStyle = shade(body, -0.25);
    ctx.fillRect(-L * 0.28, -5, 9, 10);
    ctx.fillRect(L * 0.08, -5, 9, 10);
  } else if (c.kind === "ambulance") {
    // 救護車：白色車廂、紅條紋、車頂紅十字
    ctx.fillStyle = glass;
    ctx.fillRect(L / 2 - 13, -W / 2 + 2, 6, W - 4);
    ctx.fillStyle = shade(body, 0.1);
    ctx.fillRect(-L / 2 + 3, -W / 2 + 2, L - 19, W - 4);
    if (!c.wrecked) {
      ctx.fillStyle = "#E53935";
      ctx.fillRect(-L / 2 + 3, -W / 2 + 2, L - 19, 2.6);
      ctx.fillRect(-L / 2 + 3, W / 2 - 4.6, L - 19, 2.6);
      ctx.fillRect(-L * 0.2 - 2, -6, 4, 12);
      ctx.fillRect(-L * 0.2 - 6, -2, 12, 4);
    }
  } else if (c.kind === "firetruck") {
    // 消防車：前面駕駛艙，後面背著雲梯，車頭有水砲
    ctx.fillStyle = glass;
    ctx.fillRect(L / 2 - 9, -W / 2 + 2.5, 5, W - 5);
    ctx.fillStyle = shade(body, 0.14);
    ctx.fillRect(L / 2 - 20, -W / 2 + 3, 10, W - 6);
    ctx.fillStyle = shade(body, -0.28);
    ctx.fillRect(-L / 2 + 3, -W / 2 + 3, L - 25, W - 6);
    ctx.strokeStyle = c.wrecked ? "#777" : "#CFD8DC";
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.moveTo(-L / 2 + 5, -4.5);
    ctx.lineTo(L / 2 - 24, -4.5);
    ctx.moveTo(-L / 2 + 5, 4.5);
    ctx.lineTo(L / 2 - 24, 4.5);
    for (let x = -L / 2 + 8; x < L / 2 - 25; x += 5) {
      ctx.moveTo(x, -4.5);
      ctx.lineTo(x, 4.5);
    }
    ctx.stroke();
    ctx.fillStyle = "#90A4AE";
    ctx.beginPath();
    ctx.arc(L / 2 - 15, 0, 3, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillRect(L / 2 - 15, -1.2, 7, 2.4);
  } else {
    const front = c.kind === "sports" ? 0.04 : 0.1;
    // 前擋風玻璃
    ctx.fillStyle = glass;
    ctx.beginPath();
    ctx.moveTo(L * (front + 0.2), -W / 2 + 2.5);
    ctx.lineTo(L * front + 2, -W / 2 + 4);
    ctx.lineTo(L * front + 2, W / 2 - 4);
    ctx.lineTo(L * (front + 0.2), W / 2 - 2.5);
    ctx.closePath();
    ctx.fill();
    // 後擋風玻璃
    ctx.beginPath();
    ctx.moveTo(-L * 0.36, -W / 2 + 3);
    ctx.lineTo(-L * 0.24, -W / 2 + 4);
    ctx.lineTo(-L * 0.24, W / 2 - 4);
    ctx.lineTo(-L * 0.36, W / 2 - 3);
    ctx.closePath();
    ctx.fill();
    // 車頂
    ctx.fillStyle = c.kind === "police" && !c.wrecked ? "#FAFAFA" : shade(body, 0.12);
    ctx.fillRect(-L * 0.24, -W / 2 + 3.5, L * (front + 0.24), W - 7);
    // 玻璃反光
    ctx.strokeStyle = "rgba(255,255,255,0.35)";
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(L * front + 4, -W / 2 + 5);
    ctx.lineTo(L * (front + 0.16), -W / 2 + 4);
    ctx.stroke();
  }

  if (!c.wrecked) {
    if (c.kind === "taxi") {
      ctx.fillStyle = "#FFF59D";
      ctx.fillRect(-4, -5, 8, 10);
      ctx.strokeStyle = "#212121";
      ctx.lineWidth = 1;
      ctx.strokeRect(-4, -5, 8, 10);
      ctx.fillStyle = "#212121";
      ctx.fillRect(-4, -5, 4, 2.5);
      ctx.fillRect(0, 2.5, 4, 2.5);
    }
    if (hasSiren(c.kind)) {
      // 警示燈：追捕或鳴笛時紅藍閃
      const lit = c.chase || c.siren;
      const flash = lit ? Math.floor(time * 8) % 2 : -1;
      const bx = c.kind === "police" ? -3 : L / 2 - 18;
      ctx.fillStyle = flash === 0 ? "#FF1744" : "#B71C1C";
      ctx.fillRect(bx, -W / 2 + 2, 5, W / 2 - 2);
      ctx.fillStyle = c.kind === "police" ? (flash === 1 ? "#448AFF" : "#0D47A1") : flash === 1 ? "#FF1744" : "#B71C1C";
      ctx.fillRect(bx, 0, 5, W / 2 - 2);
      if (lit) {
        const gy = flash === 0 ? -5 : 5;
        const glow = ctx.createRadialGradient(bx + 2, gy, 0, bx + 2, gy, 30);
        glow.addColorStop(0, flash === 0 || c.kind !== "police" ? "rgba(255,23,68,0.45)" : "rgba(68,138,255,0.45)");
        glow.addColorStop(1, "rgba(0,0,0,0)");
        ctx.fillStyle = glow;
        ctx.fillRect(bx - 28, -30, 60, 60);
      }
    }
    // 車燈
    ctx.fillStyle = "#FFF8E1";
    ctx.fillRect(L / 2 - 3, -W / 2 + 2, 3, 4);
    ctx.fillRect(L / 2 - 3, W / 2 - 6, 3, 4);
    ctx.fillStyle = c.braking ? "#FF1744" : "#B71C1C";
    ctx.fillRect(-L / 2, -W / 2 + 2, 2.5, 4);
    ctx.fillRect(-L / 2, W / 2 - 6, 2.5, 4);
    if (c.braking) {
      ctx.fillStyle = "rgba(255,23,68,0.35)";
      ctx.beginPath();
      ctx.arc(-L / 2, -W / 2 + 4, 5, 0, Math.PI * 2);
      ctx.arc(-L / 2, W / 2 - 4, 5, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  // 駕駛座車門（左側）打開
  if (c.door > 0) {
    // 貨車、公車這些駕駛座在車頭
    const cabFront = c.kind === "van" || c.kind === "bus" || c.kind === "ambulance" || c.kind === "firetruck";
    const hingeX = cabFront ? L / 2 - 6 : L * 0.2;
    const dl = cabFront ? 13 : L * 0.32;
    ctx.fillStyle = "#151515";
    ctx.fillRect(hingeX - dl, -W / 2, dl, 3);
    ctx.save();
    ctx.translate(hingeX, -W / 2);
    ctx.rotate(-c.door * 1.15);
    ctx.fillStyle = body;
    ctx.beginPath();
    ctx.roundRect(-dl, -4.5, dl, 4.5, 1.5);
    ctx.fill();
    ctx.strokeStyle = shade(body, -0.4);
    ctx.lineWidth = 1;
    ctx.stroke();
    ctx.fillStyle = glass;
    ctx.fillRect(-dl * 0.78, -3.8, dl * 0.45, 2);
    ctx.restore();
  }
  // 受損的刮痕
  if (c.hp < CAR_SPECS[c.kind].hp * 0.5) {
    ctx.strokeStyle = "rgba(0,0,0,0.45)";
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.moveTo(L * 0.3, -W / 2 + 1);
    ctx.lineTo(L * 0.2, -W / 2 + 6);
    ctx.moveTo(-L * 0.1, W / 2 - 1);
    ctx.lineTo(-L * 0.2, W / 2 - 5);
    ctx.stroke();
  }
  ctx.restore();
}

// ---------- 人 ----------

const SKIN = "#F1C9A5";

interface PersonExtra {
  cap?: string;
  /** 出拳伸出去的程度 0～1 */
  punch?: number;
  gun?: boolean;
  wet?: boolean;
  /** 招手攔計程車：手舉起來左右揮（-1～1） */
  wave?: number;
}

function drawPerson(ctx: Ctx, x: number, y: number, angle: number, shirt: string, hair: string, phase: number, moving: boolean, down: boolean, time: number, extra: PersonExtra = {}) {
  const { cap, punch = 0, gun = false, wet = false, wave } = extra;
  if (wet) {
    // 頭上滴水
    ctx.fillStyle = "rgba(79,195,247,0.9)";
    for (let k = 0; k < 3; k++) {
      const t = (time * 1.6 + k / 3) % 1;
      ctx.beginPath();
      ctx.arc(x - 6 + k * 6, y - 10 + t * 8, 1.6, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  ctx.save();
  ctx.translate(x, y);
  if (down) {
    ctx.rotate(angle);
    ctx.fillStyle = "rgba(0,0,0,0.25)";
    ctx.beginPath();
    ctx.ellipse(1, 2, 11, 6, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = "#37474F";
    ctx.fillRect(-11, -3, 7, 6);
    ctx.fillStyle = shirt;
    ctx.beginPath();
    ctx.ellipse(0, 0, 6, 5, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = hair;
    ctx.beginPath();
    ctx.arc(8, 0, 4, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
    // 頭上轉圈圈的小星星（暈頭轉向）
    ctx.save();
    ctx.translate(x, y);
    ctx.fillStyle = "#FFEB3B";
    for (let k = 0; k < 3; k++) {
      const a = time * 4 + (k * Math.PI * 2) / 3;
      ctx.beginPath();
      ctx.arc(Math.cos(a) * 9, -10 + Math.sin(a) * 3, 1.8, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
    return;
  }
  ctx.rotate(angle);
  ctx.fillStyle = "rgba(0,0,0,0.25)";
  ctx.beginPath();
  ctx.ellipse(2, 2, 6, 7, 0, 0, Math.PI * 2);
  ctx.fill();
  // 腳
  const swing = moving ? Math.sin(phase) * 4 : 0;
  ctx.fillStyle = "#37474F";
  ctx.beginPath();
  ctx.ellipse(swing, -2.5, 2.5, 1.8, 0, 0, Math.PI * 2);
  ctx.ellipse(-swing, 2.5, 2.5, 1.8, 0, 0, Math.PI * 2);
  ctx.fill();
  // 手（出拳時右手往前伸）
  ctx.fillStyle = SKIN;
  ctx.beginPath();
  ctx.arc(-swing * 0.8, -6, 1.8, 0, Math.PI * 2);
  if (punch <= 0 && !gun) ctx.arc(swing * 0.8, 6, 1.8, 0, Math.PI * 2);
  ctx.fill();
  if (punch > 0) {
    const fx = 3 + punch * 10;
    ctx.strokeStyle = shirt;
    ctx.lineWidth = 3;
    ctx.lineCap = "round";
    ctx.beginPath();
    ctx.moveTo(0, 5);
    ctx.lineTo(fx - 2, 3);
    ctx.stroke();
    ctx.fillStyle = SKIN;
    ctx.beginPath();
    ctx.arc(fx, 3, 2.8, 0, Math.PI * 2);
    ctx.fill();
    if (punch > 0.8) {
      // 揮拳的速度線
      ctx.strokeStyle = "rgba(255,255,255,0.8)";
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.moveTo(fx + 4, 0);
      ctx.lineTo(fx + 8, -1);
      ctx.moveTo(fx + 4, 3);
      ctx.lineTo(fx + 9, 3);
      ctx.moveTo(fx + 4, 6);
      ctx.lineTo(fx + 8, 7);
      ctx.stroke();
    }
  } else if (gun) {
    // 卡通水槍：橘色槍身、藍色水箱
    ctx.fillStyle = SKIN;
    ctx.beginPath();
    ctx.arc(6, 4, 1.8, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = "#FF9800";
    ctx.beginPath();
    ctx.roundRect(5, 2, 10, 4, 1.5);
    ctx.fill();
    ctx.fillStyle = "#29B6F6";
    ctx.beginPath();
    ctx.arc(9, 1.5, 2.6, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = "#E65100";
    ctx.fillRect(14.5, 3, 2, 2);
  }
  if (wave !== undefined) {
    // 舉手招車
    ctx.strokeStyle = shirt;
    ctx.lineWidth = 3;
    ctx.lineCap = "round";
    ctx.beginPath();
    ctx.moveTo(0, 5);
    ctx.lineTo(7, 7 + wave * 3);
    ctx.stroke();
    ctx.fillStyle = SKIN;
    ctx.beginPath();
    ctx.arc(9, 7.5 + wave * 3.5, 2.4, 0, Math.PI * 2);
    ctx.fill();
  }
  // 身體（肩膀）
  ctx.fillStyle = shirt;
  ctx.beginPath();
  ctx.ellipse(0, 0, 4, 6.5, 0, 0, Math.PI * 2);
  ctx.fill();
  // 頭
  ctx.fillStyle = SKIN;
  ctx.beginPath();
  ctx.arc(1, 0, 3.6, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = cap ?? hair;
  ctx.beginPath();
  ctx.arc(0, 0, 3.6, Math.PI * 0.5, Math.PI * 1.5);
  ctx.arc(0.3, 0, 3.6, Math.PI * 1.5, Math.PI * 0.5, true);
  ctx.fill();
  if (cap) {
    // 帽簷
    ctx.fillRect(2.5, -2.5, 3, 5);
  }
  ctx.restore();
}

function drawPed(ctx: Ctx, p: Ped, time: number) {
  const waiting = p.state === "wait";
  drawPerson(ctx, p.x, p.y, p.angle, p.shirt, p.hair, p.phase, p.state !== "down" && !waiting, p.state === "down", time, {
    wet: p.wet > 0,
    wave: waiting ? Math.sin(time * 9) : undefined,
  });
}

// ---------- 海、紅綠燈、光圈、直升機、夜晚 ----------

/** 一盞燈：位置、半徑、亮度 */
type Light = [number, number, number, number];

const SPOT_LOOK: Record<SpotKind, { color: string; icon: string }> = {
  garage: { color: "#00E5FF", icon: "🔧" },
  delivery: { color: "#FFAB40", icon: "📦" },
  race: { color: "#E040FB", icon: "🏁" },
};

const TARGET_COLOR = "#FFEA00";
const LIGHT_COLORS = { green: "#00E676", yellow: "#FFD600", red: "#FF1744" } as const;
const DIRS: Dir[] = [0, 1, 2, 3];
const DIR_X = [1, 0, -1, 0];
const DIR_Y = [0, 1, 0, -1];

/** 城市是一座島：地圖外面是沙灘和海 */
function drawSea(ctx: Ctx, cam: Camera, halfW: number, halfH: number, time: number) {
  if (cam.x - halfW >= 0 && cam.y - halfH >= 0 && cam.x + halfW <= WORLD && cam.y + halfH <= WORLD) return;
  const pad = 56;
  const step = 72;
  ctx.strokeStyle = "rgba(255,255,255,0.4)";
  ctx.lineWidth = 2;
  ctx.lineCap = "round";
  ctx.beginPath();
  for (let gy = Math.floor((cam.y - halfH) / step) - 1; gy <= Math.floor((cam.y + halfH) / step) + 1; gy++) {
    for (let gx = Math.floor((cam.x - halfW) / step) - 1; gx <= Math.floor((cam.x + halfW) / step) + 1; gx++) {
      const x = gx * step + hash(gx, gy) * 40;
      const y = gy * step + hash(gy, gx) * 40;
      if (x > -pad - 20 && x < WORLD + pad + 6 && y > -pad - 10 && y < WORLD + pad + 10) continue;
      const dx = Math.sin(time * 0.8 + hash(gx * 3, gy * 7) * 6.28) * 6;
      ctx.moveTo(x + dx, y);
      ctx.quadraticCurveTo(x + dx + 7, y - 4, x + dx + 14, y);
    }
  }
  ctx.stroke();
  // 浪花一進一退
  const foam = 6 + Math.sin(time * 1.3) * 4;
  ctx.fillStyle = "rgba(255,255,255,0.6)";
  ctx.fillRect(-pad - foam, -pad - foam, WORLD + (pad + foam) * 2, WORLD + (pad + foam) * 2);
  ctx.fillStyle = "#ead9a8";
  ctx.fillRect(-pad, -pad, WORLD + pad * 2, WORLD + pad * 2);
  ctx.fillStyle = "#dcc88f";
  ctx.fillRect(-pad + 14, -pad + 14, WORLD + (pad - 14) * 2, WORLD + (pad - 14) * 2);
  // 護欄
  ctx.strokeStyle = "#8a8f98";
  ctx.lineWidth = 3;
  ctx.strokeRect(-2, -2, WORLD + 4, WORLD + 4);
}

function drawTrafficLights(ctx: Ctx, s: GameState, cam: Camera, halfW: number, halfH: number, lights: Light[]) {
  const span = BLOCK * TILE;
  const ix0 = Math.max(0, Math.floor((cam.x - halfW - 80) / span));
  const ix1 = Math.min(ROADS - 1, Math.ceil((cam.x + halfW + 80) / span));
  const iy0 = Math.max(0, Math.floor((cam.y - halfH - 80) / span));
  const iy1 = Math.min(ROADS - 1, Math.ceil((cam.y + halfH + 80) / span));
  for (let iy = iy0; iy <= iy1; iy++) {
    for (let ix = ix0; ix <= ix1; ix++) {
      if (!hasLights(ix, iy)) continue;
      for (const dir of DIRS) {
        // 這個方向有路開過來才有燈
        const fromX = ix - DIR_X[dir];
        const fromY = iy - DIR_Y[dir];
        if (fromX < 0 || fromY < 0 || fromX >= ROADS || fromY >= ROADS) continue;
        const e = entryPoint(dir, ix, iy);
        const color = LIGHT_COLORS[lightFor(s.tick, ix, iy, dir)];
        // 停止線
        ctx.fillStyle = "rgba(255,255,255,0.8)";
        if (dir === 0 || dir === 2) ctx.fillRect(e.x - 1.5, e.y - 14, 3, 28);
        else ctx.fillRect(e.x - 14, e.y - 1.5, 28, 3);
        // 燈號在車道右手邊
        const lx = e.x - DIR_Y[dir] * 12;
        const ly = e.y + DIR_X[dir] * 12;
        ctx.globalAlpha = 0.3;
        ctx.fillStyle = color;
        ctx.beginPath();
        ctx.arc(lx, ly, 10, 0, Math.PI * 2);
        ctx.fill();
        ctx.globalAlpha = 1;
        ctx.fillStyle = "#1c1f24";
        ctx.beginPath();
        ctx.arc(lx, ly, 6, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = color;
        ctx.beginPath();
        ctx.arc(lx, ly, 4, 0, Math.PI * 2);
        ctx.fill();
        lights.push([lx, ly, 16, 0.9]);
      }
    }
  }
}

/** 地上一圈會轉的光圈 */
function drawRing(ctx: Ctx, x: number, y: number, r: number, color: string, time: number, alpha = 1) {
  const pulse = (Math.sin(time * 5) + 1) / 2;
  ctx.fillStyle = color;
  ctx.globalAlpha = (0.16 + pulse * 0.1) * alpha;
  ctx.beginPath();
  ctx.arc(x, y, r, 0, Math.PI * 2);
  ctx.fill();
  ctx.globalAlpha = 0.9 * alpha;
  ctx.strokeStyle = color;
  ctx.lineWidth = 3;
  ctx.setLineDash([10, 7]);
  ctx.lineDashOffset = -time * 30;
  ctx.beginPath();
  ctx.arc(x, y, r + pulse * 3, 0, Math.PI * 2);
  ctx.stroke();
  ctx.setLineDash([]);
  ctx.lineDashOffset = 0;
  ctx.globalAlpha = 1;
}

function drawDonut(ctx: Ctx, x: number, y: number) {
  ctx.lineWidth = 7;
  ctx.strokeStyle = "#D7A86E";
  ctx.beginPath();
  ctx.arc(x, y, 5.5, 0, Math.PI * 2);
  ctx.stroke();
  ctx.lineWidth = 4.5;
  ctx.strokeStyle = "#F06292";
  ctx.beginPath();
  ctx.arc(x, y, 5.5, 0, Math.PI * 2);
  ctx.stroke();
  const sprinkles = ["#FFFFFF", "#FFEB3B", "#4FC3F7", "#FFFFFF", "#AED581"];
  sprinkles.forEach((c, i) => {
    const a = (i / sprinkles.length) * Math.PI * 2 + 0.4;
    ctx.fillStyle = c;
    ctx.fillRect(x + Math.cos(a) * 5.5 - 1, y + Math.sin(a) * 5.5 - 0.7, 2.2, 1.4);
  });
}

function drawHeli(ctx: Ctx, s: GameState, cam: Camera, time: number, dark: number) {
  const h = s.heli;
  if (!h) return;
  if (!h.leaving) {
    // 探照燈照在地上的光圈
    ctx.fillStyle = `rgba(255,255,220,${0.1 + dark * 0.1})`;
    ctx.beginPath();
    ctx.arc(h.x, h.y, 120, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = "rgba(255,255,220,0.4)";
    ctx.lineWidth = 2;
    ctx.stroke();
  }
  ctx.fillStyle = "rgba(0,0,0,0.22)";
  ctx.beginPath();
  ctx.ellipse(h.x + 18, h.y + 26, 30, 13, h.angle, 0, Math.PI * 2);
  ctx.fill();
  // 機身飛在高處：跟大樓屋頂一樣隨鏡頭偏移
  const x = cam.x + (h.x - cam.x) * 1.3;
  const y = cam.y + (h.y - cam.y) * 1.3;
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(h.angle);
  ctx.scale(1.3, 1.3);
  ctx.fillStyle = "#ECEFF1";
  ctx.fillRect(-36, -2, 26, 4);
  ctx.fillStyle = "#1565C0";
  ctx.fillRect(-40, -7, 5, 14);
  ctx.fillStyle = "#FAFAFA";
  ctx.beginPath();
  ctx.ellipse(0, 0, 17, 9.5, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = "#90A4AE";
  ctx.lineWidth = 1;
  ctx.stroke();
  ctx.fillStyle = "#1565C0";
  ctx.fillRect(-12, -1.5, 16, 3);
  ctx.fillStyle = "#263845";
  ctx.beginPath();
  ctx.ellipse(9, 0, 6, 7, 0, -Math.PI / 2, Math.PI / 2);
  ctx.fill();
  const blink = Math.floor(time * 6) % 2 === 0;
  ctx.fillStyle = blink ? "#FF1744" : "#2979FF";
  ctx.beginPath();
  ctx.arc(-4, blink ? -6 : 6, 2.4, 0, Math.PI * 2);
  ctx.fill();
  // 主旋翼
  ctx.rotate(time * 30);
  ctx.fillStyle = "rgba(40,40,40,0.16)";
  ctx.beginPath();
  ctx.arc(0, 0, 31, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = "rgba(30,30,30,0.7)";
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(-31, 0);
  ctx.lineTo(31, 0);
  ctx.moveTo(0, -31);
  ctx.lineTo(0, 31);
  ctx.stroke();
  ctx.restore();
}

let lightSprite: HTMLCanvasElement | null = null;
let warmSprite: HTMLCanvasElement | null = null;
let nightCanvas: HTMLCanvasElement | null = null;

/** 中間亮、邊緣淡出的圓形光暈 */
function radialSprite(rgb: string): HTMLCanvasElement {
  const c = document.createElement("canvas");
  c.width = 64;
  c.height = 64;
  const g = c.getContext("2d")!;
  const grad = g.createRadialGradient(32, 32, 0, 32, 32, 32);
  grad.addColorStop(0, `rgba(${rgb},1)`);
  grad.addColorStop(0.45, `rgba(${rgb},0.7)`);
  grad.addColorStop(1, `rgba(${rgb},0)`);
  g.fillStyle = grad;
  g.fillRect(0, 0, 64, 64);
  return c;
}

/**
 * 晚上：整個畫面蓋一層深藍，有燈的地方挖洞透出來，再疊一點暖色的燈光。
 * 暗色那一層用半解析度畫，手機上才順。
 */
function drawNight(ctx: Ctx, cam: Camera, scale: number, w: number, h: number, dpr: number, dark: number, lights: Light[], warm: Light[]) {
  const q = 0.5;
  if (!nightCanvas) nightCanvas = document.createElement("canvas");
  const nw = Math.ceil(w * q);
  const nh = Math.ceil(h * q);
  if (nightCanvas.width !== nw || nightCanvas.height !== nh) {
    nightCanvas.width = nw;
    nightCanvas.height = nh;
  }
  const n = nightCanvas.getContext("2d");
  if (!n) return;
  n.setTransform(1, 0, 0, 1, 0, 0);
  n.globalCompositeOperation = "source-over";
  n.globalAlpha = 1;
  n.clearRect(0, 0, nw, nh);
  n.fillStyle = `rgba(8,12,44,${0.72 * dark})`;
  n.fillRect(0, 0, nw, nh);
  n.globalCompositeOperation = "destination-out";
  n.setTransform(q * scale, 0, 0, q * scale, q * (w / 2 - cam.x * scale), q * (h / 2 - cam.y * scale));
  lightSprite ??= radialSprite("255,255,255");
  for (const [x, y, r, a] of lights) {
    n.globalAlpha = a;
    n.drawImage(lightSprite, x - r, y - r, r * 2, r * 2);
  }
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  ctx.drawImage(nightCanvas, 0, 0, w, h);
  ctx.setTransform(dpr * scale, 0, 0, dpr * scale, dpr * (w / 2 - cam.x * scale), dpr * (h / 2 - cam.y * scale));
  ctx.globalCompositeOperation = "lighter";
  warmSprite ??= radialSprite("255,196,120");
  for (const [x, y, r, a] of warm) {
    ctx.globalAlpha = a * dark;
    ctx.drawImage(warmSprite, x - r, y - r, r * 2, r * 2);
  }
  ctx.globalAlpha = 1;
  ctx.globalCompositeOperation = "source-over";
}

/** 目標不在畫面上時，在畫面邊緣畫一個指過去的箭頭和距離 */
function drawObjectiveArrow(ctx: Ctx, s: GameState, cam: Camera, scale: number, w: number, h: number, dpr: number, time: number) {
  const m = s.mission;
  if (!m) return;
  const sx = w / 2 + (m.target.x - cam.x) * scale;
  const sy = h / 2 + (m.target.y - cam.y) * scale;
  // 避開上面的資訊列和下面的搖桿、按鈕
  const bx0 = 48;
  const bx1 = w - 48;
  const by0 = Math.min(150, h * 0.3);
  const by1 = h - Math.min(190, h * 0.35);
  if (sx > bx0 && sx < bx1 && sy > by0 && sy < by1) return;
  const cx = w / 2;
  const cy = (by0 + by1) / 2;
  const ang = Math.atan2(sy - cy, sx - cx);
  const dx = Math.cos(ang);
  const dy = Math.sin(ang);
  let t = Infinity;
  if (dx > 1e-6) t = Math.min(t, (bx1 - cx) / dx);
  if (dx < -1e-6) t = Math.min(t, (bx0 - cx) / dx);
  if (dy > 1e-6) t = Math.min(t, (by1 - cy) / dy);
  if (dy < -1e-6) t = Math.min(t, (by0 - cy) / dy);
  if (!Number.isFinite(t)) return;
  const ax = cx + dx * t;
  const ay = cy + dy * t;
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  ctx.save();
  ctx.translate(ax + dx * Math.sin(time * 6) * 4, ay + dy * Math.sin(time * 6) * 4);
  ctx.rotate(ang);
  ctx.fillStyle = TARGET_COLOR;
  ctx.strokeStyle = "rgba(0,0,0,0.75)";
  ctx.lineWidth = 3;
  ctx.lineJoin = "round";
  ctx.beginPath();
  ctx.moveTo(16, 0);
  ctx.lineTo(-10, -13);
  ctx.lineTo(-4, 0);
  ctx.lineTo(-10, 13);
  ctx.closePath();
  ctx.stroke();
  ctx.fill();
  ctx.restore();
  const meters = Math.round(Math.hypot(m.target.x - cam.x, m.target.y - cam.y) / 10);
  ctx.font = "bold 13px sans-serif";
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.strokeStyle = "rgba(0,0,0,0.75)";
  ctx.lineWidth = 3;
  ctx.fillStyle = "#FFFFFF";
  ctx.strokeText(`${meters}m`, ax - dx * 30, ay - dy * 30);
  ctx.fillText(`${meters}m`, ax - dx * 30, ay - dy * 30);
}

// ---------- 主畫面 ----------

export function drawGame(ctx: Ctx, s: GameState, cam: Camera, fx: Fx[], w: number, h: number, dpr: number, time: number): void {
  const scale = cameraScale(cam, w, h);
  const dark = darkness(s.tick);
  const night = dark > 0.03;
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  ctx.fillStyle = "#2f86c2";
  ctx.fillRect(0, 0, w, h);
  ctx.setTransform(dpr * scale, 0, 0, dpr * scale, dpr * (w / 2 - cam.x * scale), dpr * (h / 2 - cam.y * scale));

  const halfW = w / 2 / scale;
  const halfH = h / 2 / scale;
  const x0 = Math.max(0, Math.floor((cam.x - halfW) / TILE) - 1);
  const x1 = Math.min(MAP_N - 1, Math.floor((cam.x + halfW) / TILE) + 1);
  const y0 = Math.max(0, Math.floor((cam.y - halfH) / TILE) - 1);
  const y1 = Math.min(MAP_N - 1, Math.floor((cam.y + halfH) / TILE) + 1);
  drawSea(ctx, cam, halfW, halfH, time);
  drawGround(ctx, s, x0, y0, x1, y1);

  // 晚上會亮的地方（挖洞）與暖色燈光
  const lights: Light[] = [];
  const warm: Light[] = [];

  // 胎痕
  ctx.lineCap = "round";
  ctx.lineWidth = 3;
  for (const sk of s.skids) {
    const age = (s.tick - sk.tick) / 1200;
    if (age >= 1) continue;
    ctx.strokeStyle = `rgba(20,20,22,${0.45 * (1 - age)})`;
    ctx.beginPath();
    ctx.moveTo(sk.x1, sk.y1);
    ctx.lineTo(sk.x2, sk.y2);
    ctx.stroke();
  }

  const inView = (x: number, y: number, m = 60) => Math.abs(x - cam.x) < halfW + m && Math.abs(y - cam.y) < halfH + m;

  // 修車廠、接工作的光圈（工作進行中時，接工作的光圈先變淡）
  const mission = s.mission;
  for (const sp of s.map.spots) {
    if (!inView(sp.x, sp.y)) continue;
    const look = SPOT_LOOK[sp.kind];
    const alpha = mission && sp.kind !== "garage" ? 0.35 : 1;
    drawRing(ctx, sp.x, sp.y, 30, look.color, time, alpha);
    ctx.globalAlpha = alpha;
    ctx.font = "22px sans-serif";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText(look.icon, sp.x, sp.y + 1);
    ctx.globalAlpha = 1;
    lights.push([sp.x, sp.y, 60, 0.85]);
  }

  // 工作的目標
  if (mission) {
    const big = mission.kind === "race";
    if (big) {
      const after = mission.route[mission.done + 1];
      if (after && inView(after.x, after.y, 80)) drawRing(ctx, after.x, after.y, 44, TARGET_COLOR, time, 0.35);
    }
    if (inView(mission.target.x, mission.target.y, 80)) {
      drawRing(ctx, mission.target.x, mission.target.y, big ? 48 : 30, TARGET_COLOR, time);
      lights.push([mission.target.x, mission.target.y, big ? 90 : 70, 0.9]);
    }
  }

  // 錢、甜甜圈
  for (const cn of s.coins) {
    if (!inView(cn.x, cn.y)) continue;
    const bob = Math.sin(time * 4 + cn.id) * 2;
    const glow = ctx.createRadialGradient(cn.x, cn.y + bob, 0, cn.x, cn.y + bob, 16);
    glow.addColorStop(0, cn.donut ? "rgba(255,128,171,0.55)" : cn.value >= 50 ? "rgba(0,229,255,0.55)" : "rgba(255,214,0,0.5)");
    glow.addColorStop(1, "rgba(0,0,0,0)");
    ctx.fillStyle = glow;
    ctx.fillRect(cn.x - 16, cn.y - 16 + bob, 32, 32);
    lights.push([cn.x, cn.y, 20, 0.75]);
    if (cn.donut) {
      drawDonut(ctx, cn.x, cn.y + bob);
    } else if (cn.value >= 50) {
      ctx.fillStyle = "#00E5FF";
      ctx.beginPath();
      ctx.moveTo(cn.x, cn.y - 9 + bob);
      ctx.lineTo(cn.x + 8, cn.y - 2 + bob);
      ctx.lineTo(cn.x, cn.y + 9 + bob);
      ctx.lineTo(cn.x - 8, cn.y - 2 + bob);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = "rgba(255,255,255,0.7)";
      ctx.beginPath();
      ctx.moveTo(cn.x - 3, cn.y - 4 + bob);
      ctx.lineTo(cn.x, cn.y - 7 + bob);
      ctx.lineTo(cn.x + 1, cn.y - 3 + bob);
      ctx.closePath();
      ctx.fill();
    } else {
      ctx.fillStyle = "#FFC107";
      ctx.beginPath();
      ctx.arc(cn.x, cn.y + bob, 7, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = "#FF8F00";
      ctx.lineWidth = 1.5;
      ctx.stroke();
      ctx.fillStyle = "#7a4a00";
      ctx.font = "bold 9px sans-serif";
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillText("$", cn.x, cn.y + bob + 0.5);
    }
  }

  for (const p of s.peds) if (inView(p.x, p.y)) drawPed(ctx, p, time);

  // 水槍的水
  for (const sh of s.shots) {
    ctx.strokeStyle = "rgba(129,212,250,0.6)";
    ctx.lineWidth = 3;
    ctx.lineCap = "round";
    ctx.beginPath();
    ctx.moveTo(sh.x - sh.vx * 0.035, sh.y - sh.vy * 0.035);
    ctx.lineTo(sh.x, sh.y);
    ctx.stroke();
    ctx.fillStyle = "#4FC3F7";
    ctx.beginPath();
    ctx.arc(sh.x, sh.y, 3.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = "rgba(255,255,255,0.85)";
    ctx.beginPath();
    ctx.arc(sh.x - 1, sh.y - 1, 1.2, 0, Math.PI * 2);
    ctx.fill();
  }

  const pl = s.player;
  const inT = pl.entering?.phase === "in" ? pl.entering.t / 12 : 0;
  if (pl.car === null && inT < 1) {
    if (!pl.entering) {
      // 自己腳下有一圈光，方便找到自己
      const pulse = (Math.sin(time * 5) + 1) / 2;
      ctx.strokeStyle = `rgba(0,230,118,${0.5 + pulse * 0.4})`;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(pl.x, pl.y, 11 + pulse * 3, 0, Math.PI * 2);
      ctx.stroke();
    }
    ctx.globalAlpha = 1 - inT;
    const punch = pl.punch > 0 ? Math.sin(((16 - pl.punch) / 16) * Math.PI) : 0;
    drawPerson(ctx, pl.x, pl.y, pl.angle, "#00C853", "#3E2723", pl.phase, pl.moving, pl.down > 0, time, {
      cap: "#E53935",
      punch,
      gun: pl.gun > 0 && pl.punch === 0,
    });
    ctx.globalAlpha = 1;
    lights.push([pl.x, pl.y, 60, 0.6]);
  }

  for (const c of s.cars) {
    if (!inView(c.x, c.y, 140)) continue;
    drawCar(ctx, c, time);
    if (!night || c.wrecked) continue;
    if (c.driver !== "none") {
      // 車頭燈照亮前面的路
      const fx0 = Math.cos(c.angle);
      const fy0 = Math.sin(c.angle);
      const front = CAR_SPECS[c.kind].length / 2;
      lights.push([c.x, c.y, 34, 0.5]);
      lights.push([c.x + fx0 * (front + 34), c.y + fy0 * (front + 34), 52, 0.85]);
      lights.push([c.x + fx0 * (front + 88), c.y + fy0 * (front + 88), 68, 0.55]);
      warm.push([c.x + fx0 * (front + 26), c.y + fy0 * (front + 26), 40, 0.22]);
    }
    if (c.chase || c.siren) lights.push([c.x, c.y, 54, 0.85]);
  }

  // 玩家坐的車頭上有個小箭頭
  const myCar = findCar(s, pl.car);
  if (myCar) {
    const bob = Math.sin(time * 5) * 2;
    ctx.fillStyle = "#00E676";
    ctx.beginPath();
    ctx.moveTo(myCar.x, myCar.y - 26 + bob);
    ctx.lineTo(myCar.x - 6, myCar.y - 34 + bob);
    ctx.lineTo(myCar.x + 6, myCar.y - 34 + bob);
    ctx.closePath();
    ctx.fill();
    lights.push([myCar.x, myCar.y - 18, 46, 0.6]);
  }

  drawTrafficLights(ctx, s, cam, halfW, halfH, lights);

  // 路燈：燈桿和燈頭（跟大樓一樣有一點高度）
  for (let ty = y0; ty <= y1; ty++) {
    for (let tx = x0; tx <= x1; tx++) {
      if (!isLampTile(tx, ty) || tileAt(s.map, tx, ty) !== T.Sidewalk) continue;
      const lx = (tx + 0.5) * TILE;
      const ly = (ty + 0.5) * TILE;
      const hx = cam.x + (lx - cam.x) * 1.07;
      const hy = cam.y + (ly - cam.y) * 1.07;
      ctx.strokeStyle = "#455A64";
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(lx, ly);
      ctx.lineTo(hx, hy);
      ctx.stroke();
      ctx.fillStyle = "#37474F";
      ctx.beginPath();
      ctx.arc(lx, ly, 2.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = dark > 0.25 ? "#FFF3C4" : "#B0BEC5";
      ctx.beginPath();
      ctx.arc(hx, hy, 3.5, 0, Math.PI * 2);
      ctx.fill();
      if (night) {
        lights.push([lx, ly, 104, 0.9]);
        warm.push([lx, ly, 70, 0.2]);
      }
    }
  }

  // 大樓：遠的先畫，近的蓋在上面
  const margin = 260;
  const visible = s.map.buildings.filter(
    (b) =>
      (b.x + b.w) * TILE > cam.x - halfW - margin &&
      b.x * TILE < cam.x + halfW + margin &&
      (b.y + b.h) * TILE > cam.y - halfH - margin &&
      b.y * TILE < cam.y + halfH + margin
  );
  const dist = (b: Building) => Math.hypot((b.x + b.w / 2) * TILE - cam.x, (b.y + b.h / 2) * TILE - cam.y);
  visible.sort((a, b) => dist(b) - dist(a));
  for (const b of visible) {
    drawBuilding(ctx, b, cam, time, dark);
    // 有招牌的房子晚上打燈
    if (night && b.sign) {
      const k = 1 + b.height * 0.55;
      lights.push([cam.x + ((b.x + b.w / 2) * TILE - cam.x) * k, cam.y + ((b.y + b.h / 2) * TILE - cam.y) * k, b.w * TILE * 0.62, 0.8]);
    }
  }

  // 樹冠
  for (let ty = y0; ty <= y1; ty++) {
    for (let tx = x0; tx <= x1; tx++) {
      if (tileAt(s.map, tx, ty) !== T.Tree) continue;
      const cx = (tx + 0.5) * TILE + (hash(tx, ty) - 0.5) * 6;
      const cy = (ty + 0.5) * TILE + (hash(ty, tx) - 0.5) * 6;
      ctx.fillStyle = "rgba(0,0,0,0.25)";
      ctx.beginPath();
      ctx.arc(cx + 5, cy + 6, 17, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = "#2E7D32";
      ctx.beginPath();
      ctx.arc(cx, cy, 17, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = "#43A047";
      ctx.beginPath();
      ctx.arc(cx - 4, cy - 4, 11, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = "#66BB6A";
      ctx.beginPath();
      ctx.arc(cx - 7, cy - 7, 5, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  if (night) {
    if (s.heli && !s.heli.leaving) lights.push([s.heli.x, s.heli.y, 150, 1]);
    drawNight(ctx, cam, scale, w, h, dpr, dark, lights, warm);
  }

  drawHeli(ctx, s, cam, time, dark);

  // 目標上方跳動的箭頭；等車的客人頭上有個驚嘆號
  if (mission && inView(mission.target.x, mission.target.y, 80)) {
    const bob = Math.sin(time * 6) * 4;
    const ty = mission.target.y - (mission.kind === "race" ? 64 : 48) + bob;
    ctx.fillStyle = TARGET_COLOR;
    ctx.strokeStyle = "rgba(0,0,0,0.7)";
    ctx.lineWidth = 2.5;
    ctx.lineJoin = "round";
    ctx.beginPath();
    ctx.moveTo(mission.target.x, ty + 16);
    ctx.lineTo(mission.target.x - 11, ty);
    ctx.lineTo(mission.target.x + 11, ty);
    ctx.closePath();
    ctx.stroke();
    ctx.fill();
    if (mission.kind === "race") {
      ctx.font = "bold 15px sans-serif";
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.lineWidth = 3;
      const label = mission.done + 1 >= mission.total ? "🏁" : `${mission.done + 1}`;
      ctx.strokeText(label, mission.target.x, ty - 12);
      ctx.fillStyle = "#FFFFFF";
      ctx.fillText(label, mission.target.x, ty - 12);
    }
  }
  if (mission?.passenger != null) {
    const pd = s.peds.find((o) => o.id === mission.passenger);
    if (pd && inView(pd.x, pd.y)) {
      const bob = Math.sin(time * 7) * 2;
      ctx.fillStyle = TARGET_COLOR;
      ctx.strokeStyle = "rgba(0,0,0,0.7)";
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(pd.x, pd.y - 20 + bob, 8, 0, Math.PI * 2);
      ctx.stroke();
      ctx.fill();
      ctx.fillStyle = "#212121";
      ctx.font = "bold 12px sans-serif";
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillText("!", pd.x, pd.y - 19.5 + bob);
    }
  }

  // 特效：煙、火花、跳字
  for (const f of fx) {
    const a = f.life / f.max;
    if (f.kind === "smoke") {
      ctx.fillStyle = `rgba(90,90,90,${0.45 * a})`;
      ctx.beginPath();
      ctx.arc(f.x, f.y, 6 + (1 - a) * 10, 0, Math.PI * 2);
      ctx.fill();
    } else if (f.kind === "drop") {
      ctx.fillStyle = `rgba(79,195,247,${a})`;
      ctx.beginPath();
      ctx.arc(f.x, f.y, 2.2, 0, Math.PI * 2);
      ctx.fill();
    } else if (f.kind === "spark") {
      ctx.fillStyle = f.color ?? `rgba(255,${180 + Math.floor(a * 75)},60,${a})`;
      ctx.globalAlpha = f.color ? a : 1;
      ctx.fillRect(f.x - 1.5, f.y - 1.5, 3, 3);
      ctx.globalAlpha = 1;
    } else if (f.text) {
      ctx.fillStyle = f.color ?? "#FFEB3B";
      ctx.globalAlpha = a;
      ctx.font = "bold 14px sans-serif";
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.strokeStyle = "rgba(0,0,0,0.6)";
      ctx.lineWidth = 3;
      ctx.strokeText(f.text, f.x, f.y);
      ctx.fillText(f.text, f.x, f.y);
      ctx.globalAlpha = 1;
    }
  }

  drawObjectiveArrow(ctx, s, cam, scale, w, h, dpr, time);
}

/** 特效往前跑一格，順便讓壞掉的車冒煙 */
export function updateFx(fx: Fx[], s: GameState, dt: number): Fx[] {
  for (const c of s.cars) {
    const ratio = c.hp / CAR_SPECS[c.kind].hp;
    if (ratio < 0.4 && Math.random() < (c.wrecked ? 0.35 : 0.15)) {
      fx.push({ kind: "smoke", x: c.x + (Math.random() - 0.5) * 10, y: c.y + (Math.random() - 0.5) * 10, vx: 6, vy: -18, life: 1.2, max: 1.2 });
    }
  }
  for (const f of fx) {
    f.x += f.vx * dt;
    f.y += f.vy * dt;
    f.life -= dt;
  }
  const alive = fx.filter((f) => f.life > 0);
  return alive.length > 400 ? alive.slice(alive.length - 400) : alive;
}

// ---------- 小地圖 ----------

export function buildMinimap(s: GameState): HTMLCanvasElement {
  const px = 3;
  const c = document.createElement("canvas");
  c.width = MAP_N * px;
  c.height = MAP_N * px;
  const ctx = c.getContext("2d")!;
  for (let ty = 0; ty < MAP_N; ty++) {
    for (let tx = 0; tx < MAP_N; tx++) {
      const t = tileAt(s.map, tx, ty);
      ctx.fillStyle =
        t === T.Road ? "#55595f" : t === T.Sidewalk ? "#9e988c" : t === T.Grass || t === T.Tree ? "#5b9a43" : t === T.Parking ? "#6c7078" : "#2b2f36";
      ctx.fillRect(tx * px, ty * px, px, px);
    }
  }
  // 警察局和有招牌的地方用它們的顏色標出來
  for (const b of s.map.buildings) {
    if (!b.sign) continue;
    ctx.fillStyle = b.police ? "#3D5AFE" : b.color;
    ctx.fillRect(b.x * px, b.y * px, b.w * px, b.h * px);
  }
  return c;
}

export function drawMinimap(ctx: Ctx, s: GameState, img: HTMLCanvasElement, size: number, dpr: number, time: number): void {
  const px = img.width / MAP_N;
  const span = 44 * TILE; // 顯示範圍（世界像素）
  const pp = findCar(s, s.player.car) ?? s.player;
  const k = size / span;
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  ctx.clearRect(0, 0, size, size);
  ctx.save();
  ctx.beginPath();
  ctx.arc(size / 2, size / 2, size / 2, 0, Math.PI * 2);
  ctx.clip();
  ctx.fillStyle = "#2f86c2";
  ctx.fillRect(0, 0, size, size);
  const sx = (pp.x - span / 2) / TILE;
  const sy = (pp.y - span / 2) / TILE;
  ctx.imageSmoothingEnabled = false;
  ctx.drawImage(img, sx * px, sy * px, (span / TILE) * px, (span / TILE) * px, 0, 0, size, size);
  const toMap = (x: number, y: number): [number, number] => [(x - pp.x) * k + size / 2, (y - pp.y) * k + size / 2];
  /** 太遠的標記貼在小地圖邊緣，知道往哪個方向走 */
  const toEdge = (x: number, y: number, inset = 7): [number, number] => {
    const [mx, my] = toMap(x, y);
    const dx = mx - size / 2;
    const dy = my - size / 2;
    const d = Math.hypot(dx, dy);
    const max = size / 2 - inset;
    return d > max ? [size / 2 + (dx / d) * max, size / 2 + (dy / d) * max] : [mx, my];
  };
  for (const cn of s.coins) {
    const [x, y] = toMap(cn.x, cn.y);
    ctx.fillStyle = cn.donut ? "#FF80AB" : cn.value >= 50 ? "#00E5FF" : "#FFD600";
    if (cn.donut) {
      ctx.beginPath();
      ctx.arc(x, y, 3, 0, Math.PI * 2);
      ctx.fill();
    } else ctx.fillRect(x - 1.5, y - 1.5, 3, 3);
  }
  // 修車廠、接工作的地方
  for (const sp of s.map.spots) {
    const [x, y] = toEdge(sp.x, sp.y);
    ctx.fillStyle = SPOT_LOOK[sp.kind].color;
    ctx.strokeStyle = "rgba(0,0,0,0.7)";
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.roundRect(x - 4.5, y - 4.5, 9, 9, 2);
    ctx.fill();
    ctx.stroke();
  }
  const flash = Math.floor(time * 6) % 2 === 0;
  for (const c of s.cars) {
    if (c.driver !== "police" || c.wrecked) continue;
    const [x, y] = toMap(c.x, c.y);
    ctx.fillStyle = c.chase ? (flash ? "#FF1744" : "#2979FF") : "#90CAF9";
    ctx.beginPath();
    ctx.arc(x, y, c.chase ? 3.5 : 2.5, 0, Math.PI * 2);
    ctx.fill();
  }
  if (s.heli) {
    const [x, y] = toEdge(s.heli.x, s.heli.y);
    ctx.strokeStyle = flash ? "#FF1744" : "#FFFFFF";
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.moveTo(x - 5, y - 5);
    ctx.lineTo(x + 5, y + 5);
    ctx.moveTo(x + 5, y - 5);
    ctx.lineTo(x - 5, y + 5);
    ctx.stroke();
  }
  // 工作的目標：黃色會跳的點
  const m = s.mission;
  if (m) {
    const after = m.kind === "race" ? m.route[m.done + 1] : undefined;
    if (after) {
      const [x, y] = toEdge(after.x, after.y);
      ctx.fillStyle = "rgba(255,234,0,0.45)";
      ctx.beginPath();
      ctx.arc(x, y, 3.5, 0, Math.PI * 2);
      ctx.fill();
    }
    const [x, y] = toEdge(m.target.x, m.target.y);
    const pulse = (Math.sin(time * 6) + 1) / 2;
    ctx.fillStyle = TARGET_COLOR;
    ctx.strokeStyle = "rgba(0,0,0,0.8)";
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.arc(x, y, 4.5 + pulse * 2, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
  }
  // 自己：白色箭頭
  const a = s.player.car !== null ? (findCar(s, s.player.car)?.angle ?? 0) : s.player.angle;
  ctx.translate(size / 2, size / 2);
  ctx.rotate(a);
  ctx.fillStyle = "#FFFFFF";
  ctx.strokeStyle = "#00C853";
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.moveTo(6, 0);
  ctx.lineTo(-4, -4);
  ctx.lineTo(-2, 0);
  ctx.lineTo(-4, 4);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();
  ctx.restore();
  ctx.strokeStyle = "rgba(255,255,255,0.6)";
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.arc(size / 2, size / 2, size / 2 - 1, 0, Math.PI * 2);
  ctx.stroke();
}
