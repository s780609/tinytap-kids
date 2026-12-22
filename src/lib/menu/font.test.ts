import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";

test("介面用到的中文字都在 TinyTap 字型裡（缺字就重跑 scripts/build-font.py）", () => {
  const root = new URL("../../", import.meta.url);
  const have = new Set(readFileSync(new URL("../public/fonts/charset.txt", root), "utf8"));
  const missing = new Set<string>();
  for (const f of readdirSync(root, { recursive: true, encoding: "utf8" })) {
    if (!/\.tsx?$/.test(f) || f.endsWith(".test.ts")) continue;
    for (const c of readFileSync(new URL(f, root), "utf8")) if (/\p{Script=Han}/u.test(c) && !have.has(c)) missing.add(c);
  }
  assert.equal([...missing].join(""), "");
});
