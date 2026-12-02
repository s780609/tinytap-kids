/**
 * 彈珠台自己的小段旋律：用 Web Audio 在獨立的匯流排上排程，播完就斷開。
 */
import { audioManager } from "@/lib/audio/AudioManager";

/** 依序播一串音（Hz），每個音間隔 step 秒 */
export function playArpeggio(notes: readonly number[], step = 0.08, dur = 0.14) {
  const ctx = audioManager.context;
  if (!ctx || ctx.state !== "running") return;
  const bus = audioManager.createMusicBus();
  if (!bus) return;
  bus.gain.value = 0.8;
  const t0 = ctx.currentTime + 0.02;
  notes.forEach((f, i) => audioManager.scheduleNote(bus, f, t0 + i * step, dur));
  const total = (notes.length * step + dur + 0.3) * 1000;
  setTimeout(() => bus.disconnect(), total);
}

/** 流星雨：一串往上灑的亮音 */
export const METEOR_NOTES = [784, 988, 1175, 1568, 1319, 1760, 2093];
/** 升級：短短的號角 */
export const RANK_UP_NOTES = [523, 659, 784, 1047, 784, 1047];
/** 新貼紙：叮叮咚 */
export const STICKER_NOTES = [1047, 1319, 1568, 2093];
/** 連發：兩聲往上 */
export const COMBO_NOTES = [880, 1175, 1480];
/** 彩虹彈珠：七個音往上爬 */
export const RAINBOW_NOTES = [523, 587, 659, 784, 880, 1047, 1175];
