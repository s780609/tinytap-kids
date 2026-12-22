import { test } from "node:test";
import assert from "node:assert/strict";
import {
  EMPTY_TAKE,
  REPLAY_MAX_GAP,
  TAKE_MAX_NOTES,
  TAKE_MAX_SECONDS,
  TAKE_PAUSE,
  markHeard,
  recordNote,
  replayNotes,
  type Take,
} from "./take.ts";

const play = (notes: [number, number][], from: Take = EMPTY_TAKE) =>
  notes.reduce((t, [midi, at]) => recordNote(t, midi, at), from);

test("照彈的順序和節奏彈回來，第一個音從 0 開始", () => {
  const notes = replayNotes(play([[60, 100], [64, 100.5], [67, 101.3]]));
  assert.deepEqual(notes.map((n) => n.midi), [60, 64, 67]);
  assert.equal(notes[0].time, 0);
  assert.ok(Math.abs(notes[1].time - 0.5) < 1e-9 && Math.abs(notes[2].time - 1.3) < 1e-9);
  assert.ok(notes.every((n) => n.duration > 0));
});

test("中間發呆很久，彈回來時不會空那麼久；一整隻手一起按的音一起響", () => {
  const notes = replayNotes(play([[60, 0], [62, 5], [64, 5], [65, 5.02]]));
  assert.equal(notes[1].time, REPLAY_MAX_GAP);
  assert.equal(notes[2].time, notes[1].time);
  assert.ok(notes[1].duration >= 0.15);
});

test("停一陣子再彈、或已經放過一次再彈，都是新的一段", () => {
  const first = play([[60, 0], [62, 1]]);
  assert.deepEqual(play([[64, 1 + TAKE_PAUSE + 0.1]], first).notes.map((n) => n.midi), [64]);
  const heard = markHeard(first);
  // 沒再彈的話，同一段可以一直重聽
  assert.equal(replayNotes(heard).length, 2);
  assert.deepEqual(play([[65, 2]], heard).notes.map((n) => n.midi), [65]);
});

test("一直亂拍也有上限：音數、總長度都不會超過", () => {
  let t = EMPTY_TAKE;
  for (let i = 0; i < 500; i++) t = recordNote(t, 60 + (i % 13), i * 0.05);
  assert.equal(t.notes.length, TAKE_MAX_NOTES);
  t = EMPTY_TAKE;
  for (let i = 0; i < 100; i++) t = recordNote(t, 60, i * 1.1);
  const notes = replayNotes(t);
  assert.ok(notes[notes.length - 1].time <= TAKE_MAX_SECONDS);
  assert.deepEqual(replayNotes(EMPTY_TAKE), []);
});
