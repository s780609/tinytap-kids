/**
 * 躲貓貓：藏身處、場景主題、輪流躲起來的動物與驚喜（純函式，方便測試）。
 * 每個場景從自己的藏身處挑 4 個；動物的圖在 components/svg/animals（name 對應 AnimalInfo.name）。
 * 動物清單 HIDERS 也給擦窗戶、敲敲蛋用。
 */

export type SpotKind =
  | "bush"
  | "door"
  | "box"
  | "curtain"
  | "blanket"
  | "umbrella"
  | "rock"
  | "window"
  | "leaf"
  | "basket"
  | "shell"
  | "castle"
  | "bucket";

export interface Spot {
  kind: SpotKind;
  label: string;
}

export const SPOTS: Spot[] = [
  { kind: "bush", label: "草叢" },
  { kind: "door", label: "門" },
  { kind: "box", label: "禮物盒" },
  { kind: "curtain", label: "窗簾" },
  { kind: "blanket", label: "棉被" },
  { kind: "umbrella", label: "雨傘" },
  { kind: "rock", label: "大石頭" },
  { kind: "window", label: "窗戶" },
  { kind: "leaf", label: "大葉子" },
  { kind: "basket", label: "野餐籃" },
  { kind: "shell", label: "大貝殼" },
  { kind: "castle", label: "沙堡" },
  { kind: "bucket", label: "小水桶" },
];

/** 畫面上同時有幾個藏身處 */
export const SPOT_COUNT = 4;

export interface Hider {
  /** 對應 components/svg/animals 的 AnimalInfo.name */
  name: string;
  label: string;
  /** 叫聲；沒有的就唸名字 */
  sound?: string;
}

const S = (n: string) => `/sounds/animals/${n}.mp3`;

export const HIDERS: Hider[] = [
  { name: "cat", label: "貓咪", sound: S("cat") },
  { name: "dog", label: "小狗", sound: S("dog") },
  { name: "cow", label: "乳牛", sound: S("cow") },
  { name: "duck", label: "鴨子", sound: S("duck") },
  { name: "lion", label: "獅子", sound: S("lion") },
  { name: "elephant", label: "大象", sound: S("elephant") },
  { name: "pig", label: "小豬" },
  { name: "rabbit", label: "兔子" },
  { name: "chicken", label: "母雞" },
  { name: "sheep", label: "綿羊" },
  { name: "monkey", label: "猴子" },
  { name: "panda", label: "熊貓" },
  { name: "giraffe", label: "長頸鹿" },
  { name: "zebra", label: "斑馬" },
  { name: "tiger", label: "老虎" },
  { name: "bear", label: "熊" },
  { name: "horse", label: "小馬" },
  { name: "goat", label: "山羊" },
  { name: "mouse", label: "老鼠" },
  { name: "turkey", label: "火雞" },
  { name: "hippo", label: "河馬" },
  { name: "koala", label: "無尾熊" },
  { name: "fox", label: "狐狸" },
  { name: "crocodile", label: "鱷魚" },
];

/** 從沒被排除的動物裡隨機挑一隻；全部都被排除時就從全部裡挑 */
export function pickHider(exclude: number[], rand: () => number = Math.random): number {
  const pool = HIDERS.map((_, i) => i).filter((i) => !exclude.includes(i));
  const from = pool.length > 0 ? pool : HIDERS.map((_, i) => i);
  return from[Math.floor(rand() * from.length)];
}

/** 開場每個藏身處各放一隻不同的動物 */
export function initialHiders(count: number, rand: () => number = Math.random): number[] {
  const hiders: number[] = [];
  for (let i = 0; i < count; i++) hiders.push(pickHider(hiders, rand));
  return hiders;
}

/** 隨機挑 count 個不同的藏身處（SPOTS 的編號）；給了 previous 就盡量換成不一樣的 */
export function pickSpots(count = SPOT_COUNT, rand: () => number = Math.random, previous: number[] = []): number[] {
  const all = SPOTS.map((_, i) => i);
  const fresh = all.filter((i) => !previous.includes(i));
  const pool = fresh.length >= count ? fresh : all;
  const out = [...pool];
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(rand() * (i + 1));
    [out[i], out[j]] = [out[j], out[i]];
  }
  return out.slice(0, count);
}

// ---------- 場景主題 ----------

export type ThemeId = "room" | "garden" | "beach";

export interface Theme {
  id: ThemeId;
  label: string;
  /** 這個場景會出現的藏身處 */
  spots: SpotKind[];
}

export const THEMES: Theme[] = [
  { id: "room", label: "房間", spots: ["door", "box", "curtain", "blanket", "window"] },
  { id: "garden", label: "花園", spots: ["bush", "rock", "leaf", "basket", "window"] },
  { id: "beach", label: "海邊", spots: ["umbrella", "shell", "castle", "bucket", "rock"] },
];

/** 場景照順序輪替 */
export function nextTheme(current: number): number {
  return (current + 1) % THEMES.length;
}

/** 從場景自己的藏身處隨機挑 count 個（回傳 SPOTS 的編號，不重複） */
export function pickThemeSpots(theme: number, count = SPOT_COUNT, rand: () => number = Math.random): number[] {
  const kinds = THEMES[theme % THEMES.length].spots;
  const out = kinds.map((k) => SPOTS.findIndex((s) => s.kind === k));
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(rand() * (i + 1));
    [out[i], out[j]] = [out[j], out[i]];
  }
  return out.slice(0, count);
}

// ---------- 驚喜 ----------

/** pair：帶一個朋友；family：媽媽帶寶寶；hat：戴帽子 */
export type Surprise = "none" | "pair" | "family" | "hat";

export const SURPRISES: Exclude<Surprise, "none">[] = ["pair", "family", "hat"];

export type HatKind = "party" | "crown" | "bow" | "straw";

export const HATS: HatKind[] = ["party", "crown", "bow", "straw"];

/** 躲在一個藏身處裡的是誰 */
export interface Occupant {
  hider: number;
  surprise: Surprise;
  /** pair 的朋友（HIDERS 的編號）；其他時候是 -1 */
  friend: number;
  /** hat 戴哪一頂（HATS 的編號）；其他時候是 -1 */
  hat: number;
}

/**
 * 距離上次驚喜過了幾隻之後，這次出現驚喜的機率。
 * 不會連續兩次，最慢第四隻一定有，寶寶玩一下就看得到。
 */
export function surpriseChance(sinceSurprise: number): number {
  if (sinceSurprise <= 0) return 0;
  if (sinceSurprise >= 3) return 1;
  return sinceSurprise === 1 ? 0.3 : 0.6;
}

/** 挑下一個躲起來的動物（不跟 exclude 重複），並決定有沒有驚喜 */
export function pickOccupant(exclude: number[], sinceSurprise: number, rand: () => number = Math.random): Occupant {
  const hider = pickHider(exclude, rand);
  const plain: Occupant = { hider, surprise: "none", friend: -1, hat: -1 };
  if (rand() >= surpriseChance(sinceSurprise)) return plain;
  const surprise = SURPRISES[Math.floor(rand() * SURPRISES.length)];
  if (surprise === "pair") return { ...plain, surprise, friend: pickHider([...exclude, hider], rand) };
  if (surprise === "hat") return { ...plain, surprise, hat: Math.floor(rand() * HATS.length) };
  return { ...plain, surprise };
}

/** 會出現在畫面上的動物（pair 有兩隻），排除重複時用 */
export function occupantHiders(o: Occupant): number[] {
  return o.friend >= 0 ? [o.hider, o.friend] : [o.hider];
}

// ---------- 偷看提示與找到全部 ----------

/**
 * 挑一個完全關著的藏身處讓動物偷偷探頭：先挑這一輪還沒找到的，
 * 盡量不要跟上次同一個；沒有關著的就回傳 -1。
 */
export function pickPeek(closed: boolean[], found: boolean[], last: number, rand: () => number = Math.random): number {
  const all = closed.map((c, i) => (c ? i : -1)).filter((i) => i >= 0);
  if (all.length === 0) return -1;
  const fresh = all.filter((i) => !found[i]);
  const pool = fresh.length > 0 ? fresh : all;
  const other = pool.filter((i) => i !== last);
  const from = other.length > 0 ? other : pool;
  return from[Math.floor(rand() * from.length)];
}

/** 這一輪的藏身處是不是都找過了 */
export function foundAll(found: boolean[]): boolean {
  return found.length > 0 && found.every(Boolean);
}
