import { test } from "node:test";
import assert from "node:assert/strict";
import { ITEMS, SCENE_IDS, SCENES, SLOTS, fits, itemOf, nextScene, ready, toggle, wardrobe, wear, type Outfit, type SceneId } from "./dress.ts";

test("每個場合剛好一頂帽子、一件衣服、一樣配件", () => {
  for (const s of SCENE_IDS) for (const slot of SLOTS) assert.equal(ITEMS.filter((x) => x.scene === s && x.slot === slot.id).length, 1);
});

test("衣櫃六樣不重複：每個位置一樣適合、一樣不適合", () => {
  for (const s of SCENE_IDS) {
    assert.ok(!SCENES[s].far.includes(s));
    for (let i = 0; i < 10; i++) {
      const w = wardrobe(s, () => i / 10);
      assert.equal(new Set(w).size, 6);
      for (const slot of SLOTS) {
        const here = w.filter((x) => itemOf(x).slot === slot.id);
        assert.deepEqual(here.map((x) => fits(s, x)).sort(), [false, true]);
      }
    }
  }
});

test("三樣都對才算穿好，少一樣或錯一樣都不算", () => {
  for (const s of SCENE_IDS) {
    let o: Outfit = {};
    for (const id of wardrobe(s, () => 0.4).filter((x) => fits(s, x))) {
      assert.ok(!ready(s, o));
      o = wear(o, id);
    }
    assert.ok(ready(s, o));
    assert.ok(!ready(s, wear(o, ITEMS.filter((x) => x.scene !== s)[0].id)));
  }
});

test("自己搭配：同一個位置會換掉，再點一次脫掉", () => {
  let o = toggle({}, "crown");
  o = toggle(o, "raincoat");
  assert.deepEqual(toggle(o, "beanie"), { head: "beanie", body: "raincoat" });
  assert.deepEqual(toggle(o, "crown"), { body: "raincoat" });
});

test("任務不會一直重複：連續四次都不一樣", () => {
  const seen: SceneId[] = [];
  for (let i = 0; i < 60; i++) {
    const s = nextScene(seen, () => (i * 0.37) % 1);
    assert.ok(!seen.slice(-3).includes(s));
    seen.push(s);
  }
  assert.equal(new Set(seen).size, SCENE_IDS.length);
});
