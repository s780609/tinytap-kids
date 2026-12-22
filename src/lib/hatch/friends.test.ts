import { test } from "node:test";
import assert from "node:assert/strict";
import { addFriend, formatFriends, parseFriends } from "./friends.ts";
import { ANIMAL_POOL, HATCHLINGS, newEgg } from "./hatch.ts";

test("孵過的朋友存起來再讀回來一樣，重複孵到不會多一個", () => {
  let friends: number[] = [];
  for (const i of [3, 29, 3, 0]) friends = addFriend(friends, i);
  assert.deepEqual(friends, [3, 29, 0]);
  assert.deepEqual(parseFriends(formatFriends(friends)), [0, 3, 29]);
  assert.equal(addFriend(friends, 3), friends);
});

test("沒有紀錄、壞掉的紀錄、不認得的名字都不會出錯", () => {
  assert.deepEqual(parseFriends(null), []);
  assert.deepEqual(parseFriends("{壞掉"), []);
  assert.deepEqual(parseFriends('{"a":1}'), []);
  assert.deepEqual(parseFriends('["animal-cat","animal-unicorn",7]'), [HATCHLINGS.findIndex((h) => h.name === "cat")]);
});

test("還沒認識的朋友比較容易孵出來，全部都認識了也照樣有蛋", () => {
  let s = 5;
  const rand = () => (s = (s * 1664525 + 1013904223) % 4294967296) / 4294967296;
  const unseen = ANIMAL_POOL.slice(-2);
  let hits = 0;
  for (let i = 0; i < 200; i++) {
    const e = newEgg(i, { history: [], sinceGold: 0, kind: "plain", unseen }, rand);
    if (unseen.includes(e.hatchling)) hits++;
  }
  assert.ok(hits > 80 && hits < 190, `${hits}`);
  const all = newEgg(0, { history: [], sinceGold: 0, kind: "plain", unseen: [] }, rand);
  assert.ok(ANIMAL_POOL.includes(all.hatchling));
});
