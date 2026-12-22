/**
 * 彩色沙瓶的圖：玻璃瓶、沙、吊飾蓋子、吸管、棒子。
 * 呼叫前 ctx 已經平移、縮放成「一格 = 1」，座標直接用瓶子的格子。
 */
import { BOTTLE_COLS, BOTTLE_ROWS, codeOf, SAND_DYES, type Bottle, type BottleShape } from "@/lib/sand/bottle";
import { kindOf, LOOSE } from "@/lib/sand/sandGrid";

type Ctx = CanvasRenderingContext2D;

const INK = "#1E2F5C";
/** 瓶子上面留給吸管和蓋子、旁邊留給瓶身外框的空間（格） */
export const HEAD_ROOM = 16;
export const SIDE_ROOM = 4;

/** 每個顏色兩種深淺，看起來才一粒一粒的 */
const RGB = SAND_DYES.flatMap(({ hex }) => {
  const v = parseInt(hex.slice(1), 16);
  return [1, 0.9].map((k) => [(v >> 16) & 255, (v >> 8) & 255, v & 255].map((n) => Math.round(n * k)));
});
const PIXEL = RGB.map(([r, g, b]) => ((255 << 24) | (b << 16) | (g << 8) | r) >>> 0);
const CSS = RGB.map(([r, g, b]) => `rgb(${r},${g},${b})`);
export const grainColor = (cell: number) => CSS[codeOf(cell)];

/** 把瓶子裡的沙畫成一格一點的小圖 */
export function paintSand(ctx: Ctx, image: ImageData, b: Bottle) {
  const px = new Uint32Array(image.data.buffer);
  const { cells } = b.grid;
  for (let i = 0; i < cells.length; i++) px[i] = kindOf(cells[i]) === LOOSE ? PIXEL[codeOf(cells[i])] : 0;
  ctx.putImageData(image, 0, 0);
}

const paths = new Map<string, Path2D>();
function pathOf(shape: BottleShape): Path2D {
  let path = paths.get(shape.id);
  if (!path) {
    path = new Path2D();
    for (const poly of shape.outline) {
      poly.forEach(([x, y], i) => (i ? path!.lineTo(x, y) : path!.moveTo(x, y)));
      path.closePath();
    }
    paths.set(shape.id, path);
  }
  return path;
}

/** 瓶子後面：外框和淡淡的玻璃。外框畫粗一點再把裡面蓋掉，幾個圓疊起來中間才不會有線 */
export function drawGlassBack(ctx: Ctx, shape: BottleShape) {
  const path = pathOf(shape);
  ctx.lineJoin = "round";
  ctx.strokeStyle = INK;
  ctx.lineWidth = 6;
  ctx.stroke(path);
  ctx.strokeStyle = "#FFFFFF";
  ctx.lineWidth = 3.6;
  ctx.stroke(path);
  ctx.fillStyle = "#D5ECF2";
  ctx.fill(path);
}

export function drawSandImage(ctx: Ctx, shape: BottleShape, sand: HTMLCanvasElement) {
  ctx.save();
  ctx.clip(pathOf(shape));
  ctx.imageSmoothingEnabled = false;
  ctx.drawImage(sand, 0, 0);
  ctx.restore();
}

/** 瓶子前面：左上角的反光、小熊的臉 */
export function drawGlassFront(ctx: Ctx, shape: BottleShape) {
  ctx.save();
  ctx.clip(pathOf(shape));
  ctx.strokeStyle = "rgba(255,255,255,0.5)";
  ctx.lineWidth = 5;
  ctx.setLineDash([26, 9, 8, 400]);
  ctx.lineCap = "round";
  ctx.beginPath();
  ctx.ellipse(BOTTLE_COLS / 2, BOTTLE_ROWS * 0.56, 29, 36, 0, Math.PI * 1.02, Math.PI * 1.8);
  ctx.stroke();
  ctx.restore();
  const { face } = shape;
  if (!face) return;
  ctx.fillStyle = INK;
  for (const dx of [-13, 13]) {
    ctx.beginPath();
    ctx.arc(face.x + dx, face.y, 3.2, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.fillStyle = "rgba(255,255,255,0.8)";
  ctx.beginPath();
  ctx.ellipse(face.x, face.y + 11, 11, 8, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = INK;
  ctx.beginPath();
  ctx.ellipse(face.x, face.y + 7.5, 3.6, 2.6, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = INK;
  ctx.lineWidth = 1.4;
  ctx.lineCap = "round";
  ctx.beginPath();
  ctx.arc(face.x - 3, face.y + 11, 3, 0.1, Math.PI - 0.5);
  ctx.moveTo(face.x + 6, face.y + 11.5);
  ctx.arc(face.x + 3, face.y + 11, 3, 0.1, Math.PI - 0.1);
  ctx.stroke();
}

/** 金色的吊飾蓋子，y 是瓶頂 */
export function drawCap(ctx: Ctx, y: number) {
  const x = BOTTLE_COLS / 2;
  ctx.strokeStyle = INK;
  ctx.lineWidth = 1.3;
  ctx.beginPath();
  ctx.arc(x, y - 9, 3.6, 0, Math.PI * 2);
  ctx.stroke();
  ctx.fillStyle = "#FFC531";
  ctx.beginPath();
  ctx.roundRect(x - 9, y - 6, 18, 9, 2.5);
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = "rgba(255,255,255,0.65)";
  ctx.fillRect(x - 5.5, y - 4, 2, 5);
}

/** 倒沙的吸管，口在 (x, y)；color 是正在倒的顏色 */
export function drawStraw(ctx: Ctx, x: number, y: number, color: string) {
  ctx.lineJoin = "round";
  ctx.strokeStyle = INK;
  ctx.lineWidth = 1.3;
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.moveTo(x - 7.5, y - 14);
  ctx.lineTo(x + 7.5, y - 14);
  ctx.lineTo(x + 2.6, y - 7);
  ctx.lineTo(x + 2.6, y);
  ctx.lineTo(x - 2.6, y);
  ctx.lineTo(x - 2.6, y - 7);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();
}

/** 畫花紋的棒子，尖端在 (x, y) */
export function drawStick(ctx: Ctx, x: number, y: number) {
  ctx.lineCap = "round";
  for (const [width, color] of [[6.4, INK], [4, "#F2A65A"]] as const) {
    ctx.strokeStyle = color;
    ctx.lineWidth = width;
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineTo(x + 20, y - 34);
    ctx.stroke();
  }
}

/** 一整瓶（架子、選瓶子、完成的卡片用） */
export function drawStillBottle(ctx: Ctx, b: Bottle, capped: boolean) {
  const sand = document.createElement("canvas");
  sand.width = BOTTLE_COLS;
  sand.height = BOTTLE_ROWS;
  const sandCtx = sand.getContext("2d");
  if (sandCtx) paintSand(sandCtx, sandCtx.createImageData(BOTTLE_COLS, BOTTLE_ROWS), b);
  drawGlassBack(ctx, b.shape);
  drawSandImage(ctx, b.shape, sand);
  drawGlassFront(ctx, b.shape);
  if (capped) drawCap(ctx, b.tops[BOTTLE_COLS / 2]);
}
