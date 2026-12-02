import { test } from "node:test";
import assert from "node:assert/strict";
import {
  TASK_FISH,
  SPECIAL_TASKS_FROM,
  applyCatch,
  applyCatchInfo,
  createTask,
  createTaskFor,
  isTaskDone,
  taskEmoji,
  taskFavor,
  taskPossible,
  taskText,
  taskWantsBig,
  type FishingTask,
} from "./fishingTasks.ts";
import { getCatchType } from "./fishingLogic.ts";

const seeded = (seed: number) => () => {
  seed = (seed * 1664525 + 1013904223) % 4294967296;
  return seed / 4294967296;
};

test("任務只挑池裡有的魚（或垃圾），數量 1～3，不挑稀有的", () => {
  for (let seed = 1; seed < 60; seed++) {
    const t = createTask(["crab", "tire"], seeded(seed));
    assert.ok(t.target === "crab" || t.target === "junk", `挑到 ${t.target}`);
    assert.ok(t.need >= 1 && t.need <= 3);
    assert.equal(t.got, 0);
  }
  for (const k of TASK_FISH) assert.ok(!getCatchType(k).isRare && !getCatchType(k).isJunk);
});

test("要捲 5 圈的鯊魚，任務最多只要兩條", () => {
  for (let seed = 1; seed < 60; seed++) {
    const t = createTask(["shark"], seeded(seed));
    if (t.target === "shark") assert.ok(t.need <= 2);
  }
});

test("新任務不會跟上一個一樣", () => {
  for (let seed = 1; seed < 30; seed++) {
    assert.notEqual(createTask(["crab"], seeded(seed), "crab").target, "crab");
  }
});

test("applyCatch：符合的才加，滿了就不再加", () => {
  let t: FishingTask = { target: "crab", need: 2, got: 0 };
  assert.equal(applyCatch(t, "koi"), t, "不符合時原樣回傳");
  t = applyCatch(t, "crab");
  assert.equal(t.got, 1);
  assert.equal(isTaskDone(t), false);
  t = applyCatch(t, "crab");
  assert.equal(isTaskDone(t), true);
  assert.equal(applyCatch(t, "crab"), t);
});

test("垃圾任務：輪胎、靴子、鐵罐都算", () => {
  let t: FishingTask = { target: "junk", need: 3, got: 0 };
  for (const k of ["tire", "boot", "can"] as const) t = applyCatch(t, k);
  assert.equal(isTaskDone(t), true);
  assert.equal(applyCatch({ target: "junk", need: 1, got: 0 }, "shark").got, 0);
});

test("taskText 用中文數字和量詞", () => {
  assert.equal(taskText({ target: "crab", need: 3, got: 0 }), "釣三隻螃蟹");
  assert.equal(taskText({ target: "shark", need: 2, got: 0 }), "釣兩條鯊魚");
  assert.equal(taskText({ target: "junk", need: 1, got: 0 }), "撿一個垃圾");
  assert.equal(taskEmoji("crab"), "🦀");
  assert.equal(taskEmoji("junk"), "🗑️");
});

test("taskFavor：進行中的任務才偏好，完成後不偏好", () => {
  const favor = taskFavor({ target: "junk", need: 2, got: 0 })!;
  assert.equal(favor(getCatchType("tire")), true);
  assert.equal(favor(getCatchType("koi")), false);
  assert.equal(taskFavor({ target: "crab", need: 1, got: 1 }), undefined);
  assert.equal(taskFavor(null), undefined);
});

test("createTaskFor：星星不夠只出原本的任務，夠了才會出大魚和不同的魚", () => {
  const base = { pondKinds: ["crab", "koi"] as const, bigInPond: true };
  for (let seed = 1; seed < 80; seed++) {
    const t = createTaskFor({ ...base, pondKinds: [...base.pondKinds], rand: seeded(seed), stars: SPECIAL_TASKS_FROM - 1 });
    assert.ok(t.target !== "big" && t.target !== "variety");
  }
  const targets = new Set<string>();
  for (let seed = 1; seed < 200; seed++) {
    // 小的種子第一個亂數都差不多，乘開來才會平均
    const t = createTaskFor({ ...base, pondKinds: [...base.pondKinds], rand: seeded(seed * 7919), stars: SPECIAL_TASKS_FROM });
    targets.add(t.target);
    if (t.target === "big") assert.ok(t.need >= 1 && t.need <= 2);
    if (t.target === "variety") {
      assert.ok(t.need >= 2 && t.need <= 3);
      assert.deepEqual(t.seen, []);
    }
    assert.equal(t.got, 0);
  }
  assert.ok(targets.has("big") && targets.has("variety") && targets.has("crab") && targets.has("junk"));
});

test("createTaskFor：池裡沒有大魚不出大魚任務，也不會連續出同一種特別任務", () => {
  for (let seed = 1; seed < 200; seed++) {
    const noBig = createTaskFor({ pondKinds: ["crab"], rand: seeded(seed * 7919), stars: 9, bigInPond: false });
    assert.notEqual(noBig.target, "big");
    const afterBig = createTaskFor({ pondKinds: ["crab"], rand: seeded(seed), stars: 9, bigInPond: true, previous: "big" });
    assert.notEqual(afterBig.target, "big");
    const afterVariety = createTaskFor({ pondKinds: ["crab"], rand: seeded(seed), stars: 9, bigInPond: false, previous: "variety" });
    assert.notEqual(afterVariety.target, "variety");
  }
});

test("大魚任務：夠大的才算，垃圾和寶箱不算", () => {
  let t: FishingTask = { target: "big", need: 2, got: 0 };
  assert.equal(taskText(t), "釣兩條大魚");
  assert.equal(applyCatchInfo(t, { kind: "koi", cm: 25 }), t);
  assert.equal(applyCatchInfo(t, { kind: "koi" }), t);
  assert.equal(applyCatch(t, "koi"), t);
  assert.equal(applyCatchInfo(t, { kind: "tire" }), t);
  assert.equal(applyCatchInfo(t, { kind: "treasure" }), t);
  t = applyCatchInfo(t, { kind: "koi", cm: 58 });
  assert.equal(t.got, 1);
  t = applyCatchInfo(t, { kind: "shark", cm: 190 });
  assert.ok(isTaskDone(t));
  assert.equal(taskWantsBig(t), false, "做完就不用再偏好大魚");
  assert.equal(taskWantsBig({ target: "big", need: 1, got: 0 }), true);
  assert.equal(taskWantsBig({ target: "koi", need: 1, got: 0 }), false);
  assert.equal(taskWantsBig(null), false);
  assert.equal(taskFavor({ target: "big", need: 1, got: 0 }), undefined);
});

test("不同的魚任務：同一種只算一次，偏好還沒釣過的一般魚", () => {
  let t: FishingTask = { target: "variety", need: 3, got: 0, seen: [] };
  assert.equal(taskText(t), "釣三種不同的魚");
  t = applyCatchInfo(t, { kind: "koi", cm: 30 });
  assert.equal(t.got, 1);
  assert.deepEqual(t.seen, ["koi"]);
  assert.equal(applyCatchInfo(t, { kind: "koi", cm: 50 }), t);
  assert.equal(applyCatchInfo(t, { kind: "boot" }), t);
  const favor = taskFavor(t)!;
  assert.equal(favor(getCatchType("koi")), false);
  assert.equal(favor(getCatchType("crab")), true);
  assert.equal(favor(getCatchType("tire")), false);
  assert.equal(favor(getCatchType("whale")), false);
  t = applyCatch(applyCatch(t, "crab"), "mermaid");
  assert.ok(isTaskDone(t));
  assert.deepEqual(t.seen, ["koi", "crab", "mermaid"]);
});

test("不限種類的任務換天氣也做得到；原本的任務照舊", () => {
  assert.ok(taskPossible({ target: "big", need: 1, got: 0 }, ["crab"]));
  assert.ok(taskPossible({ target: "variety", need: 2, got: 0 }, ["crab"]));
  assert.ok(!taskPossible({ target: "koi", need: 2, got: 0 }, ["crab"]));
  assert.equal(taskEmoji("big"), "🐟");
  const t = applyCatchInfo({ target: "crab", need: 2, got: 0 }, { kind: "crab", cm: 6 });
  assert.equal(t.got, 1);
  assert.equal(t.seen, undefined);
});
