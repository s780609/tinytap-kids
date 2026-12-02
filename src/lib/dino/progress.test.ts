import { test } from "node:test";
import assert from "node:assert/strict";
import { parseLevel, parsePuzzleProgress, puzzleKey, recordPuzzle } from "./progress.ts";

test("puzzleKey：主題代號加圖的代號", () => {
  assert.equal(puzzleKey("dino", "trex"), "dino:trex");
  assert.notEqual(puzzleKey("dino", "shark"), puzzleKey("fish", "shark"));
});

test("parsePuzzleProgress：沒有、壞掉或格式不對的紀錄不會讓遊戲壞掉", () => {
  assert.deepEqual(parsePuzzleProgress(null), {});
  assert.deepEqual(parsePuzzleProgress(""), {});
  assert.deepEqual(parsePuzzleProgress("{壞掉"), {});
  assert.deepEqual(parsePuzzleProgress("[1,2]"), {});
  assert.deepEqual(parsePuzzleProgress("42"), {});
  assert.deepEqual(
    parsePuzzleProgress(
      JSON.stringify({
        "dino:trex": { pieces: 8, spin: false },
        "fish:shark": { pieces: 16.2, spin: true },
        "dino:baby": { pieces: "8" },
        "dino:pteranodon": { pieces: 0 },
        "fish:crab": null,
        "fish:koi": { pieces: 6, spin: "yes" },
      })
    ),
    {
      "dino:trex": { pieces: 8, spin: false },
      "fish:shark": { pieces: 16, spin: true },
      "fish:koi": { pieces: 6, spin: false },
    }
  );
});

test("recordPuzzle：片數留最多的，轉轉模式拼完過就一直算；沒進步時傳回同一個物件", () => {
  let p = recordPuzzle({}, "dino:trex", 8, false);
  assert.deepEqual(p, { "dino:trex": { pieces: 8, spin: false } });
  const same = recordPuzzle(p, "dino:trex", 4, false);
  assert.equal(same, p);
  p = recordPuzzle(p, "dino:trex", 4, true);
  assert.deepEqual(p["dino:trex"], { pieces: 8, spin: true });
  p = recordPuzzle(p, "dino:trex", 16, false);
  assert.deepEqual(p["dino:trex"], { pieces: 16, spin: true });
  assert.equal(recordPuzzle(p, "dino:trex", 12, true), p);
  // 別的圖不受影響
  p = recordPuzzle(p, "fish:shark", 6, false);
  assert.deepEqual(Object.keys(p).sort(), ["dino:trex", "fish:shark"]);
});

test("parseLevel：只接受範圍內的整數，其他用預設", () => {
  assert.equal(parseLevel(null, 5, 2), 2);
  assert.equal(parseLevel("", 5, 2), 2);
  assert.equal(parseLevel("4", 5, 2), 4);
  assert.equal(parseLevel("0", 5, 2), 0);
  assert.equal(parseLevel("5", 5, 2), 2);
  assert.equal(parseLevel("-1", 5, 2), 2);
  assert.equal(parseLevel("1.5", 5, 2), 2);
  assert.equal(parseLevel("abc", 5, 2), 2);
});
