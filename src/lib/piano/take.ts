/**
 * 寶寶鋼琴的「再聽一次」：記住寶寶剛剛彈了什麼，照原來的節奏彈回來（純函式）。
 * 不用按錄音鍵，隨時都在記；停一陣子再彈就算新的一段。
 */

import type { DemoNote } from "./keyboard.ts";

/** 一段最多記幾個音、幾秒；超過就丟掉最前面的 */
export const TAKE_MAX_NOTES = 60;
export const TAKE_MAX_SECONDS = 20;
/** 停這麼久沒彈，下一個音就是新的一段（秒） */
export const TAKE_PAUSE = 6;
/** 彈回來時兩個音中間最多空多久（秒），不會放到一半安靜好久 */
export const REPLAY_MAX_GAP = 1.2;
/** 最後一個音響多久（秒） */
const LAST_DUR = 0.8;
/** 幾乎同時按下的音（一整隻手）一起響，不要被切成很短 */
const MIN_DUR = 0.18;

export interface TakeNote {
  midi: number;
  /** 按下的時間（秒，用哪個時鐘都可以，只看差多少） */
  at: number;
}

export interface Take {
  notes: TakeNote[];
  /** 已經放過給寶寶聽了：再彈就開始新的一段 */
  heard: boolean;
}

export const EMPTY_TAKE: Take = { notes: [], heard: false };

export function recordNote(take: Take, midi: number, at: number): Take {
  const last = take.notes[take.notes.length - 1];
  const fresh = !last || take.heard || at - last.at > TAKE_PAUSE;
  const notes = [...(fresh ? [] : take.notes), { midi, at }];
  return { notes: notes.filter((n) => at - n.at <= TAKE_MAX_SECONDS).slice(-TAKE_MAX_NOTES), heard: false };
}

/** 放過一次了（同一段可以一直重聽，但再彈就是新的） */
export function markHeard(take: Take): Take {
  return { ...take, heard: true };
}

/** 換成自動彈奏的時間表：第一個音從 0 開始，每個音響到下一個音為止 */
export function replayNotes(take: Take): DemoNote[] {
  let time = 0;
  return take.notes.map((n, i) => {
    if (i > 0) time += Math.min(REPLAY_MAX_GAP, Math.max(0, n.at - take.notes[i - 1].at));
    const next = take.notes[i + 1];
    const gap = next ? Math.min(REPLAY_MAX_GAP, next.at - n.at) : LAST_DUR;
    return { midi: n.midi, time, duration: Math.max(MIN_DUR, gap) };
  });
}
