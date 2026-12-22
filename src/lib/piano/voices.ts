/**
 * 合成音色的配方（純資料）：寶寶鋼琴的音色、動物鍵盤裡沒有錄音的動物叫聲。
 * 一個聲音由幾個「音節」疊起來，實際發聲在 components/baby/babyAudio.ts。
 */

export type SyllableWave = "sine" | "triangle" | "sawtooth" | "square" | "noise";

export interface Syllable {
  /** 從發聲算起第幾秒開始 */
  at: number;
  dur: number;
  wave: SyllableWave;
  /** 音高倍率（相對於這個聲音的基頻）：起點、終點 */
  pitch: [number, number];
  gain: number;
  /** 起音時間（秒），預設 0.008 */
  attack?: number;
  /** exp：敲一下就慢慢消失；hold：整段維持音量、最後才收掉 */
  shape: "exp" | "hold";
  /** 音高抖動：[每秒幾次, 幅度（基頻的比例）] */
  vibrato?: [number, number];
  /** 音量抖動：[每秒幾次, 深度 0~1] */
  tremolo?: [number, number];
  filter?: { type: "lowpass" | "bandpass" | "highpass"; freq: number; q: number };
}

export interface VoiceRecipe {
  /** 基頻比琴鍵的音高高幾個八度（可以是負的） */
  octave: number;
  syllables: Syllable[];
  /** 放開琴鍵時馬上收音（像鋼琴的制音器）；沒設就讓它自己響完 */
  damp?: boolean;
  /** 整體音量倍率，預設 1；過了濾波變小聲的叫聲用它補回來，才不會比錄音小聲太多 */
  level?: number;
}

/** 一個配方從頭到尾有多長（秒） */
export function recipeLength(recipe: VoiceRecipe): number {
  return recipe.syllables.reduce((max, s) => Math.max(max, s.at + s.dur), 0);
}

/** 所有音節同時最大聲時的音量總和（用來確認不會爆音） */
export function recipePeak(recipe: VoiceRecipe): number {
  let peak = 0;
  for (const a of recipe.syllables) {
    let sum = 0;
    for (const b of recipe.syllables) {
      if (b.at <= a.at && a.at < b.at + b.dur) sum += b.gain;
    }
    peak = Math.max(peak, sum);
  }
  return peak;
}

// ---------- 寶寶鋼琴的音色 ----------

export interface Timbre {
  id: string;
  name: string;
  /** 按鈕上的圖（畫在 PianoIcons.tsx） */
  icon: string;
  /** 玩具鋼琴外殼的顏色、深色點綴 */
  body: string;
  trim: string;
  recipe?: VoiceRecipe;
  /** 用錄音變調（小貓） */
  sample?: string;
}

export const TIMBRES: Timbre[] = [
  {
    id: "piano",
    name: "鋼琴",
    icon: "piano",
    body: "#E53935",
    trim: "#B71C1C",
    recipe: {
      octave: 0,
      damp: true,
      syllables: [
        { at: 0, dur: 1.5, wave: "triangle", pitch: [1, 1], gain: 0.2, shape: "exp" },
        { at: 0, dur: 0.9, wave: "sine", pitch: [2, 2], gain: 0.06, shape: "exp" },
      ],
    },
  },
  {
    id: "xylophone",
    name: "木琴",
    icon: "xylophone",
    body: "#8D6E63",
    trim: "#5D4037",
    recipe: {
      octave: 1,
      syllables: [
        { at: 0, dur: 0.45, wave: "sine", pitch: [1, 1], gain: 0.2, attack: 0.003, shape: "exp" },
        { at: 0, dur: 0.14, wave: "sine", pitch: [4, 4], gain: 0.06, attack: 0.003, shape: "exp" },
        { at: 0, dur: 0.03, wave: "noise", pitch: [1, 1], gain: 0.04, attack: 0.001, shape: "exp", filter: { type: "bandpass", freq: 2400, q: 1.5 } },
      ],
    },
  },
  {
    id: "musicbox",
    name: "音樂盒",
    icon: "musicbox",
    body: "#26A69A",
    trim: "#00796B",
    recipe: {
      octave: 1,
      syllables: [
        { at: 0, dur: 1.7, wave: "sine", pitch: [1, 1], gain: 0.17, attack: 0.004, shape: "exp" },
        { at: 0, dur: 0.7, wave: "sine", pitch: [3, 3], gain: 0.05, attack: 0.004, shape: "exp" },
        { at: 0, dur: 0.25, wave: "sine", pitch: [5.4, 5.4], gain: 0.025, attack: 0.004, shape: "exp" },
      ],
    },
  },
  {
    id: "cat",
    name: "小貓",
    icon: "cat",
    body: "#F06292",
    trim: "#C2185B",
    sample: "/sounds/animals/cat.mp3",
  },
  {
    id: "bird",
    name: "小鳥",
    icon: "bird",
    body: "#42A5F5",
    trim: "#1565C0",
    recipe: {
      octave: 2,
      syllables: [
        { at: 0, dur: 0.09, wave: "sine", pitch: [0.85, 1.2], gain: 0.2, shape: "hold" },
        { at: 0.11, dur: 0.12, wave: "sine", pitch: [1, 1.35], gain: 0.2, shape: "hold", vibrato: [28, 0.03] },
      ],
    },
  },
];

// ---------- 沒有錄音的動物叫聲 ----------

const bp = (freq: number, q: number) => ({ type: "bandpass" as const, freq, q });
const lp = (freq: number, q = 0.8) => ({ type: "lowpass" as const, freq, q });

export const ANIMAL_RECIPES: Record<string, VoiceRecipe> = {
  /** 低沉的吼聲（熊） */
  growl: {
    octave: -2,
    level: 1.4,
    syllables: [
      { at: 0, dur: 0.6, wave: "sawtooth", pitch: [1.1, 0.85], gain: 0.2, attack: 0.05, shape: "hold", tremolo: [28, 0.7], filter: lp(520) },
      { at: 0, dur: 0.6, wave: "noise", pitch: [1, 1], gain: 0.05, attack: 0.05, shape: "hold", filter: lp(420) },
    ],
  },
  /** 三下悶悶的呵呵聲（河馬） */
  grunt: {
    octave: -2,
    level: 1.3,
    syllables: [0, 0.17, 0.34].map((at) => ({
      at,
      dur: 0.13,
      wave: "sawtooth" as const,
      pitch: [1, 0.78] as [number, number],
      gain: 0.22,
      attack: 0.015,
      shape: "hold" as const,
      filter: lp(380),
    })),
  },
  /** 由高往低的嘶鳴（小馬） */
  neigh: {
    octave: 1,
    level: 3,
    syllables: [
      { at: 0, dur: 0.7, wave: "sawtooth", pitch: [1.5, 0.7], gain: 0.13, attack: 0.03, shape: "hold", vibrato: [14, 0.06], tremolo: [14, 0.5], filter: bp(1500, 2) },
    ],
  },
  /** 兩聲鼻音（小豬） */
  oink: {
    octave: -1,
    level: 3,
    syllables: [
      { at: 0, dur: 0.13, wave: "sawtooth", pitch: [1, 1.3], gain: 0.2, attack: 0.01, shape: "hold", tremolo: [45, 0.8], filter: bp(900, 3) },
      { at: 0.18, dur: 0.2, wave: "sawtooth", pitch: [1.2, 0.8], gain: 0.2, attack: 0.01, shape: "hold", tremolo: [45, 0.8], filter: bp(900, 3) },
    ],
  },
  /** 咩～（綿羊） */
  bleat: {
    octave: 0,
    level: 3,
    syllables: [
      { at: 0, dur: 0.55, wave: "sawtooth", pitch: [1, 0.94], gain: 0.16, attack: 0.03, shape: "hold", tremolo: [9, 0.6], vibrato: [9, 0.03], filter: bp(1100, 2.5) },
    ],
  },
  /** 比較尖、抖得比較快的咩（山羊、熊貓） */
  bleatHigh: {
    octave: 0,
    level: 3.5,
    syllables: [
      { at: 0, dur: 0.42, wave: "sawtooth", pitch: [1.05, 0.9], gain: 0.15, attack: 0.02, shape: "hold", tremolo: [13, 0.7], vibrato: [13, 0.04], filter: bp(1600, 3) },
    ],
  },
  /** 咕嚕咕嚕（火雞） */
  gobble: {
    octave: 1,
    level: 2.2,
    syllables: [
      { at: 0, dur: 0.5, wave: "square", pitch: [1.3, 0.7], gain: 0.1, attack: 0.01, shape: "hold", tremolo: [16, 1], filter: bp(1200, 2) },
    ],
  },
  /** 吱吱兩聲（老鼠） */
  squeak: {
    octave: 3,
    level: 2,
    syllables: [
      { at: 0, dur: 0.07, wave: "sine", pitch: [0.9, 1.2], gain: 0.1, shape: "hold" },
      { at: 0.1, dur: 0.09, wave: "sine", pitch: [1, 1.3], gain: 0.1, shape: "hold" },
    ],
  },
  /** 輕輕啾一聲（兔子） */
  peep: {
    octave: 2,
    level: 1.8,
    syllables: [{ at: 0, dur: 0.14, wave: "sine", pitch: [1, 1.45], gain: 0.13, attack: 0.015, shape: "hold" }],
  },
  /** 咕、咕、咕咯（母雞） */
  cluck: {
    octave: 1,
    level: 3,
    syllables: [
      { at: 0, dur: 0.06, wave: "triangle", pitch: [1, 0.8], gain: 0.2, shape: "hold", filter: bp(1800, 4) },
      { at: 0.12, dur: 0.06, wave: "triangle", pitch: [1, 0.8], gain: 0.2, shape: "hold", filter: bp(1800, 4) },
      { at: 0.24, dur: 0.17, wave: "triangle", pitch: [1.2, 1.6], gain: 0.2, shape: "hold", filter: bp(1800, 4) },
    ],
  },
  /** 嗚、嗚、啊，一聲比一聲高（猴子） */
  whoop: {
    octave: 1,
    level: 1.8,
    syllables: [
      { at: 0, dur: 0.12, wave: "triangle", pitch: [0.8, 1.2], gain: 0.18, attack: 0.02, shape: "hold", filter: bp(1000, 2) },
      { at: 0.16, dur: 0.12, wave: "triangle", pitch: [0.9, 1.35], gain: 0.18, attack: 0.02, shape: "hold", filter: bp(1000, 2) },
      { at: 0.32, dur: 0.2, wave: "triangle", pitch: [1, 1.6], gain: 0.18, attack: 0.02, shape: "hold", filter: bp(1300, 2) },
    ],
  },
  /** 短短兩聲往下掉的叫聲（狐狸） */
  yip: {
    octave: 1,
    level: 3,
    syllables: [
      { at: 0, dur: 0.1, wave: "sawtooth", pitch: [1.4, 1], gain: 0.12, shape: "hold", filter: bp(1600, 2.5) },
      { at: 0.16, dur: 0.15, wave: "sawtooth", pitch: [1.5, 0.9], gain: 0.12, shape: "hold", filter: bp(1600, 2.5) },
    ],
  },
  /** 喀、喀兩下咬合，底下有低低的哼聲（鱷魚） */
  snap: {
    octave: -2,
    level: 2,
    syllables: [
      { at: 0, dur: 0.36, wave: "sawtooth", pitch: [1, 0.9], gain: 0.12, attack: 0.03, shape: "hold", tremolo: [20, 0.6], filter: lp(450) },
      { at: 0.02, dur: 0.06, wave: "noise", pitch: [1, 1], gain: 0.2, attack: 0.002, shape: "exp", filter: bp(1100, 1.2) },
      { at: 0.2, dur: 0.06, wave: "noise", pitch: [1, 1], gain: 0.2, attack: 0.002, shape: "exp", filter: bp(1100, 1.2) },
    ],
  },
};
