import { test } from "node:test";
import assert from "node:assert/strict";
import {
  EMPTY,
  LOOSE,
  PACKED,
  WALL,
  WATER,
  WET,
  clearRegion,
  clearWall,
  countSand,
  countWater,
  countWet,
  createSandGrid,
  displace,
  dyeOf,
  fillPacked,
  isWet,
  kindOf,
  makeRegion,
  markAll,
  markRegion,
  packBelow,
  pourGrid,
  pourWater,
  regionIsEmpty,
  resizeGrid,
  resizeRow,
  stampWall,
  stepGrid,
  stepRegion,
  tintOf,
  TOOL_PROFILES,
  unionRegion,
  weatherStep,
  type SandGrid,
} from "./sandGrid.ts";

/** 固定種子的亂數，讓測試可重現 */
const seeded = (seed = 1) => {
  let s = seed;
  return () => {
    s = (s * 1664525 + 1013904223) % 4294967296;
    return s / 4294967296;
  };
};

const emptyGrid = (cols: number, rows: number): SandGrid => {
  const g = createSandGrid(cols, rows, seeded());
  g.cells.fill(EMPTY);
  return g;
};

const at = (g: SandGrid, c: number, r: number) => kindOf(g.cells[r * g.cols + c]);
const put = (g: SandGrid, c: number, r: number, kind: number) => {
  g.cells[r * g.cols + c] = kind;
};
const countKind = (g: SandGrid, kind: number, c0 = 0, c1 = g.cols - 1) => {
  let n = 0;
  for (let r = 0; r < g.rows; r++) {
    for (let c = c0; c <= c1; c++) if (at(g, c, r) === kind) n++;
  }
  return n;
};
const columnHeight = (g: SandGrid, c: number) => {
  let n = 0;
  for (let r = 0; r < g.rows; r++) if (at(g, c, r) !== EMPTY) n++;
  return n;
};
const all = () => true;

test("createSandGrid 建立指定大小，底部有沙、頂部是空的", () => {
  const g = createSandGrid(100, 60, seeded());
  assert.equal(g.cols, 100);
  assert.equal(g.rows, 60);
  assert.equal(g.cells.length, 6000);
  assert.ok(countSand(g) > 0);
  for (let c = 0; c < g.cols; c++) {
    assert.equal(at(g, c, g.rows - 1), LOOSE, `欄 ${c} 底部應有沙`);
    assert.equal(at(g, c, 0), EMPTY, `欄 ${c} 頂部應為空`);
  }
  assert.ok(columnHeight(g, 50) > columnHeight(g, 0), "中間應有小丘");
});

test("stepGrid 讓懸空的沙越掉越快，落地後會停住", () => {
  const g = emptyGrid(41, 120);
  put(g, 20, 0, LOOSE);
  const rand = seeded(2);
  const rowNow = () => Math.floor(g.cells.findIndex((v) => v !== EMPTY) / g.cols);
  const run = (n: number) => {
    const from = rowNow();
    for (let i = 0; i < n; i++) stepGrid(g, rand);
    return rowNow() - from;
  };
  const first = run(20);
  const second = run(20);
  assert.ok(first > 0 && second > first, `應該越掉越快（前 ${first} 格、後 ${second} 格）`);
  run(200);
  assert.equal(rowNow(), 119);
  assert.ok(g.motion.every((m) => m === 0), "停住後沒有剩下的速度");
  assert.equal(countSand(g), 1);
});

test("乾沙倒出來的沙堆坡度大約 30～40 度，不是 45 度的三角形", () => {
  const g = emptyGrid(160, 120);
  const rand = seeded(5);
  for (let i = 0; i < 1500; i++) {
    if (i < 1200) pourGrid(g, 80, 10, 1, 4, rand);
    stepGrid(g, rand);
  }
  const heights = Array.from({ length: g.cols }, (_, c) => columnHeight(g, c));
  const top = Math.max(...heights);
  const width = (k: number) => heights.filter((h) => h >= Math.round(top * k)).length;
  const angle = (Math.atan((2 * top * 0.6) / (width(0.2) - width(0.8))) * 180) / Math.PI;
  assert.ok(angle > 28 && angle < 41, `坡度 ${angle.toFixed(0)} 度`);
});

test("displace 給了 eject 時，沙從工具旁邊交出去、不直接放下", () => {
  const g = emptyGrid(40, 30);
  for (let r = 20; r < 30; r++) for (let c = 0; c < 40; c++) put(g, c, r, LOOSE);
  const out: number[] = [];
  const moved = displace(g, 15, 0, 24, 29, all, 1, seeded(), undefined, (_v, col) => out.push(col));
  assert.equal(out.length, moved);
  assert.equal(countSand(g), 400 - moved);
  assert.ok(out.every((c) => c > 24 && c <= 28), "往右推就從右邊緊貼工具的地方出去");
});

test("stepGrid 會讓沙柱崩落成沙堆，且沙粒數守恆", () => {
  const g = emptyGrid(51, 60);
  for (let r = 20; r < 60; r++) put(g, 25, r, LOOSE);
  const rand = seeded(7);
  for (let i = 0; i < 300; i++) stepGrid(g, rand);
  assert.equal(countSand(g), 40, "沙粒數應守恆");
  assert.ok(columnHeight(g, 25) < 40, "沙柱應該崩落");
  for (let c = 0; c < g.cols - 1; c++) {
    const d = Math.abs(columnHeight(g, c) - columnHeight(g, c + 1));
    assert.ok(d <= 1, `欄 ${c} 坡度過陡（差 ${d}）`);
  }
});

test("紮實的沙不會往旁邊滑，但懸空時會直直掉下去", () => {
  const g = emptyGrid(21, 30);
  for (let r = 20; r < 30; r++) put(g, 10, r, PACKED);
  put(g, 3, 0, PACKED);
  const rand = seeded(3);
  for (let i = 0; i < 100; i++) stepGrid(g, rand);
  assert.equal(columnHeight(g, 10), 10, "紮實沙柱應維持原狀");
  assert.equal(at(g, 3, 29), PACKED, "懸空的紮實沙應落到底");
  assert.equal(countSand(g), 11);
});

test("displace 把範圍內的沙擠到兩側，沙粒數守恆", () => {
  const g = emptyGrid(40, 30);
  for (let r = 20; r < 30; r++) for (let c = 0; c < 40; c++) put(g, c, r, LOOSE);
  const moved = displace(g, 15, 0, 24, 29, all, 0, seeded());
  assert.equal(moved, 100);
  assert.equal(countKind(g, LOOSE, 15, 24), 0, "範圍內應被清空");
  assert.equal(countSand(g), 400, "沙粒數應守恆");
  assert.ok(countKind(g, LOOSE, 0, 14) > 150, "左側應堆高");
  assert.ok(countKind(g, LOOSE, 25, 39) > 150, "右側應堆高");
});

test("displace 往右推時，沙只堆到右邊", () => {
  const g = emptyGrid(40, 30);
  for (let r = 20; r < 30; r++) for (let c = 0; c < 40; c++) put(g, c, r, LOOSE);
  displace(g, 15, 0, 24, 29, all, 1, seeded());
  assert.equal(countKind(g, LOOSE, 0, 14), 150, "左側不應增加");
  assert.equal(countKind(g, LOOSE, 25, 39), 250, "右側應增加");
});

test("displace 只移動 inside 為 true 的格子，被擠開的紮實沙會變鬆", () => {
  const g = emptyGrid(40, 30);
  for (let r = 20; r < 30; r++) for (let c = 0; c < 40; c++) put(g, c, r, PACKED);
  const moved = displace(g, 15, 0, 24, 29, (_c, r) => r < 25, 0, seeded());
  assert.equal(moved, 50);
  assert.equal(countKind(g, LOOSE), 50);
  assert.equal(countKind(g, PACKED), 350);
  assert.equal(at(g, 20, 25), PACKED, "inside 以外的格子不應被動到");
});

test("displace 沒有空位時多的沙會被丟棄，不會出錯", () => {
  const g = emptyGrid(10, 5);
  g.cells.fill(LOOSE);
  const moved = displace(g, 3, 0, 6, 4, all, 0, seeded());
  assert.equal(moved, 20);
  assert.equal(countSand(g), 30);
});

test("packBelow 把指定格子往下連續的沙標成紮實", () => {
  const g = emptyGrid(5, 10);
  for (let r = 4; r < 10; r++) put(g, 2, r, LOOSE);
  put(g, 2, 1, LOOSE);
  packBelow(g, 2, 4);
  for (let r = 4; r < 10; r++) assert.equal(at(g, 2, r), PACKED);
  assert.equal(at(g, 2, 1), LOOSE, "上方不相連的沙不受影響");
  packBelow(g, 3, 4);
  assert.equal(countKind(g, PACKED), 6, "起點不是沙時不做事");
});

test("fillPacked 只把範圍內的空格填成紮實沙，不動原本的沙", () => {
  const g = emptyGrid(10, 10);
  put(g, 4, 5, LOOSE);
  const added = fillPacked(g, 3, 4, 6, 6, (c) => c !== 6, seeded());
  assert.equal(added, 8);
  assert.equal(countKind(g, PACKED), 8);
  assert.equal(at(g, 4, 5), LOOSE, "原本的沙不變");
  assert.equal(at(g, 6, 5), EMPTY, "inside 以外不填");
});

test("pourGrid 在指定位置加入沙粒並回傳實際加入數", () => {
  const g = emptyGrid(30, 20);
  const added = pourGrid(g, 15, 2, 5, 6, seeded());
  assert.ok(added > 0 && added <= 5);
  assert.equal(countSand(g), added);
  assert.equal(countKind(g, LOOSE, 10, 20), added, "沙應落在倒沙點附近");
  g.cells.fill(LOOSE);
  assert.equal(pourGrid(g, 15, 2, 5, 6, seeded()), 0, "沒有空位時不加沙");
});

test("stampWall 的格子會擋住沙，clearWall 後沙繼續往下掉", () => {
  const g = emptyGrid(9, 10);
  put(g, 4, 0, LOOSE);
  stampWall(g, 0, 5, 8, 5, all);
  assert.equal(at(g, 4, 5), WALL);
  assert.equal(countSand(g), 1, "牆不算沙");
  const rand = seeded(5);
  for (let i = 0; i < 20; i++) stepGrid(g, rand);
  assert.equal(countKind(g, LOOSE), 1);
  for (let r = 5; r < 10; r++) for (let c = 0; c < 9; c++) assert.notEqual(at(g, c, r), LOOSE, "沙應停在牆上");
  clearWall(g, 0, 5, 8, 5);
  assert.equal(countKind(g, WALL), 0);
  for (let i = 0; i < 20; i++) stepGrid(g, rand);
  assert.equal([...Array(9).keys()].filter((c) => at(g, c, 9) === LOOSE).length, 1, "落到最底下");
});

test("TOOL_PROFILES 每個工具的塑形面在寬度內都回傳有限數值；壓平為實心（>=0），其他模具為凹槽（<=0）", () => {
  for (const tool of TOOL_PROFILES) {
    assert.ok(tool.halfWidth > 0);
    let hasCavity = false;
    for (let dx = -tool.halfWidth; dx <= tool.halfWidth; dx += 1) {
      const d = tool.profile(dx);
      assert.ok(Number.isFinite(d), `${tool.id} 在 dx=${dx} 回傳 ${d}`);
      if (tool.id === "flat") assert.ok(d >= 0, "壓平應為實心");
      else {
        assert.ok(d <= 0, `${tool.id} 應為凹槽`);
        if (d < 0) hasCavity = true;
      }
    }
    if (tool.id !== "flat") assert.ok(hasCavity, `${tool.id} 應有凹槽`);
  }
});

test("TOOL_PROFILES 的 id 不重複，凹槽都裝得進工具本體", () => {
  const ids = new Set(TOOL_PROFILES.map((t) => t.id));
  assert.equal(ids.size, TOOL_PROFILES.length);
  for (const tool of TOOL_PROFILES) {
    for (let dx = -tool.halfWidth; dx <= tool.halfWidth; dx += 1) {
      assert.ok(-tool.profile(dx) < tool.bodyHeight, `${tool.id} 的凹槽超出本體`);
    }
  }
});

test("色差與濕沙旗標互不干擾", () => {
  const cell = LOOSE | (3 << 3) | WET;
  assert.equal(kindOf(cell), LOOSE);
  assert.equal(tintOf(cell), 3);
  assert.ok(isWet(cell));
  assert.ok(!isWet(LOOSE | (3 << 3)));
  assert.ok(!isWet(WATER | WET), "水沒有濕不濕");
});

test("水往下流，在平地上往兩旁攤平成薄薄一層", () => {
  const g = emptyGrid(21, 12);
  for (let r = 2; r < 10; r++) put(g, 10, r, WATER);
  const rand = seeded(11);
  for (let i = 0; i < 400; i++) stepGrid(g, rand);
  assert.equal(countWater(g), 8, "沒有沙可以吸，水量應守恆");
  assert.equal(countKind(g, WATER, 0, 20), 8);
  for (let r = 0; r < 11; r++) {
    for (let c = 0; c < 21; c++) assert.notEqual(at(g, c, r), WATER, "水應該都流到最底下一列");
  }
});

test("水積在窪地裡，不會流出兩邊的牆", () => {
  const g = emptyGrid(20, 12);
  for (let r = 4; r < 12; r++) {
    put(g, 5, r, WALL);
    put(g, 14, r, WALL);
  }
  for (let k = 0; k < 16; k++) put(g, 6 + (k % 8), k < 8 ? 0 : 1, WATER);
  const rand = seeded(4);
  for (let i = 0; i < 600; i++) stepGrid(g, rand);
  assert.equal(countWater(g), 16);
  assert.equal(countKind(g, WATER, 6, 13), 16, "水應該留在兩道牆之間");
  // 8 格寬裝 16 滴水 = 最底下兩列全滿
  for (let c = 6; c <= 13; c++) {
    assert.equal(at(g, c, 11), WATER);
    assert.equal(at(g, c, 10), WATER);
  }
});

test("水碰到乾沙會把沙弄濕並被吸掉，沙粒數不變", () => {
  const g = emptyGrid(20, 30);
  for (let r = 15; r < 30; r++) for (let c = 0; c < 20; c++) put(g, c, r, LOOSE);
  for (let c = 8; c < 12; c++) put(g, c, 5, WATER);
  const rand = seeded(9);
  for (let i = 0; i < 400; i++) stepGrid(g, rand);
  assert.equal(countWater(g), 0, "少量的水應該全部被沙吸掉");
  assert.ok(countWet(g) >= 4, "至少弄濕跟水一樣多的沙");
  assert.equal(countSand(g), 300);
  assert.ok(isWet(g.cells[15 * 20 + 9]) || isWet(g.cells[15 * 20 + 10]), "沙面應該濕了");
  assert.ok(!isWet(g.cells[29 * 20 + 0]), "遠處深層的沙還是乾的");
});

test("水只滲得進表層，下面的沙保持乾的，多的水積在上面", () => {
  const g = emptyGrid(12, 40);
  for (let r = 20; r < 40; r++) for (let c = 0; c < 12; c++) put(g, c, r, PACKED);
  for (let r = 0; r < 18; r++) for (let c = 0; c < 12; c++) put(g, c, r, WATER);
  const rand = seeded(2);
  for (let i = 0; i < 600; i++) stepGrid(g, rand);
  assert.ok(countWater(g) > 0, "水量夠多時應該有積水");
  for (let c = 0; c < 12; c++) {
    assert.ok(isWet(g.cells[20 * 12 + c]), "表層應該濕了");
    assert.ok(!isWet(g.cells[39 * 12 + c]), "底層應該還是乾的");
    assert.equal(at(g, c, 39), PACKED, "紮實沙被弄濕還是紮實沙");
  }
});

test("濕沙比乾沙黏：同樣的沙柱，濕的崩落後比較陡", () => {
  const pile = (wet: boolean) => {
    const g = emptyGrid(41, 50);
    for (let c = 0; c < 41; c++) put(g, c, 49, PACKED);
    for (let r = 19; r < 49; r++) {
      for (let c = 19; c <= 21; c++) put(g, c, r, wet ? LOOSE | WET : LOOSE);
    }
    const rand = seeded(13);
    for (let i = 0; i < 500; i++) stepGrid(g, rand);
    assert.equal(countSand(g), 41 + 90, "沙粒數應守恆");
    return columnHeight(g, 20);
  };
  const dry = pile(false);
  const wet = pile(true);
  assert.ok(dry <= 12, `乾沙柱應該攤平（高 ${dry}）`);
  assert.ok(wet >= dry + 6, `濕沙應該堆得比較高（濕 ${wet}、乾 ${dry}）`);
});

test("沙會沉到水底下，水浮到上面", () => {
  const g = emptyGrid(7, 12);
  for (let r = 0; r < 12; r++) {
    put(g, 1, r, WALL);
    put(g, 5, r, WALL);
  }
  for (let r = 8; r < 12; r++) for (let c = 2; c <= 4; c++) put(g, c, r, WATER);
  for (let c = 2; c <= 4; c++) put(g, c, 2, PACKED | WET);
  const rand = seeded(6);
  for (let i = 0; i < 200; i++) stepGrid(g, rand);
  for (let c = 2; c <= 4; c++) assert.equal(at(g, c, 11), PACKED, "沙應該沉到底");
  assert.equal(countWater(g), 12, "濕沙不吸水，水量不變");
  assert.equal(countKind(g, WATER, 2, 4), 12);
});

test("stepRegion 只掃有變化的範圍，靜止後回傳空範圍", () => {
  const g = emptyGrid(60, 40);
  for (let c = 0; c < 60; c++) put(g, c, 39, LOOSE);
  put(g, 50, 0, LOOSE); // 範圍外的沙粒不會被掃到
  put(g, 10, 30, LOOSE);
  const rand = seeded(8);
  let region = makeRegion();
  markRegion(region, 10, 30, 10, 30);
  let steps = 0;
  while (!regionIsEmpty(region)) {
    const next = makeRegion();
    stepRegion(g, region, rand, next);
    region = next;
    steps++;
    assert.ok(steps < 100, "應該會靜止");
  }
  assert.equal(at(g, 10, 30), EMPTY);
  assert.equal(countKind(g, LOOSE, 0, 40), 42, "範圍內的沙落到沙面上，可能滾開一點");
  assert.equal(at(g, 50, 0), LOOSE, "範圍外的沙沒被模擬");
});

test("用變化範圍追蹤的模擬結果跟整張掃一樣會收斂到靜止", () => {
  const g = createSandGrid(80, 60, seeded(3));
  const total = countSand(g);
  const rand = seeded(5);
  let region = makeRegion();
  markAll(region, g);
  displace(g, 30, 0, 45, 59, (_c, r) => r > 30, 0, rand, region);
  for (let i = 0; i < 2000 && !regionIsEmpty(region); i++) {
    const next = makeRegion();
    stepRegion(g, region, rand, next);
    region = next;
  }
  assert.ok(regionIsEmpty(region), "應該靜止");
  assert.equal(countSand(g), total);
  // 靜止後整張再掃一次也不該有東西在動
  const all = makeRegion();
  markAll(all, g);
  const out = makeRegion();
  assert.equal(stepRegion(g, all, rand, out), 0, "不該有被漏掉、還能動的沙");
});

test("markRegion / unionRegion / clearRegion", () => {
  const a = makeRegion();
  assert.ok(regionIsEmpty(a));
  markRegion(a, 3, 4, 5, 6);
  markRegion(a, 1, 5, 2, 9);
  assert.deepEqual(a, { c0: 1, r0: 4, c1: 5, r1: 9 });
  const b = makeRegion();
  unionRegion(b, a);
  assert.deepEqual(b, a);
  unionRegion(b, makeRegion());
  assert.deepEqual(b, a, "併入空範圍不變");
  clearRegion(b);
  assert.ok(regionIsEmpty(b));
});

test("工具函式會把動過的格子記進 dirty", () => {
  const g = emptyGrid(40, 30);
  for (let r = 20; r < 30; r++) for (let c = 0; c < 40; c++) put(g, c, r, LOOSE);
  const dirty = makeRegion();
  displace(g, 15, 22, 24, 25, all, 1, seeded(), dirty);
  assert.ok(dirty.c0 <= 15 && dirty.c1 >= 25, "包含被挖走的格子和右邊的落點");
  assert.ok(dirty.r0 < 20, "落點在沙面上方");
  clearRegion(dirty);
  pourGrid(g, 5, 2, 3, 2, seeded(), dirty);
  assert.equal(dirty.r0, 2);
  assert.equal(dirty.r1, 2);
  clearRegion(dirty);
  packBelow(g, 3, 20, dirty);
  assert.deepEqual(dirty, { c0: 3, r0: 20, c1: 3, r1: 29 });
  clearRegion(dirty);
  stampWall(g, 30, 0, 32, 5, all);
  clearWall(g, 30, 0, 32, 5, dirty);
  assert.deepEqual(dirty, { c0: 30, r0: 0, c1: 32, r1: 5 });
});

test("displace 也會把水擠開，水還是水、濕沙還是濕的", () => {
  const g = emptyGrid(30, 20);
  for (let c = 0; c < 30; c++) put(g, c, 19, PACKED | WET);
  for (let c = 10; c < 20; c++) put(g, c, 18, WATER);
  const moved = displace(g, 12, 0, 17, 19, all, 0, seeded());
  assert.equal(moved, 12);
  assert.equal(countWater(g), 10);
  assert.equal(countKind(g, WATER, 12, 17), 0);
  assert.equal(countWet(g), 30, "被擠開的濕沙還是濕的");
  assert.equal(countKind(g, LOOSE), 6, "被擠開的紮實沙變鬆");
});

test("pourWater 倒出來的是水", () => {
  const g = emptyGrid(30, 20);
  const added = pourWater(g, 15, 2, 5, 6, seeded());
  assert.ok(added > 0);
  assert.equal(countWater(g), added);
  assert.equal(countSand(g), 0);
});

test("weatherStep 讓露在空氣中的水蒸發；出太陽時把濕沙曬乾", () => {
  const g = emptyGrid(20, 10);
  for (let c = 0; c < 20; c++) {
    put(g, c, 9, LOOSE | WET);
    put(g, c, 8, WATER);
    put(g, c, 7, WATER);
  }
  const rand = seeded(21);
  const dirty = makeRegion();
  // 沒出太陽：只有最上面那層水會少，濕沙不變
  let changed = 0;
  for (let i = 0; i < 20; i++) changed += weatherStep(g, 0.05, false, rand, dirty);
  assert.ok(changed > 0);
  assert.equal(countWater(g), 40 - changed);
  assert.equal(countWet(g), 20);
  assert.ok(!regionIsEmpty(dirty));
  // 出太陽：水蒸發完，沙也曬乾
  for (let i = 0; i < 400; i++) weatherStep(g, 0.1, true, rand);
  assert.equal(countWater(g), 0);
  assert.equal(countWet(g), 0);
  assert.equal(countSand(g), 20, "沙不會被曬不見");
  assert.equal(weatherStep(g, 0, true, rand), 0);
});

test("displace 貼著邊緣往下壓時，不會把沙擠成邊緣的一根細柱子", () => {
  const g = emptyGrid(40, 30);
  for (let r = 20; r < 30; r++) for (let c = 0; c < 40; c++) put(g, c, r, LOOSE);
  // 工具右邊只剩 2 欄
  displace(g, 28, 0, 37, 29, all, 0, seeded());
  assert.equal(countKind(g, LOOSE, 38, 39), 20, "右邊的窄縫不該被塞沙");
  assert.equal(countKind(g, LOOSE, 0, 27), 280 + 100, "全部擠到左邊");
  // 明確往右推時還是照方向擠
  const h = emptyGrid(40, 30);
  for (let r = 20; r < 30; r++) for (let c = 0; c < 40; c++) put(h, c, r, LOOSE);
  displace(h, 28, 0, 37, 29, all, 1, seeded());
  assert.ok(countKind(h, LOOSE, 38, 39) > 20, "往右推時沙堆在邊緣");
  assert.equal(countKind(h, LOOSE, 0, 27), 280);
});

test("染色沙：倒出來有顏色，被模具壓過、滑落之後顏色都還在", () => {
  const g = emptyGrid(20, 20);
  assert.ok(pourGrid(g, 10, 10, 6, 6, () => 0.5, undefined, 2) > 0);
  const dyes = () => [...g.cells].filter((v) => v !== 0).map(dyeOf);
  assert.ok(dyes().every((d) => d === 2));
  for (let k = 0; k < 40; k++) stepGrid(g, () => 0.3);
  for (let c = 0; c < 20; c++) packBelow(g, c, 0);
  for (let c = 0; c < 20; c++) for (let r = 0; r < 20; r++) packBelow(g, c, r);
  assert.ok(dyes().length > 0 && dyes().every((d) => d === 2));
  assert.equal(kindOf(g.cells.find((v) => v !== 0) as number), PACKED);
});

test("原色沙的染色是 0", () => {
  const g = emptyGrid(10, 10);
  pourGrid(g, 5, 2, 3, 4, () => 0.5);
  assert.ok([...g.cells].every((v) => dyeOf(v) === 0));
});

test("轉方向時沙堆照比例縮放，還是一樣佔畫面的幾成", () => {
  const tall = createSandGrid(110, 240, () => 0.5);
  const wide = resizeGrid(tall, 230, 100);
  const share = (g: SandGrid) => countSand(g) / (g.cols * g.rows);
  assert.ok(Math.abs(share(tall) - share(wide)) < 0.03);
  assert.equal(resizeRow(239, 240, 100), 99, "底部還是底部");
  assert.ok(resizeRow(140, 240, 100) > 50);
});

test("畫面高度只差一點時從底部對齊，沙不會變形", () => {
  const g = createSandGrid(60, 100, () => 0.5);
  const h = resizeGrid(g, 60, 92);
  for (let up = 0; up < 60; up++) {
    for (let c = 0; c < 60; c++) {
      assert.equal(h.cells[(91 - up) * 60 + c], g.cells[(99 - up) * 60 + c]);
    }
  }
  assert.equal(resizeRow(50, 100, 92), 42);
});
