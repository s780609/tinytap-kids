/**
 * 城市狂飆的城市地圖（純函式，方便測試）。
 * 棋盤狀街道：每 BLOCK 格一條雙線道（右側通行），中間是街區；
 * 街區外圈是人行道，裡面是大樓、公園或停車場，正中間一塊是警察局。
 * 城市分成五區（市中心高樓、住宅區小房子、工業區倉庫、商圈、海濱公園），
 * 另外有修車噴漆廠、快遞中心、賽車俱樂部這幾個可以接工作的地方；路口有紅綠燈。
 */

import { rand, randInt } from "../tank/rng.ts";

export const TILE = 32;
/** 每個街區（含道路）佔幾格 */
export const BLOCK = 12;
/** 每個方向有幾個街區 */
export const BLOCKS = 7;
/** 道路條數（每個方向） */
export const ROADS = BLOCKS + 1;
/** 地圖邊長（格） */
export const MAP_N = BLOCKS * BLOCK + 2;
export const WORLD = MAP_N * TILE;

export const T = {
  Road: 0,
  Sidewalk: 1,
  Building: 2,
  Grass: 3,
  Tree: 4,
  Parking: 5,
} as const;
export type T = (typeof T)[keyof typeof T];

export type BlockKind = "buildings" | "houses" | "park" | "parking" | "police" | "garage" | "depot" | "race";

/** 城市的五個區 */
export type District = "downtown" | "homes" | "docks" | "north" | "seaside";

export const DISTRICT_NAMES: Record<District, string> = {
  downtown: "市中心",
  homes: "楓葉社區",
  docks: "碼頭工業區",
  north: "山腳商圈",
  seaside: "海濱公園",
};

export function districtOfBlock(bx: number, by: number): District {
  if (bx <= 1) return "homes";
  if (bx >= BLOCKS - 2) return "docks";
  if (by <= 1) return "north";
  if (by >= BLOCKS - 2) return "seaside";
  return "downtown";
}

/** 這個位置（像素）在哪一區；馬路中線是分界 */
export function districtAt(x: number, y: number): District {
  const block = (v: number) => Math.max(0, Math.min(BLOCKS - 1, Math.floor((v / TILE - 1) / BLOCK)));
  return districtOfBlock(block(x), block(y));
}

/** 可以接工作 / 修車的地點 */
export type SpotKind = "garage" | "delivery" | "race";

export interface Spot {
  kind: SpotKind;
  x: number;
  y: number;
}

export interface Building {
  /** 以格為單位 */
  x: number;
  y: number;
  w: number;
  h: number;
  /** 屋頂顏色 */
  color: string;
  /** 高度（越大牆越長），0.08～0.3 */
  height: number;
  /** 屋頂上的裝飾 */
  roof: "plain" | "ac" | "helipad" | "garden" | "tank";
  /** 外觀：一般樓房、市中心高樓、斜屋頂小房子、鐵皮倉庫 */
  style: "block" | "tower" | "house" | "warehouse";
  police?: boolean;
  /** 屋頂上的招牌字 */
  sign?: string;
}

export interface CityMap {
  tiles: Uint8Array;
  buildings: Building[];
  blocks: BlockKind[];
  /** 停車場裡停好的車位置（像素、朝向）；kind 有給就停那種車 */
  parked: { x: number; y: number; angle: number; kind?: string }[];
  /** 警察局門口（被抓後從這裡出發） */
  station: { x: number; y: number };
  /** 修車噴漆廠、快遞中心、賽車俱樂部門口的光圈 */
  spots: Spot[];
}

const TOWER_COLORS = ["#5C7C9C", "#6E8FA8", "#4F6F8F", "#7A8FA6", "#56707F", "#8497B0", "#607D8B"];
const HOUSE_COLORS = ["#C8553D", "#D9793B", "#B5483A", "#3E8E7E", "#7A5C99", "#C99A3B", "#A0522D"];
const WAREHOUSE_COLORS = ["#7D8A92", "#8C6E5A", "#5F7F8E", "#9A8F7A", "#6B7780"];

/** 固定位置的特別街區 */
const SPECIAL: { bx: number; by: number; kind: "garage" | "depot" | "race" }[] = [
  { bx: 1, by: 4, kind: "garage" },
  { bx: 5, by: 1, kind: "garage" },
  { bx: 5, by: 4, kind: "depot" },
  { bx: 3, by: 6, kind: "race" },
];

const SPECIAL_LOOK: Record<"garage" | "depot" | "race", { color: string; sign: string; spot: SpotKind; cars: string[] }> = {
  garage: { color: "#00838F", sign: "修車噴漆", spot: "garage", cars: [] },
  depot: { color: "#EF6C00", sign: "快遞中心", spot: "delivery", cars: ["van", "pickup"] },
  race: { color: "#6A1B9A", sign: "賽車俱樂部", spot: "race", cars: ["sports", "sports"] },
};

/** 各區的公園、停車場比例 */
const DISTRICT_MIX: Record<District, { park: number; parking: number }> = {
  downtown: { park: 0.08, parking: 0.1 },
  homes: { park: 0.18, parking: 0.06 },
  docks: { park: 0.04, parking: 0.28 },
  north: { park: 0.12, parking: 0.14 },
  seaside: { park: 0.45, parking: 0.1 },
};

const ROOF_COLORS = ["#8D6E63", "#78909C", "#A1887F", "#90A4AE", "#B0BEC5", "#BCAAA4", "#7E8C9A", "#9E9D89", "#C5A880", "#8C7B9E"];

export function tileAt(m: CityMap, tx: number, ty: number): T {
  if (tx < 0 || ty < 0 || tx >= MAP_N || ty >= MAP_N) return T.Building;
  return m.tiles[ty * MAP_N + tx] as T;
}

/** 車子和人都過不去的格子 */
export function isSolid(t: T): boolean {
  return t === T.Building || t === T.Tree;
}

/** 這一格屬於道路（含路口） */
export function isRoadIndex(i: number): boolean {
  return i % BLOCK < 2;
}

/** 路口（兩條路交會）的格子 */
export function isIntersection(tx: number, ty: number): boolean {
  return isRoadIndex(tx) && isRoadIndex(ty);
}

/** 方向：0 東、1 南、2 西、3 北 */
export type Dir = 0 | 1 | 2 | 3;
export const DIR_VEC: [number, number][] = [
  [1, 0],
  [0, 1],
  [-1, 0],
  [0, -1],
];

/**
 * 車道中心線（像素）：東西向的車看 y，南北向的車看 x。
 * 右側通行：往東在下面那一格、往西在上面；往南在左邊、往北在右邊。
 */
export function laneCoord(dir: Dir, road: number): number {
  const base = road * BLOCK;
  if (dir === 0) return (base + 1.5) * TILE;
  if (dir === 2) return (base + 0.5) * TILE;
  if (dir === 1) return (base + 0.5) * TILE;
  return (base + 1.5) * TILE;
}

/** 往 dir 開的車進入第 (ix, iy) 個路口前停的點 */
export function entryPoint(dir: Dir, ix: number, iy: number): { x: number; y: number } {
  const x0 = ix * BLOCK * TILE;
  const y0 = iy * BLOCK * TILE;
  if (dir === 0) return { x: x0 - 6, y: laneCoord(0, iy) };
  if (dir === 2) return { x: x0 + 2 * TILE + 6, y: laneCoord(2, iy) };
  if (dir === 1) return { x: laneCoord(1, ix), y: y0 - 6 };
  return { x: laneCoord(3, ix), y: y0 + 2 * TILE + 6 };
}

/** 從第 (ix, iy) 個路口往 dir 開出去的點 */
export function exitPoint(dir: Dir, ix: number, iy: number): { x: number; y: number } {
  const x0 = ix * BLOCK * TILE;
  const y0 = iy * BLOCK * TILE;
  if (dir === 0) return { x: x0 + 2 * TILE + 6, y: laneCoord(0, iy) };
  if (dir === 2) return { x: x0 - 6, y: laneCoord(2, iy) };
  if (dir === 1) return { x: laneCoord(1, ix), y: y0 + 2 * TILE + 6 };
  return { x: laneCoord(3, ix), y: y0 - 6 };
}

/** 在路口可以往哪些方向開（不出地圖、不迴轉） */
export function exitsAt(ix: number, iy: number, from: Dir): Dir[] {
  const out: Dir[] = [];
  for (const d of [0, 1, 2, 3] as Dir[]) {
    if (d === (from + 2) % 4) continue;
    const nx = ix + DIR_VEC[d][0];
    const ny = iy + DIR_VEC[d][1];
    if (nx >= 0 && ny >= 0 && nx < ROADS && ny < ROADS) out.push(d);
  }
  // 死路（角落）才准迴轉
  return out.length > 0 ? out : [((from + 2) % 4) as Dir];
}

// ---------- 紅綠燈 ----------

/** 一輪紅綠燈幾 tick（60 tick/秒） */
export const LIGHT_CYCLE = 600;
const LIGHT_GREEN = 240;
const LIGHT_YELLOW = 45;

export type Light = "green" | "yellow" | "red";

/** 這個路口有沒有紅綠燈（地圖四個角落只是轉彎，不用） */
export function hasLights(ix: number, iy: number): boolean {
  const edgeX = ix === 0 || ix === ROADS - 1;
  const edgeY = iy === 0 || iy === ROADS - 1;
  return !(edgeX && edgeY);
}

/**
 * 往 dir 開的車在第 (ix, iy) 個路口看到的燈號。
 * 東西向先綠、黃，全紅一下再換南北向；每個路口錯開一點。
 */
export function lightFor(tick: number, ix: number, iy: number, dir: Dir): Light {
  if (!hasLights(ix, iy)) return "green";
  const t = (tick + ((ix * 7 + iy * 13) % 6) * 100) % LIGHT_CYCLE;
  const local = dir === 0 || dir === 2 ? t : (t + LIGHT_CYCLE / 2) % LIGHT_CYCLE;
  return local < LIGHT_GREEN ? "green" : local < LIGHT_GREEN + LIGHT_YELLOW ? "yellow" : "red";
}

/** 第 (ix, iy) 個路口的中心（像素） */
export function intersectionCenter(ix: number, iy: number): { x: number; y: number } {
  return { x: (ix * BLOCK + 1) * TILE, y: (iy * BLOCK + 1) * TILE };
}

/** 路燈站在這一格人行道上（每個街區外圈八盞） */
export function isLampTile(tx: number, ty: number): boolean {
  const lx = tx % BLOCK;
  const ly = ty % BLOCK;
  const edgeX = lx === 2 || lx === BLOCK - 1;
  const edgeY = ly === 2 || ly === BLOCK - 1;
  return (edgeX && (ly === 4 || ly === 9)) || (edgeY && (lx === 4 || lx === 9));
}

/** 路燈的燈臂往哪邊伸：靠近的那條馬路 */
export function lampFacing(tx: number, ty: number): [number, number] {
  const lx = tx % BLOCK;
  const ly = ty % BLOCK;
  if (ly === 4 || ly === 9) return [lx === 2 ? -1 : 1, 0];
  return [0, ly === 2 ? -1 : 1];
}

function setTile(tiles: Uint8Array, x: number, y: number, t: T) {
  tiles[y * MAP_N + x] = t;
}

/** 把街區內部切成幾棟大樓，大樓之間留一格小巷 */
function splitLot(x: number, y: number, w: number, h: number, depth: number, st: { seed: number }, out: { x: number; y: number; w: number; h: number }[]) {
  const canSplitW = w >= 5;
  const canSplitH = h >= 5;
  if (depth >= 2 || (!canSplitW && !canSplitH) || (depth > 0 && rand(st) < 0.3)) {
    out.push({ x, y, w, h });
    return;
  }
  const vertical = canSplitW && (!canSplitH || rand(st) < 0.5);
  if (vertical) {
    const cut = randInt(st, 2, w - 3);
    splitLot(x, y, cut, h, depth + 1, st, out);
    splitLot(x + cut + 1, y, w - cut - 1, h, depth + 1, st, out);
  } else {
    const cut = randInt(st, 2, h - 3);
    splitLot(x, y, w, cut, depth + 1, st, out);
    splitLot(x, y + cut + 1, w, h - cut - 1, depth + 1, st, out);
  }
}

export function createMap(seed = 20261125): CityMap {
  const st = { seed };
  const tiles = new Uint8Array(MAP_N * MAP_N).fill(T.Sidewalk);
  const buildings: Building[] = [];
  const blocks: BlockKind[] = [];
  const parked: CityMap["parked"] = [];

  // 道路
  for (let y = 0; y < MAP_N; y++) {
    for (let x = 0; x < MAP_N; x++) {
      if (isRoadIndex(x) || isRoadIndex(y)) setTile(tiles, x, y, T.Road);
    }
  }

  const center = Math.floor(BLOCKS / 2);
  const spots: Spot[] = [];
  let station = { x: 0, y: 0 };
  const fill = (x0: number, y0: number, w: number, h: number, t: T) => {
    for (let y = y0; y < y0 + h; y++) for (let x = x0; x < x0 + w; x++) setTile(tiles, x, y, t);
  };
  const addBuilding = (b: Building) => {
    buildings.push(b);
    fill(b.x, b.y, b.w, b.h, T.Building);
  };
  for (let by = 0; by < BLOCKS; by++) {
    for (let bx = 0; bx < BLOCKS; bx++) {
      // 街區內部（人行道裡面那 8×8）
      const ix = bx * BLOCK + 3;
      const iy = by * BLOCK + 3;
      const inner = BLOCK - 4;
      const district = districtOfBlock(bx, by);
      const special = SPECIAL.find((sp) => sp.bx === bx && sp.by === by);
      let kind: BlockKind;
      if (bx === center && by === center) kind = "police";
      else if (special) kind = special.kind;
      else {
        const r = rand(st);
        const mix = DISTRICT_MIX[district];
        kind = r < mix.park ? "park" : r < mix.park + mix.parking ? "parking" : district === "homes" ? "houses" : "buildings";
      }
      blocks.push(kind);

      if (kind === "park") {
        for (let y = iy; y < iy + inner; y++) {
          for (let x = ix; x < ix + inner; x++) {
            const edge = x === ix || y === iy || x === ix + inner - 1 || y === iy + inner - 1;
            // 中間十字小路，四周隨機種樹
            const path = x === ix + inner / 2 || y === iy + inner / 2;
            setTile(tiles, x, y, path ? T.Sidewalk : !edge && rand(st) < 0.22 ? T.Tree : T.Grass);
          }
        }
      } else if (kind === "parking") {
        fill(ix, iy, inner, inner, T.Parking);
        // 上下兩排車位，隨機停幾台車
        for (const row of [iy + 0.75, iy + inner - 0.75]) {
          for (let k = 0; k < inner; k++) {
            if (rand(st) < 0.35) {
              parked.push({ x: (ix + k + 0.5) * TILE, y: row * TILE, angle: row < iy + inner / 2 ? Math.PI / 2 : -Math.PI / 2 });
            }
          }
        }
      } else if (kind === "police") {
        // 警察局：上半是大樓，下半是門口廣場
        addBuilding({ x: ix + 1, y: iy, w: inner - 2, h: 4, color: "#3F51B5", height: 0.18, roof: "helipad", style: "block", police: true, sign: "警察局" });
        fill(ix, iy + 4, inner, inner - 4, T.Parking);
        station = { x: (ix + inner / 2) * TILE, y: (iy + 5) * TILE };
        parked.push({ x: (ix + 1.5) * TILE, y: (iy + 6.5) * TILE, angle: -Math.PI / 2 });
        parked.push({ x: (ix + inner - 1.5) * TILE, y: (iy + 6.5) * TILE, angle: -Math.PI / 2 });
      } else if (kind === "garage" || kind === "depot" || kind === "race") {
        // 上面一棟有招牌的房子，下面是空地，門口有一圈光
        const look = SPECIAL_LOOK[kind];
        fill(ix, iy, inner, inner, T.Parking);
        addBuilding({ x: ix + 1, y: iy, w: inner - 2, h: 3, color: look.color, height: 0.12, roof: "plain", style: "block", sign: look.sign });
        spots.push({ kind: look.spot, x: (ix + inner / 2) * TILE, y: (iy + 5) * TILE });
        look.cars.forEach((car, i) => {
          parked.push({ x: (ix + (i === 0 ? 0.75 : inner - 0.75)) * TILE, y: (iy + 6.5) * TILE, angle: -Math.PI / 2, kind: car });
        });
      } else if (kind === "houses") {
        // 四個角落各一棟小房子，中間是草地院子和幾棵樹
        fill(ix, iy, inner, inner, T.Grass);
        for (const [hx, hy] of [
          [0, 0],
          [5, 0],
          [0, 5],
          [5, 5],
        ]) {
          if (rand(st) < 0.15) {
            // 這一塊留著當花園
            setTile(tiles, ix + hx + 1, iy + hy + 1, T.Tree);
            continue;
          }
          const wide = rand(st) < 0.5;
          addBuilding({
            x: ix + hx,
            y: iy + hy,
            w: wide ? 3 : 2,
            h: wide ? 2 : 3,
            color: HOUSE_COLORS[randInt(st, 0, HOUSE_COLORS.length - 1)],
            height: 0.05 + rand(st) * 0.04,
            roof: "plain",
            style: "house",
          });
        }
        for (const [gx, gy] of [
          [3, 3],
          [4, 4],
          [3, 0],
          [4, 7],
        ]) {
          if (rand(st) < 0.5) setTile(tiles, ix + gx, iy + gy, T.Tree);
        }
      } else {
        const lots: { x: number; y: number; w: number; h: number }[] = [];
        // 工業區的倉庫大間一點
        splitLot(ix, iy, inner, inner, district === "docks" ? 1 : 0, st, lots);
        for (const lot of lots) {
          const r = rand(st);
          const style: Building["style"] = district === "downtown" ? "tower" : district === "docks" ? "warehouse" : "block";
          const palette = style === "tower" ? TOWER_COLORS : style === "warehouse" ? WAREHOUSE_COLORS : ROOF_COLORS;
          const b: Building = {
            ...lot,
            color: palette[randInt(st, 0, palette.length - 1)],
            height: style === "tower" ? 0.24 + rand(st) * 0.26 : style === "warehouse" ? 0.07 + rand(st) * 0.06 : 0.08 + rand(st) * 0.22,
            roof: r < 0.35 ? "ac" : r < 0.5 ? "tank" : r < 0.62 ? "garden" : r < 0.7 && lot.w >= 4 && lot.h >= 4 ? "helipad" : "plain",
            style,
          };
          addBuilding(b);
        }
      }
    }
  }

  return { tiles, buildings, blocks, parked, station, spots };
}

/** 隨機找一個某種地形的格子中心（像素），找不到回傳 null */
export function randomTileOf(
  m: CityMap,
  st: { seed: number },
  kinds: T[],
  near?: { x: number; y: number; min: number; max: number },
  tries = 40
): { x: number; y: number } | null {
  for (let i = 0; i < tries; i++) {
    let tx: number;
    let ty: number;
    if (near) {
      const a = rand(st) * Math.PI * 2;
      const d = near.min + rand(st) * (near.max - near.min);
      tx = Math.floor((near.x + Math.cos(a) * d) / TILE);
      ty = Math.floor((near.y + Math.sin(a) * d) / TILE);
    } else {
      tx = randInt(st, 0, MAP_N - 1);
      ty = randInt(st, 0, MAP_N - 1);
    }
    if (kinds.includes(tileAt(m, tx, ty)) && tx >= 0 && ty >= 0 && tx < MAP_N && ty < MAP_N) {
      return { x: (tx + 0.5) * TILE, y: (ty + 0.5) * TILE };
    }
  }
  return null;
}
