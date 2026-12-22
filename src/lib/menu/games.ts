/**
 * 遊戲選單：四個模式與每個模式裡的遊戲（首頁和各模式頁共用同一份）。
 * 封面圖在 components/ui/GameCover.tsx（用 path 對應）。
 */

export type GameMode = "sisters" | "baby" | "toddler" | "retro";

export interface ModeInfo {
  id: GameMode;
  label: string;
  /** 適合年齡 */
  age: string;
}

export const MODES: ModeInfo[] = [
  { id: "sisters", label: "姊妹", age: "2～4 歲" },
  { id: "baby", label: "寶寶", age: "1 歲" },
  { id: "toddler", label: "幼兒", age: "3 歲" },
  { id: "retro", label: "懷舊", age: "大小孩" },
];

export interface GameInfo {
  mode: GameMode;
  path: string;
  title: string;
  /** 姊妹區：給誰玩的 */
  who?: Who;
}

/** 妹妹（快 2 歲）、姊姊（快 4 歲）、兩個人一起 */
export type Who = "little" | "big" | "both";

export const WHO: { id: Who; label: string }[] = [
  { id: "little", label: "妹妹" },
  { id: "big", label: "姊姊" },
  { id: "both", label: "一起玩" },
];

const g = (mode: GameMode, slug: string, title: string): GameInfo => ({ mode, path: `/${mode}/${slug}`, title });

export const GAMES: GameInfo[] = [
  { ...g("sisters", "feed", "餵動物"), who: "little" },
  { ...g("sisters", "bath", "洗澎澎"), who: "little" },
  { ...g("sisters", "put", "放進去"), who: "little" },
  { ...g("sisters", "bubbles", "泡泡動物"), who: "little" },
  { ...g("sisters", "stack", "疊高高"), who: "little" },
  { ...g("sisters", "clinic", "動物診所"), who: "big" },
  { ...g("sisters", "dress", "換衣服"), who: "big" },
  { ...g("sisters", "tailor", "小小裁縫"), who: "big" },
  { ...g("sisters", "market", "小小超市"), who: "big" },
  { ...g("sisters", "shadow", "找影子"), who: "big" },
  { ...g("sisters", "party", "生日派對"), who: "both" },
  { ...g("sisters", "garden", "一起種花"), who: "both" },
  { ...g("sisters", "train", "開火車"), who: "both" },
  { ...g("sisters", "sleep", "哄睡覺"), who: "both" },
  g("baby", "balloons", "氣球點點樂"),
  g("baby", "piano", "寶寶鋼琴"),
  g("baby", "animals", "動物鍵盤"),
  g("baby", "peekaboo", "躲貓貓"),
  g("baby", "hatch", "敲敲蛋"),
  g("baby", "wipe", "擦窗戶"),
  g("toddler", "drawing", "畫畫板"),
  g("toddler", "memory", "記憶翻牌"),
  g("toddler", "counting", "數一數"),
  g("toddler", "racing", "賽車"),
  g("toddler", "sand", "玩沙沙"),
  g("toddler", "fishing", "釣魚"),
  g("toddler", "pinball", "太空彈珠台"),
  g("toddler", "night-market", "夜市彈珠台"),
  g("toddler", "rhythm", "動物樂團"),
  g("toddler", "puzzle", "拼圖"),
  g("toddler", "kitchen", "小小廚房"),
  g("retro", "tank", "坦克大戰"),
  g("retro", "pacman", "小精靈"),
  g("retro", "raiden", "復古雷電"),
  g("retro", "city", "城市狂飆"),
];

export function gamesOf(mode: GameMode): GameInfo[] {
  return GAMES.filter((x) => x.mode === mode);
}

/** 「隨便玩」：從這個模式挑一個，盡量不要跟上次玩的一樣。r 是 0~1 的亂數 */
export function pickRandomGame(mode: GameMode, last: string | null, r: number): GameInfo {
  const all = gamesOf(mode);
  const pool = all.filter((x) => x.path !== last);
  const from = pool.length ? pool : all;
  return from[Math.min(from.length - 1, Math.floor(r * from.length))];
}

export function isGameMode(v: unknown): v is GameMode {
  return MODES.some((m) => m.id === v);
}
