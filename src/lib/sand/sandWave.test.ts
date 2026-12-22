import { test } from "node:test";
import assert from "node:assert/strict";
import {
  EMPTY,
  LOOSE,
  PACKED,
  WATER,
  clearRegion,
  countSand,
  countWater,
  countWet,
  kindOf,
  makeRegion,
  regionIsEmpty,
  stepRegion,
  unionRegion,
  type SandGrid,
} from "./sandGrid.ts";
import {
  WAVE_IN_TICKS,
  WAVE_OUT_TICKS,
  createWave,
  stepWave,
  waveDone,
  waveFront,
  waveReach,
  waveRising,
} from "./sandWave.ts";

/** 固定種子的亂數，讓測試可重現 */
const seeded = (seed = 1) => {
  let s = seed;
  return () => {
    s = (s * 1664525 + 1013904223) % 4294967296;
    return s / 4294967296;
  };
};

/** 平平的一層沙，depth 格厚 */
const flatSand = (cols: number, rows: number, depth: number, kind = LOOSE): SandGrid => {
  const cells = new Uint8Array(cols * rows);
  for (let r = rows - depth; r < rows; r++) cells.fill(kind, r * cols, (r + 1) * cols);
  return { cols, rows, cells, motion: new Uint8Array(cols * rows) };
};

/** 每個 tick：海浪一步，接著格子沙跑三步（跟遊戲裡一樣） */
const run = (g: SandGrid, dir: 1 | -1, rand: () => number, onTick?: (tick: number) => void) => {
  const wave = createWave(dir);
  const sim = makeRegion();
  const scratch = makeRegion();
  let tick = 0;
  while (stepWave(g, wave, rand, sim)) {
    for (let k = 0; k < 3; k++) {
      clearRegion(scratch);
      stepRegion(g, sim, rand, scratch);
      clearRegion(sim);
      unionRegion(sim, scratch);
    }
    onTick?.(tick++);
  }
  return wave;
};

/** 某種格子在第 split 欄左邊 / 右邊（含）各有幾格 */
const sides = (g: SandGrid, split: number, want: (cell: number) => boolean) => {
  let left = 0;
  let right = 0;
  for (let r = 0; r < g.rows; r++) {
    for (let c = 0; c < g.cols; c++) {
      if (!want(g.cells[r * g.cols + c])) continue;
      if (c < split) left++;
      else right++;
    }
  }
  return { left, right };
};

const isWater = (v: number) => kindOf(v) === WATER;
const sandCenter = (g: SandGrid) => {
  let sum = 0;
  let n = 0;
  for (let r = 0; r < g.rows; r++) {
    for (let c = 0; c < g.cols; c++) {
      const k = kindOf(g.cells[r * g.cols + c]);
      if (k === LOOSE || k === PACKED) {
        sum += c;
        n++;
      }
    }
  }
  return sum / n;
};

test("浪頭從起點往前走，最遠到 waveReach，然後開始退", () => {
  const g = flatSand(100, 60, 10);
  const w = createWave(1);
  assert.equal(waveFront(g, w), 0);
  let last = 0;
  for (let t = 0; t < WAVE_IN_TICKS; t++) {
    const f = waveFront(g, w);
    assert.ok(f >= last, "浪頭不會往回走");
    last = f;
    w.tick++;
  }
  assert.equal(waveRising(w), false);
  assert.equal(waveFront(g, w), waveReach(g));
  w.tick += WAVE_OUT_TICKS;
  assert.equal(waveDone(w), true);
  assert.equal(stepWave(g, w, seeded()), false, "打完了就不再動");
});

test("從左邊打過來的浪：水大多在浪打到的範圍裡，最遠那一端幾乎沒有", () => {
  const g = flatSand(100, 60, 10);
  const rand = seeded(3);
  let peak = 0;
  let peakTick = -1;
  run(g, 1, rand, (tick) => {
    const n = countWater(g);
    if (n > peak) {
      peak = n;
      peakTick = tick;
    }
    if (tick === WAVE_IN_TICKS - 1) {
      const h = sides(g, waveReach(g), isWater);
      assert.ok(h.left > h.right * 2, `水應該大多在浪打到的範圍裡（裡 ${h.left}、外 ${h.right}）`);
      const far = sides(g, Math.round(g.cols * 0.85), isWater);
      assert.ok(far.right < far.left * 0.1, `最遠的那一端幾乎沒有水（${far.right}）`);
    }
  });
  assert.ok(peak > 50, `浪應該帶來不少水（最多 ${peak}）`);
  assert.ok(peakTick < WAVE_IN_TICKS + 30, "水最多的時候在浪打上來前後");
  assert.ok(countWet(g) > 20, "浪打過的沙會濕");
});

test("浪退回去之後水大多被吸走", () => {
  const g = flatSand(100, 60, 10);
  let peak = 0;
  run(g, 1, seeded(5), () => {
    peak = Math.max(peak, countWater(g));
  });
  assert.ok(countWater(g) < peak * 0.4, `退浪後還剩 ${countWater(g)} / ${peak} 格水`);
});

test("浪會把鬆沙往前推，沙的總數不變", () => {
  const g = flatSand(100, 60, 10);
  // 左邊堆一座小沙丘，讓浪頭有沙可以推
  for (let c = 10; c < 40; c++) {
    for (let r = 40; r < 50; r++) g.cells[r * g.cols + c] = LOOSE;
  }
  const before = countSand(g);
  const centerBefore = sandCenter(g);
  const wave = createWave(1);
  for (let t = 0; t < WAVE_IN_TICKS; t++) stepWave(g, wave, seeded(t + 1));
  assert.equal(countSand(g), before, "沙不會不見或變多");
  assert.ok(sandCenter(g) > centerBefore, "沙整體往右移了一點");
});

test("從右邊打過來的浪是左右相反的", () => {
  const g = flatSand(100, 60, 10);
  run(g, -1, seeded(7), (tick) => {
    if (tick !== WAVE_IN_TICKS - 1) return;
    const h = sides(g, g.cols - waveReach(g), isWater);
    assert.ok(h.right > h.left * 2, `水應該大多在右邊（左 ${h.left}、右 ${h.right}）`);
  });
});

test("浪撞到紮實的城堡只會沖鬆一點點，不會一次就垮", () => {
  const g = flatSand(100, 60, 10);
  // 浪打得到的地方有一座 10 欄寬、15 格高的紮實城堡
  let castle = 0;
  for (let c = 30; c < 40; c++) {
    for (let r = 35; r < 50; r++) {
      g.cells[r * g.cols + c] = PACKED;
      castle++;
    }
  }
  const before = countSand(g);
  run(g, 1, seeded(9));
  let packed = 0;
  for (let i = 0; i < g.cells.length; i++) if (kindOf(g.cells[i]) === PACKED) packed++;
  assert.equal(countSand(g), before, "沙不會不見或變多");
  assert.ok(packed < castle, "撞到的那一面有被沖鬆");
  assert.ok(packed > castle * 0.8, `城堡大部分還在（${packed} / ${castle}）`);
});

test("同一個種子結果一樣；變化範圍會標出來", () => {
  const a = flatSand(80, 50, 8);
  const b = flatSand(80, 50, 8);
  run(a, 1, seeded(11));
  run(b, 1, seeded(11));
  assert.deepEqual(a.cells, b.cells);

  const g = flatSand(80, 50, 8);
  const dirty = makeRegion();
  const w = createWave(1);
  for (let t = 0; t < 10; t++) stepWave(g, w, seeded(t + 2), dirty);
  assert.equal(regionIsEmpty(dirty), false);
  assert.ok(dirty.c0 >= 0 && dirty.c1 < 80 / 2, "只標浪打到的那一邊");
  assert.ok(g.cells.some((v) => v !== EMPTY && isWater(v)));
});
