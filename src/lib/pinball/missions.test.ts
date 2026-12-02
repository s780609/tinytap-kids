import { test } from "node:test";
import assert from "node:assert/strict";
import {
  MAX_MULTIPLIER,
  MISSIONS,
  advanceMission,
  createMission,
  currentGoal,
  goalRemaining,
  missionForRank,
  moonCountForRank,
  rankMultiplier,
} from "./missions.ts";

test("第一個任務跟原本一樣：打倒三個靶 → 進黑洞 → 衝上坡道", () => {
  const m = createMission();
  assert.deepEqual(m, { stage: 0, rank: 1, progress: 0 });
  assert.deepEqual(
    missionForRank(1).goals.map((g) => g.kind),
    ["targets", "wormhole", "ramp"]
  );
});

test("每個任務都有三個目標、名稱不重複、次數至少一次", () => {
  const names = new Set(MISSIONS.map((d) => d.name));
  assert.equal(names.size, MISSIONS.length);
  for (const d of MISSIONS) {
    assert.equal(d.goals.length, 3, d.name);
    for (const g of d.goals) assert.ok(g.count >= 1, d.name);
  }
});

test("不是現在的目標不會推進；要好幾次的目標會先回報 progress", () => {
  const m = { stage: 0, rank: 2, progress: 0 };
  assert.equal(currentGoal(m).kind, "planets");
  assert.equal(advanceMission(m, "ramp"), "none");
  assert.equal(m.progress, 0);
  const need = currentGoal(m).count;
  for (let i = 1; i < need; i++) {
    assert.equal(advanceMission(m, "planets"), "progress");
    assert.equal(goalRemaining(m), need - i);
  }
  assert.equal(advanceMission(m, "planets"), "stage");
  assert.deepEqual(m, { stage: 1, rank: 2, progress: 0 });
  assert.equal(currentGoal(m).kind, "stars");
});

test("三個目標都完成就升一級、換下一個任務；任務照順序輪流", () => {
  const m = createMission();
  assert.equal(advanceMission(m, "targets"), "stage");
  assert.equal(advanceMission(m, "wormhole"), "stage");
  assert.equal(advanceMission(m, "ramp"), "complete");
  assert.deepEqual(m, { stage: 0, rank: 2, progress: 0 });
  assert.equal(missionForRank(2).id, MISSIONS[1].id);
  assert.equal(missionForRank(MISSIONS.length + 1).id, MISSIONS[0].id, "做完一輪再從頭");
});

test("階級倍率從 ×1 開始，最多到上限；小衛星第 2 級出現一顆、第 4 級兩顆", () => {
  assert.equal(rankMultiplier(1), 1);
  assert.equal(rankMultiplier(3), 3);
  assert.equal(rankMultiplier(99), MAX_MULTIPLIER);
  assert.deepEqual([1, 2, 3, 4, 9].map(moonCountForRank), [0, 1, 1, 2, 2]);
});
