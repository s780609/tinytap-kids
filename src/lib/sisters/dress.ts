/**
 * 換衣服的規則（純函式）：六種天氣和場合，各要一頂帽子、一件衣服、一樣配件；
 * 衣櫃裡一半是適合的、一半是明顯不搭的，穿錯只是試穿看看，不會輸。
 */
import { pick } from "./pals.ts";

export const SLOTS = [
  { id: "head", name: "頭上" },
  { id: "body", name: "衣服" },
  { id: "extra", name: "配件" },
] as const;
export type SlotId = (typeof SLOTS)[number]["id"];

export const SCENE_IDS = ["rain", "snow", "beach", "party", "sleep", "school"] as const;
export type SceneId = (typeof SCENE_IDS)[number];

export interface SceneInfo {
  title: string;
  says: string;
  /** 穿到不適合的時候說的話 */
  wrong: string;
  done: string;
  /** 不搭的帽子、衣服、配件從哪裡來（要一看就知道不對） */
  far: [SceneId, SceneId, SceneId];
}

export const SCENES: Record<SceneId, SceneInfo> = {
  rain: { title: "下雨了", says: "外面下雨了，要穿什麼呢？", wrong: "這樣會淋濕喔", done: "下雨也不怕，出門囉！", far: ["party", "beach", "sleep"] },
  snow: { title: "下雪了", says: "外面下雪好冷，要穿什麼呢？", wrong: "這樣會好冷喔", done: "好暖和，出門玩雪囉！", far: ["beach", "party", "beach"] },
  beach: { title: "去海邊", says: "太陽好大，要去海邊玩，要穿什麼呢？", wrong: "這個不適合去海邊喔", done: "好涼快，去玩水囉！", far: ["snow", "sleep", "snow"] },
  party: { title: "生日派對", says: "要去生日派對，要穿什麼呢？", wrong: "這個不適合去派對喔", done: "好漂亮，去派對囉！", far: ["sleep", "rain", "school"] },
  sleep: { title: "要睡覺了", says: "天黑了，要睡覺了，要穿什麼呢？", wrong: "睡覺不是穿戴這個喔", done: "好舒服，晚安！", far: ["school", "snow", "rain"] },
  school: { title: "去上學", says: "早安！要去上學，要穿什麼呢？", wrong: "上學不是用這個喔", done: "準備好了，上學去！", far: ["sleep", "beach", "party"] },
};

export const ITEMS = [
  { id: "rainhat", name: "雨帽", slot: "head", scene: "rain" },
  { id: "raincoat", name: "雨衣", slot: "body", scene: "rain" },
  { id: "umbrella", name: "雨傘", slot: "extra", scene: "rain" },
  { id: "beanie", name: "毛線帽", slot: "head", scene: "snow" },
  { id: "coat", name: "厚外套", slot: "body", scene: "snow" },
  { id: "scarf", name: "圍巾", slot: "extra", scene: "snow" },
  { id: "strawhat", name: "草帽", slot: "head", scene: "beach" },
  { id: "swimsuit", name: "泳衣", slot: "body", scene: "beach" },
  { id: "shades", name: "太陽眼鏡", slot: "extra", scene: "beach" },
  { id: "crown", name: "皇冠", slot: "head", scene: "party" },
  { id: "gown", name: "蓬蓬裙", slot: "body", scene: "party" },
  { id: "wand", name: "魔法棒", slot: "extra", scene: "party" },
  { id: "nightcap", name: "睡帽", slot: "head", scene: "sleep" },
  { id: "pajamas", name: "睡衣", slot: "body", scene: "sleep" },
  { id: "teddy", name: "小熊娃娃", slot: "extra", scene: "sleep" },
  { id: "cap", name: "鴨舌帽", slot: "head", scene: "school" },
  { id: "uniform", name: "制服", slot: "body", scene: "school" },
  { id: "bag", name: "書包", slot: "extra", scene: "school" },
] as const;

export type ItemId = (typeof ITEMS)[number]["id"];
export type Outfit = Partial<Record<SlotId, ItemId>>;

type Rand = () => number;

export const itemOf = (id: ItemId) => ITEMS.find((x) => x.id === id) ?? ITEMS[0];
const itemFor = (scene: SceneId, slot: SlotId): ItemId => (ITEMS.find((x) => x.scene === scene && x.slot === slot) ?? ITEMS[0]).id;

export const fits = (scene: SceneId, id: ItemId) => itemOf(id).scene === scene;

/** 任務的衣櫃：三樣適合的、三樣不搭的，順序打亂 */
export function wardrobe(scene: SceneId, rand: Rand): ItemId[] {
  const list = SLOTS.flatMap((s, i) => [itemFor(scene, s.id), itemFor(SCENES[scene].far[i], s.id)]);
  for (let i = list.length - 1; i > 0; i--) {
    const j = Math.min(i, Math.floor(rand() * (i + 1)));
    [list[i], list[j]] = [list[j], list[i]];
  }
  return list;
}

/** 穿上去，同一個位置原本穿的會換下來 */
export const wear = (o: Outfit, id: ItemId): Outfit => ({ ...o, [itemOf(id).slot]: id });

/** 自己搭配：點已經穿著的就脫掉 */
export function toggle(o: Outfit, id: ItemId): Outfit {
  const { slot } = itemOf(id);
  if (o[slot] !== id) return wear(o, id);
  const next = { ...o };
  delete next[slot];
  return next;
}

/** 三樣都穿對了 */
export const ready = (scene: SceneId, o: Outfit) => SLOTS.every((s) => o[s.id] === itemFor(scene, s.id));

/** 下一個任務：最近玩過的先不要 */
export function nextScene(recent: SceneId[], rand: Rand): SceneId {
  return pick(SCENE_IDS.filter((s) => !recent.slice(-3).includes(s)), rand());
}
