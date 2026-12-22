import { test } from "node:test";
import assert from "node:assert/strict";
import {
  CASES,
  GERMS,
  TOOLS,
  WOUNDS,
  advance,
  currentStep,
  nextPatient,
  spotsOf,
  startExam,
  targetsOf,
  tryTool,
  waitingRoom,
  type CaseId,
} from "./clinic.ts";

function seeded(n: number) {
  let s = n >>> 0;
  return () => (s = (s * 1664525 + 1013904223) >>> 0) / 2 ** 32;
}
const exam = (sick: CaseId) => startExam({ pal: "bear", sick });

test("四種狀況照順序都看得完", () => {
  for (const id of Object.keys(CASES) as CaseId[]) {
    let e = exam(id);
    for (const step of CASES[id].steps) {
      assert.equal(currentStep(e), step);
      const n = spotsOf(step);
      for (let i = 0; i < n; i++) {
        assert.equal(currentStep(e), step);
        if (step !== "lens") {
          const r = tryTool(e, step, null);
          assert.ok(!r.wrong && r.hit);
          e = advance(e, r.hit.spot);
        } else e = advance(e, i);
      }
    }
    assert.equal(currentStep(e), null);
    assert.equal(advance(e), e);
    assert.deepEqual(targetsOf(e), []);
  }
});

test("拿錯工具：說拿錯，沒有地方可以放", () => {
  const e = exam("fever");
  for (const t of TOOLS) {
    const r = tryTool(e, t.id, { x: 100, y: 38 });
    assert.equal(r.wrong, t.id !== "thermo");
    assert.equal(!!r.hit, t.id === "thermo");
  }
});

test("放歪一點會吸過去，放在身體外面就沒反應", () => {
  const e = exam("fever");
  assert.deepEqual(tryTool(e, "thermo", { x: 135, y: 70 }).hit?.at, { x: 100, y: 38 });
  assert.deepEqual(tryTool(e, "thermo", { x: 100, y: 230 }), { wrong: false, hit: null });
});

test("三個傷口各貼一次：放在貼過的地方，會貼到附近還沒貼的，太遠就不貼", () => {
  let e = advance(advance(advance(exam("fall"), 0), 1), 2);
  assert.equal(currentStep(e), "bandaid");
  const first = tryTool(e, "bandaid", WOUNDS[0]).hit;
  assert.equal(first?.spot, 0);
  e = advance(e, 0);
  assert.equal(advance(e, 0), e, "同一個傷口貼兩次不算");
  assert.equal(tryTool(e, "bandaid", WOUNDS[0]).hit, null);
  assert.equal(tryTool(e, "bandaid", null).hit?.spot, 1, "只點一下就貼下一個");
});

test("細菌要全部點掉才到下一步", () => {
  let e = advance(exam("tummy"));
  for (let i = 0; i < GERMS; i++) {
    assert.equal(currentStep(e), "lens");
    e = advance(e, i);
  }
  assert.equal(currentStep(e), "spoon");
});

test("候診室三位都不一樣；看好的換一位新的，另外兩位不動", () => {
  for (let i = 0; i < 100; i++) {
    const rand = seeded(i * 31);
    let room = waitingRoom(rand);
    for (let k = 0; k < 6; k++) {
      assert.equal(new Set(room.map((p) => p.pal)).size, 3);
      assert.equal(new Set(room.map((p) => p.sick)).size, 3);
      const next = nextPatient(room, k % 3, rand);
      assert.notEqual(next[k % 3].pal, room[k % 3].pal);
      assert.notEqual(next[k % 3].sick, room[k % 3].sick);
      assert.equal(next[(k + 1) % 3], room[(k + 1) % 3]);
      room = next;
    }
  }
});
