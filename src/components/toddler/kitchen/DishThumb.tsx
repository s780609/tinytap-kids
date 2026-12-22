import type { Tone } from "@/components/ui/tones";
import type { DishId, Placed } from "@/lib/kitchen/kitchen";
import { DISH_VIEWBOX, DishArt } from "@/components/toddler/kitchen/KitchenArt";

/** 每道料理的代表色 */
export const DISH_TONES: Record<DishId, Tone> = {
  pancake: "orange",
  cake: "pink",
  pizza: "red",
  sundae: "purple",
  burger: "yellow",
};

/** 選單上的範例料理 */
export const PREVIEWS: Record<DishId, Placed[]> = {
  pancake: [
    { key: 1, topping: "syrup", x: 96, y: 92, rot: 0, scale: 1.4 },
    { key: 2, topping: "butter", x: 100, y: 88, rot: 0, scale: 1.1 },
    { key: 3, topping: "strawberry", x: 70, y: 92, rot: -20, scale: 1 },
    { key: 4, topping: "strawberry", x: 128, y: 96, rot: 15, scale: 1 },
    { key: 5, topping: "blueberry", x: 110, y: 104, rot: 0, scale: 1 },
  ],
  cake: [
    { key: 1, topping: "candlePink", x: 80, y: 84, rot: 0, scale: 1 },
    { key: 2, topping: "candleBlue", x: 100, y: 80, rot: 0, scale: 1 },
    { key: 3, topping: "candleYellow", x: 120, y: 86, rot: 0, scale: 1 },
    { key: 4, topping: "strawberry", x: 64, y: 94, rot: -10, scale: 1 },
    { key: 5, topping: "strawberry", x: 138, y: 96, rot: 10, scale: 1 },
    { key: 6, topping: "rosette", x: 100, y: 98, rot: 0, scale: 1 },
  ],
  pizza: [
    { key: 1, topping: "cheese", x: 80, y: 80, rot: 0, scale: 1.6 },
    { key: 2, topping: "cheese", x: 120, y: 118, rot: 40, scale: 1.6 },
    { key: 3, topping: "pepperoni", x: 100, y: 70, rot: 0, scale: 1.2 },
    { key: 4, topping: "pepperoni", x: 70, y: 112, rot: 0, scale: 1.2 },
    { key: 5, topping: "pepperoni", x: 130, y: 90, rot: 0, scale: 1.2 },
    { key: 6, topping: "pepper", x: 100, y: 102, rot: 30, scale: 1.1 },
    { key: 7, topping: "mushroom", x: 104, y: 134, rot: -10, scale: 1.1 },
  ],
  sundae: [
    { key: 1, topping: "scoopStrawberry", x: 78, y: 76, rot: 0, scale: 1.2 },
    { key: 2, topping: "scoopChoco", x: 122, y: 78, rot: 0, scale: 1.2 },
    { key: 3, topping: "chocSauce", x: 100, y: 84, rot: 0, scale: 1.3 },
    { key: 4, topping: "wafer", x: 104, y: 66, rot: -60, scale: 1.1 },
    { key: 5, topping: "cherry", x: 100, y: 58, rot: 0, scale: 1.1 },
    { key: 6, topping: "sprinkles", x: 84, y: 92, rot: 20, scale: 1 },
  ],
  burger: [
    { key: 1, topping: "lettuce", x: 100, y: 108, rot: 0, scale: 2.2 },
    { key: 2, topping: "patty", x: 100, y: 108, rot: 0, scale: 2.4 },
    { key: 3, topping: "cheeseSlice", x: 96, y: 104, rot: 12, scale: 1.4 },
    { key: 4, topping: "tomato", x: 70, y: 112, rot: 0, scale: 1 },
    { key: 5, topping: "pickle", x: 128, y: 114, rot: 0, scale: 1.1 },
    { key: 6, topping: "ketchup", x: 104, y: 120, rot: 0, scale: 1.2 },
  ],
};

/** 一道料理的小圖（選單、收藏用） */
export function DishThumb({ dish, items }: { dish: DishId; items: Placed[] }) {
  return (
    <svg viewBox={DISH_VIEWBOX[dish]} className="block w-full h-full" aria-hidden>
      <DishArt id={dish} items={items} animate={false} />
    </svg>
  );
}
