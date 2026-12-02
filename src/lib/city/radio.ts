/**
 * 城市狂飆的車上收音機（純資料與純函式，方便測試）。
 * 每一台是一段會一直重複的原創小曲：主旋律、貝斯、鼓。
 */

export interface Station {
  name: string;
  bpm: number;
  /** 主旋律：每小節 8 個八分音符，用空白隔開，"-" 是休止 */
  lead: string[];
  /** 貝斯：每小節 4 個四分音符 */
  bass: string[];
  /** 鼓：每小節 8 格，k 大鼓、h 小鈸、- 不打 */
  drums: string;
}

export const STATIONS: Station[] = [
  {
    name: "陽光 FM",
    bpm: 124,
    lead: ["E5 - G5 E5 C5 - D5 E5", "D5 - B4 D5 G4 - B4 D5", "C5 - E5 C5 A4 - C5 E5", "F5 E5 D5 C5 D5 - - -"],
    bass: ["C3 C3 G2 C3", "G2 G2 D3 G2", "A2 A2 E3 A2", "F2 F2 C3 F2"],
    drums: "k-h-khh-",
  },
  {
    name: "午夜電波",
    bpm: 104,
    lead: ["A4 C5 E5 C5 A4 C5 E5 A5", "F4 A4 C5 A4 F4 A4 C5 F5", "G4 C5 E5 C5 G4 C5 E5 G5", "G4 B4 D5 B4 G5 - D5 -"],
    bass: ["A2 - A2 A2", "F2 - F2 F2", "C3 - C3 C3", "G2 - G2 G2"],
    drums: "k-hhk-hh",
  },
  {
    name: "慢慢爵士",
    bpm: 92,
    lead: ["A4 - C5 - E5 D5 C5 -", "F4 - A4 - C5 - D5 -", "A#4 - D5 - F5 E5 D5 -", "E5 - D5 - A#4 - G4 -"],
    bass: ["F2 A2 C3 A2", "D3 F2 A2 F2", "G2 A#2 D3 A#2", "C3 E3 G2 E2"],
    drums: "k--hh--h",
  },
];

const NAMES = ["C", "C#", "D", "D#", "E", "F", "F#", "G", "G#", "A", "A#", "B"];

/** 音名（例如 "A4"、"C#5"）→ 頻率；看不懂回傳 null */
export function noteFreq(name: string): number | null {
  const m = /^([A-G]#?)(\d)$/.exec(name);
  if (!m) return null;
  const midi = (Number(m[2]) + 1) * 12 + NAMES.indexOf(m[1]);
  return 440 * Math.pow(2, (midi - 69) / 12);
}

export interface RadioBar {
  /** 這一小節多長（秒） */
  length: number;
  /** at：從小節開頭算起幾秒 */
  notes: { at: number; dur: number; freq: number }[];
  beats: { at: number; kind: "kick" | "hat" }[];
}

/** 第 bar 小節（會循環）要彈哪些音 */
export function radioBar(st: Station, bar: number): RadioBar {
  const i = ((bar % st.lead.length) + st.lead.length) % st.lead.length;
  const eighth = 30 / st.bpm;
  const out: RadioBar = { length: eighth * 8, notes: [], beats: [] };
  st.lead[i].split(" ").forEach((n, k) => {
    const freq = noteFreq(n);
    if (freq !== null) out.notes.push({ at: k * eighth, dur: eighth * 0.9, freq });
  });
  st.bass[i].split(" ").forEach((n, k) => {
    const freq = noteFreq(n);
    if (freq !== null) out.notes.push({ at: k * eighth * 2, dur: eighth * 1.7, freq });
  });
  [...st.drums].forEach((d, k) => {
    if (d === "k") out.beats.push({ at: k * eighth, kind: "kick" });
    else if (d === "h") out.beats.push({ at: k * eighth, kind: "hat" });
  });
  return out;
}
