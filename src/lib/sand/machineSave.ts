/** 沙子機關的存檔：每一關拿過最多幾顆星，還有自己蓋的機關。壞掉或舊的資料就當成沒存過。 */
import { BOARD_COLS, BOARD_ROWS, BUILD_PLANKS, PART_LIMIT, type MachineParts, type Plank } from "./machine.ts";
import { MACHINE_LEVELS } from "./machineLevels.ts";

const STARS_KEY = "tinytap-sand-machine";
const BUILD_KEY = "tinytap-sand-build";

export type MachineStars = Record<string, number>;
export interface Build {
  parts: MachineParts;
  planks: Plank[];
}

/** 第一次「自己蓋」時的樣子：一個桶子和一條木板，馬上看得到沙在跑 */
export const freshBuild = (): Build => ({
  parts: { hoppers: [{ x: 40 }], buckets: [{ x: 86, y: 140, w: 28, h: 22 }], wheels: [], dyers: [], pads: [], fans: [], portals: [] },
  planks: [{ x1: 28, y1: 56, x2: 74, y2: 82 }],
});

const isObject = (v: unknown): v is Record<string, unknown> => typeof v === "object" && v !== null;
const inside = (v: unknown, hi: number): v is number => typeof v === "number" && v >= 0 && v <= hi;

export function parseStars(raw: string | null): MachineStars {
  const stars: MachineStars = {};
  try {
    const data: unknown = JSON.parse(raw ?? "{}");
    if (!isObject(data)) return stars;
    for (const { id } of MACHINE_LEVELS) {
      const n = data[id];
      if (n === 1 || n === 2 || n === 3) stars[id] = n;
    }
  } catch {
    // 壞掉的存檔當成沒有
  }
  return stars;
}

/** 只留比較好的成績 */
export const withStars = (all: MachineStars, id: string, stars: number): MachineStars => ({
  ...all,
  [id]: Math.max(all[id] ?? 0, stars),
});

export const totalStars = (all: MachineStars) => Object.values(all).reduce((a, b) => a + b, 0);

export function parseBuild(raw: string | null): Build {
  try {
    const data: unknown = JSON.parse(raw ?? "null");
    if (!isObject(data) || !isObject(data.parts) || !Array.isArray(data.planks)) return freshBuild();
    const { hoppers, buckets, wheels, dyers, pads, fans, portals } = data.parts;
    /** 每一項的欄位都要是盤面裡的數字 */
    const list = <T>(v: unknown, keys: string[], limit: number): T[] => {
      if (!Array.isArray(v) || v.length > limit) throw new Error("bad list");
      for (const o of v) {
        if (!isObject(o)) throw new Error("bad item");
        for (const k of keys) {
          const ok = k === "dir" ? o[k] === -1 || o[k] === 0 || o[k] === 1 : inside(o[k], k.startsWith("y") ? BOARD_ROWS : BOARD_COLS);
          if (!ok) throw new Error("bad number");
        }
      }
      return v as T[];
    };
    const build: Build = {
      parts: {
        hoppers: list(hoppers, ["x"], 1),
        buckets: list(buckets, ["x", "y", "w", "h"], PART_LIMIT.bucket),
        wheels: list(wheels, ["x", "y", "r"], PART_LIMIT.wheel),
        dyers: list(dyers, ["x", "y", "w", "dye"], PART_LIMIT.dyer),
        // 後來才有的零件：以前存的機關沒有這幾項
        pads: list(pads ?? [], ["x", "y", "w", "dir"], PART_LIMIT.pad),
        fans: list(fans ?? [], ["x", "y", "dir", "len"], PART_LIMIT.fan),
        portals: list(portals ?? [], ["x", "y", "x2", "y2", "w"], PART_LIMIT.portal),
      },
      planks: list(data.planks, ["x1", "y1", "x2", "y2"], BUILD_PLANKS),
    };
    return build.parts.hoppers.length === 1 ? build : freshBuild();
  } catch {
    return freshBuild();
  }
}

const read = (key: string) => {
  try {
    return localStorage.getItem(key);
  } catch {
    return null;
  }
};
const write = (key: string, value: unknown) => {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // 存不進去（無痕模式、空間滿了）就只是這次不記得
  }
};

export const loadStars = () => parseStars(read(STARS_KEY));
export const saveStars = (stars: MachineStars) => write(STARS_KEY, stars);
export const loadBuild = () => parseBuild(read(BUILD_KEY));
export const saveBuild = (build: Build) => write(BUILD_KEY, build);
