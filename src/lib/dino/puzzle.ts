/**
 * 恐龍拼圖：恐龍清單、切片、版面配置與吸附判斷（純函式，方便測試）。
 */

/** 每張恐龍圖的 SVG 座標大小（正方形） */
export const ART_SIZE = 300;

export type DinoId =
  | "trex"
  | "triceratops"
  | "stegosaurus"
  | "brachiosaurus"
  | "pteranodon"
  | "ankylosaurus"
  | "velociraptor"
  | "spinosaurus"
  | "parasaurolophus"
  | "pachycephalosaurus"
  | "plesiosaurus"
  | "baby";

export interface Dino {
  id: DinoId;
  name: string;
  color: string;
}

export const DINOS: Dino[] = [
  { id: "trex", name: "暴龍", color: "#66BB6A" },
  { id: "triceratops", name: "三角龍", color: "#FFA726" },
  { id: "stegosaurus", name: "劍龍", color: "#26A69A" },
  { id: "brachiosaurus", name: "腕龍", color: "#42A5F5" },
  { id: "pteranodon", name: "翼手龍", color: "#EC407A" },
  { id: "ankylosaurus", name: "甲龍", color: "#8D6E63" },
  { id: "velociraptor", name: "迅猛龍", color: "#7E57C2" },
  { id: "spinosaurus", name: "棘龍", color: "#EF5350" },
  { id: "parasaurolophus", name: "副櫛龍", color: "#C0CA33" },
  { id: "pachycephalosaurus", name: "厚頭龍", color: "#5C6BC0" },
  { id: "plesiosaurus", name: "蛇頸龍", color: "#00838F" },
  { id: "baby", name: "恐龍寶寶", color: "#FF8A65" },
];

export const LEVELS = [
  { cols: 2, rows: 2 },
  { cols: 3, rows: 2 },
  { cols: 4, rows: 2 },
  // 下面兩種是給大一點的小朋友挑戰的，要自己選
  { cols: 4, rows: 3 },
  { cols: 4, rows: 4 },
];

/** 第一次進來的難度：8 片（跟原本一樣） */
export const DEFAULT_LEVEL = 2;

export interface Rect {
  x: number;
  y: number;
  w: number;
  h: number;
}

export interface Point {
  x: number;
  y: number;
}

/** 第 i 片在原圖上的範圍（由左到右、由上到下編號） */
export function pieceRect(i: number, cols: number, rows: number): Rect {
  const w = ART_SIZE / cols;
  const h = ART_SIZE / rows;
  return { x: (i % cols) * w, y: Math.floor(i / cols) * h, w, h };
}

export interface PuzzleLayout {
  board: { x: number; y: number; size: number };
  cellW: number;
  cellH: number;
  /** 榫頭最多凸出多遠（px），沒有榫頭時為 0 */
  margin: number;
  /** 托盤上的碎片縮小的比例 */
  trayScale: number;
  /** 托盤上每個位置的左上角（不含榫頭、已縮小） */
  tray: Point[];
  /** 拼板上第 i 格的左上角 */
  slot: (i: number) => Point;
}

/** 有榫頭時，托盤上的碎片縮小成這個比例（拿起來就恢復原大），拼板才不會被擠小 */
export const TRAY_SCALE = 0.75;
/** 碎片很多（12 片以上）時托盤上縮得更小，拼板才不會被擠得太小 */
export const TRAY_SCALE_MANY = 0.6;

/** 為了讓拼板更大，托盤上的碎片最多再縮到這個比例，而且短邊不能小於 TRAY_MIN_PX */
const TRAY_SCALE_FLOOR = 0.45;
const TRAY_MIN_PX = 42;
/** 拼板變大和碎片變小怎麼取捨：0 是只管拼板，1 是一樣重要 */
const TRAY_WEIGHT = 0.5;

/** 托盤上碎片縮小的比例（起點）：沒有榫頭不縮，碎片多的縮更小 */
export function trayScaleFor(n: number, tabs: boolean): number {
  if (!tabs) return 1;
  return n >= 12 ? TRAY_SCALE_MANY : TRAY_SCALE;
}

interface Fit {
  size: number;
  side: "bottom" | "right";
  /** 托盤排幾欄 */
  k: number;
  ts: number;
  /** 一片在托盤上連同榫頭的寬高、以及它佔的格子（以拼板邊長為 1） */
  pw: number;
  ph: number;
  fw: number;
  fh: number;
}

/** 托盤縮成 ts 時，拼板最大可以多大：托盤放下面或右邊、排成幾欄都試一遍 */
function fitBoard(w: number, h: number, cols: number, rows: number, gap: number, e: number, ts: number, spin: boolean): Fit {
  const n = cols * rows;
  const pw = (1 / cols + 2 * e) * ts;
  const ph = (1 / rows + 2 * e) * ts;
  const fw = spin ? Math.max(pw, ph) : pw;
  const fh = spin ? Math.max(pw, ph) : ph;
  let best = { size: 0, side: "bottom" as "bottom" | "right", k: n };
  for (let k = 1; k <= n; k++) {
    const r = Math.ceil(n / k);
    const bottom = Math.min(w - 2 * gap, (w - (k + 1) * gap) / (k * fw), (h - (r + 2) * gap) / (1 + r * fh));
    const right = Math.min(h - 2 * gap, (h - (r + 1) * gap) / (r * fh), (w - (k + 2) * gap) / (1 + k * fw));
    if (bottom > best.size) best = { size: bottom, side: "bottom", k };
    if (right > best.size) best = { size: right, side: "right", k };
  }
  return { ...best, ts, pw, ph, fw, fh };
}

/**
 * 在 w×h 的區域裡擺一塊正方形拼板和放碎片的托盤（碎片跟拼板上的格子一樣大）。
 * 托盤放在拼板下方或右邊、排成幾欄都試一遍，挑拼板最大的那種。
 * tabs 為 true 時碎片四周會凸出榫頭（最多 margin），間距也把榫頭算進去；
 * 托盤上的碎片從 trayScaleFor() 的比例開始縮，縮小一點能讓拼板明顯變大就再縮，但不會小到不好按。
 * spin 為 true 時（轉轉模式）碎片會轉 90 度，托盤上每格留成正方形，碎片置中，轉到哪個方向都不會壓到旁邊。
 */
export function layoutPuzzle(
  w: number,
  h: number,
  cols: number,
  rows: number,
  gap = 12,
  tabs = false,
  spin = false
): PuzzleLayout {
  const n = cols * rows;
  const e = tabs ? TAB * TAB_REACH * Math.min(1 / cols, 1 / rows) : 0;
  // 托盤用原本的比例排一次，再試縮小一點能不能換到夠大的拼板
  const first = trayScaleFor(n, tabs);
  let best = fitBoard(w, h, cols, rows, gap, e, first, spin);
  if (tabs) {
    const worth = (f: Fit) => f.size * f.ts ** TRAY_WEIGHT;
    for (let ts = first - 0.05; ts >= TRAY_SCALE_FLOOR - 1e-9; ts -= 0.05) {
      const f = fitBoard(w, h, cols, rows, gap, e, Math.round(ts * 100) / 100, spin);
      if ((f.size / Math.max(cols, rows)) * f.ts >= TRAY_MIN_PX && worth(f) > worth(best)) best = f;
    }
  }

  const { ts, pw, ph, fw, fh } = best;
  const size = Math.max(0, best.size);
  const { k, side } = best;
  const cellW = size / cols;
  const cellH = size / rows;
  const margin = e * size;
  const footW = fw * size;
  const footH = fh * size;
  const r = Math.ceil(n / k);
  const trayW = k * footW + (k - 1) * gap;
  const trayH = r * footH + (r - 1) * gap;

  let board: PuzzleLayout["board"];
  let trayX: number;
  let trayY: number;
  if (side === "bottom") {
    const y0 = (h - (size + gap + trayH)) / 2;
    board = { x: (w - size) / 2, y: y0, size };
    trayX = (w - trayW) / 2;
    trayY = y0 + size + gap;
  } else {
    const x0 = (w - (size + gap + trayW)) / 2;
    board = { x: x0, y: (h - size) / 2, size };
    trayX = x0 + size + gap;
    trayY = (h - trayH) / 2;
  }

  const tray: Point[] = [];
  for (let i = 0; i < n; i++) {
    const row = Math.floor(i / k);
    // 最後一排沒排滿時置中
    const inRow = Math.min(k, n - row * k);
    const rowX = trayX + (trayW - (inRow * footW + (inRow - 1) * gap)) / 2;
    // 碎片放在這一格的正中間（只有轉轉模式的正方形格子會有空隙）
    tray.push({
      x: rowX + (i % k) * (footW + gap) + (footW - pw * size) / 2 + margin * ts,
      y: trayY + row * (footH + gap) + (footH - ph * size) / 2 + margin * ts,
    });
  }

  const slot = (i: number): Point => ({
    x: board.x + (i % cols) * cellW,
    y: board.y + Math.floor(i / cols) * cellH,
  });

  return { board, cellW, cellH, margin, trayScale: ts, tray, slot };
}

/**
 * 碎片（左上角 x,y）的中心有沒有落在那一格裡。
 * minReach（px）：格子很小時（12、16 片）至少放寬到這麼遠，小手不用放得那麼準。
 */
export function isNearSlot(
  x: number,
  y: number,
  slotX: number,
  slotY: number,
  cellW: number,
  cellH: number,
  minReach = 0
): boolean {
  return Math.abs(x - slotX) <= Math.max(cellW / 2, minReach) && Math.abs(y - slotY) <= Math.max(cellH / 2, minReach);
}

/**
 * 拖曳時碎片中心離正確那一格的中心這麼近（以格子大小為 1）就亮起那一格，告訴小朋友「放這裡」。
 * 比放得上去的 0.5 再近一點，亮起來時放手一定吸得上去。
 */
export const HINT_REACH = 0.45;

// ---------- 轉轉模式 ----------

/** 一開始每片轉了幾個 90 度（順時針 0～3）；至少一半的碎片是歪的 */
export function randomTurns(n: number, rand: () => number = Math.random): number[] {
  const turns = Array.from({ length: n }, () => Math.floor(rand() * 4));
  // 不夠歪就從前面開始把正的碎片轉一下
  const need = Math.ceil(n / 2);
  for (let i = 0; i < n && turns.filter((t) => t !== 0).length < need; i++) {
    if (turns[i] === 0) turns[i] = 1 + Math.floor(rand() * 3);
  }
  return turns;
}

/** 轉正了沒（t 是累計轉了幾個 90 度，點一下就加一，可以超過 3） */
export const isUpright = (t: number) => ((t % 4) + 4) % 4 === 0;

/** 0..n-1 打亂的順序（不會剛好照原順序，托盤才不會一眼就是答案） */
export function shuffledOrder(n: number, rand: () => number = Math.random): number[] {
  const order = Array.from({ length: n }, (_, i) => i);
  if (n < 2) return order;
  do {
    for (let i = n - 1; i > 0; i--) {
      const j = Math.floor(rand() * (i + 1));
      [order[i], order[j]] = [order[j], order[i]];
    }
  } while (order.every((v, i) => v === i));
  return order;
}

// ---------- 公母頭（榫頭） ----------

/** 榫頭大小：較短邊的比例；最多凸出榫頭大小的幾倍 */
export const TAB = 0.25;
export const TAB_REACH = 1.1;

/** 一片的四個邊：1 凸出（公頭）、-1 凹進（母頭）、0 平的（拼圖外框） */
export interface Edges {
  top: number;
  right: number;
  bottom: number;
  left: number;
}

/** 隨機決定每條內部邊誰凸誰凹；相鄰兩片一定一凸一凹，外框是平的 */
export function makeEdges(cols: number, rows: number, rand: () => number = Math.random): Edges[] {
  const edges: Edges[] = Array.from({ length: cols * rows }, () => ({ top: 0, right: 0, bottom: 0, left: 0 }));
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      const i = r * cols + c;
      if (c < cols - 1) {
        const v = rand() < 0.5 ? 1 : -1;
        edges[i].right = v;
        edges[i + 1].left = -v;
      }
      if (r < rows - 1) {
        const v = rand() < 0.5 ? 1 : -1;
        edges[i].bottom = v;
        edges[i + cols].top = -v;
      }
    }
  }
  return edges;
}

/**
 * 榫頭的形狀：以邊的中點為原點，[沿著邊, 往外] 的座標（單位是榫頭大小）。
 * 左右對稱，所以相鄰那片反方向走同一條邊時剛好是同一條曲線。
 */
const KNOB: [number, number][][] = [
  [[-0.15, 0], [-0.25, 0.25], [-0.4, 0.45]],
  [[-0.6, 0.75], [-0.35, 1.05], [0, 1.05]],
  [[0.35, 1.05], [0.6, 0.75], [0.4, 0.45]],
  [[0.25, 0.25], [0.15, 0], [0.5, 0]],
];

const f2 = (v: number) => Math.round(v * 100) / 100;

/**
 * 一片的外形（SVG path），矩形左上角在 (x, y)、大小 w×h，順時針走一圈。
 * tab 為榫頭大小（px），通常是 TAB × 較短邊。
 */
export function piecePath(x: number, y: number, w: number, h: number, e: Edges, tab: number): string {
  const parts = [`M${f2(x)},${f2(y)}`];
  // 每條邊：起點、方向、往外的法線、長度、凸凹
  const sides: [number, number, number, number, number, number, number, number][] = [
    [x, y, 1, 0, 0, -1, w, e.top],
    [x + w, y, 0, 1, 1, 0, h, e.right],
    [x + w, y + h, -1, 0, 0, 1, w, e.bottom],
    [x, y + h, 0, -1, -1, 0, h, e.left],
  ];
  for (const [sx, sy, dx, dy, nx, ny, len, sign] of sides) {
    const at = (a: number, b: number) => {
      const along = len / 2 + a * tab;
      const out = b * tab * sign;
      return `${f2(sx + dx * along + nx * out)},${f2(sy + dy * along + ny * out)}`;
    };
    if (sign !== 0) {
      parts.push(`L${at(-0.5, 0)}`);
      for (const [c1, c2, p] of KNOB) parts.push(`C${at(c1[0], c1[1])} ${at(c2[0], c2[1])} ${at(p[0], p[1])}`);
    }
    parts.push(`L${f2(sx + dx * len)},${f2(sy + dy * len)}`);
  }
  parts.push("Z");
  return parts.join(" ");
}
