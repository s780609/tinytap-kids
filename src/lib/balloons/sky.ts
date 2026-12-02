/**
 * 氣球點點樂的天空：白天 → 黃昏 → 夜晚 → 清晨，慢慢循環（純函式）。
 */

/** 一整天有多長（tick，60 tick/秒）：兩分半鐘 */
export const DAY_TICKS = 150 * 60;

type Rgb = [number, number, number];

interface SkyKey {
  top: Rgb;
  bottom: Rgb;
  /** 夜晚的程度：星星和月亮有多亮 */
  night: number;
}

/** 依序是白天、黃昏、夜晚、清晨，各佔四分之一天 */
const KEYS: SkyKey[] = [
  { top: [191, 228, 255], bottom: [255, 240, 245], night: 0 },
  { top: [255, 167, 130], bottom: [255, 226, 170], night: 0.15 },
  { top: [27, 37, 80], bottom: [84, 66, 130], night: 1 },
  { top: [197, 184, 240], bottom: [255, 214, 196], night: 0.2 },
];

/** 每一段前面這個比例維持不變，剩下的時間慢慢變成下一段 */
const HOLD = 0.6;

export interface Sky {
  top: string;
  bottom: string;
  /** 0（白天）～1（深夜） */
  night: number;
  /** 太陽或月亮在天上走到哪裡：0 = 剛從左邊升起、1 = 從右邊落下 */
  arc: number;
  /** 現在天上的是太陽還是月亮 */
  body: "sun" | "moon";
}

const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
const smooth = (t: number) => t * t * (3 - 2 * t);
const css = (c: Rgb) => `rgb(${Math.round(c[0])},${Math.round(c[1])},${Math.round(c[2])})`;
const mix = (a: Rgb, b: Rgb, t: number): Rgb => [lerp(a[0], b[0], t), lerp(a[1], b[1], t), lerp(a[2], b[2], t)];

export function skyAt(tick: number): Sky {
  const phase = (((tick % DAY_TICKS) + DAY_TICKS) % DAY_TICKS) / DAY_TICKS;
  const pos = phase * KEYS.length;
  const index = Math.floor(pos) % KEYS.length;
  const within = pos - Math.floor(pos);
  const t = within <= HOLD ? 0 : smooth((within - HOLD) / (1 - HOLD));
  const from = KEYS[index];
  const to = KEYS[(index + 1) % KEYS.length];
  const night = lerp(from.night, to.night, t);

  // 太陽走白天到黃昏那半天，月亮走夜晚到清晨那半天；天空在第 1.8、3.8 格附近換班
  const shifted = (pos + 0.2) % KEYS.length;
  const body = shifted < 2 ? "sun" : "moon";
  const arc = (shifted % 2) / 2;

  return { top: css(mix(from.top, to.top, t)), bottom: css(mix(from.bottom, to.bottom, t)), night, arc, body };
}
