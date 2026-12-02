import { test } from "node:test";
import assert from "node:assert/strict";
import {
  ANIMAL_KEYS,
  KEYBOARD_HIGH,
  KEYBOARD_LOW,
  RAINBOW,
  animalRate,
  buildKeys,
  demoNotes,
  fitSongNotes,
  playableSongs,
  songsInRange,
} from "./keyboard.ts";
import { SONGS, type Song } from "../rhythm/songs.ts";

const close = (a: number, b: number) => Math.abs(a - b) < 1e-9;

test("buildKeys(C4~C5) 有 8 個白鍵、5 個黑鍵，依音高排序", () => {
  const keys = buildKeys(KEYBOARD_LOW, KEYBOARD_HIGH);
  assert.equal(keys.length, 13);
  assert.deepEqual(
    keys.map((k) => k.midi),
    [60, 61, 62, 63, 64, 65, 66, 67, 68, 69, 70, 71, 72]
  );
  assert.equal(keys.filter((k) => !k.black).length, 8);
  assert.deepEqual(
    keys.filter((k) => k.black).map((k) => k.midi),
    [61, 63, 66, 68, 70]
  );
});

test("白鍵依序編號 0～7，有唱名與彩虹色；黑鍵記錄左邊白鍵的編號", () => {
  const keys = buildKeys(KEYBOARD_LOW, KEYBOARD_HIGH);
  const whites = keys.filter((k) => !k.black);
  assert.deepEqual(whites.map((k) => k.whiteIndex), [0, 1, 2, 3, 4, 5, 6, 7]);
  assert.deepEqual(
    whites.map((k) => k.label),
    ["Do", "Re", "Mi", "Fa", "Sol", "La", "Si", "Do"]
  );
  assert.deepEqual(whites.map((k) => k.color), RAINBOW.slice(0, 8));
  // C#4 在 C4(0) 右邊、F#4 在 F4(3) 右邊、A#4 在 A4(5) 右邊
  const blackPos = Object.fromEntries(
    keys.filter((k) => k.black).map((k) => [k.midi, k.whiteIndex])
  );
  assert.deepEqual(blackPos, { 61: 0, 63: 1, 66: 3, 68: 4, 70: 5 });
});

test("demoNotes 依 bpm 換算秒數、休止只推進時間", () => {
  const song: Song = {
    id: "t",
    title: "測試",
    emoji: "🎵",
    bpm: 120,
    beatsPerBar: 4,
    melody: "C4 R:1 E4:2",
  };
  const notes = demoNotes(song);
  assert.equal(notes.length, 2);
  assert.equal(notes[0].midi, 60);
  assert.ok(close(notes[0].time, 0));
  assert.ok(close(notes[0].duration, 0.5));
  assert.equal(notes[1].midi, 64);
  assert.ok(close(notes[1].time, 1));
  assert.ok(close(notes[1].duration, 1));
});

test("songsInRange 只留下所有音都在鍵盤上的兒歌，且至少有小星星", () => {
  const inRange = songsInRange(SONGS, KEYBOARD_LOW, KEYBOARD_HIGH);
  assert.ok(inRange.some((s) => s.id === "twinkle"));
  for (const s of inRange) {
    for (const n of demoNotes(s)) {
      assert.ok(n.midi >= KEYBOARD_LOW && n.midi <= KEYBOARD_HIGH, `${s.id} 有音超出鍵盤`);
    }
  }
  // 兩隻老虎有 G3，不在鍵盤上
  assert.ok(!inRange.some((s) => s.id === "tigers"));
});

test("動物鍵盤：6 隻動物由低到高，聲音檔不重複", () => {
  assert.equal(ANIMAL_KEYS.length, 6);
  const midis = ANIMAL_KEYS.map((k) => k.midi);
  assert.deepEqual(midis, [...midis].sort((a, b) => a - b));
  assert.equal(new Set(midis).size, 6);
  assert.equal(new Set(ANIMAL_KEYS.map((k) => k.sound)).size, 6);
  for (const k of ANIMAL_KEYS) {
    assert.match(k.sound, /^\/sounds\/animals\/\w+\.mp3$/);
  }
});

test("animalRate：C4 原速、高八度兩倍、每半音 2^(1/12)", () => {
  assert.ok(close(animalRate(60), 1));
  assert.ok(close(animalRate(72), 2));
  assert.ok(close(animalRate(67), Math.pow(2, 7 / 12)));
});

const song = (melody: string, id = "t"): Song => ({ id, title: "測試", emoji: "🎵", bpm: 120, beatsPerBar: 4, melody });
const WHITE = new Set([0, 2, 4, 5, 7, 9, 11]);

test("fitSongNotes：本來就在鍵盤上的歌原封不動", () => {
  const s = song("C4 E4 G4 C5");
  assert.deepEqual(fitSongNotes(s, KEYBOARD_LOW, KEYBOARD_HIGH), demoNotes(s));
});

test("fitSongNotes：太低的歌整首移到全是白鍵的調，節奏不變", () => {
  // 王老先生的音域：G3 A3 C4 D4 E4 → 移高四度變成 C4 D4 F4 G4 A4
  const s = song("C4 C4 C4 G3 | A3 A3 G3:2 | E4 E4 D4 D4 | C4:4");
  const fitted = fitSongNotes(s, KEYBOARD_LOW, KEYBOARD_HIGH);
  const original = demoNotes(s);
  assert.deepEqual(
    fitted.map((n) => n.midi - original[0].midi + original[0].midi),
    original.map((n) => n.midi + 5)
  );
  assert.deepEqual(
    fitted.map((n) => [n.time, n.duration]),
    original.map((n) => [n.time, n.duration])
  );
  assert.ok(fitted.every((n) => WHITE.has(n.midi % 12)));
});

test("fitSongNotes：音域比鍵盤寬的歌，把超出去的音折回同名的音", () => {
  // G3～A4 有 14 個半音，一個八度放不下
  const s = song("C4 G3 C4 A4");
  const fitted = fitSongNotes(s, KEYBOARD_LOW, KEYBOARD_HIGH);
  assert.deepEqual(
    fitted.map((n) => n.midi),
    [60, 67, 60, 69]
  );
});

test("playableSongs：歌曲清單裡每一首都配得出鍵盤彈得到的音，寫壞的歌跳過", () => {
  const broken = song("C4 H9 ???", "broken");
  const list = playableSongs([...SONGS, broken, song("C6 D6 E6", "high")], KEYBOARD_LOW, KEYBOARD_HIGH);
  assert.equal(list.length, SONGS.length + 1);
  assert.ok(!list.some((p) => p.song.id === "broken"));
  for (const { song: s, notes } of list) {
    assert.ok(notes.length > 0);
    for (const n of notes) {
      assert.ok(n.midi >= KEYBOARD_LOW && n.midi <= KEYBOARD_HIGH, `${s.id} 有音超出鍵盤`);
    }
  }
  assert.deepEqual(
    list.find((p) => p.song.id === "high")!.notes.map((n) => n.midi),
    [60, 62, 64]
  );
});
