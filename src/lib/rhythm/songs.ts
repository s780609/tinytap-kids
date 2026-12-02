/**
 * 動物樂團的歌曲資料：公有領域的傳統兒歌、民謠與自己寫的原創旋律，都是 C 大調。
 * 旋律記法見 music.ts 的 parseMelody。
 *
 * SONGS 是最早的五首經典兒歌（寶寶鋼琴的示範曲也從這裡挑），不要改動內容；
 * 動物樂團後來加的歌放在 MORE_SONGS，整份歌單是 ALL_SONGS。
 */

export interface Song {
  id: string;
  title: string;
  emoji: string;
  bpm: number;
  beatsPerBar: number;
  melody: string;
  /** 有設定時取代難度的 holdMinBeats（旋律用兩倍時值記譜的歌，避免滿場都是長按） */
  holdMinBeats?: number;
}

export const SONGS: Song[] = [
  {
    id: "twinkle",
    title: "小星星",
    emoji: "⭐",
    bpm: 96,
    beatsPerBar: 4,
    // 1 1 5 5 | 6 6 5 - | 4 4 3 3 | 2 2 1 - | 5 5 4 4 | 3 3 2 - | 5 5 4 4 | 3 3 2 - | 1 1 5 5 | 6 6 5 - | 4 4 3 3 | 2 2 1 -
    melody:
      "C4 C4 G4 G4 | A4 A4 G4:2 | F4 F4 E4 E4 | D4 D4 C4:2 | " +
      "G4 G4 F4 F4 | E4 E4 D4:2 | G4 G4 F4 F4 | E4 E4 D4:2 | " +
      "C4 C4 G4 G4 | A4 A4 G4:2 | F4 F4 E4 E4 | D4 D4 C4:2",
  },
  {
    id: "tigers",
    title: "兩隻老虎",
    emoji: "🐯",
    bpm: 100,
    beatsPerBar: 4,
    // 1 2 3 1 | 1 2 3 1 | 3 4 5 - | 3 4 5 - | 5654 3 1 | 5654 3 1 | 1 5̣ 1 - | 1 5̣ 1 -
    melody:
      "C4 D4 E4 C4 | C4 D4 E4 C4 | E4 F4 G4:2 | E4 F4 G4:2 | " +
      "G4:0.5 A4:0.5 G4:0.5 F4:0.5 E4 C4 | G4:0.5 A4:0.5 G4:0.5 F4:0.5 E4 C4 | " +
      "C4 G3 C4:2 | C4 G3 C4:2",
  },
  {
    id: "bee",
    title: "小蜜蜂",
    emoji: "🐝",
    bpm: 108,
    beatsPerBar: 4,
    // 5 3 3 - | 4 2 2 - | 1 2 3 4 | 5 5 5 - | 5 3 3 - | 4 2 2 - | 1 3 5 5 | 3 - - - |
    // 2 2 2 2 | 2 3 4 - | 3 3 3 3 | 3 4 5 - | 5 3 3 - | 4 2 2 - | 1 3 5 5 | 1 - - -
    melody:
      "G4 E4 E4:2 | F4 D4 D4:2 | C4 D4 E4 F4 | G4 G4 G4:2 | " +
      "G4 E4 E4:2 | F4 D4 D4:2 | C4 E4 G4 G4 | E4:4 | " +
      "D4 D4 D4 D4 | D4 E4 F4:2 | E4 E4 E4 E4 | E4 F4 G4:2 | " +
      "G4 E4 E4:2 | F4 D4 D4:2 | C4 E4 G4 G4 | C4:4",
  },
  {
    id: "london",
    title: "倫敦鐵橋",
    emoji: "🌉",
    bpm: 104,
    beatsPerBar: 4,
    // 5. 6 5 4 | 3 4 5 - | 2 3 4 - | 3 4 5 - | 5. 6 5 4 | 3 4 5 - | 2 - 5 - | 3 1 - -
    melody:
      "G4:1.5 A4:0.5 G4 F4 | E4 F4 G4:2 | D4 E4 F4:2 | E4 F4 G4:2 | " +
      "G4:1.5 A4:0.5 G4 F4 | E4 F4 G4:2 | D4:2 G4:2 | E4 C4:3",
  },
  {
    id: "farm",
    title: "王老先生有塊地",
    emoji: "🐮",
    bpm: 112,
    beatsPerBar: 4,
    // 王老先生有塊地 咿呀咿呀喲 / 他在田邊養小雞 咿呀咿呀喲 /
    // 這裡吱吱吱 那裡吱吱吱 這吱那吱 到處吱吱吱 / 王老先生有塊地 咿呀咿呀喲
    melody:
      "C4 C4 C4 G3 | A3 A3 G3:2 | E4 E4 D4 D4 | C4:3 G3 | " +
      "C4 C4 C4 G3 | A3 A3 G3:2 | E4 E4 D4 D4 | C4:3 G3:0.5 G3:0.5 | " +
      "C4 C4 C4 G3:0.5 G3:0.5 | C4 C4 C4:2 | " +
      "C4:0.5 C4:0.5 C4 C4:0.5 C4:0.5 C4 | C4:0.5 C4:0.5 C4:0.5 C4:0.5 C4 C4 | " +
      "C4 C4 C4 G3 | A3 A3 G3:2 | E4 E4 D4 D4 | C4:4",
  },
];

/** 動物樂團追加的歌：五首公有領域的傳統曲調，兩首原創 */
export const MORE_SONGS: Song[] = [
  {
    id: "mary",
    title: "瑪莉有隻小綿羊",
    emoji: "🐑",
    bpm: 104,
    beatsPerBar: 4,
    // 3 2 1 2 | 3 3 3 - | 2 2 2 - | 3 5 5 - | 3 2 1 2 | 3 3 3 3 | 2 2 3 2 | 1 - - -
    melody:
      "E4 D4 C4 D4 | E4 E4 E4:2 | D4 D4 D4:2 | E4 G4 G4:2 | " +
      "E4 D4 C4 D4 | E4 E4 E4 E4 | D4 D4 E4 D4 | C4:4",
  },
  {
    id: "spring",
    title: "春神來了",
    emoji: "🌸",
    bpm: 108,
    beatsPerBar: 4,
    // 德國民謠：1 3 5 1' | 6 1'6 5 - | 4. 5 3 1 | 2 - 1 - | 5 5 4 4 | 3 53 2 - | 5 5 4 4 | 3 53 2 - | 反覆第一句
    melody:
      "C4 E4 G4 C5 | A4 C5:0.5 A4:0.5 G4:2 | F4:1.5 G4:0.5 E4 C4 | D4:2 C4:2 | " +
      "G4 G4 F4 F4 | E4 G4:0.5 E4:0.5 D4:2 | G4 G4 F4 F4 | E4 G4:0.5 E4:0.5 D4:2 | " +
      "C4 E4 G4 C5 | A4 C5:0.5 A4:0.5 G4:2 | F4:1.5 G4:0.5 E4 C4 | D4:2 C4:2",
  },
  {
    id: "jasmine",
    title: "茉莉花",
    emoji: "🌼",
    bpm: 120,
    beatsPerBar: 4,
    holdMinBeats: 4,
    // 江蘇民歌（時值加倍記譜）：3 35 | 61' 1'6 | 5 56 | 5 - ‖ 5 5 | 5 35 | 6 6 | 5 - | 3 23 | 5 32 | 1 12 | 1 -
    melody:
      "E4:2 E4 G4 | A4 C5 C5 A4 | G4:2 G4 A4 | G4:4 | " +
      "E4:2 E4 G4 | A4 C5 C5 A4 | G4:2 G4 A4 | G4:4 | " +
      "G4:2 G4:2 | G4:2 E4 G4 | A4:2 A4:2 | G4:4 | " +
      "E4:2 D4 E4 | G4:2 E4 D4 | C4:2 C4 D4 | C4:4",
  },
  {
    id: "joy",
    title: "歡樂頌",
    emoji: "🎻",
    bpm: 100,
    beatsPerBar: 4,
    // 3 3 4 5 | 5 4 3 2 | 1 1 2 3 | 3. 2 2 - | … | 2 2 3 1 | 2 34 3 1 | 2 34 3 2 | 1 2 5̣ - | 再現
    melody:
      "E4 E4 F4 G4 | G4 F4 E4 D4 | C4 C4 D4 E4 | E4:1.5 D4:0.5 D4:2 | " +
      "E4 E4 F4 G4 | G4 F4 E4 D4 | C4 C4 D4 E4 | D4:1.5 C4:0.5 C4:2 | " +
      "D4 D4 E4 C4 | D4 E4:0.5 F4:0.5 E4 C4 | D4 E4:0.5 F4:0.5 E4 D4 | C4 D4 G3:2 | " +
      "E4 E4 F4 G4 | G4 F4 E4 D4 | C4 C4 D4 E4 | D4:1.5 C4:0.5 C4:2",
  },
  {
    id: "jingle",
    title: "聖誕鈴聲",
    emoji: "🔔",
    bpm: 116,
    beatsPerBar: 4,
    // 副歌：3 3 3 - | 3 3 3 - | 3 5 1. 2 | 3 - - - | 4 4 4. 4 | 4 3 3 33 | 3 2 2 3 | 2 - 5 - | … | 5 5 4 2 | 1 - - -
    melody:
      "E4 E4 E4:2 | E4 E4 E4:2 | E4 G4 C4:1.5 D4:0.5 | E4:4 | " +
      "F4 F4 F4:1.5 F4:0.5 | F4 E4 E4 E4:0.5 E4:0.5 | E4 D4 D4 E4 | D4:2 G4:2 | " +
      "E4 E4 E4:2 | E4 E4 E4:2 | E4 G4 C4:1.5 D4:0.5 | E4:4 | " +
      "F4 F4 F4:1.5 F4:0.5 | F4 E4 E4 E4:0.5 E4:0.5 | G4 G4 F4 D4 | C4:4",
  },
  {
    id: "waddle",
    title: "企鵝搖擺舞",
    emoji: "🧊",
    bpm: 112,
    beatsPerBar: 4,
    // 原創：左搖右擺的四小節主題、收尾，再一段小碎步
    melody:
      "C4 E4 G4 E4 | A4 G4 E4:2 | D4 F4 A4 F4 | G4 E4 C4:2 | " +
      "C4 E4 G4 E4 | A4 G4 E4:2 | D4 F4 E4 D4 | C4:2 R:2 | " +
      "G4:0.5 G4:0.5 A4 G4 E4 | G4:0.5 G4:0.5 A4 G4:2 | F4:0.5 F4:0.5 G4 F4 D4 | E4 D4 C4:2",
  },
  {
    id: "moon",
    title: "月亮晚安曲",
    emoji: "🌙",
    bpm: 100,
    beatsPerBar: 3,
    // 原創的三拍子搖籃曲
    melody:
      "E4 G4 G4 | A4:2 G4 | E4 G4 G4 | D4:3 | F4 A4 A4 | G4:2 E4 | D4 E4 D4 | C4:3 | " +
      "G4:2 E4 | A4:2 G4 | E4 D4 C4 | D4:3 | E4 G4 G4 | A4:2 C5 | G4 E4 D4 | C4:3",
  },
];

export const ALL_SONGS: Song[] = [...SONGS, ...MORE_SONGS];

export function getSong(id: string): Song {
  const song = ALL_SONGS.find((s) => s.id === id);
  if (!song) throw new Error(`找不到歌曲：${id}`);
  return song;
}
