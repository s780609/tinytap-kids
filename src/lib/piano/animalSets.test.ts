import { test } from "node:test";
import assert from "node:assert/strict";
import { ANIMAL_SCALE, ANIMAL_SETS, chorusNotes, nearestAnimalKey, voiceForAnimal } from "./animalSets.ts";
import { demoNotes } from "./keyboard.ts";
import { SONGS, type Song } from "../rhythm/songs.ts";

test("三組動物，每組八隻剛好是一個八度的 Do 到高音 Do", () => {
  assert.equal(ANIMAL_SETS.length, 3);
  assert.equal(new Set(ANIMAL_SETS.map((s) => s.id)).size, 3);
  for (const set of ANIMAL_SETS) {
    assert.deepEqual(
      set.keys.map((k) => k.midi),
      [60, 62, 64, 65, 67, 69, 71, 72]
    );
    assert.equal(new Set(set.keys.map((k) => k.art)).size, 8, `${set.id} 的動物不重複`);
    assert.ok(set.keys.some((k) => k.art === set.icon), `${set.id} 的圖示是組裡的動物`);
    for (const k of set.keys) {
      if ("sample" in k.voice) assert.match(k.voice.sample, /^\/sounds\/animals\/\w+\.mp3$/);
      else assert.ok(k.voice.recipe.syllables.length > 0);
    }
  }
});

test("第一組的前六隻跟原本的動物鍵盤一樣：同樣的錄音、同樣的音高", () => {
  const first = ANIMAL_SETS[0].keys.slice(0, 6);
  assert.deepEqual(
    first.map((k) => [k.midi, k.name, "sample" in k.voice ? k.voice.sample : null]),
    [
      [60, "大象", "/sounds/animals/elephant.mp3"],
      [62, "牛", "/sounds/animals/cow.mp3"],
      [64, "獅子", "/sounds/animals/lion.mp3"],
      [65, "狗狗", "/sounds/animals/dog.mp3"],
      [67, "貓咪", "/sounds/animals/cat.mp3"],
      [69, "鴨子", "/sounds/animals/duck.mp3"],
    ]
  );
});

test("另外兩組至少各有五隻第一組沒有的動物", () => {
  const base = new Set(ANIMAL_SETS[0].keys.map((k) => k.art));
  for (const set of ANIMAL_SETS.slice(1)) {
    assert.ok(set.keys.filter((k) => !base.has(k.art)).length >= 5, set.id);
  }
});

test("voiceForAnimal：組裡有的動物找得到叫聲", () => {
  assert.deepEqual(voiceForAnimal("cat"), { sample: "/sounds/animals/cat.mp3" });
  assert.ok(voiceForAnimal("pig"));
  assert.equal(voiceForAnimal("unicorn"), null);
});

test("nearestAnimalKey：半音取最近的動物鍵", () => {
  assert.equal(nearestAnimalKey(60), 60);
  assert.equal(nearestAnimalKey(61), 60);
  assert.equal(nearestAnimalKey(66), 65);
  assert.equal(nearestAnimalKey(70), 69);
  assert.equal(nearestAnimalKey(90), 72);
});

test("動物合唱：只唱開頭幾拍，每個音都落在動物鍵上", () => {
  const extra: Song = { id: "sharp", title: "半音", emoji: "🎵", bpm: 120, beatsPerBar: 4, melody: "F#4 G4 Bb4 C5" };
  for (const song of [...SONGS, extra]) {
    const notes = chorusNotes(song, 16);
    assert.ok(notes.length > 0 && notes.length <= demoNotes(song).length, song.id);
    const limit = (16 * 60) / song.bpm;
    for (const n of notes) {
      assert.ok(ANIMAL_SCALE.includes(n.midi), `${song.id} 的 ${n.midi} 不是動物鍵`);
      assert.ok(n.time < limit);
    }
  }
  assert.ok(chorusNotes(SONGS[0], 8).length < chorusNotes(SONGS[0], 16).length);
});
