import { test } from "node:test";
import assert from "node:assert/strict";
import {
  HEAT_GAIN,
  HEAT_MAX,
  HEAT_THRESHOLDS,
  fireworkOnBeat,
  heatAfter,
  heatLevel,
  isComboMilestone,
} from "./stage.ts";
import { buildChart } from "./chart.ts";
import { totalJudgements } from "./judge.ts";
import { ALL_SONGS } from "./songs.ts";

test("heatAfter：打中加溫、沒打到降一點，永遠在 0～HEAT_MAX", () => {
  assert.equal(heatAfter(0, "perfect"), HEAT_GAIN.perfect);
  assert.equal(heatAfter(0, "good"), HEAT_GAIN.good);
  assert.ok(HEAT_GAIN.perfect > HEAT_GAIN.good && HEAT_GAIN.good > 0);
  assert.equal(heatAfter(0, "miss"), 0);
  assert.equal(heatAfter(5, "miss"), 0);
  assert.equal(heatAfter(50, "miss"), 50 + HEAT_GAIN.miss);
  assert.equal(heatAfter(HEAT_MAX, "perfect"), HEAT_MAX);
  assert.equal(heatAfter(HEAT_MAX - 1, "perfect"), HEAT_MAX);
});

test("heatLevel：門檻遞增，剛好踩到就升級", () => {
  assert.deepEqual([...HEAT_THRESHOLDS], [...HEAT_THRESHOLDS].sort((a, b) => a - b));
  assert.equal(heatLevel(0), 0);
  assert.equal(heatLevel(HEAT_THRESHOLDS[0] - 0.01), 0);
  assert.equal(heatLevel(HEAT_THRESHOLDS[0]), 1);
  assert.equal(heatLevel(HEAT_THRESHOLDS[1]), 2);
  assert.equal(heatLevel(HEAT_THRESHOLDS[2]), 3);
  assert.equal(heatLevel(HEAT_MAX), 3);
});

test("一次沒打到不會讓舞台從最熱直接熄掉（跟連擊歸零不一樣）", () => {
  const afterMiss = heatAfter(HEAT_MAX, "miss");
  assert.ok(heatLevel(afterMiss) >= 2);
  // 連續兩次沒打到，補三下就回來
  let heat = heatAfter(afterMiss, "miss");
  for (let i = 0; i < 4; i++) heat = heatAfter(heat, "perfect");
  assert.ok(heat > afterMiss);
});

test("每首歌的「慢慢」全部打中都能熱到最高一級，全部只拿「不錯」也至少到第二級", () => {
  for (const song of ALL_SONGS) {
    const hits = totalJudgements(buildChart(song, "easy"));
    let perfect = 0;
    let good = 0;
    for (let i = 0; i < hits; i++) {
      perfect = heatAfter(perfect, "perfect");
      good = heatAfter(good, "good");
    }
    assert.equal(heatLevel(perfect), 3, `${song.id} 全 perfect 只到 ${heatLevel(perfect)} 級`);
    assert.ok(heatLevel(good) >= 2, `${song.id} 全 good 只到 ${heatLevel(good)} 級`);
  }
});

test("isComboMilestone：10、20、30… 才是", () => {
  assert.deepEqual(
    [0, 1, 9, 10, 11, 19, 20, 30, 100].map(isComboMilestone),
    [false, false, false, true, false, false, true, true, true]
  );
});

test("fireworkOnBeat：只有最熱的時候、每兩拍一發，倒數的時候不放", () => {
  assert.equal(fireworkOnBeat(3, 0), true);
  assert.equal(fireworkOnBeat(3, 1), false);
  assert.equal(fireworkOnBeat(3, 2), true);
  assert.equal(fireworkOnBeat(3, -2), false);
  assert.equal(fireworkOnBeat(2, 0), false);
  assert.equal(fireworkOnBeat(0, 4), false);
});
