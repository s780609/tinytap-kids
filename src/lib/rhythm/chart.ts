/**
 * 把歌曲旋律轉成譜面（音符、要播的音、節拍器點擊），時間單位為秒。
 */

import { midiToFreq, parseMelody } from "./music.ts";
import type { Song } from "./songs.ts";

export type Difficulty = "easy" | "normal" | "hard";

export interface DifficultyConfig {
  label: string;
  emoji: string;
  /** 選歌畫面上給大人看的一句說明 */
  hint: string;
  /** 速度倍率：< 1 變慢 */
  tempoScale: number;
  /** 音符從頂端落到判定線的秒數 */
  approachTime: number;
  /** ≥ 這麼多拍的音符變成長按 */
  holdMinBeats: number;
  /** 長按尾巴提早結束的拍數，讓下一顆音符前有空檔 */
  holdTailGapBeats: number;
  /** 判定視窗倍率 */
  windowScale: number;
  /** true：起點不在整拍上的音只播放、不進譜 */
  onlyOnBeatNotes: boolean;
  /** true：第二小節起，每小節第一拍多一顆「合奏星」，要跟主旋律同時按 */
  duets: boolean;
  /** true：長按期間每一拍在別軌多一顆「伴奏星」（一手按住、一手點） */
  holdTaps: boolean;
}

export const DIFFICULTIES: Record<Difficulty, DifficultyConfig> = {
  easy: {
    label: "慢慢",
    emoji: "🐢",
    hint: "星星掉到線上時，點下面的樂器！長長的星星要按住喔",
    tempoScale: 0.8,
    approachTime: 2.2,
    holdMinBeats: 2,
    holdTailGapBeats: 0.5,
    windowScale: 1.25,
    onlyOnBeatNotes: true,
    duets: false,
    holdTaps: false,
  },
  normal: {
    label: "快快",
    emoji: "🐰",
    hint: "原本的速度，連短短的音也要點到",
    tempoScale: 1,
    approachTime: 1.6,
    holdMinBeats: 2,
    holdTailGapBeats: 0.5,
    windowScale: 1,
    onlyOnBeatNotes: false,
    duets: false,
    holdTaps: false,
  },
  hard: {
    label: "合奏",
    emoji: "🦁",
    hint: "連在一起的兩顆星星要一起按；按住長星星時，另一隻手繼續點",
    tempoScale: 1.1,
    approachTime: 1.4,
    holdMinBeats: 2,
    holdTailGapBeats: 0.5,
    windowScale: 0.9,
    onlyOnBeatNotes: false,
    duets: true,
    holdTaps: true,
  },
};

export const LANE_COUNT = 3;
export const COUNTDOWN_BEATS = 4;

export interface ChartNote {
  id: number;
  lane: number;
  time: number;
  endTime: number;
  type: "tap" | "hold";
  midi: number;
  /** 沒有 = 主旋律；duet = 合奏星（跟主旋律同時）；echo = 長按期間的伴奏星 */
  role?: "duet" | "echo";
  /** 要同時按的另一顆音符的 id（合奏星與它的主旋律互指） */
  pairId?: number;
}

/** 每個非休止音都有（不管有沒有進譜）；合奏、伴奏星另外加上和聲 */
export interface ToneEvent {
  time: number;
  duration: number;
  freq: number;
  /** true = 合奏／伴奏星的和聲，播得比主旋律小聲 */
  harmony?: boolean;
}

export interface ClickEvent {
  time: number;
  kind: "count" | "countGo" | "kick" | "hat";
}

export interface Chart {
  songId: string;
  difficulty: Difficulty;
  secPerBeat: number;
  firstNoteTime: number;
  endTime: number;
  notes: ChartNote[];
  tones: ToneEvent[];
  clicks: ClickEvent[];
}

const EPS = 1e-6;
const C_MAJOR = [0, 2, 4, 5, 7, 9, 11];

/** 每個不同音高對應一軌：同音同軌、越高越右；lane = floor(rank * laneCount / distinctCount) */
export function assignLanes(midis: number[], laneCount: number): Map<number, number> {
  const distinct = [...new Set(midis)].sort((a, b) => a - b);
  const lanes = new Map<number, number>();
  distinct.forEach((m, rank) => {
    lanes.set(m, Math.min(laneCount - 1, Math.floor((rank * laneCount) / distinct.length)));
  });
  return lanes;
}

/** C 大調裡往下數 steps 個音級（2 = 三度、5 = 六度）；不在調內的音退回往下小三度 */
export function diatonicBelow(midi: number, steps: number): number {
  let idx = C_MAJOR.indexOf(((midi % 12) + 12) % 12);
  if (idx < 0) return midi - 3;
  let out = midi;
  for (let s = 0; s < steps; s++) {
    const prev = (idx + 6) % 7;
    out -= (C_MAJOR[idx] - C_MAJOR[prev] + 12) % 12;
    idx = prev;
  }
  return out;
}

/** 偶數拍子：強、弱交替；奇數拍子（三拍子）：每小節第一拍強 */
function beatKind(k: number, beatsPerBar: number): "kick" | "hat" {
  const pos = k % beatsPerBar;
  return (beatsPerBar % 2 === 0 ? pos % 2 === 0 : pos === 0) ? "kick" : "hat";
}

export function buildChart(song: Song, difficulty: Difficulty, laneCount = LANE_COUNT): Chart {
  const cfg = DIFFICULTIES[difficulty];
  const spb = 60 / (song.bpm * cfg.tempoScale);
  const leadInBeats = Math.max(COUNTDOWN_BEATS, Math.ceil((cfg.approachTime + 0.5) / spb));
  const firstNoteTime = leadInBeats * spb;
  const holdMinBeats = song.holdMinBeats ?? cfg.holdMinBeats;
  const extras = laneCount >= 2;

  const melody = parseMelody(song.melody, song.beatsPerBar);
  const lanes = assignLanes(
    melody.map((n) => n.midi).filter((m): m is number => m !== null),
    laneCount
  );

  const notes: ChartNote[] = [];
  const pairs: [ChartNote, ChartNote][] = [];
  const tones: ToneEvent[] = [];
  let beat = 0;
  let lastToneEnd = firstNoteTime;
  for (const n of melody) {
    if (n.midi !== null) {
      const time = firstNoteTime + beat * spb;
      tones.push({ time, duration: n.beats * spb, freq: midiToFreq(n.midi) });
      lastToneEnd = time + n.beats * spb;
      const onBeat = Math.abs(beat - Math.round(beat)) < EPS;
      if (onBeat || !cfg.onlyOnBeatNotes) {
        const isHold = n.beats >= holdMinBeats;
        const lane = lanes.get(n.midi)!;
        const main: ChartNote = {
          id: 0,
          lane,
          time,
          endTime: isHold ? time + (n.beats - cfg.holdTailGapBeats) * spb : time,
          type: isHold ? "hold" : "tap",
          midi: n.midi,
        };
        notes.push(main);

        const bar = Math.floor(beat / song.beatsPerBar + EPS);
        const downbeat = Math.abs(beat - bar * song.beatsPerBar) < EPS;
        if (extras && cfg.duets && !isHold && bar >= 1 && downbeat) {
          const midi = diatonicBelow(n.midi, 2);
          const twin: ChartNote = {
            id: 0,
            lane: (lane + 1 + (bar % (laneCount - 1))) % laneCount,
            time,
            endTime: time,
            type: "tap",
            midi,
            role: "duet",
          };
          notes.push(twin);
          pairs.push([main, twin]);
          tones.push({ time, duration: n.beats * spb, freq: midiToFreq(midi), harmony: true });
        }
        if (extras && cfg.holdTaps && isHold) {
          for (let k = 1; k <= n.beats - 1 + EPS; k++) {
            const midi = diatonicBelow(n.midi, k % 2 === 1 ? 2 : 5);
            const t = time + k * spb;
            notes.push({
              id: 0,
              lane: (lane + 1 + ((k - 1) % (laneCount - 1))) % laneCount,
              time: t,
              endTime: t,
              type: "tap",
              midi,
              role: "echo",
            });
            tones.push({ time: t, duration: spb * 0.9, freq: midiToFreq(midi), harmony: true });
          }
        }
      }
    }
    beat += n.beats;
  }

  // 合奏、伴奏星是穿插進去的：重新依時間排序（同時間的維持加入順序）再編號
  notes.sort((a, b) => a.time - b.time);
  notes.forEach((n, i) => (n.id = i));
  for (const [a, b] of pairs) {
    a.pairId = b.id;
    b.pairId = a.id;
  }
  tones.sort((a, b) => a.time - b.time);

  const endTime = lastToneEnd + 1.5;

  const clicks: ClickEvent[] = [];
  for (let i = 0; i < COUNTDOWN_BEATS; i++) {
    clicks.push({
      time: firstNoteTime - (COUNTDOWN_BEATS - i) * spb,
      kind: i === COUNTDOWN_BEATS - 1 ? "countGo" : "count",
    });
  }
  for (let k = 0; firstNoteTime + k * spb < endTime; k++) {
    clicks.push({ time: firstNoteTime + k * spb, kind: beatKind(k, song.beatsPerBar) });
  }

  return {
    songId: song.id,
    difficulty,
    secPerBeat: spb,
    firstNoteTime,
    endTime,
    notes,
    tones,
    clicks,
  };
}
