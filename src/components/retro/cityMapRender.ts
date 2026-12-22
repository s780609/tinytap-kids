/**
 * 城市狂飆的地圖繪圖（純 canvas）：角落的小地圖、整座城市的大地圖，
 * 以及街上和地圖共用的地點圖示、帶路目標。
 */
import { DISTRICT_NAMES, MAP_N, T, TILE, WORLD, tileAt, type District, type SpotKind } from "@/lib/city/map";
import { findCar, type GameState } from "@/lib/city/sim";

type Ctx = CanvasRenderingContext2D;

export const SPOT_LOOK: Record<SpotKind, { color: string; name: string }> = {
  garage: { color: "#26C6DA", name: "修車噴漆廠" },
  delivery: { color: "#FF9F45", name: "快遞中心" },
  race: { color: "#C77DFF", name: "賽車俱樂部" },
};
/** 自己在地圖上選的地方 */
export const GUIDE_COLOR = "#7CF5C4";

/** 地點的圖示：圓牌子，修車廠是扳手、快遞是紙箱、賽車是格子旗（街上、地圖、按鈕都用同一套） */
export function drawSpotIcon(ctx: Ctx, kind: SpotKind, x: number, y: number, r: number): void {
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(r / 12, r / 12);
  ctx.fillStyle = SPOT_LOOK[kind].color;
  ctx.strokeStyle = "#24305E";
  ctx.lineWidth = 2;
  ctx.lineCap = "round";
  ctx.lineJoin = "round";
  ctx.beginPath();
  ctx.arc(0, 0, 11, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();
  if (kind === "garage") {
    ctx.strokeStyle = "#FFFFFF";
    ctx.lineWidth = 3.6;
    ctx.beginPath();
    ctx.moveTo(-4.5, 4.5);
    ctx.lineTo(2, -2);
    ctx.stroke();
    ctx.lineWidth = 2.8;
    ctx.beginPath();
    ctx.arc(3.4, -3.4, 3.2, -0.2, Math.PI * 1.6);
    ctx.stroke();
  } else if (kind === "delivery") {
    ctx.fillStyle = "#A0714F";
    ctx.fillRect(-6, -4, 12, 10);
    ctx.fillStyle = "#C99567";
    ctx.fillRect(-6, -6, 12, 4);
    ctx.fillStyle = "#FFF3CC";
    ctx.fillRect(-1.5, -6, 3, 7);
  } else {
    ctx.fillStyle = "#FFFFFF";
    ctx.fillRect(-4, -6, 10, 7.5);
    ctx.fillStyle = "#24305E";
    for (let i = 0; i < 12; i++) if ((i + Math.floor(i / 4)) % 2 === 0) ctx.fillRect(-4 + (i % 4) * 2.5, -6 + Math.floor(i / 4) * 2.5, 2.5, 2.5);
    ctx.strokeStyle = "#24305E";
    ctx.beginPath();
    ctx.moveTo(-5, -6.5);
    ctx.lineTo(-5, 7);
    ctx.stroke();
  }
  ctx.restore();
}

export const TARGET_COLOR = "#FFEA00";

/** 現在要帶去哪裡：工作的目標、自己在地圖上選的地方，或是推薦的地點 */
export interface Guide {
  x: number;
  y: number;
  spot?: SpotKind;
  /** 自己選的（顏色跟推薦的不一樣，地圖上會畫旗子） */
  picked: boolean;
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

export function drawMinimap(ctx: Ctx, s: GameState, img: HTMLCanvasElement, size: number, dpr: number, time: number, guide: Guide | null): void {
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
    const [x, y] = toEdge(sp.x, sp.y, 9);
    drawSpotIcon(ctx, sp.kind, x, y, 7);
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
  if (!m && guide?.picked) {
    const [x, y] = toEdge(guide.x, guide.y);
    ctx.fillStyle = GUIDE_COLOR;
    ctx.strokeStyle = "rgba(0,0,0,0.8)";
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.arc(x, y, 5, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
  }
  // 自己：白色箭頭
  const a = s.player.car !== null ? (findCar(s, s.player.car)?.angle ?? 0) : s.player.angle;
  drawMe(ctx, size / 2, size / 2, a, 1);
  ctx.restore();
  ctx.strokeStyle = "rgba(255,255,255,0.6)";
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.arc(size / 2, size / 2, size / 2 - 1, 0, Math.PI * 2);
  ctx.stroke();
}

/** 地圖上的自己：白色箭頭 */
function drawMe(ctx: Ctx, x: number, y: number, angle: number, k: number): void {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(angle);
  ctx.scale(k, k);
  ctx.fillStyle = "#FFFFFF";
  ctx.strokeStyle = "#00A152";
  ctx.lineWidth = 1.5;
  ctx.lineJoin = "round";
  ctx.beginPath();
  ctx.moveTo(8, 0);
  ctx.lineTo(-5, -5.5);
  ctx.lineTo(-2.5, 0);
  ctx.lineTo(-5, 5.5);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();
  ctx.restore();
}

/** 整座城市的大地圖（點小地圖打開）：五個區的名字、地點、工作目標、自己 */
export function drawBigMap(ctx: Ctx, s: GameState, img: HTMLCanvasElement, size: number, guide: Guide | null): void {
  const k = size / WORLD;
  ctx.imageSmoothingEnabled = false;
  ctx.drawImage(img, 0, 0, size, size);
  ctx.fillStyle = "rgba(20,23,63,0.25)";
  ctx.fillRect(0, 0, size, size);
  const u = size / 320;
  ctx.font = `800 ${Math.round(15 * u)}px "TinyTap", sans-serif`;
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.lineJoin = "round";
  ctx.lineWidth = 4 * u;
  ctx.strokeStyle = "rgba(20,23,63,0.85)";
  ctx.fillStyle = "#FFFFFF";
  // 每一區的字放在那一區中間、不壓到地點的位置
  const labels: [District, number, number][] = [
    ["homes", 0.145, 0.32],
    ["docks", 0.855, 0.36],
    ["north", 0.5, 0.14],
    ["seaside", 0.5, 0.78],
    ["downtown", 0.5, 0.36],
  ];
  for (const [id, x, y] of labels) {
    // 五個字以上的區名在邊邊，拆成兩行
    const name = DISTRICT_NAMES[id];
    const lines = name.length > 4 ? [name.slice(0, 2), name.slice(2)] : [name];
    lines.forEach((t, i) => {
      const ty = (y + (i - (lines.length - 1) / 2) * 0.055) * size;
      ctx.strokeText(t, x * size, ty);
      ctx.fillText(t, x * size, ty);
    });
  }
  for (const sp of s.map.spots) drawSpotIcon(ctx, sp.kind, sp.x * k, sp.y * k, 12 * u);
  const target = s.mission?.target ?? (guide?.picked ? guide : null);
  if (target) {
    ctx.fillStyle = s.mission ? TARGET_COLOR : GUIDE_COLOR;
    ctx.strokeStyle = "#24305E";
    ctx.lineWidth = 2 * u;
    const x = target.x * k;
    const y = target.y * k;
    // 倒水滴形的圖釘，尖端指著目的地
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.quadraticCurveTo(x - 9 * u, y - 10 * u, x - 9 * u, y - 16 * u);
    ctx.arc(x, y - 16 * u, 9 * u, Math.PI, 0);
    ctx.quadraticCurveTo(x + 9 * u, y - 10 * u, x, y);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = "#24305E";
    ctx.beginPath();
    ctx.arc(x, y - 16 * u, 3.5 * u, 0, Math.PI * 2);
    ctx.fill();
  }
  const car = findCar(s, s.player.car);
  drawMe(ctx, (car?.x ?? s.player.x) * k, (car?.y ?? s.player.y) * k, car?.angle ?? s.player.angle, 1.9 * u);
}
