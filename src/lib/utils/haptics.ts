/**
 * 手機震動回饋。強度分三種，各遊戲用同一套，家長設定可以整個關掉。
 * iPhone 的 Safari 不支援，呼叫了也沒事。
 */
const PATTERNS = {
  /** 碰到、選到、放好 */
  tap: 12,
  /** 答對、配對、釣到 */
  success: [18, 40, 28],
  /** 撞到、爆炸 */
  bump: 45,
} as const;

let enabled = true;

export function setHapticsEnabled(on: boolean): void {
  enabled = on;
}

export function buzz(kind: keyof typeof PATTERNS | number | number[] = "tap"): void {
  if (!enabled || typeof navigator === "undefined" || !("vibrate" in navigator)) return;
  const p = typeof kind === "string" ? PATTERNS[kind] : kind;
  navigator.vibrate(typeof p === "number" ? p : [...p]);
}
