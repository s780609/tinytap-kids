/**
 * 寶寶鋼琴「跟著亮起來的鍵彈」的進度（純函式）。
 * 彈對就往下一個音；彈錯照樣發聲、不扣分，連續彈錯幾次鋼琴會自己幫忙彈那個音，
 * 所以就算整隻手亂拍，歌也會一直往前走。
 */

/** 連續彈錯這麼多次，就幫忙彈出正確的音並往下走 */
export const ASSIST_AFTER = 3;

export interface GuideState {
  /** 這首歌依序要彈的音（MIDI） */
  notes: number[];
  /** 現在等的是第幾個音 */
  index: number;
  /** 這個音已經連續彈錯幾次 */
  misses: number;
}

export interface GuideResult {
  state: GuideState;
  /** 這一下彈對了 */
  hit: boolean;
  /** 彈錯太多次，鋼琴幫忙彈的音（沒有就是 null） */
  assist: number | null;
  /** 整首彈完了 */
  finished: boolean;
}

export function createGuide(notes: number[]): GuideState {
  return { notes, index: 0, misses: 0 };
}

/** 現在該亮哪個鍵；彈完了回 null */
export function guideTarget(state: GuideState): number | null {
  return state.index < state.notes.length ? state.notes[state.index] : null;
}

/** 進度 0～1 */
export function guideProgress(state: GuideState): number {
  return state.notes.length === 0 ? 1 : Math.min(1, state.index / state.notes.length);
}

export function guidePress(state: GuideState, midi: number): GuideResult {
  const target = guideTarget(state);
  if (target === null) return { state, hit: false, assist: null, finished: true };

  if (midi === target) {
    const next = { ...state, index: state.index + 1, misses: 0 };
    return { state: next, hit: true, assist: null, finished: next.index >= next.notes.length };
  }
  if (state.misses + 1 >= ASSIST_AFTER) {
    const next = { ...state, index: state.index + 1, misses: 0 };
    return { state: next, hit: false, assist: target, finished: next.index >= next.notes.length };
  }
  return { state: { ...state, misses: state.misses + 1 }, hit: false, assist: null, finished: false };
}
