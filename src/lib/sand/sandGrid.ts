/**
 * 格子沙（falling sand 細胞自動機，側視圖）。
 * 畫面切成固定大小的格子，每格最多一粒沙或一滴水；第 0 列在最上面。
 * 所有函式皆為純運算，方便測試。
 */

export const EMPTY = 0;
/** 鬆沙：往下掉，下面被擋住就往左下 / 右下滑 */
export const LOOSE = 1;
/** 被模具壓過的紮實沙：只會直直往下掉，不會往旁邊滑，所以能維持形狀 */
export const PACKED = 2;
/** 工具本體（手指 / 模具）暫時佔住的格子，沙進不來 */
export const WALL = 3;
/** 水：往下流、往兩旁攤平，碰到乾沙會被吸進去把沙弄濕 */
export const WATER = 4;

const KIND_MASK = 7;
const TINT_SHIFT = 3;
const TINT_MASK = 3;
/** 每粒沙帶的色差種類數，跟著沙粒一起移動 */
export const TINT_COUNT = 4;
/** 濕沙旗標（只對沙有意義）：顏色變深、比較黏，落差夠大才會滑下去 */
export const WET = 32;
const DYE_SHIFT = 6;
/** 染色沙有幾種（0 是原色沙，1～3 是染過的） */
export const DYE_COUNT = 3;

/** 被擠開的沙最遠落在工具外側幾格內 */
const DISPLACE_SPREAD = 10;
/** 沙交給 eject 時只從工具旁邊這幾格出發，看起來才像被推出去的 */
const EJECT_SPREAD = 4;
/** 每粒被擠開的沙試幾個落點，挑最低的（沙堆才不會變成細高的柱子） */
const DISPLACE_TRIES = 3;
/** 往下壓的時候，某一側剩不到這麼多欄、另一側比較寬，就全部擠到寬的那一側 */
const DISPLACE_MIN_ROOM = 4;
/** 濕鬆沙旁邊要有幾格深的落差才會滑下去（乾沙是 1 格），所以濕沙可以堆得比較陡 */
const WET_SLIDE_DROP = 3;
/**
 * 沙粒的動量（motion）：低 7 位元是速度，單位是 1/32 格每步；最高位元是往哪一邊滑。
 * 停住的沙一定是 0，所以沙堆靜止後不會自己又動起來。
 */
const SPEED_MASK = 127;
const GO_RIGHT = 128;
const SPEED_UNIT = 32;
/** 腳下剛空掉時就掉一整格（慢了沙堆裡會出現一堆小洞），之後每步加 GRAVITY，最快到 SPEED_MAX */
const SPEED_START = SPEED_UNIT;
/** 停著的沙開始往斜下滑時的速度 */
const SLIDE_START = 14;
const GRAVITY = 1;
export const SPEED_MAX = 3 * SPEED_UNIT;
/** 停著的沙旁邊空了，每步有這個機率滑下去；已經在滑的一定繼續滑，看起來才會一片一片崩 */
const SLIDE_CHANCE = 0.4;
/** 往斜下滑一格增加、在平的地方滾一格減少的速度：滾到坡度約 30 度才停得住 */
const SLIDE_GAIN = 5;
const ROLL_COST = 9;
/** 掉落超過這個速度才算「從高處掉下來」：會往隨機一邊濺開，不然就照原來的方向繼續滑 */
const LAND_SPEED = SPEED_UNIT + 6;
/** 從高處掉到沙面上時留下多少速度往旁邊滾 */
const LAND_KEEP = 0.5;
/** 水往下最多滲過幾格濕沙去弄濕底下的乾沙；更深的地方保持乾的，水會積在上面 */
const SOAK_DEPTH = 10;
/** 水弄濕一粒沙之後自己被吸掉的機率 */
const ABSORB_CHANCE = 0.4;
/** 沙在水裡每步往下沉的機率（比在空氣中慢） */
const SINK_CHANCE = 0.5;
/** 水每步最多往旁邊流幾格 */
const WATER_FLOW = 4;
/** 模擬一步時，從上一步有變化的範圍往外多看幾格（能影響到的鄰居都要醒著） */
const WAKE_COLS = WATER_FLOW + 1;
const WAKE_ROWS_UP = Math.max(WET_SLIDE_DROP, SOAK_DEPTH) + 1;

export interface SandGrid {
  cols: number;
  rows: number;
  /** 每格一個位元組：低 3 位元是種類，接著 2 位元色差、1 位元濕沙旗標，最高 2 位元是染色 */
  cells: Uint8Array;
  /** 每格沙粒的速度與方向，見 SPEED_MASK / GO_RIGHT */
  motion: Uint8Array;
  /** 牆的斜度（機關的木板用）：-1 / 1 是上面的沙會往左 / 往右溜，0 是平的。沒給就全部是平的 */
  slide?: Int8Array;
}

/**
 * 有變化的格子範圍（含兩端）；c1 < c0 代表空的。
 * 模擬只掃這個範圍、畫面也只更新這個範圍，沙靜止時就幾乎不花時間。
 */
export interface Region {
  c0: number;
  r0: number;
  c1: number;
  r1: number;
}

export interface ToolProfile {
  id: string;
  label: string;
  color: string;
  /** 工具半寬（px） */
  halfWidth: number;
  /** 工具本體高度（px），從底緣往上畫 */
  bodyHeight: number;
  /**
   * 回傳距離中心 dx（px）處塑形面相對工具底緣的位置（px）。
   * 正值 = 在底緣下方（實心，往下壓沙）；負值 = 在底緣上方（倒扣模具的凹槽）。
   */
  profile: (dx: number) => number;
}

type Rand = () => number;
type Inside = (col: number, row: number) => boolean;
/** 接手被擠開的沙（例如讓它飛起來）：從 (col, row) 出發，buried 是原本埋在那裡下面幾格；fromCol 是原本在哪一欄 */
export type Eject = (cell: number, col: number, row: number, buried: number, fromCol: number) => void;


export const kindOf = (cell: number) => cell & KIND_MASK;
export const tintOf = (cell: number) => (cell >> TINT_SHIFT) & TINT_MASK;
/** 沙染成第幾種顏色（0 = 原色）；推、壓、弄濕、沖散都不會褪色 */
export const dyeOf = (cell: number) => cell >> DYE_SHIFT;
export const isWet = (cell: number) => (cell & WET) !== 0 && isSand(cell);

const randomTint = (rand: Rand) => Math.floor(rand() * TINT_COUNT) << TINT_SHIFT;
const looseGrain = (rand: Rand) => LOOSE | randomTint(rand);

const isSand = (cell: number) => {
  const kind = cell & KIND_MASK;
  return kind === LOOSE || kind === PACKED;
};

/** 站得住東西的格子：沙或工具本體（水不算） */
export const isSolid = (cell: number) => {
  const kind = cell & KIND_MASK;
  return kind === LOOSE || kind === PACKED || kind === WALL;
};

// ---------- 變化範圍 ----------

export const makeRegion = (): Region => ({ c0: 1, r0: 1, c1: 0, r1: 0 });

export const regionIsEmpty = (region: Region) =>
  region.c1 < region.c0 || region.r1 < region.r0;

export function clearRegion(region: Region): void {
  region.c0 = 1;
  region.r0 = 1;
  region.c1 = 0;
  region.r1 = 0;
}

/** 把 [c0, c1] × [r0, r1] 併進 region */
export function markRegion(
  region: Region,
  c0: number,
  r0: number,
  c1: number,
  r1: number
): void {
  if (c1 < c0 || r1 < r0) return;
  if (regionIsEmpty(region)) {
    region.c0 = c0;
    region.r0 = r0;
    region.c1 = c1;
    region.r1 = r1;
    return;
  }
  if (c0 < region.c0) region.c0 = c0;
  if (r0 < region.r0) region.r0 = r0;
  if (c1 > region.c1) region.c1 = c1;
  if (r1 > region.r1) region.r1 = r1;
}

export const unionRegion = (into: Region, other: Region) =>
  markRegion(into, other.c0, other.r0, other.c1, other.r1);

export const markAll = (region: Region, g: SandGrid) =>
  markRegion(region, 0, 0, g.cols - 1, g.rows - 1);

// ---------- 建立與統計 ----------

export function createSandGrid(
  cols: number,
  rows: number,
  rand: Rand = Math.random
): SandGrid {
  const cells = new Uint8Array(cols * rows);
  const base = rows * 0.22;
  const bump = rows * 0.18;
  const center = cols / 2;
  const sigma = cols / 6;
  for (let c = 0; c < cols; c++) {
    const d = (c - center) / sigma;
    const height = Math.min(rows - 1, Math.round(base + bump * Math.exp(-d * d)));
    for (let r = rows - height; r < rows; r++) {
      cells[r * cols + c] = looseGrain(rand);
    }
  }
  return { cols, rows, cells, motion: new Uint8Array(cols * rows) };
}

/** 直拿、橫拿之間高度差這麼多就不是「網址列收起來」這種小變化 */
const BIG_RESIZE = 0.2;

/**
 * 畫面大小改變時舊的第 row 列要搬到哪一列。小變化從底部對齊；
 * 轉方向時照高度比例縮放，沙堆才不會高到超出畫面。
 */
export function resizeRow(row: number, oldRows: number, rows: number): number {
  const up = oldRows - 1 - row;
  const k = Math.abs(rows / oldRows - 1) < BIG_RESIZE ? 1 : rows / oldRows;
  return Math.max(0, Math.min(rows - 1, rows - 1 - Math.round(up * k)));
}

export const resizeCol = (col: number, oldCols: number, cols: number) =>
  Math.max(0, Math.min(cols - 1, Math.round((col * (cols - 1)) / Math.max(1, oldCols - 1))));

/** 畫面大小改變時保留原本的沙：每一格就近去舊沙盤找對應的那一格 */
export function resizeGrid(old: SandGrid, cols: number, rows: number): SandGrid {
  if (old.cols === cols && old.rows === rows) return old;
  const size = cols * rows;
  const g: SandGrid = { cols, rows, cells: new Uint8Array(size), motion: new Uint8Array(size) };
  const small = Math.abs(rows / old.rows - 1) < BIG_RESIZE;
  for (let r = 0; r < rows; r++) {
    const up = rows - 1 - r;
    const src = old.rows - 1 - (small ? up : Math.floor((up * old.rows) / rows));
    if (src < 0) continue;
    for (let c = 0; c < cols; c++) {
      g.cells[r * cols + c] = old.cells[src * old.cols + resizeCol(c, cols, old.cols)];
    }
  }
  return g;
}

export function countSand(g: SandGrid): number {
  let n = 0;
  for (let i = 0; i < g.cells.length; i++) if (isSand(g.cells[i])) n++;
  return n;
}

export function countWater(g: SandGrid): number {
  let n = 0;
  for (let i = 0; i < g.cells.length; i++) {
    if ((g.cells[i] & KIND_MASK) === WATER) n++;
  }
  return n;
}

export function countWet(g: SandGrid): number {
  let n = 0;
  for (let i = 0; i < g.cells.length; i++) if (isWet(g.cells[i])) n++;
  return n;
}

// ---------- 模擬 ----------

/**
 * 模擬一步，只掃 region（往外多看幾格）：由下往上，懸空的鬆沙越掉越快；
 * 落地後帶著剩下的速度往旁邊滾，下面被擋住的鬆沙往左下 / 右下滑（濕沙要落差夠大才滑，也不會滾）；
 * 紮實沙直直往下，每步一格；沙會沉進水裡。
 * 水往下流、往斜下流、再往兩旁攤平，碰到乾沙會把它弄濕並有機會被吸掉。
 * 每列隨機決定掃描方向，避免沙堆偏向某一邊。
 * 這一步有變化的格子範圍併進 out（下一步只需要掃 out），回傳有變化的格子數。
 */
export function stepRegion(
  g: SandGrid,
  region: Region,
  rand: Rand,
  out: Region
): number {
  if (regionIsEmpty(region)) return 0;
  const { cols, rows, cells, motion, slide } = g;
  const cLo = Math.max(0, region.c0 - WAKE_COLS);
  const cHi = Math.min(cols - 1, region.c1 + WAKE_COLS);
  const rLo = Math.max(0, region.r0 - WAKE_ROWS_UP);
  const rHi = Math.min(rows - 1, region.r1 + 1);

  let minC = cols;
  let maxC = -1;
  let minR = rows;
  let maxR = -1;
  let changed = 0;
  // 同一步大家用同一個零頭，速度一樣的沙就會整片一起掉，不會散開
  const jitter = rand();

  for (let r = rHi; r >= rLo; r--) {
    const hasBelow = r < rows - 1;
    const dir = rand() < 0.5 ? 1 : -1;
    const rowBase = r * cols;
    for (let c = dir > 0 ? cLo : cHi; c >= cLo && c <= cHi; c += dir) {
      const i = rowBase + c;
      const v = cells[i];
      if (v === EMPTY) continue;
      const kind = v & KIND_MASK;
      if (kind === WALL) continue;

      // 這一格的變化範圍：欄 [lo, hi]、列 [r, bottom]
      let lo = c;
      let hi = c;
      let bottom = r;

      if (kind === WATER) {
        let done = false;
        if (hasBelow) {
          const below = i + cols;
          const b = cells[below];
          if (b === EMPTY) {
            cells[below] = v;
            cells[i] = EMPTY;
            bottom = r + 1;
            done = true;
          } else {
            const bk = b & KIND_MASK;
            if (bk === LOOSE || bk === PACKED) {
              // 往下滲：穿過已經濕的沙，弄濕第一粒乾沙
              let j = below;
              for (let d = 1; d <= SOAK_DEPTH && r + d < rows; d++, j += cols) {
                const x = cells[j];
                const xk = x & KIND_MASK;
                if (xk !== LOOSE && xk !== PACKED) break;
                if ((x & WET) === 0) {
                  cells[j] = x | WET;
                  bottom = r + d;
                  if (rand() < ABSORB_CHANCE) cells[i] = EMPTY;
                  done = true;
                  break;
                }
              }
            }
            if (!done) {
              const left = c > 0 && cells[below - 1] === EMPTY;
              const right = c < cols - 1 && cells[below + 1] === EMPTY;
              if (left || right) {
                const to =
                  left && right
                    ? rand() < 0.5
                      ? below - 1
                      : below + 1
                    : left
                      ? below - 1
                      : below + 1;
                cells[to] = v;
                cells[i] = EMPTY;
                bottom = r + 1;
                if (to < below) lo = c - 1;
                else hi = c + 1;
                done = true;
              }
            }
          }
        }
        if (!done) {
          // 旁邊的乾沙吸水
          const l = c > 0 ? cells[i - 1] : EMPTY;
          const rt = c < cols - 1 ? cells[i + 1] : EMPTY;
          const lDry = (l & WET) === 0 && isSand(l);
          const rDry = (rt & WET) === 0 && isSand(rt);
          if (lDry || rDry) {
            if (lDry && (!rDry || rand() < 0.5)) {
              cells[i - 1] = l | WET;
              lo = c - 1;
            } else {
              cells[i + 1] = rt | WET;
              hi = c + 1;
            }
            if (rand() < ABSORB_CHANCE) cells[i] = EMPTY;
            done = true;
          }
        }
        if (!done) {
          // 往旁邊流：先試隨機的一邊，不通再試另一邊
          let side = rand() < 0.5 ? 1 : -1;
          let d = 0;
          for (let attempt = 0; attempt < 2 && d === 0; attempt++) {
            if (attempt === 1) side = -side;
            while (d < WATER_FLOW) {
              const nc = c + side * (d + 1);
              if (nc < 0 || nc >= cols || cells[i + side * (d + 1)] !== EMPTY) break;
              d++;
            }
          }
          if (d === 0) continue;
          const tc = c + side * d;
          cells[i + side * d] = v;
          cells[i] = EMPTY;
          if (tc < c) lo = tc;
          else hi = tc;
          // 順著掃描方向流的水這一步不要再被掃到一次
          if (side === dir) c = tc;
        }
      } else {
        const m = motion[i];
        if (!hasBelow) {
          motion[i] = 0;
          continue;
        }
        const below = i + cols;
        const b = cells[below];
        if (b === EMPTY) {
          bottom = r + 1;
          if (kind === PACKED) {
            // 整塊一起掉，形狀才不會散掉
            cells[below] = v;
            cells[i] = EMPTY;
          } else {
            const speed = Math.min(SPEED_MAX, Math.max(SPEED_START, m & SPEED_MASK) + GRAVITY);
            let fall = Math.floor(speed / SPEED_UNIT + jitter);
            let to = i;
            while (fall > 0 && bottomOf(to, cols) + 1 < rows && cells[to + cols] === EMPTY) {
              to += cols;
              fall--;
            }
            motion[i] = 0;
            motion[to] = (m & GO_RIGHT) | speed;
            if (to !== i) {
              cells[i] = EMPTY;
              cells[to] = v;
              bottom = bottomOf(to, cols);
            }
          }
        } else if ((b & KIND_MASK) === WATER) {
          // 沉進水裡：沙和水交換位置；這一步沒沉下去也要保持醒著
          if (rand() < SINK_CHANCE) {
            cells[below] = v;
            cells[i] = b;
          }
          motion[i] = 0;
          bottom = r + 1;
        } else if (kind === LOOSE) {
          const speed = m & SPEED_MASK;
          let left: boolean;
          let right: boolean;
          if (v & WET) {
            const deep = r + WET_SLIDE_DROP < rows;
            left = deep && c > 0 && columnEmpty(cells, below - 1, cols);
            right = deep && c < cols - 1 && columnEmpty(cells, below + 1, cols);
          } else {
            left = c > 0 && passable(cells[below - 1]);
            right = c < cols - 1 && passable(cells[below + 1]);
          }
          // 剛從空中掉下來的隨機選一邊；已經在滑的照原來的方向
          const landing = speed > LAND_SPEED;
          const goRight = speed === 0 || landing ? rand() < 0.5 : (m & GO_RIGHT) !== 0;
          motion[i] = 0;
          if (left || right) {
            if (speed === 0 && rand() >= SLIDE_CHANCE) {
              bottom = r + 1; // 還沒滑，但要保持醒著
            } else {
              const toRight = left && right ? goRight : right;
              const to = toRight ? below + 1 : below - 1;
              const next = Math.min(SPEED_UNIT, Math.max(SLIDE_START, speed * (landing ? LAND_KEEP : 1)) + SLIDE_GAIN);
              const t = cells[to];
              cells[to] = v;
              cells[i] = t;
              if (t === EMPTY) motion[to] = next | (toRight ? GO_RIGHT : 0);
              bottom = r + 1;
              if (toRight) hi = c + 1;
              else lo = c - 1;
            }
          } else if (slide && slide[below] !== 0) {
            // 木板很滑：再緩的坡也會往低的那邊溜
            const side = slide[below];
            if (c + side < 0 || c + side >= cols || cells[i + side] !== EMPTY) continue;
            cells[i + side] = v;
            cells[i] = EMPTY;
            motion[i + side] = SLIDE_START | (side > 0 ? GO_RIGHT : 0);
            if (side > 0) hi = c + 1;
            else lo = c - 1;
            if (side === dir) c += dir;
          } else {
            // 沒有坡可以滑：靠剩下的速度在平的地方滾，滾不動就停
            const rest = Math.floor(landing ? Math.min(SPEED_UNIT, speed * LAND_KEEP) : speed) - ROLL_COST;
            if (rest <= 0 || (v & WET) !== 0) continue;
            const canLeft = c > 0 && cells[i - 1] === EMPTY;
            const canRight = c < cols - 1 && cells[i + 1] === EMPTY;
            const toRight = landing && canLeft !== canRight ? canRight : goRight;
            if (!(toRight ? canRight : canLeft)) continue;
            const to = toRight ? i + 1 : i - 1;
            cells[to] = v;
            cells[i] = EMPTY;
            motion[to] = rest | (toRight ? GO_RIGHT : 0);
            if (toRight) hi = c + 1;
            else lo = c - 1;
            // 順著掃描方向滾的，這一步不要再被掃到一次
            if (toRight === dir > 0) c += dir;
          }
        } else {
          continue;
        }
      }

      changed++;
      if (lo < minC) minC = lo;
      if (hi > maxC) maxC = hi;
      if (r < minR) minR = r;
      if (bottom > maxR) maxR = bottom;
    }
  }
  if (changed > 0) markRegion(out, minC, minR, maxC, maxR);
  return changed;
}

const bottomOf = (index: number, cols: number) => Math.floor(index / cols);

/** 乾的鬆沙可以滑進去的格子：空的，或是水（跟水交換位置） */
const passable = (cell: number) => cell === EMPTY || (cell & KIND_MASK) === WATER;

/** 從 index 開始往下連續 WET_SLIDE_DROP 格都是空的 */
function columnEmpty(cells: Uint8Array, index: number, cols: number): boolean {
  for (let k = 0, j = index; k < WET_SLIDE_DROP; k++, j += cols) {
    if (cells[j] !== EMPTY) return false;
  }
  return true;
}

const stepIn = makeRegion();
const stepOut = makeRegion();

/** 模擬一步（整張都掃）。 */
export function stepGrid(g: SandGrid, rand: Rand = Math.random): void {
  clearRegion(stepIn);
  markAll(stepIn, g);
  clearRegion(stepOut);
  stepRegion(g, stepIn, rand, stepOut);
}

/**
 * 天氣：隨機抽 cells.length × rate 格，抽到露在空氣中的水就蒸發；
 * sunny 時抽到的濕沙也會被曬乾。跟沙有沒有在動無關，所以靜止的水窪也會慢慢乾掉。
 * 回傳有變化的格子數。
 */
export function weatherStep(
  g: SandGrid,
  rate: number,
  sunny: boolean,
  rand: Rand = Math.random,
  dirty?: Region
): number {
  const { cols, cells } = g;
  const n = cells.length;
  const want = n * rate;
  let samples = Math.floor(want);
  if (rand() < want - samples) samples++;
  let changed = 0;
  for (let k = 0; k < samples; k++) {
    const i = Math.floor(rand() * n);
    const v = cells[i];
    if (v === EMPTY) continue;
    const kind = v & KIND_MASK;
    if (kind === WATER) {
      if (i >= cols && cells[i - cols] !== EMPTY) continue;
      cells[i] = EMPTY;
    } else if (sunny && (v & WET) !== 0 && (kind === LOOSE || kind === PACKED)) {
      cells[i] = v & ~WET;
    } else {
      continue;
    }
    changed++;
    if (dirty) {
      const r = Math.floor(i / cols);
      const c = i - r * cols;
      markRegion(dirty, c, r, c, r);
    }
  }
  return changed;
}

// ---------- 工具 ----------

/**
 * 工具「推 / 壓」沙：[c0, c1] × [r0, r1] 內 inside 為 true 的沙粒與水被擠到範圍外側，
 * 落在外側附近最低的空位，沙會變回鬆沙（濕的還是濕的）。
 * dir > 0.3 只擠到右邊、dir < -0.3 只擠到左邊，否則擠到離得近的那一側
 * （那一側太窄、另一側比較寬時改擠到寬的那一側）；
 * 該側沒有空間（貼著邊界）就改擠到另一側，完全沒有空位的沙會被丟棄。
 * 有給 eject 時，沙不直接放下，而是從緊貼著工具的地方交給 eject（水還是照原本的擠開）。
 * 回傳被移動的粒數。
 */
export function displace(
  g: SandGrid,
  c0: number,
  r0: number,
  c1: number,
  r1: number,
  inside: Inside,
  dir: number,
  rand: Rand = Math.random,
  dirty?: Region,
  eject?: Eject
): number {
  const { cols, rows, cells } = g;
  const spread = eject ? EJECT_SPREAD : DISPLACE_SPREAD;
  const cLo = Math.max(0, c0);
  const cHi = Math.min(cols - 1, c1);
  const rLo = Math.max(0, r0);
  const rHi = Math.min(rows - 1, r1);
  const mid = (c0 + c1) / 2;
  const rightLo = c1 + 1;
  const rightHi = Math.min(cols - 1, c1 + spread);
  const leftLo = Math.max(0, c0 - spread);
  const leftHi = c0 - 1;
  const rightRoom = rightHi - rightLo + 1;
  const leftRoom = leftHi - leftLo + 1;
  const hasRight = rightRoom > 0;
  const hasLeft = leftRoom > 0;
  // 貼著沙盤邊緣往下壓：窄的那一側會被堆成一根細柱子，改擠到另一側
  const avoidRight = rightRoom < DISPLACE_MIN_ROOM && leftRoom > rightRoom;
  const avoidLeft = leftRoom < DISPLACE_MIN_ROOM && rightRoom > leftRoom;

  let moved = 0;
  for (let r = rLo; r <= rHi; r++) {
    for (let c = cLo; c <= cHi; c++) {
      const i = r * cols + c;
      const v = cells[i];
      const water = (v & KIND_MASK) === WATER;
      if ((!water && !isSand(v)) || !inside(c, r)) continue;
      cells[i] = EMPTY;
      moved++;
      if (dirty) markRegion(dirty, c, r, c, r);

      let toRight = dir > 0.3 ? true : dir < -0.3 ? false : c >= mid;
      if (toRight && (!hasRight || (avoidRight && dir <= 0.3))) toRight = false;
      else if (!toRight && (!hasLeft || (avoidLeft && dir >= -0.3))) toRight = true;
      if (toRight ? !hasRight : !hasLeft) continue;
      const lo = toRight ? rightLo : leftLo;
      const span = (toRight ? rightHi : leftHi) - lo + 1;

      let bestRow = -1;
      let bestCol = 0;
      for (let t = 0; t < DISPLACE_TRIES; t++) {
        const tc = lo + Math.floor(rand() * span);
        let tr = r;
        while (tr >= 0 && cells[tr * cols + tc] !== EMPTY) tr--;
        if (tr > bestRow) {
          bestRow = tr;
          bestCol = tc;
        }
      }
      if (bestRow >= 0 && eject && !water) {
        eject(v, bestCol, bestRow, r - bestRow, c);
      } else if (bestRow >= 0) {
        cells[bestRow * cols + bestCol] = water ? v : LOOSE | (v & ~KIND_MASK);
        if (dirty) markRegion(dirty, bestCol, bestRow, bestCol, bestRow);
      }
    }
  }
  return moved;
}

/** 從 (col, row) 開始往下，把連續的沙標成紮實；起點不是沙就不做事。 */
export function packBelow(
  g: SandGrid,
  col: number,
  row: number,
  dirty?: Region
): void {
  if (col < 0 || col >= g.cols) return;
  const top = Math.max(0, row);
  let r = top;
  for (; r < g.rows; r++) {
    const i = r * g.cols + col;
    const v = g.cells[i];
    if (!isSand(v)) break;
    g.cells[i] = PACKED | (v & ~KIND_MASK);
  }
  if (dirty && r > top) markRegion(dirty, col, top, col, r - 1);
}

/**
 * 把 [c0, c1] × [r0, r1] 內 inside 為 true 的空格填成紮實沙（模具裡預先裝好的沙）。
 * 回傳填入的粒數。
 */
export function fillPacked(
  g: SandGrid,
  c0: number,
  r0: number,
  c1: number,
  r1: number,
  inside: Inside,
  rand: Rand = Math.random,
  dirty?: Region
): number {
  const cLo = Math.max(0, c0);
  const rLo = Math.max(0, r0);
  const cHi = Math.min(g.cols - 1, c1);
  const rHi = Math.min(g.rows - 1, r1);
  let added = 0;
  for (let r = rLo; r <= rHi; r++) {
    for (let c = cLo; c <= cHi; c++) {
      const i = r * g.cols + c;
      if (g.cells[i] !== EMPTY || !inside(c, r)) continue;
      g.cells[i] = PACKED | randomTint(rand);
      added++;
    }
  }
  if (dirty && added > 0) markRegion(dirty, cLo, rLo, cHi, rHi);
  return added;
}

function pour(
  g: SandGrid,
  col: number,
  row: number,
  count: number,
  spreadCols: number,
  kind: number,
  rand: Rand,
  dirty?: Region
): number {
  const r = Math.max(0, Math.min(g.rows - 1, row));
  let added = 0;
  for (let k = 0; k < count; k++) {
    const c = col + Math.round((rand() - 0.5) * spreadCols);
    if (c < 0 || c >= g.cols) continue;
    const i = r * g.cols + c;
    if (g.cells[i] !== EMPTY) continue;
    g.cells[i] = kind | randomTint(rand);
    added++;
    if (dirty) markRegion(dirty, c, r, c, r);
  }
  return added;
}

/**
 * 在 (col, row) 附近 spreadCols 寬的範圍內放入最多 count 粒鬆沙，只放進空格。
 * dye 是染色（0 = 原色）。回傳實際加入的粒數。
 */
export function pourGrid(
  g: SandGrid,
  col: number,
  row: number,
  count: number,
  spreadCols: number,
  rand: Rand = Math.random,
  dirty?: Region,
  dye = 0
): number {
  return pour(g, col, row, count, spreadCols, LOOSE | (dye << DYE_SHIFT), rand, dirty);
}

/** 跟 pourGrid 一樣，但倒的是水。 */
export function pourWater(
  g: SandGrid,
  col: number,
  row: number,
  count: number,
  spreadCols: number,
  rand: Rand = Math.random,
  dirty?: Region
): number {
  return pour(g, col, row, count, spreadCols, WATER, rand, dirty);
}

/** 把 [c0, c1] × [r0, r1] 內 inside 為 true 的空格暫時變成牆，讓沙靠在工具上。 */
export function stampWall(
  g: SandGrid,
  c0: number,
  r0: number,
  c1: number,
  r1: number,
  inside: Inside
): void {
  const cHi = Math.min(g.cols - 1, c1);
  const rHi = Math.min(g.rows - 1, r1);
  for (let r = Math.max(0, r0); r <= rHi; r++) {
    for (let c = Math.max(0, c0); c <= cHi; c++) {
      const i = r * g.cols + c;
      if (g.cells[i] === EMPTY && inside(c, r)) g.cells[i] = WALL;
    }
  }
}

/** 清掉 [c0, c1] × [r0, r1] 內的牆；原本靠在牆上的沙要醒過來，所以清過的範圍併進 dirty。 */
export function clearWall(
  g: SandGrid,
  c0: number,
  r0: number,
  c1: number,
  r1: number,
  dirty?: Region
): void {
  const cLo = Math.max(0, c0);
  const rLo = Math.max(0, r0);
  const cHi = Math.min(g.cols - 1, c1);
  const rHi = Math.min(g.rows - 1, r1);
  for (let r = rLo; r <= rHi; r++) {
    for (let c = cLo; c <= cHi; c++) {
      const i = r * g.cols + c;
      if (g.cells[i] === WALL) g.cells[i] = EMPTY;
    }
  }
  if (dirty) markRegion(dirty, cLo, rLo, cHi, rHi);
}

export const TOOL_PROFILES: ToolProfile[] = [
  {
    id: "flat",
    label: "壓平",
    color: "#4FC3F7",
    halfWidth: 48,
    bodyHeight: 26,
    profile: () => 12,
  },
  {
    id: "castle",
    label: "城堡",
    color: "#EF5350",
    halfWidth: 65,
    bodyHeight: 58,
    // 倒扣的城堡模具：5 段，塔（高 46）與城牆（高 28）交錯，最外側為模具邊緣
    profile: (dx) => {
      const seg = Math.floor((dx + 65) / 26);
      return seg % 2 === 0 ? -46 : -28;
    },
  },
  {
    id: "wave",
    label: "波浪",
    color: "#81C784",
    halfWidth: 54,
    bodyHeight: 44,
    profile: (dx) => -(22 + 9 * Math.sin(dx / 9)),
  },
  {
    id: "dome",
    label: "小山",
    color: "#FFD54F",
    halfWidth: 42,
    bodyHeight: 54,
    profile: (dx) => -Math.sqrt(Math.max(0, 42 * 42 - dx * dx)),
  },
  {
    id: "tower",
    label: "高塔",
    color: "#BA68C8",
    halfWidth: 30,
    bodyHeight: 86,
    // 細細高高的塔：兩邊是矮牆，中間的塔身往上收成尖頂
    profile: (dx) => {
      const a = Math.abs(dx);
      if (a > 20) return -24;
      return -(48 + (20 - a) * 1.3);
    },
  },
  {
    id: "steps",
    label: "金字塔",
    color: "#FF8A65",
    halfWidth: 60,
    bodyHeight: 62,
    // 階梯金字塔：每 12px 高一階，共 5 階
    profile: (dx) => -(10 * (5 - Math.min(4, Math.floor(Math.abs(dx) / 12)))),
  },
  {
    id: "heart",
    label: "愛心",
    color: "#F06292",
    halfWidth: 44,
    bodyHeight: 56,
    // 兩個圓頂靠在一起，中間凹下去
    profile: (dx) => {
      const a = Math.abs(dx) - 22;
      return -(20 + Math.sqrt(Math.max(0, 22 * 22 - a * a)));
    },
  },
];
