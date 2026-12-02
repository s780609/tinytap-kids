import { test } from "node:test";
import assert from "node:assert/strict";
import { floodFill, paintRegion, sameColorAt } from "./floodFill.ts";
import {
  boundsToRect,
  canRedo,
  canUndo,
  clearHistory,
  createHistory,
  emptyBounds,
  growBounds,
  historyBytes,
  record,
  stepBack,
  stepForward,
  type Patch,
  type Rect,
} from "./history.ts";
import {
  GALLERY_KEY,
  GALLERY_MAX,
  addToGallery,
  containRect,
  fitWithin,
  loadGallery,
  parseGallery,
  removeFromGallery,
  saveGallery,
  addAndSave,
  type GalleryItem,
} from "./gallery.ts";
import { hexToRgb, hslToRgb, mixRgb, rainbowRgb, rgbCss } from "./color.ts";

// ---------- 填色 ----------

/** 用文字畫一張小圖：. 透明、# 黑線、其他字母各是一種顏色 */
const COLORS: Record<string, [number, number, number, number]> = {
  ".": [0, 0, 0, 0],
  "#": [0, 0, 0, 255],
  r: [255, 0, 0, 255],
  g: [0, 200, 0, 255],
  // 半透明的紅：像筆跡邊緣的毛邊
  o: [255, 0, 0, 30],
};
const image = (rows: string[]) => {
  const h = rows.length;
  const w = rows[0].length;
  const data = new Uint8ClampedArray(w * h * 4);
  rows.forEach((row, y) => {
    [...row].forEach((ch, x) => data.set(COLORS[ch], (y * w + x) * 4));
  });
  return { data, w, h };
};
const maskText = (mask: Uint8Array, w: number, h: number) => {
  const out: string[] = [];
  for (let y = 0; y < h; y++) {
    let s = "";
    for (let x = 0; x < w; x++) s += mask[y * w + x] ? "X" : ".";
    out.push(s);
  }
  return out;
};

test("floodFill 只填被線圍住的那一塊", () => {
  const { data, w, h } = image([
    ".......",
    ".#####.",
    ".#...#.",
    ".#...#.",
    ".#####.",
    ".......",
  ]);
  const inside = floodFill(data, w, h, 3, 2, { tolerance: 10 });
  assert.ok(inside);
  assert.deepEqual(maskText(inside.mask, w, h), [
    ".......",
    ".......",
    "..XXX..",
    "..XXX..",
    ".......",
    ".......",
  ]);
  assert.equal(inside.count, 6);
  assert.deepEqual([inside.x0, inside.y0, inside.x1, inside.y1], [2, 2, 4, 3]);

  const outside = floodFill(data, w, h, 0, 0, { tolerance: 10 });
  assert.ok(outside);
  assert.equal(outside.count, 22, "外面一圈 22 格");
  assert.equal(outside.mask[2 * w + 3], 0, "不會漏進框框裡");
});

test("floodFill 會繞過彎彎曲曲的通道（掃描線上下都要接得到）", () => {
  const { data, w, h } = image([
    ".#...",
    ".#.#.",
    ".#.#.",
    "...#.",
  ]);
  const region = floodFill(data, w, h, 0, 0, { tolerance: 10 });
  assert.ok(region);
  assert.equal(region.count, 14, "所有透明的格子都連得到");
});

test("floodFill 的 tolerance 會把顏色相近的毛邊一起填，差太多的不填", () => {
  const { data, w, h } = image(["..orr", "..orr"]);
  const strict = floodFill(data, w, h, 0, 0, { tolerance: 5 });
  assert.equal(strict?.count, 4);
  const loose = floodFill(data, w, h, 0, 0, { tolerance: 40 });
  assert.equal(loose?.count, 6, "半透明的毛邊算進來，實心的紅色不算");
});

test("floodFill 的 grow 往外多塗一圈，可以塗到線條底下", () => {
  const { data, w, h } = image([
    "#####",
    "#...#",
    "#####",
  ]);
  const region = floodFill(data, w, h, 2, 1, { tolerance: 10, grow: 1 });
  assert.ok(region);
  assert.deepEqual(maskText(region.mask, w, h), [".XXX.", "XXXXX", ".XXX."]);
  assert.equal(region.count, 11);
  assert.deepEqual([region.x0, region.y0, region.x1, region.y1], [0, 0, 4, 2]);
});

test("floodFill 的 barrier 是另外一層的線條：填色不會穿過去", () => {
  const { data, w, h } = image([".....", ".....", "....."]);
  const barrier = new Uint8Array(w * h);
  for (let y = 0; y < h; y++) barrier[y * w + 2] = 1;
  const left = floodFill(data, w, h, 0, 1, { barrier });
  assert.equal(left?.count, 6);
  assert.equal(left?.x1, 1);
  // 點在線上：沒開 seedSearch 不填，開了就填最近的那一邊
  assert.equal(floodFill(data, w, h, 2, 1, { barrier }), null);
  const near = floodFill(data, w, h, 2, 1, { barrier, seedSearch: 2 });
  assert.equal(near?.count, 6);
});

test("floodFill 起點在圖外回傳 null；paintRegion 只改標到的像素", () => {
  const { data, w, h } = image(["..#..", "..#.."]);
  assert.equal(floodFill(data, w, h, -1, 0), null);
  assert.equal(floodFill(data, w, h, 0, 9), null);
  const region = floodFill(data, w, h, 4, 0, { tolerance: 10 });
  assert.ok(region);
  paintRegion(data, w, region, 10, 20, 30);
  assert.deepEqual([...data.slice(4 * 4, 4 * 4 + 4)], [10, 20, 30, 255]);
  assert.deepEqual([...data.slice(0, 4)], [0, 0, 0, 0], "另一邊不變");
  assert.deepEqual([...data.slice(2 * 4, 2 * 4 + 4)], [0, 0, 0, 255], "線不變");
  assert.ok(sameColorAt(data, w, 4, 1, 10, 20, 30));
  assert.ok(!sameColorAt(data, w, 0, 0, 10, 20, 30));
});

test("floodFill 在大張的圖上不會爆掉（整張都要填）", () => {
  const w = 600;
  const h = 400;
  const data = new Uint8ClampedArray(w * h * 4);
  const region = floodFill(data, w, h, 300, 200);
  assert.equal(region?.count, w * h);
});

// ---------- 撤銷 / 重做 ----------

const patch = (name: string, bytes: number): Patch<string> => ({
  x: 0,
  y: 0,
  w: 1,
  h: 1,
  pixels: name,
  bytes,
});
const LIMITS = { maxEntries: 5, maxBytes: 100 };

test("record / stepBack / stepForward：撤銷拿回最新的一筆，重做再放回去", () => {
  const h = createHistory<string>();
  assert.ok(!canUndo(h) && !canRedo(h));
  record(h, patch("a", 10), LIMITS);
  record(h, patch("b", 10), LIMITS);
  assert.equal(historyBytes(h), 20);

  const captured: Rect[] = [];
  const capture = (name: string) => (rect: Rect) => {
    captured.push(rect);
    return patch(name, 10);
  };
  assert.equal(stepBack(h, capture("b-after"))?.pixels, "b");
  assert.ok(canUndo(h) && canRedo(h));
  assert.equal(captured.length, 1);
  assert.equal(stepForward(h, capture("b-before"))?.pixels, "b-after");
  assert.equal(stepBack(h, capture("b-after2"))?.pixels, "b-before");
  assert.equal(stepBack(h, capture("a-after"))?.pixels, "a");
  assert.equal(stepBack(h, capture("x")), null, "沒有東西可以撤銷");
  assert.equal(h.redo.length, 2);
});

test("畫了新的一筆，重做紀錄就作廢", () => {
  const h = createHistory<string>();
  record(h, patch("a", 10), LIMITS);
  stepBack(h, () => patch("a-after", 10));
  assert.ok(canRedo(h));
  record(h, patch("c", 10), LIMITS);
  assert.ok(!canRedo(h));
  assert.equal(stepForward(h, () => patch("x", 1)), null);
});

test("超過筆數或位元組上限時丟掉最舊的，最新的一筆一定留著", () => {
  const h = createHistory<string>();
  for (let i = 0; i < 7; i++) record(h, patch(`p${i}`, 10), LIMITS);
  assert.deepEqual(h.undo.map((p) => p.pixels), ["p2", "p3", "p4", "p5", "p6"]);
  assert.equal(record(h, patch("big", 70), LIMITS), 2, "70 + 4×10 超過 100，丟兩筆");
  assert.ok(historyBytes(h) <= 100);
  assert.equal(record(h, patch("huge", 500), LIMITS), 4);
  assert.deepEqual(h.undo.map((p) => p.pixels), ["huge"], "單筆超過上限也留著");
  clearHistory(h);
  assert.equal(historyBytes(h), 0);
});

test("growBounds / boundsToRect 把筆跡範圍換成畫布像素的矩形", () => {
  const b = emptyBounds();
  assert.equal(boundsToRect(b, 2, 100, 100), null, "空的");
  growBounds(b, 10, 10, 3);
  growBounds(b, 20.5, 12, 3);
  assert.deepEqual(boundsToRect(b, 1, 100, 100), { x: 7, y: 7, w: 17, h: 8 });
  assert.deepEqual(boundsToRect(b, 2, 100, 100), { x: 14, y: 14, w: 33, h: 16 });
  assert.deepEqual(boundsToRect(b, 2, 30, 20), { x: 14, y: 14, w: 16, h: 6 }, "裁在畫布內");
  const out = emptyBounds();
  growBounds(out, 500, 500, 3);
  assert.equal(boundsToRect(out, 1, 100, 100), null, "完全在畫布外");
});

// ---------- 畫廊 ----------

const item = (id: string, size = 10): GalleryItem => ({
  id,
  at: 1000,
  w: 4,
  h: 3,
  data: "data:image/jpeg;base64," + "A".repeat(size),
});

test("addToGallery 新的排最前面，超過張數丟掉最舊的；removeFromGallery 刪掉指定的", () => {
  let items: GalleryItem[] = [];
  for (let i = 0; i < GALLERY_MAX + 3; i++) items = addToGallery(items, item(`p${i}`));
  assert.equal(items.length, GALLERY_MAX);
  assert.equal(items[0].id, `p${GALLERY_MAX + 2}`);
  assert.equal(items[GALLERY_MAX - 1].id, "p3");
  items = removeFromGallery(items, "p5");
  assert.equal(items.length, GALLERY_MAX - 1);
  assert.ok(!items.some((i) => i.id === "p5"));
});

test("parseGallery 略過壞掉的資料", () => {
  assert.deepEqual(parseGallery(null), []);
  assert.deepEqual(parseGallery("not json"), []);
  assert.deepEqual(parseGallery('{"a":1}'), []);
  const raw = JSON.stringify([
    item("ok"),
    { id: "no-data", at: 1, w: 1, h: 1 },
    { ...item("bad-url"), data: "javascript:alert(1)" },
    { ...item("bad-size"), w: 0 },
    null,
  ]);
  assert.deepEqual(parseGallery(raw).map((i) => i.id), ["ok"]);
});

test("saveGallery / loadGallery 來回一致；容量不夠時丟掉最舊的再存", () => {
  const store = new Map<string, string>();
  const storage = (limit: number) => ({
    getItem: (k: string) => store.get(k) ?? null,
    setItem: (k: string, v: string) => {
      if (v.length > limit) throw new Error("QuotaExceededError");
      store.set(k, v);
    },
  });
  const items = [item("c", 100), item("b", 100), item("a", 100)];
  assert.deepEqual(saveGallery(storage(10000), items), items);
  assert.deepEqual(loadGallery(storage(10000)), items);
  assert.ok(store.has(GALLERY_KEY));

  const saved = saveGallery(storage(420), items);
  assert.deepEqual(saved.map((i) => i.id), ["c", "b"], "最舊的 a 被丟掉");
  assert.deepEqual(loadGallery(storage(420)).map((i) => i.id), ["c", "b"]);
  assert.deepEqual(saveGallery(storage(1), items), [], "完全存不下也不會丟例外");
  const broken = { getItem: () => { throw new Error("SecurityError"); } };
  assert.deepEqual(loadGallery(broken), []);
});

test("addAndSave：存不下就丟最舊的；連新的那張都存不下時不動原本的畫", () => {
  const store = new Map<string, string>();
  const storage = (limit: number) => ({
    getItem: (k: string) => store.get(k) ?? null,
    setItem: (k: string, v: string) => {
      if (v.length > limit) throw new Error("QuotaExceededError");
      store.set(k, v);
    },
  });
  const old = [item("b", 100), item("a", 100)];
  saveGallery(storage(10000), old);
  const r1 = addAndSave(storage(420), old, item("c", 100));
  assert.equal(r1.saved, true);
  assert.deepEqual(r1.items.map((i) => i.id), ["c", "b"]);
  assert.deepEqual(loadGallery(storage(420)).map((i) => i.id), ["c", "b"]);

  const huge = item("d", 5000);
  const r2 = addAndSave(storage(420), r1.items, huge);
  assert.equal(r2.saved, false);
  assert.deepEqual(r2.items.map((i) => i.id), ["c", "b"]);
  assert.deepEqual(loadGallery(storage(420)).map((i) => i.id), ["c", "b"], "原本的畫還在");
});

test("fitWithin / containRect", () => {
  assert.deepEqual(fitWithin(1120, 560, 560), { w: 560, h: 280 });
  assert.deepEqual(fitWithin(300, 200, 560), { w: 300, h: 200 }, "不放大");
  assert.deepEqual(containRect(200, 100, 400, 400), { x: 0, y: 100, w: 400, h: 200 });
  assert.deepEqual(containRect(100, 200, 400, 400), { x: 100, y: 0, w: 200, h: 400 });
});

// ---------- 顏色 ----------

test("顏色換算", () => {
  assert.deepEqual(hexToRgb("#EF5350"), [239, 83, 80]);
  assert.deepEqual(hslToRgb(0, 1, 0.5), [255, 0, 0]);
  assert.deepEqual(hslToRgb(120, 1, 0.5), [0, 255, 0]);
  assert.deepEqual(hslToRgb(240, 1, 0.5), [0, 0, 255]);
  assert.deepEqual(hslToRgb(360 + 120, 1, 0.5), [0, 255, 0], "色相會繞一圈");
  assert.deepEqual(hslToRgb(-120, 1, 0.5), [0, 0, 255]);
  assert.deepEqual(hslToRgb(50, 0, 1), [255, 255, 255]);
  assert.deepEqual(mixRgb([0, 0, 0], [255, 255, 255], 0.5), [128, 128, 128]);
  assert.equal(rgbCss([1, 2, 3]), "rgb(1, 2, 3)");
  assert.equal(rgbCss([1, 2, 3], 0.5), "rgba(1, 2, 3, 0.5)");
  for (let hue = 0; hue < 360; hue += 30) {
    const [r, g, b] = rainbowRgb(hue);
    assert.ok(Math.max(r, g, b) > 200 && Math.min(r, g, b) < 120, "彩虹色要鮮豔");
  }
});
