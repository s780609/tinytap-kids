/**
 * 魚餌：不同的餌會吸引不同的魚。蚯蚓什麼魚都愛吃（跟原本一樣），
 * 其他的餌要完成任務拿星星才會解鎖。進度存在 localStorage。
 */

import { getCatchType, type CatchKind, type CatchType, type Swimmer } from "./fishingLogic.ts";

export type BaitId = "worm" | "bread" | "fishball" | "magnet" | "star";

export interface Bait {
  id: BaitId;
  label: string;
  /** 誰喜歡這種餌（給小朋友聽的一句話） */
  hint: string;
  /** 喜歡這種餌的種類；null 表示什麼都愛吃 */
  likes: readonly CatchKind[] | null;
  /** 要幾顆星星才解鎖 */
  stars: number;
}

export const BAITS: Bait[] = [
  { id: "worm", label: "蚯蚓", hint: "大家都愛吃蚯蚓", likes: null, stars: 0 },
  {
    id: "bread",
    label: "麵包",
    hint: "鯉魚、烏龜和青蛙喜歡麵包",
    likes: ["koi", "turtle", "frog", "puffer", "shrimp", "crab", "goldfish"],
    stars: 1,
  },
  {
    id: "fishball",
    label: "魚丸",
    hint: "鯊魚、章魚和企鵝喜歡魚丸",
    likes: ["shark", "octopus", "squid", "lobster", "penguin", "seal", "whale"],
    stars: 3,
  },
  {
    id: "magnet",
    label: "磁鐵",
    hint: "磁鐵會吸住垃圾和寶箱",
    likes: ["tire", "boot", "can", "treasure"],
    stars: 5,
  },
  {
    id: "star",
    label: "星星餌",
    hint: "亮晶晶的稀有朋友喜歡星星餌",
    likes: ["goldfish", "whale", "mermaid", "treasure"],
    stars: 8,
  },
];

const BAIT_BY_ID = new Map<BaitId, Bait>(BAITS.map((b) => [b.id, b]));

export function getBait(id: BaitId): Bait {
  return BAIT_BY_ID.get(id) ?? BAITS[0];
}

export function baitLikes(bait: Bait, kind: CatchKind): boolean {
  return bait.likes === null || bait.likes.includes(kind);
}

export function isUnlocked(bait: Bait, stars: number): boolean {
  return stars >= bait.stars;
}

/** 星星從 prev 變成 next 時新解鎖的餌（沒有就是空陣列） */
export function newlyUnlocked(prev: number, next: number): Bait[] {
  return BAITS.filter((b) => b.stars > prev && b.stars <= next);
}

/** 下一個還沒解鎖的餌（全部解鎖了回傳 null） */
export function nextLocked(stars: number): Bait | null {
  return BAITS.find((b) => b.stars > stars) ?? null;
}

/** 喜歡這種餌的魚離鉤子多遠以內會搶著來咬（池塘正規化距離） */
export const LURE_RADIUS = 0.6;

/**
 * 誰來咬餌：喜歡這種餌的魚只要在 LURE_RADIUS 以內就優先（挑最近的一隻），
 * 都沒有就是離鉤子最近的那隻，所以不管用什麼餌一定釣得到東西。
 * 蚯蚓大家都愛吃，結果跟「最近的那隻」一樣。
 */
export function pickBiter(swimmers: readonly Swimmer[], x: number, y: number, bait: Bait): Swimmer | null {
  let liked: Swimmer | null = null;
  let likedD = LURE_RADIUS * LURE_RADIUS;
  let any: Swimmer | null = null;
  let anyD = Infinity;
  for (const s of swimmers) {
    const d = (s.x - x) ** 2 + (s.y - y) ** 2;
    if (d < anyD) {
      anyD = d;
      any = s;
    }
    if (bait.likes !== null && d <= likedD && bait.likes.includes(s.kind)) {
      likedD = d;
      liked = s;
    }
  }
  return liked ?? any;
}

/** 生成新魚時偏好喜歡這種餌的種類（蚯蚓不偏好） */
export function baitFavor(bait: Bait): ((c: CatchType) => boolean) | undefined {
  const likes = bait.likes;
  return likes === null ? undefined : (c) => likes.includes(c.kind);
}

/** 兩個偏好合在一起（任務要的魚，或喜歡這種餌的魚） */
export function eitherFavor(
  a: ((c: CatchType) => boolean) | undefined,
  b: ((c: CatchType) => boolean) | undefined
): ((c: CatchType) => boolean) | undefined {
  if (!a) return b;
  if (!b) return a;
  return (c) => a(c) || b(c);
}

/** 喜歡這種餌的魚的名字（給選餌的畫面用） */
export function baitFans(bait: Bait): CatchKind[] {
  return bait.likes === null ? [] : bait.likes.filter((k) => !getCatchType(k).isJunk);
}

// ---------- 進度（localStorage） ----------

export interface FishingProgress {
  /** 完成過幾個任務（一個任務一顆星星） */
  stars: number;
  /** 現在用的餌 */
  bait: BaitId;
}

const STORAGE_KEY = "tinytap-fishing-progress";

export function emptyProgress(): FishingProgress {
  return { stars: 0, bait: "worm" };
}

/** 把讀進來的資料整理成合法的進度；還沒解鎖的餌改回蚯蚓 */
export function normalizeProgress(parsed: unknown): FishingProgress {
  const p = (parsed && typeof parsed === "object" ? parsed : {}) as Partial<FishingProgress>;
  const stars = typeof p.stars === "number" && Number.isFinite(p.stars) && p.stars > 0 ? Math.floor(p.stars) : 0;
  const bait = BAIT_BY_ID.get(p.bait as BaitId);
  return { stars, bait: bait && isUnlocked(bait, stars) ? bait.id : "worm" };
}

export function loadProgress(): FishingProgress {
  if (typeof window === "undefined") return emptyProgress();
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    return raw ? normalizeProgress(JSON.parse(raw)) : emptyProgress();
  } catch {
    return emptyProgress();
  }
}

export function saveProgress(progress: FishingProgress): void {
  if (typeof window === "undefined") return;
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(progress));
  } catch {
    // localStorage 可能滿了或不能用
  }
}
