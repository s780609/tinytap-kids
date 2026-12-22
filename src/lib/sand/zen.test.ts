import { test } from "node:test";
import assert from "node:assert/strict";
import {
  createZen,
  dropStone,
  freshSand,
  propAt,
  RIPPLE_REACH,
  sprinkle,
  STAMP_RADIUS,
  STAMPS,
  stampZen,
  stepZen,
  strokeZen,
  totalSand,
  TRAY_COLS,
  TRAY_ROWS,
  type Zen,
} from "./zen.ts";

const seeded = (seed = 1) => {
  let s = seed;
  return () => {
    s = (s * 1664525 + 1013904223) % 4294967296;
    return s / 4294967296;
  };
};
const rest = (z: Zen, ticks = 400) => {
  for (let i = 0; i < ticks && (z.loose || z.ripples.length); i++) stepZen(z);
};
const at = (z: Zen, x: number, y: number) => z.height[y * TRAY_COLS + x];
const near = (a: number, b: number, slack: number) => assert.ok(Math.abs(a - b) <= slack, `${a} 和 ${b} 差太多`);

test("手指畫過去：中間凹下去、兩邊堆起來，沙不會變多變少", () => {
  const z = createZen(seeded());
  const before = totalSand(z);
  strokeZen(z, "finger", 40, 150, 200, 150, 1, 0, seeded(2));
  rest(z);
  assert.equal(z.loose, null, "最後會停下來");
  assert.ok(at(z, 120, 150) < 0.5);
  const bank = (dir: number) => Math.max(...Array.from({ length: 8 }, (_, k) => at(z, 120, 150 + dir * (6 + k))));
  assert.ok(bank(-1) > 1.08 && bank(1) > 1.08);
  near(totalSand(z), before, before * 0.0005);
});

test("耙子一次畫出五條溝", () => {
  const z = createZen(seeded());
  strokeZen(z, "rake", 120, 40, 120, 260, 0, 1, seeded(2));
  rest(z);
  let grooves = 0;
  for (let x = 95; x < 145; x++) if (at(z, x, 150) < 0.8 && at(z, x, 150) <= at(z, x - 1, 150) && at(z, x, 150) < at(z, x + 1, 150)) grooves++;
  assert.equal(grooves, 5);
});

test("刷子會把溝抹平", () => {
  const z = createZen(seeded());
  strokeZen(z, "stick", 60, 150, 180, 150, 1, 0, seeded(2));
  const rough = 1 - at(z, 120, 150);
  for (let k = 0; k < 4; k++) strokeZen(z, "brush", 60, 150, 180, 150, 1, 0, seeded(3));
  rest(z);
  assert.ok(Math.abs(1 - at(z, 120, 150)) < rough * 0.35);
});

test("畫到盤子外面、貼著邊畫都不會壞掉", () => {
  const z = createZen(seeded());
  for (const pen of ["finger", "stick", "rake", "brush"] as const) {
    strokeZen(z, pen, -40, -40, TRAY_COLS + 40, TRAY_ROWS + 40, 0.6, 0.8, seeded(2));
    strokeZen(z, pen, 0, 10, 0, 280, 0, 1, seeded(2));
    strokeZen(z, pen, 10, TRAY_ROWS, 10, TRAY_ROWS, 1, 0, seeded(2));
  }
  sprinkle(z, -5, 400, 3, 50, seeded(2));
  stampZen(z, "paw", 0, 0);
  dropStone(z, TRAY_COLS, TRAY_ROWS, 15, 12);
  rest(z);
  assert.ok(z.height.every((h) => Number.isFinite(h) && h > 0 && h < 6));
});

test("撒彩色沙只改手指附近的顏色，用力撒也不會一直長高", () => {
  const z = createZen(seeded());
  const rand = seeded(2);
  for (let i = 0; i < 300; i++) sprinkle(z, 100, 100, 4, 40, rand);
  assert.equal(z.color[100 * TRAY_COLS + 100], 4);
  assert.equal(z.color[100 * TRAY_COLS + 130], 0);
  assert.ok(Math.max(...z.height) < 1.6);
  // 畫過彩色沙，顏色會被推出來
  strokeZen(z, "finger", 100, 100, 100, 160, 0, 1, rand);
  let moved = 0;
  for (let y = 116; y < 175; y++) for (let x = 85; x < 116; x++) if (z.color[y * TRAY_COLS + x] === 4) moved++;
  assert.ok(moved > 10, `推出來 ${moved} 格`);
});

for (const s of STAMPS) {
  test(`壓印「${s.label}」：不會太小也不會超出範圍，印子裡面是凹的`, () => {
    let n = 0;
    for (let v = -1.2; v <= 1.2; v += 0.05) {
      for (let u = -1.2; u <= 1.2; u += 0.05) {
        if (!s.inside(u, v)) continue;
        n++;
        assert.ok(Math.abs(u) <= 1.02 && Math.abs(v) <= 1.02, `${u.toFixed(2)}, ${v.toFixed(2)}`);
      }
    }
    const share = (n * 0.05 * 0.05) / 4;
    assert.ok(share > 0.2 && share < 0.75, `佔 ${share.toFixed(2)}`);
    const z = createZen(seeded());
    stampZen(z, s.id, 120, 150);
    rest(z);
    let low = 0;
    for (let y = 150 - STAMP_RADIUS; y < 150 + STAMP_RADIUS; y++) for (let x = 120 - STAMP_RADIUS; x < 120 + STAMP_RADIUS; x++) if (at(z, x, y) < 0.7) low++;
    assert.ok(low > 200);
  });
}

test("石頭放下來會慢慢散開三圈水波，然後停住", () => {
  const z = createZen(seeded());
  dropStone(z, 120, 150, 15, 12);
  stepZen(z);
  near(at(z, 120 + 15 + 12, 150), 1, 0.05);
  rest(z);
  assert.equal(z.ripples.length, 0);
  let valleys = 0;
  for (let x = 136; x < 136 + RIPPLE_REACH; x++) if (at(z, x, 150) < 0.8 && at(z, x, 150) <= at(z, x - 1, 150) && at(z, x, 150) < at(z, x + 1, 150)) valleys++;
  assert.equal(valleys, 3);
  near(at(z, 120 + 15 + RIPPLE_REACH + 6, 150), 1, 0.05);
});

test("換新沙：全部變平、顏色清掉", () => {
  const z = createZen(seeded());
  strokeZen(z, "finger", 40, 150, 200, 150, 1, 0, seeded(2));
  sprinkle(z, 100, 100, 4, 400, seeded(2));
  freshSand(z, seeded(3));
  assert.ok(z.height.every((h) => Math.abs(h - 1) < 0.05));
  assert.ok(z.color.every((c) => c === 0));
});

test("propAt 先拿到疊在上面的擺飾", () => {
  const props = [{ id: "rock", x: 100, y: 100, turn: 0 }, { id: "shell", x: 110, y: 100, turn: 0 }] as const;
  assert.equal(propAt(props, 108, 100, 4), 1);
  assert.equal(propAt(props, 80, 100, 4), 0);
  assert.equal(propAt(props, 200, 200, 4), -1);
});
