"use client";

import { useCallback, useSyncExternalStore } from "react";
import { Icon } from "@/components/ui/icons";
import { audioManager } from "@/lib/audio/AudioManager";
import { OUTFITS, OWN_CARS, isOwnCar, nextGoal, owns, pickItem, type CitySave, type ShopItem } from "@/lib/city/shop";
import { buzz } from "@/lib/utils/haptics";
import { PixelCanvas } from "./RetroMenu";
import { CashIcon } from "./cityIcons";
import { drawCarIcon, drawOutfitIcon } from "./cityRender";
import { saveStore } from "./cityStores";

export function ItemArt({ item }: { item: ShopItem }) {
  const draw = useCallback(
    (ctx: CanvasRenderingContext2D, w: number) => {
      if (isOwnCar(item)) drawCarIcon(ctx, w, item.kind, item.color);
      else drawOutfitIcon(ctx, w, item);
    },
    [item]
  );
  return <PixelCanvas width={144} height={144} draw={draw} smooth className="h-full w-full" />;
}

/** 下一個目標：還差多少錢，一條慢慢變長的進度 */
export function GoalBar({ save }: { save: CitySave }) {
  const goal = nextGoal(save);
  if (!goal) return <p className="text-base font-bold text-[#FFCA3A]">全部都買齊了！</p>;
  const enough = save.cash >= goal.price;
  return (
    <div className="flex items-center gap-3 rounded-2xl bg-black/25 p-2 pr-3">
      <span className="h-12 w-12 shrink-0">
        <ItemArt item={goal} />
      </span>
      <div className="min-w-0 flex-1">
        <div className="flex justify-between gap-2 text-base font-black leading-tight">
          <span>{goal.name}</span>
          <span className="text-[#FFCA3A] tabular-nums">{enough ? "可以買了！" : `還差 $${goal.price - save.cash}`}</span>
        </div>
        <div className="mt-1.5 h-3 overflow-hidden rounded-full bg-white/15">
          <div className="h-full origin-left rounded-full bg-[#38B36A]" style={{ transform: `scaleX(${Math.min(1, save.cash / goal.price)})` }} />
        </div>
      </div>
    </div>
  );
}

/** 衣服和車：點一下就買、買過的點一下就換上 */
export default function CityShop({ onChange }: { onChange?: (next: CitySave) => void }) {
  const save = useSyncExternalStore(saveStore.subscribe, saveStore.get, saveStore.server);
  const pick = (item: ShopItem) => {
    const had = owns(save, item);
    const next = pickItem(save, item.id);
    if (!next) {
      audioManager.wrong();
      return;
    }
    if (had) audioManager.pop();
    else {
      audioManager.success();
      buzz("success");
    }
    saveStore.save(next);
    onChange?.(next);
  };
  const row = (title: string, note: string, items: readonly ShopItem[]) => (
    <section aria-label={title}>
      <h2 className="text-lg font-black leading-tight">{title}</h2>
      <p className="text-sm font-bold text-white/70">{note}</p>
      <div className="retro-stages mt-2">
        {items.map((item) => {
          const has = owns(save, item);
          const on = item.id === save.outfit || item.id === save.car;
          const poor = !has && save.cash < item.price;
          return (
            <button
              key={item.id}
              type="button"
              aria-pressed={on}
              aria-label={`${item.name}，${on ? "使用中" : has ? "已經買了，點一下換上" : `${item.price} 元${poor ? "，錢還不夠" : ""}`}`}
              onClick={() => pick(item)}
              className="retro-stage"
              data-on={on || undefined}
            >
              <span className="retro-stage-thumb !bg-[#3a4470]" style={poor ? { opacity: 0.55 } : undefined}>
                <ItemArt item={item} />
              </span>
              <span className="flex w-full flex-col items-center gap-0.5 px-1 pb-0.5 pt-1.5 text-center leading-tight">
                <span className="text-base font-black">{item.name}</span>
                <span className="flex h-6 items-center gap-1 text-base font-black tabular-nums">
                  {on ? (
                    <>
                      <Icon name="check" size={18} />
                      使用中
                    </>
                  ) : has ? (
                    "換上"
                  ) : (
                    <>
                      <CashIcon size={18} />
                      {item.price}
                    </>
                  )}
                </span>
              </span>
            </button>
          );
        })}
      </div>
    </section>
  );
  return (
    <div className="flex flex-col gap-4">
      <GoalBar save={save} />
      {row("衣服", "買過的隨時可以換", OUTFITS)}
      {row("自己的車", "停在警察局門口等你", OWN_CARS)}
    </div>
  );
}
