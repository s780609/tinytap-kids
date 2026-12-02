/**
 * 動物鍵盤的三組動物（每組八隻，Do 到高音 Do，體型大的叫低音）與動物合唱（純資料與純函式）。
 * 有錄音的動物用錄音變調，其他的用 voices.ts 的合成叫聲。
 */

import type { Song } from "../rhythm/songs.ts";
import { fitSongNotes, type DemoNote } from "./keyboard.ts";
import { ANIMAL_RECIPES, type VoiceRecipe } from "./voices.ts";

/** 八個動物鍵的音高：C 大調一個八度 */
export const ANIMAL_SCALE = [60, 62, 64, 65, 67, 69, 71, 72];

export type AnimalVoice = { sample: string } | { recipe: VoiceRecipe };

export interface AnimalSetKey {
  midi: number;
  /** 對應 components/svg/animals 的 ANIMALS[].name */
  art: string;
  name: string;
  color: string;
  voice: AnimalVoice;
}

export interface AnimalSet {
  id: string;
  name: string;
  /** 切換按鈕上畫哪隻動物（art 名稱） */
  icon: string;
  /** 背景漸層（上、下）與鍵盤外殼顏色 */
  sky: [string, string];
  body: string;
  keys: AnimalSetKey[];
}

const sample = (file: string): AnimalVoice => ({ sample: `/sounds/animals/${file}.mp3` });
const synth = (kind: keyof typeof ANIMAL_RECIPES): AnimalVoice => ({ recipe: ANIMAL_RECIPES[kind] });

type KeySpec = [art: string, name: string, color: string, voice: AnimalVoice];

const keys = (specs: KeySpec[]): AnimalSetKey[] =>
  specs.map(([art, name, color, voice], i) => ({ midi: ANIMAL_SCALE[i], art, name, color, voice }));

export const ANIMAL_SETS: AnimalSet[] = [
  {
    id: "friends",
    name: "好朋友",
    icon: "cat",
    sky: ["#E1F5FE", "#F1F8E9"],
    body: "#8D6E63",
    // 前六隻跟原本的動物鍵盤一樣（同樣的錄音、同樣的音高）
    keys: keys([
      ["elephant", "大象", "#80CBC4", sample("elephant")],
      ["cow", "牛", "#A1887F", sample("cow")],
      ["lion", "獅子", "#FFF176", sample("lion")],
      ["dog", "狗狗", "#81C784", sample("dog")],
      ["cat", "貓咪", "#F48FB1", sample("cat")],
      ["duck", "鴨子", "#4FC3F7", sample("duck")],
      ["chicken", "母雞", "#FFCC80", synth("cluck")],
      ["mouse", "老鼠", "#B39DDB", synth("squeak")],
    ]),
  },
  {
    id: "farm",
    name: "農場",
    icon: "pig",
    sky: ["#FFF8E1", "#DCEDC8"],
    body: "#C62828",
    keys: keys([
      ["horse", "小馬", "#FFCC80", synth("neigh")],
      ["cow", "乳牛", "#B0BEC5", sample("cow")],
      ["pig", "小豬", "#80CBC4", synth("oink")],
      ["sheep", "綿羊", "#C5E1A5", synth("bleat")],
      ["goat", "山羊", "#FFE082", synth("bleatHigh")],
      ["turkey", "火雞", "#FFAB91", synth("gobble")],
      ["duck", "鴨子", "#81D4FA", sample("duck")],
      ["rabbit", "兔子", "#E1BEE7", synth("peep")],
    ]),
  },
  {
    id: "jungle",
    name: "叢林",
    icon: "monkey",
    sky: ["#B2DFDB", "#C8E6C9"],
    body: "#2E7D32",
    keys: keys([
      ["elephant", "大象", "#80DEEA", sample("elephant")],
      ["hippo", "河馬", "#FFE082", synth("grunt")],
      ["bear", "熊", "#C5E1A5", synth("growl")],
      ["tiger", "老虎", "#90CAF9", sample("lion")],
      ["crocodile", "鱷魚", "#F8BBD0", synth("snap")],
      ["panda", "熊貓", "#CFD8DC", synth("bleatHigh")],
      ["monkey", "猴子", "#FFCC80", synth("whoop")],
      ["fox", "狐狸", "#B39DDB", synth("yip")],
    ]),
  },
];

/** 某隻動物（art 名稱）的叫聲；三組裡都沒有牠就回 null */
export function voiceForAnimal(art: string): AnimalVoice | null {
  for (const set of ANIMAL_SETS) {
    const key = set.keys.find((k) => k.art === art);
    if (key) return key.voice;
  }
  return null;
}

/** 離 midi 最近的動物鍵（一樣近時取低的） */
export function nearestAnimalKey(midi: number, scale: number[] = ANIMAL_SCALE): number {
  let best = scale[0];
  for (const m of scale) {
    if (Math.abs(m - midi) < Math.abs(best - midi)) best = m;
  }
  return best;
}

/**
 * 動物合唱：把兒歌的開頭幾拍配到動物鍵上。
 * 每個音都對到一個動物鍵（歌裡有半音就取最近的鍵）。
 */
export function chorusNotes(song: Song, maxBeats = 16, scale: number[] = ANIMAL_SCALE): DemoNote[] {
  const limit = (maxBeats * 60) / song.bpm;
  return fitSongNotes(song, scale[0], scale[scale.length - 1])
    .filter((n) => n.time < limit - 1e-9)
    .map((n) => ({ ...n, midi: nearestAnimalKey(n.midi, scale) }));
}
