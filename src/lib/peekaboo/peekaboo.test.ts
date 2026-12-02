import { test } from "node:test";
import assert from "node:assert/strict";
import {
  HATS,
  HIDERS,
  SPOTS,
  SPOT_COUNT,
  THEMES,
  foundAll,
  initialHiders,
  nextTheme,
  occupantHiders,
  pickHider,
  pickOccupant,
  pickPeek,
  pickSpots,
  pickThemeSpots,
  surpriseChance,
} from "./peekaboo.ts";

/** 簡單的可重現亂數（LCG） */
const seeded = (seed: number) => () => {
  seed = (seed * 1664525 + 1013904223) % 4294967296;
  return seed / 4294967296;
};

test("藏身處有 13 種且不重複，動物 24 隻、名字不重複，有叫聲的檔名正確", () => {
  assert.equal(SPOTS.length, 13);
  assert.equal(new Set(SPOTS.map((s) => s.kind)).size, 13);
  assert.equal(HIDERS.length, 24);
  assert.equal(new Set(HIDERS.map((h) => h.name)).size, HIDERS.length);
  for (const h of HIDERS) if (h.sound) assert.match(h.sound, /^\/sounds\/animals\/\w+\.mp3$/);
});

test("pickSpots 挑 4 個不同的藏身處；換地方時盡量全換", () => {
  for (let seed = 1; seed <= 20; seed++) {
    const a = pickSpots(SPOT_COUNT, seeded(seed));
    assert.equal(a.length, SPOT_COUNT);
    assert.equal(new Set(a).size, SPOT_COUNT);
    const b = pickSpots(SPOT_COUNT, seeded(seed + 100), a);
    assert.ok(b.every((i) => !a.includes(i)), "換地方應該全部換新的");
  }
});

test("initialHiders 每個藏身處放不同的動物", () => {
  for (let seed = 1; seed <= 20; seed++) {
    const hiders = initialHiders(SPOT_COUNT, seeded(seed));
    assert.equal(hiders.length, SPOT_COUNT);
    assert.equal(new Set(hiders).size, SPOT_COUNT);
    for (const h of hiders) assert.ok(h >= 0 && h < HIDERS.length);
  }
});

test("pickHider 不會選到排除的動物", () => {
  const rand = seeded(7);
  for (let i = 0; i < 200; i++) {
    const exclude = [0, 2, 4];
    const h = pickHider(exclude, rand);
    assert.ok(!exclude.includes(h), `選到被排除的 ${h}`);
    assert.ok(h >= 0 && h < HIDERS.length);
  }
});

test("pickHider 全部都被排除時仍回傳合法的動物", () => {
  const all = HIDERS.map((_, i) => i);
  const h = pickHider(all, seeded(3));
  assert.ok(h >= 0 && h < HIDERS.length);
});

test("三個場景照順序輪替，每個場景至少有 4 個藏身處，全部的藏身處都用得到", () => {
  assert.equal(THEMES.length, 3);
  let t = 0;
  const seen: number[] = [];
  for (let i = 0; i < THEMES.length; i++) {
    seen.push(t);
    t = nextTheme(t);
  }
  assert.deepEqual(seen, [0, 1, 2]);
  assert.equal(t, 0);
  const used = new Set<string>();
  for (const theme of THEMES) {
    assert.ok(theme.spots.length >= SPOT_COUNT);
    assert.equal(new Set(theme.spots).size, theme.spots.length);
    for (const k of theme.spots) {
      assert.ok(SPOTS.some((s) => s.kind === k), `沒有 ${k} 這種藏身處`);
      used.add(k);
    }
  }
  assert.equal(used.size, SPOTS.length);
});

test("pickThemeSpots 只挑這個場景的藏身處，4 個不重複", () => {
  for (let theme = 0; theme < THEMES.length; theme++) {
    for (let seed = 1; seed <= 20; seed++) {
      const picked = pickThemeSpots(theme, SPOT_COUNT, seeded(seed));
      assert.equal(picked.length, SPOT_COUNT);
      assert.equal(new Set(picked).size, SPOT_COUNT);
      for (const i of picked) assert.ok(THEMES[theme].spots.includes(SPOTS[i].kind));
    }
  }
});

test("驚喜不會連續出現，最慢第四隻一定有", () => {
  assert.equal(surpriseChance(0), 0);
  assert.equal(surpriseChance(3), 1);
  assert.ok(surpriseChance(1) > 0 && surpriseChance(1) < surpriseChance(2));
  const rand = seeded(11);
  let since = 1;
  let longest = 0;
  const kinds = new Set<string>();
  for (let i = 0; i < 400; i++) {
    const o = pickOccupant([], since, rand);
    if (o.surprise === "none") {
      since++;
      assert.equal(o.friend, -1);
      assert.equal(o.hat, -1);
    } else {
      assert.ok(since > 0, "連續兩次驚喜");
      kinds.add(o.surprise);
      since = 0;
    }
    longest = Math.max(longest, since);
  }
  assert.ok(longest <= 3, `隔了 ${longest} 隻才有驚喜`);
  assert.deepEqual([...kinds].sort(), ["family", "hat", "pair"]);
});

test("pickOccupant：朋友不會是自己或被排除的動物，帽子編號合法", () => {
  const rand = seeded(5);
  for (let i = 0; i < 300; i++) {
    const exclude = [1, 3, 5, 7];
    const o = pickOccupant(exclude, 3, rand);
    assert.notEqual(o.surprise, "none");
    assert.ok(!exclude.includes(o.hider));
    if (o.surprise === "pair") {
      assert.ok(o.friend >= 0 && o.friend < HIDERS.length);
      assert.notEqual(o.friend, o.hider);
      assert.ok(!exclude.includes(o.friend));
      assert.deepEqual(occupantHiders(o), [o.hider, o.friend]);
    } else {
      assert.equal(o.friend, -1);
      assert.deepEqual(occupantHiders(o), [o.hider]);
    }
    if (o.surprise === "hat") assert.ok(o.hat >= 0 && o.hat < HATS.length);
    else assert.equal(o.hat, -1);
  }
});

test("pickPeek 先挑還沒找到的、盡量不跟上次一樣，沒有關著的就不偷看", () => {
  const rand = seeded(9);
  assert.equal(pickPeek([false, false, false, false], [false, false, false, false], -1, rand), -1);
  for (let i = 0; i < 100; i++) {
    // 0、2、3 關著，其中 3 找過了：只會挑 0 或 2，而且避開上次的 0
    assert.equal(pickPeek([true, false, true, true], [false, true, false, true], 0, rand), 2);
    // 只剩找過的關著：還是會偷看
    assert.equal(pickPeek([false, false, false, true], [false, false, false, true], -1, rand), 3);
    // 只有一個能挑時，跟上次一樣也沒關係
    assert.equal(pickPeek([false, true, false, false], [false, false, false, false], 1, rand), 1);
  }
});

test("foundAll 全部找到才算", () => {
  assert.equal(foundAll([]), false);
  assert.equal(foundAll([true, false, true, true]), false);
  assert.equal(foundAll([true, true, true, true]), true);
});
