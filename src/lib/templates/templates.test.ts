import { test } from "node:test";
import assert from "node:assert/strict";
import { TRACE_TEMPLATES } from "./traceTemplates.ts";
import { COLORING_TEMPLATES } from "./coloringTemplates.ts";

/** 假的 Canvas context：把畫線時用到的座標都記下來（已套上 translate / scale） */
function recorder() {
  const xs: number[] = [];
  const ys: number[] = [];
  const stack: [number, number, number][] = [];
  let tx = 0;
  let ty = 0;
  let k = 1;
  let strokes = 0;
  let fills = 0;
  const pt = (x: number, y: number) => {
    xs.push(tx + x * k);
    ys.push(ty + y * k);
  };
  const ctx = {
    save: () => stack.push([tx, ty, k]),
    restore: () => {
      [tx, ty, k] = stack.pop() as [number, number, number];
    },
    translate: (x: number, y: number) => {
      tx += x * k;
      ty += y * k;
    },
    scale: (sx: number) => {
      k *= sx;
    },
    beginPath: () => {},
    closePath: () => {},
    moveTo: pt,
    lineTo: pt,
    quadraticCurveTo: (cx: number, cy: number, x: number, y: number) => pt(x, y),
    bezierCurveTo: (a: number, b: number, c: number, d: number, x: number, y: number) => pt(x, y),
    arc: (x: number, y: number, r: number) => {
      pt(x - r, y - r);
      pt(x + r, y + r);
    },
    ellipse: (x: number, y: number, rx: number, ry: number) => {
      const r = Math.max(rx, ry);
      pt(x - r, y - r);
      pt(x + r, y + r);
    },
    rect: (x: number, y: number, w: number, h: number) => {
      pt(x, y);
      pt(x + w, y + h);
    },
    stroke: () => {
      strokes++;
    },
    fill: () => {
      fills++;
    },
  };
  return {
    ctx: ctx as unknown as CanvasRenderingContext2D,
    stats: () => ({
      minX: Math.min(...xs),
      maxX: Math.max(...xs),
      minY: Math.min(...ys),
      maxY: Math.max(...ys),
      strokes,
      fills,
      balanced: stack.length === 0,
    }),
  };
}

const ALL = [...TRACE_TEMPLATES, ...COLORING_TEMPLATES];

test("模板的名稱不重複，都有標籤和圖示", () => {
  assert.equal(new Set(ALL.map((t) => t.name)).size, ALL.length);
  for (const t of ALL) {
    assert.ok(t.label.length > 0 && t.emoji.length > 0, t.name);
  }
  assert.ok(TRACE_TEMPLATES.every((t) => (t.kind ?? "trace") === "trace"));
  assert.ok(COLORING_TEMPLATES.every((t) => t.kind === "color"));
  assert.ok(COLORING_TEMPLATES.length >= 6);
  assert.ok(TRACE_TEMPLATES.length >= 6);
});

test("每個模板都畫在 0～400 的範圍內、只用線條，而且 save / restore 成對", () => {
  for (const t of ALL) {
    const rec = recorder();
    t.draw(rec.ctx, 0, 0, 1);
    const s = rec.stats();
    assert.ok(s.strokes > 5, `${t.name} 應該有畫線`);
    assert.equal(s.fills, 0, `${t.name} 不應該填色（線稿而已）`);
    assert.ok(s.balanced, `${t.name} 的 save / restore 不成對`);
    assert.ok(s.minX >= 0 && s.minY >= 0, `${t.name} 超出左上（${s.minX}, ${s.minY}）`);
    assert.ok(s.maxX <= 400 && s.maxY <= 400, `${t.name} 超出右下（${s.maxX}, ${s.maxY}）`);
    assert.ok(s.maxX - s.minX > 180 && s.maxY - s.minY > 180, `${t.name} 畫得太小`);
  }
});

test("模板會照 offset 和 scale 畫", () => {
  for (const t of ALL) {
    const rec = recorder();
    t.draw(rec.ctx, 100, 50, 0.5);
    const s = rec.stats();
    assert.ok(s.minX >= 100 && s.maxX <= 300, t.name);
    assert.ok(s.minY >= 50 && s.maxY <= 250, t.name);
  }
});
