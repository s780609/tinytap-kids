import type { Tone } from "@/components/ui/tones";
import type { KindId, LevelId } from "@/lib/counting/counting";

/** 每一關的顏色：數字積木、貼紙、框線都用同一個（綠色留給「答對」） */
export const LEVEL_TONES: Record<LevelId, Tone> = {
  count5: "blue",
  more5: "orange",
  give5: "pink",
  plus1: "teal",
  count10: "purple",
  more10: "blue",
  give10: "orange",
  plus10: "red",
};

/** 東西放在哪裡：水果餅乾在桌布上、小魚小鴨在水裡… */
export type SceneId = "cloth" | "grass" | "water" | "sky" | "night" | "road";

export const KIND_SCENES: Record<KindId, SceneId> = {
  apple: "cloth",
  banana: "cloth",
  grape: "cloth",
  orange: "cloth",
  strawberry: "cloth",
  cookie: "cloth",
  flower: "grass",
  fish: "water",
  duck: "water",
  balloon: "sky",
  star: "night",
  car: "road",
};
