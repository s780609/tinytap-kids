import { test } from "node:test";
import assert from "node:assert/strict";
import { ALL_SONGS, MORE_SONGS, SONGS, getSong } from "./songs.ts";
import { parseMelody } from "./music.ts";
import { DIFFICULTIES, buildChart, type Difficulty } from "./chart.ts";

test("至少 5 首歌、id 不重複，並包含 twinkle/tigers/bee/london/farm", () => {
  assert.ok(SONGS.length >= 5, `只有 ${SONGS.length} 首`);
  const ids = SONGS.map((s) => s.id);
  assert.equal(new Set(ids).size, ids.length, "id 不可重複");
  for (const id of ["twinkle", "tigers", "bee", "london", "farm"]) {
    assert.ok(ids.includes(id), `缺少 ${id}`);
    assert.equal(getSong(id).id, id);
  }
  assert.throws(() => getSong("no-such-song"));
});

test("每首歌都能以自己的 beatsPerBar 解析（小節拍數正確）", () => {
  for (const song of ALL_SONGS) {
    assert.doesNotThrow(() => parseMelody(song.melody, song.beatsPerBar), `${song.id} 解析失敗`);
  }
});

test("每首歌至少 3 個不同音高，音域不超過 24 半音", () => {
  for (const song of ALL_SONGS) {
    const midis = parseMelody(song.melody)
      .map((n) => n.midi)
      .filter((m): m is number => m !== null);
    const distinct = new Set(midis);
    assert.ok(distinct.size >= 3, `${song.id} 只有 ${distinct.size} 個音高`);
    const range = Math.max(...midis) - Math.min(...midis);
    assert.ok(range <= 24, `${song.id} 音域 ${range} 半音`);
  }
});

test("normal 難度下每首歌長度在 20～70 秒", () => {
  for (const song of ALL_SONGS) {
    const chart = buildChart(song, "normal");
    assert.ok(
      chart.endTime >= 20 && chart.endTime <= 70,
      `${song.id} 長度 ${chart.endTime.toFixed(2)} 秒`
    );
  }
});

test("每首歌至少有一個 ≥ 2 拍的音（有長按音符）", () => {
  for (const song of ALL_SONGS) {
    const long = parseMelody(song.melody).some((n) => n.midi !== null && n.beats >= 2);
    assert.ok(long, `${song.id} 沒有 ≥ 2 拍的音`);
  }
});

test("SONGS 維持原本五首、順序不變（寶寶鋼琴的示範曲從這裡挑），新歌只加在 MORE_SONGS", () => {
  assert.deepEqual(
    SONGS.map((s) => s.id),
    ["twinkle", "tigers", "bee", "london", "farm"]
  );
  // 原本五首的內容不能動到：用音符數與速度當指紋
  const fingerprint = SONGS.map((s) => [s.bpm, s.beatsPerBar, parseMelody(s.melody).length]);
  assert.deepEqual(fingerprint, [
    [96, 4, 42],
    [100, 4, 32],
    [108, 4, 49],
    [104, 4, 24],
    [112, 4, 59],
  ]);
  assert.ok(MORE_SONGS.length >= 5);
  assert.deepEqual(ALL_SONGS, [...SONGS, ...MORE_SONGS]);
  const ids = ALL_SONGS.map((s) => s.id);
  assert.equal(new Set(ids).size, ids.length, "id 不可重複");
  const titles = ALL_SONGS.map((s) => s.title);
  assert.equal(new Set(titles).size, titles.length, "歌名不可重複");
  for (const s of MORE_SONGS) assert.equal(getSong(s.id), s);
});

test("每首歌、每種難度都有音符，而且每種難度的長度都不超過 90 秒", () => {
  for (const song of ALL_SONGS) {
    for (const diff of Object.keys(DIFFICULTIES) as Difficulty[]) {
      const chart = buildChart(song, diff);
      assert.ok(chart.notes.length >= 12, `${song.id}/${diff} 只有 ${chart.notes.length} 顆`);
      assert.ok(chart.endTime <= 90, `${song.id}/${diff} 長度 ${chart.endTime.toFixed(1)} 秒`);
    }
  }
});

test("整份歌單都是 C 大調的自然音（和聲才不會撞音），而且有三拍子的歌", () => {
  const natural = new Set([0, 2, 4, 5, 7, 9, 11]);
  for (const song of ALL_SONGS) {
    for (const n of parseMelody(song.melody)) {
      if (n.midi !== null) assert.ok(natural.has(n.midi % 12), `${song.id} 有升降記號`);
    }
  }
  assert.ok(ALL_SONGS.some((s) => s.beatsPerBar === 3));
});

test("慢慢難度下，新歌的音符密度不比原本五首最密的高", () => {
  const density = (id: string) => {
    const chart = buildChart(getSong(id), "easy");
    return chart.notes.length / (chart.endTime - chart.firstNoteTime);
  };
  const classicMax = Math.max(...SONGS.map((s) => density(s.id)));
  for (const s of MORE_SONGS) {
    assert.ok(density(s.id) <= classicMax + 1e-9, `${s.id} 每秒 ${density(s.id).toFixed(2)} 顆 > ${classicMax.toFixed(2)}`);
  }
});
