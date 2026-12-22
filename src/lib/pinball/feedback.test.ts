import { test } from "node:test";
import assert from "node:assert/strict";
import { almostMission, almostRecord } from "./feedback.ts";

test("almostMission 只在任務最後一個目標時提示，並說出還差幾次", () => {
  assert.equal(almostMission({ rank: 1, stage: 0, progress: 0 }), null);
  assert.equal(almostMission({ rank: 1, stage: 1, progress: 0 }), null);
  assert.equal(almostMission({ rank: 1, stage: 2, progress: 0 }), "只差衝上坡道就過關！");
  assert.equal(almostMission({ rank: 4, stage: 2, progress: 0 }), "只差打倒三個靶就過關！");
});

test("almostRecord 只在差紀錄不到兩成時回傳差幾分", () => {
  assert.equal(almostRecord(900, 1000), 100);
  assert.equal(almostRecord(800, 1000), 200);
  assert.equal(almostRecord(799, 1000), null);
  assert.equal(almostRecord(1000, 1000), 1, "平手就差 1 分");
  assert.equal(almostRecord(1200, 1000), null, "已經破紀錄");
  assert.equal(almostRecord(500, 0), null, "還沒有紀錄");
  assert.equal(almostRecord(0, 100), null);
});
