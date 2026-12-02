/**
 * 地圖配色：同一套 Kenney 地形格子（CC0），在拼好整張地圖後逐像素換色，做出黃昏、雪地、夜晚三種新樣子。
 * 純函式（輸入一個像素的 RGB，回傳新的 RGB），繪圖端只在第一次用到時跑一次。
 */
import type { Look } from "./constants.ts";

type RGB = [number, number, number];

const key = (r: number, g: number, b: number) => (r << 16) | (g << 8) | b;

/** 雪地：草地調色盤一對一換成雪、冰與深色松樹；其他顏色往白色拉一點 */
const SNOW = new Map<number, RGB>([
  [key(182, 213, 60), [232, 240, 248]], // 草地 → 雪
  [key(166, 196, 46), [208, 220, 236]], // 草地深色斑點 → 雪的陰影
  [key(201, 231, 80), [250, 252, 255]], // 草地亮點 → 雪的反光
  [key(146, 177, 21), [70, 122, 110]], // 樹葉 → 松樹
  [key(244, 172, 102), [190, 176, 172]], // 道路 → 泥濘的雪路
  [key(224, 142, 103), [160, 146, 148]],
  [key(254, 228, 129), [226, 232, 214]], // 麥田、沙灘 → 結霜
  [key(223, 246, 245), [176, 214, 240]], // 水 → 冰
]);

const clamp = (v: number) => Math.max(0, Math.min(255, Math.round(v)));

export function recolor(look: Look, r: number, g: number, b: number): RGB {
  switch (look) {
    case "day":
      return [r, g, b];
    case "dusk":
      // 夕陽：偏橘紅、藍色壓低，暗部帶一點紫
      return [clamp(r * 1.02 + 12), clamp(g * 0.76), clamp(b * 0.66 + 24)];
    case "night":
      // 夜晚：整體變暗偏藍
      return [clamp(r * 0.32), clamp(g * 0.36 + 6), clamp(b * 0.5 + 30)];
    case "snow": {
      const hit = SNOW.get(key(r, g, b));
      if (hit) return [hit[0], hit[1], hit[2]];
      return [clamp(r + (255 - r) * 0.25), clamp(g + (255 - g) * 0.25), clamp(b + (255 - b) * 0.3)];
    }
  }
}

/** 整塊 RGBA 資料就地換色（透明像素不動） */
export function recolorData(look: Look, data: Uint8ClampedArray | Uint8Array): void {
  if (look === "day") return;
  const cache = new Map<number, RGB>();
  for (let i = 0; i < data.length; i += 4) {
    if (data[i + 3] === 0) continue;
    const k = key(data[i], data[i + 1], data[i + 2]);
    let c = cache.get(k);
    if (!c) {
      c = recolor(look, data[i], data[i + 1], data[i + 2]);
      cache.set(k, c);
    }
    data[i] = c[0];
    data[i + 1] = c[1];
    data[i + 2] = c[2];
  }
}
