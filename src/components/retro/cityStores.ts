import { NEW_SAVE, parseSave } from "@/lib/city/shop";
import { makeStore } from "./store";

/** 城市狂飆存在瀏覽器裡的東西 */

/** 紀錄：計時賽最快幾秒、計程車一次最多載幾位、送完幾次快遞 */
export interface Records {
  race: number;
  taxi: number;
  delivery: number;
}

function parseRecords(raw: string | null): Records {
  try {
    const r = (JSON.parse(raw ?? "{}") ?? {}) as Partial<Records>;
    return { race: Number(r.race) || 0, taxi: Number(r.taxi) || 0, delivery: Number(r.delivery) || 0 };
  } catch {
    return { race: 0, taxi: 0, delivery: 0 };
  }
}

/** 身上最多有過多少錢 */
export const bestStore = makeStore("tinytap-city-best", (raw) => Number(raw) || 0, 0);
export const recordsStore = makeStore("tinytap-city-records", parseRecords, { race: 0, taxi: 0, delivery: 0 });
/** 存款、買過的衣服和車 */
export const saveStore = makeStore("tinytap-city-save", parseSave, NEW_SAVE);
