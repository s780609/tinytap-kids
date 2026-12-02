import { test } from "node:test";
import assert from "node:assert/strict";
import { STATIONS, noteFreq, radioBar } from "./radio.ts";

test("音名換頻率", () => {
  assert.equal(noteFreq("A4"), 440);
  assert.ok(Math.abs(noteFreq("C5")! - 523.25) < 0.01);
  assert.ok(Math.abs(noteFreq("A#2")! - 116.54) < 0.01);
  assert.equal(noteFreq("-"), null);
  assert.equal(noteFreq("H9"), null);
});

test("每一台：小節數一致，每小節 8 個八分音符、4 個貝斯音、8 格鼓，音名都看得懂", () => {
  assert.ok(STATIONS.length >= 3);
  assert.equal(new Set(STATIONS.map((st) => st.name)).size, STATIONS.length);
  for (const st of STATIONS) {
    assert.equal(st.lead.length, st.bass.length, st.name);
    assert.equal(st.drums.length, 8, st.name);
    assert.match(st.drums, /^[kh-]+$/);
    for (const bar of st.lead) {
      const notes = bar.split(" ");
      assert.equal(notes.length, 8, `${st.name}：${bar}`);
      for (const n of notes) assert.ok(n === "-" || noteFreq(n) !== null, `${st.name}：${n}`);
    }
    for (const bar of st.bass) {
      const notes = bar.split(" ");
      assert.equal(notes.length, 4, `${st.name}：${bar}`);
      for (const n of notes) assert.ok(n === "-" || noteFreq(n) !== null, `${st.name}：${n}`);
    }
  }
});

test("排一小節：音都落在小節裡，播完會從頭循環", () => {
  for (const st of STATIONS) {
    const bar = radioBar(st, 0);
    assert.ok(Math.abs(bar.length - 240 / st.bpm) < 1e-9, "一小節四拍");
    assert.ok(bar.notes.length > 4);
    assert.ok(bar.beats.length > 0);
    for (const n of bar.notes) assert.ok(n.at >= 0 && n.at < bar.length && n.dur > 0 && n.freq > 40 && n.freq < 2000);
    for (const b of bar.beats) assert.ok(b.at >= 0 && b.at < bar.length);
    assert.deepEqual(radioBar(st, st.lead.length), bar);
    assert.deepEqual(radioBar(st, -st.lead.length), bar);
  }
});
