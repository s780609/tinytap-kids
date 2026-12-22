import { test } from "node:test";
import assert from "node:assert/strict";
import { NEW_SAVE, OUTFITS, OWN_CARS, SHOP, nextGoal, outfitOf, ownCarOf, owns, parseSave, pickItem } from "./shop.ts";
import { TILE } from "./map.ts";
import { GARAGE_COST, createGame, findCar, parkOwnCar, startMission, suggestSpot } from "./sim.ts";

test("存檔：壞資料當沒有，沒買過的穿不了", () => {
  assert.deepEqual(parseSave(null), NEW_SAVE);
  assert.deepEqual(parseSave("{壞掉"), NEW_SAVE);
  assert.deepEqual(parseSave("[1]"), NEW_SAVE);
  const s = parseSave(JSON.stringify({ cash: -5, owned: ["racer", "不存在"], outfit: "gold", car: "bus" }));
  assert.equal(s.cash, 0);
  assert.deepEqual(s.owned, ["racer"]);
  assert.equal(s.outfit, OUTFITS[0].id);
  assert.equal(s.car, null);
  assert.deepEqual(parseSave(JSON.stringify({ cash: 12.9, owned: ["bus"], outfit: "green", car: "bus" })), {
    cash: 12,
    owned: ["bus"],
    outfit: "green",
    car: "bus",
  });
});

test("商店：錢不夠買不到；買了扣錢並換上；買過的再點只是換上", () => {
  const poor = { ...NEW_SAVE, cash: 100 };
  assert.equal(pickItem(poor, "sea"), null);
  assert.equal(pickItem(poor, "沒有這個"), null);
  const a = pickItem({ ...NEW_SAVE, cash: 600 }, "sea");
  assert.ok(a);
  assert.equal(a.cash, 450);
  assert.equal(outfitOf(a).id, "sea");
  const b = pickItem(a, "pickup");
  assert.ok(b);
  assert.equal(b.cash, 50);
  assert.equal(ownCarOf(b)?.kind, "pickup");
  const c = pickItem(b, "green");
  assert.ok(c);
  assert.equal(c.cash, 50);
  assert.equal(outfitOf(c).id, "green");
  assert.ok(owns(c, OUTFITS[1]));
});

test("下一個目標是還沒買的裡面最便宜的，全買完就沒有", () => {
  assert.equal(nextGoal(NEW_SAVE)?.id, "sea");
  assert.equal(nextGoal({ ...NEW_SAVE, owned: ["sea", "racer"] })?.id, "pickup");
  assert.equal(nextGoal({ ...NEW_SAVE, owned: SHOP.map((i) => i.id) }), null);
  assert.equal(new Set(SHOP.map((i) => i.id)).size, SHOP.length);
});

test("帶著存的錢和自己的車開局：車停在警察局門口、不壓到別台車", () => {
  for (const own of OWN_CARS) {
    const g = createGame(3, { cash: 77, car: own });
    assert.equal(g.cash, 77);
    const car = findCar(g, g.ownCar);
    assert.ok(car, own.name);
    assert.equal(car.kind, own.kind);
    assert.equal(car.color, own.color);
    assert.ok(Math.hypot(car.x - g.map.station.x, car.y - g.map.station.y) < 3 * TILE);
  }
  assert.equal(createGame(3).ownCar, null);
});

test("自己的車再停一次：舊的收走，不會越來越多台；正坐著的不收", () => {
  const g = createGame(3, { car: OWN_CARS[0] });
  const n = g.cars.length;
  const first = findCar(g, g.ownCar)!;
  first.x += 500;
  parkOwnCar(g, OWN_CARS[0]);
  assert.equal(g.cars.length, n);
  assert.notEqual(g.ownCar, first.id);
  const mine = findCar(g, g.ownCar)!;
  mine.driver = "player";
  mine.x += 500;
  g.player.car = mine.id;
  parkOwnCar(g, OWN_CARS[1]);
  assert.ok(findCar(g, mine.id));
});

test("帶路箭頭：走路不指，開車指最近的工作；被通緝指修車廠；做工作時不指", () => {
  const g = createGame(3);
  assert.equal(suggestSpot(g), -1);
  const car = g.cars[0];
  car.driver = "player";
  g.player.car = car.id;
  const depot = g.map.spots.findIndex((s) => s.kind === "delivery");
  car.x = g.map.spots[depot].x + 100;
  car.y = g.map.spots[depot].y;
  assert.equal(suggestSpot(g), depot);
  g.wanted = 1;
  g.cash = GARAGE_COST - 1;
  assert.equal(suggestSpot(g), depot, "錢不夠就不用去修車廠");
  g.cash = GARAGE_COST;
  assert.equal(g.map.spots[suggestSpot(g)].kind, "garage");
  startMission(g, "race", car, []);
  assert.equal(suggestSpot(g), -1);
});
