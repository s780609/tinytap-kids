/**
 * 動物診所的規則（純函式）：每種狀況有固定的步驟，拿對工具放到身上大概的位置就過；
 * 拿錯、放在外面都只是沒反應，不扣分也沒有時限。
 */
import { CHEST, FOREHEAD, MOUTH, PALS, TUMMY, pick, type PalId, type Pt } from "./pals.ts";

export const TOOLS = [
  { id: "swab", name: "棉花棒" },
  { id: "stetho", name: "聽診器" },
  { id: "thermo", name: "體溫計" },
  { id: "ice", name: "冰袋" },
  { id: "spoon", name: "藥水" },
  { id: "lens", name: "放大鏡" },
] as const;

export type ToolId = (typeof TOOLS)[number]["id"];
export type StepId = ToolId | "bandaid";
export type CaseId = "fall" | "fever" | "cough" | "tummy";

export interface CaseInfo {
  /** 動物說哪裡不舒服 */
  says: string;
  steps: StepId[];
}

export const CASES: Record<CaseId, CaseInfo> = {
  fall: { says: "我跌倒了，好痛喔", steps: ["swab", "bandaid"] },
  fever: { says: "我的頭好熱喔", steps: ["thermo", "ice", "spoon"] },
  cough: { says: "咳咳，我一直咳嗽", steps: ["stetho", "thermo", "spoon"] },
  tummy: { says: "我的肚子好痛喔", steps: ["stetho", "lens", "spoon"] },
};

/** 每一步要做什麼（唸出來，也寫在上面） */
export const STEP_SAYS: Record<StepId, string> = {
  swab: "用棉花棒擦乾淨",
  bandaid: "選一個貼上去",
  stetho: "用聽診器聽一聽",
  thermo: "用體溫計量一量",
  ice: "放冰袋，涼一涼",
  spoon: "張開嘴巴，喝藥水",
  lens: "用放大鏡看肚子",
};

/** 跌倒的傷口位置：頭、手、膝蓋 */
export const WOUNDS: Pt[] = [
  { x: 128, y: 44 },
  { x: 40, y: 172 },
  { x: 126, y: 214 },
];
/** 肚子裡的細菌（一隻一隻點掉） */
export const GERMS = 5;
/** 離目標多近就會吸過去（角色圖的座標，圖寬 200） */
export const SNAP = 62;

export interface Patient {
  pal: PalId;
  sick: CaseId;
}

export interface Exam extends Patient {
  /** 做到第幾步 */
  step: number;
  /** 這一步已經處理好的地方（傷口、細菌的編號） */
  done: number[];
}

type Rand = () => number;

export const startExam = (p: Patient): Exam => ({ ...p, step: 0, done: [] });

/** 現在該做哪一步；全部做完是 null */
export const currentStep = (e: Exam): StepId | null => CASES[e.sick].steps[e.step] ?? null;

/** 這一步要處理幾個地方 */
export function spotsOf(step: StepId): number {
  if (step === "swab" || step === "bandaid") return WOUNDS.length;
  return step === "lens" ? GERMS : 1;
}

/** 這一步的工具要放哪裡：傷口有好幾個，其他只有一個 */
export function targetsOf(e: Exam): { spot: number; at: Pt }[] {
  const step = currentStep(e);
  switch (step) {
    case null:
      return [];
    case "swab":
    case "bandaid":
      return WOUNDS.map((at, spot) => ({ spot, at })).filter((t) => !e.done.includes(t.spot));
    case "stetho":
      return [{ spot: 0, at: e.sick === "tummy" ? TUMMY : CHEST }];
    case "lens":
      return [{ spot: 0, at: TUMMY }];
    case "spoon":
      return [{ spot: 0, at: MOUTH }];
    default:
      return [{ spot: 0, at: FOREHEAD }];
  }
}

/**
 * 把工具放在 at（角色圖的座標；null 是只點了一下，直接用在下一個地方）。
 * wrong：現在不是用這個；hit：吸到哪個地方，null 是離身體太遠。
 */
export function tryTool(e: Exam, tool: StepId, at: Pt | null): { wrong: boolean; hit: { spot: number; at: Pt } | null } {
  if (currentStep(e) !== tool) return { wrong: true, hit: null };
  const targets = targetsOf(e);
  if (!at) return { wrong: false, hit: targets[0] ?? null };
  let hit: (typeof targets)[number] | null = null;
  let best = SNAP;
  for (const t of targets) {
    const d = Math.hypot(t.at.x - at.x, t.at.y - at.y);
    if (d <= best) {
      best = d;
      hit = t;
    }
  }
  return { wrong: false, hit };
}

/** 處理好一個地方；這一步都好了就到下一步。重複處理同一個地方不變 */
export function advance(e: Exam, spot = 0): Exam {
  const step = currentStep(e);
  if (!step || e.done.includes(spot)) return e;
  const done = [...e.done, spot];
  return done.length >= spotsOf(step) ? { ...e, step: e.step + 1, done: [] } : { ...e, done };
}

const CASE_IDS = Object.keys(CASES) as CaseId[];

/** 找一個動物、狀況都跟旁邊不一樣的病人；not 是剛看好的那一位 */
function newPatient(others: Patient[], not: Patient | null, rand: Rand): Patient {
  const pal = pick(PALS.filter((p) => p.id !== not?.pal && !others.some((o) => o.pal === p.id)), rand()).id;
  const sick = pick(CASE_IDS.filter((c) => c !== not?.sick && !others.some((o) => o.sick === c)), rand());
  // 四種狀況裡旁邊佔了兩種、剛看好的佔一種，至少還剩一種
  return { pal, sick };
}

/** 候診室的三位病人 */
export function waitingRoom(rand: Rand): Patient[] {
  const room: Patient[] = [];
  while (room.length < 3) room.push(newPatient(room, null, rand));
  return room;
}

/** 第 i 位看好了，換一位新的坐下 */
export function nextPatient(room: Patient[], i: number, rand: Rand): Patient[] {
  const others = room.filter((_, j) => j !== i);
  return room.map((p, j) => (j === i ? newPatient(others, p, rand) : p));
}
