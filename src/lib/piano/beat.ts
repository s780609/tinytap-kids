/**
 * 動物鍵盤的「打拍子」：一直重複的簡單鼓點（純函式，實際發聲在畫面那邊）。
 */

export type DrumHit = "kick" | "clap" | "hat";

/** 一小節八格：咚 . 嚓 . 咚 咚 嚓 . 之間都有小小的沙沙聲 */
export const BEAT_PATTERN: DrumHit[][] = [
  ["kick", "hat"],
  ["hat"],
  ["clap", "hat"],
  ["hat"],
  ["kick", "hat"],
  ["kick"],
  ["clap", "hat"],
  ["hat"],
];

/** 平常的速度；動物合唱時改跟那首歌一樣快 */
export const BEAT_BPM = 104;

export interface BeatStep {
  /** 從頭算起第幾格（半拍一格） */
  step: number;
  /** 什麼時候響（跟 start 同一個時鐘，秒） */
  time: number;
  hits: DrumHit[];
}

/** 從第 from 格開始，把 until 之前該響的鼓點都列出來；切到背景太久落後很多時直接跳到現在 */
export function beatSteps(start: number, bpm: number, from: number, now: number, until: number): BeatStep[] {
  const len = 30 / bpm;
  const first = Math.max(from, Math.ceil((now - start) / len - 1e-6));
  const out: BeatStep[] = [];
  for (let step = first; start + step * len < until; step++) {
    out.push({ step, time: start + step * len, hits: BEAT_PATTERN[step % BEAT_PATTERN.length] });
  }
  return out;
}
