import { test } from "node:test";
import assert from "node:assert/strict";
import { ITEM_CLASS, LANES } from "./constants.ts";
import type { TrackDef } from "./constants.ts";
import { TRACKS } from "./tracks.ts";
import { createGen, nextRow, WARMUP_ROWS } from "./spawn.ts";
import type { RowInfo, RowItem } from "./spawn.ts";

const IDLE: RowInfo = { hits: 0, shield: false, busyLane: -1 };

function rows(track: TrackDef, seed: number, count: number, info: RowInfo = IDLE) {
  const rng = { seed };
  const gen = createGen();
  const out: { safe: number; items: RowItem[] }[] = [];
  for (let i = 0; i < count; i++) {
    const items = nextRow(rng, gen, track, info);
    out.push({ safe: gen.safeLane, items });
  }
  return out;
}

const blocking = (it: RowItem) => ITEM_CLASS[it.kind] === "solid" || ITEM_CLASS[it.kind] === "slick";

test("同一個種子出的題目一模一樣", () => {
  for (const track of TRACKS) {
    assert.deepEqual(rows(track, 42, 80), rows(track, 42, 80));
  }
  assert.notDeepEqual(rows(TRACKS[0], 1, 80), rows(TRACKS[0], 2, 80));
});

test("安全車道一排最多移一格，而且上面不會有障礙或會打滑的東西", () => {
  for (const track of TRACKS) {
    for (let seed = 1; seed <= 40; seed++) {
      let prev = 1;
      for (const row of rows(track, seed, 150)) {
        assert.ok(row.safe >= 0 && row.safe < LANES);
        assert.ok(Math.abs(row.safe - prev) <= 1, `${track.id} 種子 ${seed}：安全車道一次跳兩格`);
        for (const it of row.items) {
          assert.ok(it.lane >= 0 && it.lane < LANES);
          if (blocking(it)) assert.notEqual(it.lane, row.safe, `${track.id} 種子 ${seed}：安全車道被擋住`);
        }
        prev = row.safe;
      }
    }
  }
});

test("開頭幾排只有金幣", () => {
  for (const track of TRACKS) {
    for (let seed = 1; seed <= 20; seed++) {
      const first = rows(track, seed, WARMUP_ROWS);
      for (const row of first) {
        assert.ok(row.items.length > 0);
        assert.ok(row.items.every((it) => it.kind === "coin"));
      }
    }
  }
});

test("每條賽道只出自己的障礙、打滑物和道具", () => {
  for (const track of TRACKS) {
    const seen = new Set<string>();
    for (let seed = 1; seed <= 30; seed++) {
      for (const row of rows(track, seed, 150)) for (const it of row.items) seen.add(it.kind);
    }
    for (const kind of seen) {
      const cls = ITEM_CLASS[kind as RowItem["kind"]];
      if (kind === "traffic") assert.ok(track.trafficRate > 0, `${track.id} 不該有別的車`);
      else if (cls === "solid") assert.ok((track.solids as readonly string[]).includes(kind), `${track.id} 不該有 ${kind}`);
      else if (cls === "slick") assert.equal(kind, track.slick);
      else if (cls === "power") assert.ok((track.powers as readonly string[]).includes(kind), `${track.id} 不該有 ${kind}`);
    }
    // 該有的都出現過
    for (const kind of track.solids) assert.ok(seen.has(kind), `${track.id} 沒出過 ${kind}`);
    for (const kind of track.powers) assert.ok(seen.has(kind), `${track.id} 沒出過 ${kind}`);
    if (track.slick) assert.ok(seen.has(track.slick));
    if (track.trafficRate > 0) assert.ok(seen.has("traffic"));
    assert.ok(seen.has("coin"));
  }
});

test("第一條賽道一排最多一個障礙；不出夾擊的賽道不會把剛被擋住的車道變成安全車道", () => {
  for (const track of TRACKS) {
    for (let seed = 1; seed <= 40; seed++) {
      let prevBlocked: number[] = [];
      let prevSafe = 1;
      for (const row of rows(track, seed, 150)) {
        const blocked = row.items.filter(blocking).map((it) => it.lane);
        if (track.doubleRate === 0) assert.ok(blocked.length <= 1);
        assert.ok(blocked.length <= LANES - 1);
        if (!track.squeeze && row.safe !== prevSafe) {
          assert.ok(!prevBlocked.includes(row.safe), `${track.id} 種子 ${seed}：出現夾擊`);
        }
        prevBlocked = blocked;
        prevSafe = row.safe;
      }
    }
  }
});

test("別的車占著的車道不會放東西，也不會變成安全車道", () => {
  const night = TRACKS.find((t) => t.trafficRate > 0);
  assert.ok(night);
  for (let busyLane = 0; busyLane < LANES; busyLane++) {
    for (let seed = 1; seed <= 20; seed++) {
      const rng = { seed };
      const gen = createGen();
      gen.safeLane = busyLane === 1 ? 0 : 1;
      for (let i = 0; i < 100; i++) {
        const items = nextRow(rng, gen, night, { hits: 0, shield: false, busyLane });
        assert.notEqual(gen.safeLane, busyLane);
        for (const it of items) {
          assert.notEqual(it.lane, busyLane);
          assert.notEqual(it.kind, "traffic");
        }
      }
    }
  }
});

test("道具固定隔幾排出現；撞過才有愛心；有護盾就不再出護盾", () => {
  const track = TRACKS[0];
  const powerRows = (info: RowInfo) => {
    const idx: number[] = [];
    const kinds: string[] = [];
    rows(track, 7, 300, info).forEach((row, i) => {
      const p = row.items.find((it) => ITEM_CLASS[it.kind] === "power");
      if (p) {
        idx.push(i);
        kinds.push(p.kind);
        assert.equal(row.items.length, 1, "道具那一排只有道具");
      }
    });
    return { idx, kinds };
  };
  const calm = powerRows(IDLE);
  assert.equal(calm.idx[0], 3, "第一個道具在第 4 排");
  for (let i = 1; i < calm.idx.length; i++) {
    const gap = calm.idx[i] - calm.idx[i - 1];
    assert.ok(gap >= 7 && gap <= 10);
  }
  assert.ok(!calm.kinds.includes("heart"));
  assert.ok(calm.kinds.includes("shield") && calm.kinds.includes("magnet"));

  const hurt = powerRows({ hits: 2, shield: false, busyLane: -1 });
  assert.ok(hurt.kinds.filter((k) => k === "heart").length > hurt.kinds.length / 2);
  for (let i = 1; i < hurt.idx.length; i++) assert.ok(hurt.idx[i] - hurt.idx[i - 1] <= 7);

  const shielded = powerRows({ hits: 0, shield: true, busyLane: -1 });
  assert.ok(!shielded.kinds.includes("shield"));
});
