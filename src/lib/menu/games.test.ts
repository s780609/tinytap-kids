import { test } from "node:test";
import assert from "node:assert/strict";
import { existsSync, readFileSync, readdirSync } from "node:fs";
import { GAMES, MODES, gamesOf, isGameMode, pickRandomGame } from "./games.ts";

const APP = new URL("../../app/", import.meta.url);

test("選單上的每個遊戲都有頁面，路徑不重複", () => {
  assert.equal(new Set(GAMES.map((x) => x.path)).size, GAMES.length);
  for (const x of GAMES) {
    assert.ok(existsSync(new URL(`.${x.path}/page.tsx`, APP)), `${x.title} 的頁面 ${x.path} 不存在`);
    assert.ok(x.path.startsWith(`/${x.mode}/`));
  }
});

test("每個遊戲頁面都有放進選單（新增遊戲忘了加到選單會失敗）", () => {
  for (const m of MODES) {
    const dirs = readdirSync(new URL(`./${m.id}/`, APP), { withFileTypes: true })
      .filter((d) => d.isDirectory() && existsSync(new URL(`./${m.id}/${d.name}/page.tsx`, APP)))
      .map((d) => `/${m.id}/${d.name}`);
    assert.deepEqual(
      dirs.sort(),
      gamesOf(m.id)
        .map((x) => x.path)
        .sort(),
      `${m.label}模式的選單跟頁面對不起來`
    );
  }
});

test("isGameMode", () => {
  assert.ok(isGameMode("toddler"));
  assert.ok(!isGameMode("ask"));
  assert.ok(!isGameMode(undefined));
});

test("每個遊戲都有畫封面", () => {
  const src = readFileSync(new URL("../../components/ui/GameCover.tsx", import.meta.url), "utf8");
  for (const x of GAMES) assert.ok(src.includes(`"${x.path}":`), `${x.title} 沒有封面`);
});

test("隨便玩不會挑到剛玩過的，也不會跑到別的模式", () => {
  const last = "/toddler/racing";
  for (let i = 0; i <= 20; i++) {
    const x = pickRandomGame("toddler", last, i / 20);
    assert.equal(x.mode, "toddler");
    assert.notEqual(x.path, last);
  }
  assert.equal(pickRandomGame("baby", null, 0).path, gamesOf("baby")[0].path);
});

test("姊妹排最前面，每個姊妹遊戲都標了是誰的；其他區沒有", () => {
  assert.equal(MODES[0].id, "sisters");
  assert.ok(isGameMode("sisters"));
  for (const x of GAMES) assert.equal(!!x.who, x.mode === "sisters", x.title);
});

test("原本的 21 個遊戲都還在", () => {
  assert.equal(GAMES.filter((x) => x.mode !== "sisters").length, 21);
});
