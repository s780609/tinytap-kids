"use client";

import { useCallback, useSyncExternalStore } from "react";
import { Icon } from "@/components/ui/icons";
import { GARAGE_COST, createGame } from "@/lib/city/sim";
import { outfitOf, ownCarOf, type CitySave } from "@/lib/city/shop";
import RetroMenu, { Fact, PixelCanvas } from "./RetroMenu";
import CityShop from "./CityShop";
import { CarIcon, CashIcon, DonutIcon, DriftIcon, FistIcon, PersonIcon, TaxiIcon, WantedStar, WaterIcon } from "./cityIcons";
import { drawSpotIcon } from "./cityMapRender";
import { drawGame } from "./cityRender";
import { bestStore, recordsStore, saveStore } from "./cityStores";
import { KeysArt, StickArt } from "./controlArt";

/** 出發的地方：穿著現在的衣服、旁邊停著自己的車 */
function StartView({ save }: { save: CitySave }) {
  const draw = useCallback(
    (ctx: CanvasRenderingContext2D, w: number, h: number) => {
      const g = createGame(5, { car: ownCarOf(save) });
      drawGame(ctx, g, { x: g.player.x + 16, y: g.player.y + 6, zoom: 1.5 }, [], w / 2, h / 2, 2, 0, outfitOf(save));
    },
    [save]
  );
  return <PixelCanvas width={360} height={360} draw={draw} smooth />;
}

const spot = (kind: "garage" | "delivery" | "race", size: number) => {
  const draw = (ctx: CanvasRenderingContext2D, w: number) => drawSpotIcon(ctx, kind, w / 2, w / 2, w * 0.46);
  const Art = () => (
    <span className="shrink-0" style={{ width: size, height: size }}>
      <PixelCanvas width={72} height={72} draw={draw} smooth className="h-full w-full" />
    </span>
  );
  return <Art />;
};
export const SPOT_ART = { garage: spot("garage", 34), delivery: spot("delivery", 34), race: spot("race", 34) };

const SMALL_ART = { delivery: spot("delivery", 20), race: spot("race", 20) };

const HELP = [
  { art: StickArt, text: "搖桿往哪推，就往哪走、往哪開" },
  { art: <CarIcon size={40} />, text: "走到車子旁邊按「上車」，每一台車都能開" },
  { art: <CashIcon size={36} />, text: "撿路上的錢，存起來買衣服和車" },
  { art: <TaxiIcon size={40} />, text: "坐上計程車按「載客」，送客人賺車資" },
  { art: SPOT_ART.delivery, text: "開車進橘色光圈，送包裹賺錢" },
  { art: SPOT_ART.race, text: "開車進紫色光圈，跑計時賽" },
  { art: SPOT_ART.garage, text: `修車、換顏色要 $${GARAGE_COST}，警察就認不出你` },
  { art: <DriftIcon size={36} />, text: "開車時按住「甩尾」，轉彎會漂移" },
  {
    art: (
      <span className="flex">
        <WaterIcon size={28} />
        <FistIcon size={28} />
      </span>
    ),
    text: "走路時可以噴水、出拳，路人會嚇得丟下錢",
  },
  {
    art: (
      <span className="flex">
        <WantedStar on size={26} />
        <WantedStar on size={26} />
      </span>
    ),
    text: "撞到人警察會來追，躲一陣子星星就會變少",
  },
  { art: <DonutIcon size={36} />, text: "撿到甜甜圈，馬上少一顆星" },
  { art: KeysArt, text: "電腦：E 上下車、J 出拳、K 噴水、空白鍵甩尾、H 喇叭、T 載客、R 收音機、M 地圖、P 暫停" },
];

export default function CityMenu({ onStart }: { onStart: () => void }) {
  const save = useSyncExternalStore(saveStore.subscribe, saveStore.get, saveStore.server);
  const best = useSyncExternalStore(bestStore.subscribe, bestStore.get, bestStore.server);
  const rec = useSyncExternalStore(recordsStore.subscribe, recordsStore.get, recordsStore.server);
  return (
    <RetroMenu
      title="城市狂飆"
      hint="海島上的大城市，愛去哪就去哪"
      screen={<StartView save={save} />}
      headline={`存款 $${save.cash.toLocaleString()}`}
      facts={
        <>
          <Fact icon={<Icon name="trophy" size={20} />} label="最多" value={`$${Math.max(best, save.cash).toLocaleString()}`} />
          {rec.race > 0 && <Fact icon={SMALL_ART.race} label="計時賽" value={`${rec.race} 秒`} />}
          {rec.taxi > 0 && <Fact icon={<PersonIcon size={20} />} label="載客" value={`${rec.taxi} 位`} />}
          {rec.delivery > 0 && <Fact icon={SMALL_ART.delivery} label="快遞" value={`${rec.delivery} 次`} />}
        </>
      }
      startLabel="出發"
      startTone="orange"
      onStart={onStart}
      help={HELP}
    >
      <CityShop />
    </RetroMenu>
  );
}
