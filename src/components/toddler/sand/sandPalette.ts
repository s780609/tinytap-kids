/** 沙和水的顏色：玩沙和沙子機關共用。 */
import { LOOSE, PACKED, TINT_COUNT, WATER, WET } from "@/lib/sand/sandGrid";
import { DYE_COLORS } from "./sandSprites";

export const SAND_COLORS = ["#E9CB96", "#DDBB83", "#F3DCAE", "#D6B27C"];
const WATER_COLORS = ["#4FC3F7", "#42A5F5", "#64B5F6", "#29B6F6"];
const PACKED_SHADE = 0.9; // 紮實沙顏色深一點
const DYE_SHADES = [1, 0.93, 1.08, 0.87];
const WET_SHADE = [0.74, 0.66, 0.6]; // 濕沙：變深、偏棕
const WATER_ALPHA = 205;

/** 格子位元組 → 像素顏色（ImageData 的 little-endian ABGR）；空格與牆為透明 */
export const PALETTE = (() => {
  const pal = new Uint32Array(256);
  const abgr = (r: number, g: number, b: number, a: number) =>
    ((a << 24) | (b << 16) | (g << 8) | r) >>> 0;
  const kinds: [number, number][] = [
    [LOOSE, 1],
    [PACKED, PACKED_SHADE],
  ];
  for (let tint = 0; tint < TINT_COUNT; tint++) {
    const hex = parseInt(SAND_COLORS[tint].slice(1), 16);
    for (const [kind, k] of kinds) {
      const r = ((hex >> 16) & 255) * k;
      const g = ((hex >> 8) & 255) * k;
      const b = (hex & 255) * k;
      pal[kind | (tint << 3)] = abgr(Math.round(r), Math.round(g), Math.round(b), 255);
      pal[kind | (tint << 3) | WET] = abgr(
        Math.round(r * WET_SHADE[0]),
        Math.round(g * WET_SHADE[1]),
        Math.round(b * WET_SHADE[2]),
        255
      );
      // 染色沙：四種深淺都從同一個顏色調出來
      DYE_COLORS.forEach((color, i) => {
        const dye = parseInt(color.slice(1), 16);
        const shade = k * DYE_SHADES[tint];
        const c = [(dye >> 16) & 255, (dye >> 8) & 255, dye & 255].map((v) => Math.min(255, Math.round(v * shade)));
        const cell = kind | (tint << 3) | ((i + 1) << 6);
        pal[cell] = abgr(c[0], c[1], c[2], 255);
        pal[cell | WET] = abgr(Math.round(c[0] * 0.72), Math.round(c[1] * 0.72), Math.round(c[2] * 0.76), 255);
      });
    }
    const water = parseInt(WATER_COLORS[tint].slice(1), 16);
    pal[WATER | (tint << 3)] = abgr(
      (water >> 16) & 255,
      (water >> 8) & 255,
      water & 255,
      WATER_ALPHA
    );
  }
  return pal;
})();

/** 飛在空中的沙用的 CSS 顏色，跟格子裡同一種沙一模一樣 */
export const GRAIN_CSS = Array.from(PALETTE, (c) => `rgb(${c & 255},${(c >> 8) & 255},${(c >> 16) & 255})`);
