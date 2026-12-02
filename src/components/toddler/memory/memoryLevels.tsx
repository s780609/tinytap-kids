import { ANIMALS } from "@/components/svg/animals";
import DinoArt from "@/components/toddler/dino/DinoArt";
import FishArt from "@/components/toddler/fish/FishArt";
import { CatchIcon } from "@/components/toddler/fishing/CatchIcon";
import { DINOS } from "@/lib/dino/puzzle";
import { FISHES } from "@/lib/fish-puzzle/fishes";
import { getCatchType, type CatchKind } from "@/lib/fishing/fishingLogic";

/** 記憶翻牌的一張圖：配對成功時唸 name */
export interface MemoryItem {
  id: string;
  name: string;
  render: (size: number) => React.ReactNode;
  /** 「找影子」玩法的另一張：去背的圖是黑色剪影，有背景的圖是黑白照片 */
  renderShadow: (size: number) => React.ReactNode;
}

/** 去背的圖：整張塗黑就是剪影 */
const silhouette = (node: React.ReactNode) => (
  <div style={{ filter: "brightness(0)", opacity: 0.72, lineHeight: 0 }}>{node}</div>
);

/** 有背景的圖：塗黑會變成一整塊，改成黑白照片 */
const SCENE_SHADOW: React.CSSProperties = { filter: "grayscale(1) contrast(1.25) brightness(0.9)" };

export interface MemoryLevel {
  id: string;
  title: string;
  emoji: string;
  color: string;
  /** 翻開後圖佔牌面多大（0～1）；有背景的圖幾乎鋪滿整張牌 */
  iconScale: number;
  items: MemoryItem[];
}

const animalItems = (group: "farm" | "zoo"): MemoryItem[] =>
  ANIMALS.filter((a) => a.group === group).map((a) => {
    const Comp = a.component;
    return {
      id: `animal-${a.name}`,
      name: a.label,
      render: (size) => <Comp size={size} />,
      renderShadow: (size) => silhouette(<Comp size={size} />),
    };
  });

const dinoItems: MemoryItem[] = DINOS.map((d) => ({
  id: `dino-${d.id}`,
  name: d.name,
  render: (size) => <DinoArt id={d.id} className="rounded-xl" style={{ width: size, height: size }} />,
  renderShadow: (size) => (
    <DinoArt id={d.id} className="rounded-xl" style={{ width: size, height: size, ...SCENE_SHADOW }} />
  ),
}));

const SEA_FRIENDS: CatchKind[] = ["shark", "whale", "octopus", "crab", "turtle", "puffer", "squid", "lobster", "penguin", "seal", "shrimp", "koi", "goldfish"];

const seaItems: MemoryItem[] = SEA_FRIENDS.map((k) => ({
  id: `sea-${k}`,
  name: getCatchType(k).label,
  render: (size) => <CatchIcon kind={k} size={size} />,
  renderShadow: (size) => silhouette(<CatchIcon kind={k} size={size} />),
}));

const fishSceneItems: MemoryItem[] = FISHES.map((f) => ({
  id: `fish-${f.id}`,
  name: f.name,
  render: (size) => <FishArt id={f.id} className="rounded-xl" style={{ width: size, height: size }} />,
  renderShadow: (size) => (
    <FishArt id={f.id} className="rounded-xl" style={{ width: size, height: size, ...SCENE_SHADOW }} />
  ),
}));

export const MEMORY_LEVELS: MemoryLevel[] = [
  { id: "farm", title: "農場", emoji: "🐄", color: "#8BC34A", iconScale: 0.66, items: animalItems("farm") },
  { id: "zoo", title: "動物園", emoji: "🦁", color: "#FFA726", iconScale: 0.66, items: animalItems("zoo") },
  { id: "dino", title: "恐龍", emoji: "🦖", color: "#66BB6A", iconScale: 0.86, items: dinoItems },
  { id: "sea", title: "海裡的朋友", emoji: "🐳", color: "#29B6F6", iconScale: 0.7, items: seaItems },
  { id: "fish", title: "海底世界", emoji: "🐠", color: "#5C6BC0", iconScale: 0.86, items: fishSceneItems },
  {
    id: "mix",
    title: "大集合",
    emoji: "🌈",
    color: "#EC407A",
    iconScale: 0.66,
    items: [...animalItems("farm"), ...animalItems("zoo"), ...seaItems, ...dinoItems],
  },
];
