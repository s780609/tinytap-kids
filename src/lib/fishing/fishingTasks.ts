/**
 * 小任務卡：「釣 3 隻螃蟹」、「撿 2 個垃圾」，順便練習數數。
 * 完成幾個任務之後還會出「釣一條大魚」、「釣三種不同的魚」。
 */

import { CATCH_TYPES, getCatchType, type CatchKind, type CatchType } from "./fishingLogic.ts";
import { isBig } from "./fishSize.ts";

/** 任務目標：某一種魚、任何垃圾、任何一條大魚（big）、幾種不同的魚（variety） */
export type TaskTarget = CatchKind | "junk" | "big" | "variety";

/** 一開始就會出的任務目標：某一種魚或垃圾 */
export type BasicTarget = CatchKind | "junk";

export interface FishingTask {
  target: TaskTarget;
  need: number;
  got: number;
  /** 「不同的魚」任務已經釣到哪幾種 */
  seen?: CatchKind[];
}

/** 完成幾個任務（幾顆星星）之後才會出比較難的任務 */
export const SPECIAL_TASKS_FROM = 2;
/** 出比較難的任務的機率 */
export const SPECIAL_TASK_CHANCE = 0.35;

const NUMBER_WORDS = ["零", "一", "兩", "三", "四", "五"];

/** 可以當任務目標的魚：一般魚（稀有的太難遇到） */
export const TASK_FISH: CatchKind[] = CATCH_TYPES.filter((c) => !c.isJunk && !c.isRare).map(
  (c) => c.kind
);

/**
 * 出一個新任務。pondKinds 是池裡現在有的種類，優先從裡面挑，保證釣得到；
 * available 是這個天氣會出現的魚（給了就只出這些），不會跟上一個任務一樣。
 */
export function createTask(
  pondKinds: CatchKind[],
  rand: () => number = Math.random,
  previous?: TaskTarget,
  available?: readonly CatchKind[]
): FishingTask & { target: BasicTarget } {
  const possible = available ? TASK_FISH.filter((k) => available.includes(k)) : TASK_FISH;
  const inPond = possible.filter((k) => pondKinds.includes(k));
  const fishPool = inPond.length > 0 ? inPond : possible;
  const targets = ([...fishPool, "junk"] as BasicTarget[]).filter((t) => t !== previous);
  const target = targets[Math.min(targets.length - 1, Math.floor(rand() * targets.length))];
  // 要捲很多圈的大魚最多只要兩條，不然太累
  const maxNeed = target !== "junk" && getCatchType(target).reelTurns >= 5 ? 2 : 3;
  const need = 1 + Math.floor(rand() * maxNeed);
  return { target, need, got: 0 };
}

export interface TaskOptions {
  /** 池裡現在有的種類 */
  pondKinds: CatchKind[];
  rand?: () => number;
  previous?: TaskTarget;
  /** 這個天氣會出現的魚 */
  available?: readonly CatchKind[];
  /** 已經完成幾個任務 */
  stars: number;
  /** 池裡現在有沒有大魚（有才會出「釣大魚」） */
  bigInPond: boolean;
}

/**
 * 依進度出任務：一開始只有「釣幾隻某種魚」和「撿垃圾」；
 * 完成 SPECIAL_TASKS_FROM 個之後，偶爾會出「釣大魚」或「釣幾種不同的魚」。
 */
export function createTaskFor(opts: TaskOptions): FishingTask {
  const rand = opts.rand ?? Math.random;
  if (opts.stars >= SPECIAL_TASKS_FROM && rand() < SPECIAL_TASK_CHANCE) {
    const specials: TaskTarget[] = [];
    if (opts.bigInPond && opts.previous !== "big") specials.push("big");
    if (opts.previous !== "variety") specials.push("variety");
    const target = specials[Math.min(specials.length - 1, Math.floor(rand() * specials.length))];
    if (target === "big") return { target, need: 1 + Math.floor(rand() * 2), got: 0 };
    if (target === "variety") return { target, need: 2 + Math.floor(rand() * 2), got: 0, seen: [] };
  }
  return createTask(opts.pondKinds, rand, opts.previous, opts.available);
}

/** 這一種算不算任務要的（「大魚」、「不同的魚」只看是不是魚，大小和有沒有重複要用 applyCatchInfo） */
export function taskMatches(target: TaskTarget, kind: CatchKind): boolean {
  const type = getCatchType(kind);
  if (target === "junk") return type.isJunk;
  if (target === "big" || target === "variety") return !type.isJunk && kind !== "treasure";
  return target === kind;
}

/** 釣到一隻：符合任務就 +1（不超過 need） */
export function applyCatch(task: FishingTask, kind: CatchKind): FishingTask {
  return applyCatchInfo(task, { kind });
}

/** 釣到一隻（知道體長）：大魚任務要夠大才算，不同的魚任務同一種只算一次 */
export function applyCatchInfo(task: FishingTask, caught: { kind: CatchKind; cm?: number }): FishingTask {
  if (!taskMatches(task.target, caught.kind) || task.got >= task.need) return task;
  if (task.target === "big" && !isBig(caught.kind, caught.cm)) return task;
  if (task.target === "variety") {
    const seen = task.seen ?? [];
    if (seen.includes(caught.kind)) return task;
    return { ...task, got: task.got + 1, seen: [...seen, caught.kind] };
  }
  return { ...task, got: task.got + 1 };
}

/** 換天氣後這個任務還做得到嗎（要的魚在新天氣會出現，或是不限種類的任務） */
export function taskPossible(task: FishingTask, available: readonly CatchKind[]): boolean {
  if (task.target === "junk" || task.target === "big" || task.target === "variety") return true;
  return available.includes(task.target);
}

/** 任務要的是大魚：新游進來的魚比較容易是大的 */
export function taskWantsBig(task: FishingTask | null): boolean {
  return !!task && task.target === "big" && !isTaskDone(task);
}

export function isTaskDone(task: FishingTask): boolean {
  return task.got >= task.need;
}

/** 任務目標的圖示：魚就是牠的 emoji，垃圾用 🗑️ */
export function taskEmoji(target: TaskTarget): string {
  if (target === "junk") return "🗑️";
  return target === "big" || target === "variety" ? "🐟" : getCatchType(target).emoji;
}

/** 生成時偏好任務要的種類（大魚任務不挑種類；不同的魚任務偏好還沒釣過的一般魚） */
export function taskFavor(task: FishingTask | null): ((c: CatchType) => boolean) | undefined {
  if (!task || isTaskDone(task) || task.target === "big") return undefined;
  if (task.target === "variety") {
    const seen = task.seen ?? [];
    return (c) => !c.isJunk && !c.isRare && !seen.includes(c.kind);
  }
  return (c) => (task.target === "junk" ? c.isJunk : c.kind === task.target);
}

/** 任務的說法，例如「釣兩隻螃蟹」、「撿一個垃圾」、「釣一條大魚」 */
export function taskText(task: FishingTask): string {
  const n = NUMBER_WORDS[task.need] ?? String(task.need);
  if (task.target === "junk") return `撿${n}個垃圾`;
  if (task.target === "big") return `釣${n}條大魚`;
  if (task.target === "variety") return `釣${n}種不同的魚`;
  const type = getCatchType(task.target);
  return `釣${n}${type.unit}${type.label}`;
}
