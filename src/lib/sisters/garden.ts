/**
 * 一起種花的規則（純函式）：六個洞，種下去 → 澆水長大 → 開花 → 剪下來插花瓶，滿五朵送給動物。
 * 花園會存起來；隔天再來，每一棵都會自己長大一點。花不會枯，忘了澆水也沒關係。
 */
import { PALS, pick, type PalId } from "./pals.ts";

export const FLOWERS = [
  { id: "sunflower", name: "向日葵" },
  { id: "tulip", name: "鬱金香" },
  { id: "rose", name: "玫瑰花" },
  { id: "daisy", name: "小雛菊" },
  { id: "rainbow", name: "彩虹花" },
  { id: "star", name: "星星花" },
  { id: "heart", name: "愛心花" },
  { id: "candy", name: "糖果花" },
] as const;
export type FlowerId = (typeof FLOWERS)[number]["id"];

/** 種子包：四種看得出來的，一包神秘種子（開花才知道是什麼） */
export const SEEDS = ["sunflower", "tulip", "rose", "daisy", "mystery"] as const;
export type SeedId = (typeof SEEDS)[number];
const SECRETS: readonly FlowerId[] = ["rainbow", "star", "heart", "candy"];

export const PLOTS = 6;
export const VASE = 5;
/** 0 種子、1 發芽、2 花苞、3 開花、4 大花（隔天才會，還有小客人來） */
export const BLOOM = 3;
export const BIG = 4;

export interface Plant {
  flower: FlowerId;
  stage: number;
  /** 這一階段喝了多少水，0～1 */
  water: number;
}
export interface Garden {
  plots: (Plant | null)[];
  vase: FlowerId[];
  /** 送出去幾束，決定下一位來的是誰 */
  gifts: number;
  /** 上次來是哪一天（YYYY-MM-DD，當地時間） */
  day: string;
}

export const newGarden = (): Garden => ({ plots: Array<null>(PLOTS).fill(null), vase: [], gifts: 0, day: "" });

export const flowerName = (id: FlowerId) => FLOWERS.find((f) => f.id === id)?.name ?? "";
export const seedName = (id: SeedId) => (id === "mystery" ? "神秘種子" : flowerName(id));
export const isSecret = (id: FlowerId) => SECRETS.includes(id);
export const blooming = (p: Plant | null | undefined): p is Plant => !!p && p.stage >= BLOOM;
export const thirsty = (p: Plant | null | undefined): p is Plant => !!p && p.stage < BLOOM;
export const vaseFull = (g: Garden) => g.vase.length >= VASE;
export const guest = (g: Garden): PalId => PALS[g.gifts % PALS.length].id;

export function dayOf(d: Date): string {
  const two = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${two(d.getMonth() + 1)}-${two(d.getDate())}`;
}

const setPlot = (g: Garden, i: number, p: Plant | null): Garden => ({ ...g, plots: g.plots.map((x, k) => (k === i ? p : x)) });

export function sow(g: Garden, i: number, seed: SeedId, rand: () => number): Garden {
  if (g.plots[i] !== null) return g;
  return setPlot(g, i, { flower: seed === "mystery" ? pick(SECRETS, rand()) : seed, stage: 0, water: 0 });
}

/** 澆水；喝飽了就長大一階段 */
export function pour(g: Garden, i: number, amount: number): Garden {
  const p = g.plots[i];
  if (!thirsty(p)) return g;
  const water = p.water + amount;
  return setPlot(g, i, water >= 1 ? { ...p, stage: p.stage + 1, water: 0 } : { ...p, water });
}

/** 剪下來插到花瓶；還沒開花或花瓶滿了就不動 */
export function cut(g: Garden, i: number): Garden {
  const p = g.plots[i];
  if (!blooming(p) || vaseFull(g)) return g;
  return { ...setPlot(g, i, null), vase: [...g.vase, p.flower] };
}

/** 滿滿一瓶送給動物 */
export const give = (g: Garden): Garden => (vaseFull(g) ? { ...g, vase: [], gifts: g.gifts + 1 } : g);

/** 換了一天：每一棵都長大一點 */
export function wakeUp(g: Garden, today: string): Garden {
  if (g.day === today) return g;
  if (!g.day) return { ...g, day: today };
  return { ...g, day: today, plots: g.plots.map((p) => (p && p.stage < BIG ? { ...p, stage: p.stage + 1, water: 0 } : p)) };
}

export const GARDEN_KEY = "tinytap-garden";

const isFlower = (id: unknown): id is FlowerId => FLOWERS.some((f) => f.id === id);

/** 存檔壞掉的地方當成空的，其他的花要留著 */
export function parseGarden(raw: unknown): Garden {
  const empty = newGarden();
  if (!raw || typeof raw !== "object") return empty;
  const r = raw as Partial<Record<keyof Garden, unknown>>;
  const plots = Array.isArray(r.plots) ? r.plots : [];
  return {
    plots: empty.plots.map((_, i) => {
      const p = plots[i] as Partial<Plant> | null | undefined;
      if (!p || !isFlower(p.flower) || !Number.isInteger(p.stage)) return null;
      return { flower: p.flower, stage: Math.max(0, Math.min(BIG, p.stage as number)), water: Number.isFinite(p.water) ? Math.max(0, Math.min(0.99, p.water as number)) : 0 };
    }),
    vase: Array.isArray(r.vase) ? r.vase.filter(isFlower).slice(0, VASE) : [],
    gifts: Number.isInteger(r.gifts) && (r.gifts as number) > 0 ? (r.gifts as number) : 0,
    day: typeof r.day === "string" ? r.day : "",
  };
}
