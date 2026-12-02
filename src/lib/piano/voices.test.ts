import { test } from "node:test";
import assert from "node:assert/strict";
import { ANIMAL_RECIPES, TIMBRES, recipeLength, recipePeak, type VoiceRecipe } from "./voices.ts";

const allRecipes: [string, VoiceRecipe][] = [
  ...TIMBRES.filter((t) => t.recipe).map((t): [string, VoiceRecipe] => [t.id, t.recipe!]),
  ...Object.entries(ANIMAL_RECIPES),
];

test("音色有五種，id 不重複，每種不是合成配方就是錄音", () => {
  assert.equal(TIMBRES.length, 5);
  assert.equal(new Set(TIMBRES.map((t) => t.id)).size, 5);
  assert.equal(TIMBRES[0].id, "piano");
  for (const t of TIMBRES) {
    assert.ok(Boolean(t.recipe) !== Boolean(t.sample), `${t.id} 要剛好有一種聲音來源`);
    assert.match(t.body, /^#[0-9A-F]{6}$/i);
    assert.ok(t.icon.length > 0);
  }
});

test("每個配方的音節都合理：時間不為負、音高為正", () => {
  for (const [name, recipe] of allRecipes) {
    assert.ok(recipe.syllables.length > 0, name);
    for (const s of recipe.syllables) {
      assert.ok(s.at >= 0 && s.dur > 0, `${name} 的時間`);
      assert.ok(s.pitch[0] > 0 && s.pitch[1] > 0, `${name} 的音高`);
      assert.ok(s.gain > 0 && s.gain <= 0.3, `${name} 的音量`);
      if (s.tremolo) assert.ok(s.tremolo[1] > 0 && s.tremolo[1] <= 1, `${name} 的抖音`);
      if (s.filter) assert.ok(s.filter.freq > 20 && s.filter.q > 0, `${name} 的濾波`);
    }
    // 整體倍率只用來補濾波吃掉的音量：沒有濾波的配方不能加大
    const level = recipe.level ?? 1;
    assert.ok(level >= 1 && level <= 4, `${name} 的倍率`);
    if (level > 2) assert.ok(recipe.syllables.every((s) => s.filter), `${name} 沒濾波卻放大`);
  }
});

test("單一個聲音不會太大聲（疊六個也不到滿刻度）也不會拖太久", () => {
  for (const [name, recipe] of allRecipes) {
    assert.ok(recipePeak(recipe) <= 0.32, `${name} 太大聲：${recipePeak(recipe)}`);
    assert.ok(recipeLength(recipe) <= 1.8, `${name} 太長`);
  }
  for (const [name, recipe] of Object.entries(ANIMAL_RECIPES)) {
    assert.ok(recipeLength(recipe) <= 0.75, `${name} 的叫聲要短，才接得上下一個音`);
  }
});

test("recipeLength / recipePeak", () => {
  const recipe: VoiceRecipe = {
    octave: 0,
    syllables: [
      { at: 0, dur: 0.5, wave: "sine", pitch: [1, 1], gain: 0.1, shape: "exp" },
      { at: 0.2, dur: 0.2, wave: "sine", pitch: [1, 1], gain: 0.2, shape: "exp" },
      { at: 0.6, dur: 0.3, wave: "sine", pitch: [1, 1], gain: 0.25, shape: "hold" },
    ],
  };
  assert.ok(Math.abs(recipeLength(recipe) - 0.9) < 1e-9);
  assert.ok(Math.abs(recipePeak(recipe) - 0.3) < 1e-9);
});
