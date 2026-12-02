/**
 * 賽車的聲音：用 Web Audio 合成，全部接在自己的子匯流排上，離開或暫停時可以一次靜音。
 */
import { audioManager } from "@/lib/audio/AudioManager";

export interface RaceSound {
  bus: GainNode;
  engine: OscillatorNode;
  engineGain: GainNode;
  /** 連續吃金幣時音越來越高 */
  streak: number;
  lastCoinAt: number;
}

/** 連續吃金幣的音階（五聲音階往上爬） */
const COIN_SCALE = [523.25, 587.33, 659.25, 783.99, 880, 1046.5, 1174.66, 1318.51];

export function createRaceSound(): RaceSound | null {
  const ctx = audioManager.context;
  const bus = audioManager.createMusicBus();
  if (!ctx || !bus) return null;
  const engine = ctx.createOscillator();
  engine.type = "sawtooth";
  engine.frequency.value = 50;
  const filter = ctx.createBiquadFilter();
  filter.type = "lowpass";
  filter.frequency.value = 320;
  const engineGain = ctx.createGain();
  engineGain.gain.value = 0;
  engine.connect(filter);
  filter.connect(engineGain);
  engineGain.connect(bus);
  engine.start();
  return { bus, engine, engineGain, streak: 0, lastCoinAt: 0 };
}

export function disposeRaceSound(snd: RaceSound | null): void {
  if (!snd) return;
  try {
    snd.engine.stop();
  } catch {
    // 已經停了
  }
  snd.bus.disconnect();
}

/** 引擎聲跟著速度變高；ratio 0～1.5，on 為 false 時安靜下來 */
export function setEngine(snd: RaceSound | null, ratio: number, on: boolean): void {
  const ctx = audioManager.context;
  if (!snd || !ctx) return;
  const t = ctx.currentTime;
  snd.engine.frequency.setTargetAtTime(48 + ratio * 46, t, 0.08);
  snd.engineGain.gain.setTargetAtTime(on ? 0.022 + ratio * 0.014 : 0, t, 0.1);
}

function tones(snd: RaceSound | null, freqs: readonly number[], step: number, dur: number): void {
  const ctx = audioManager.context;
  if (!snd || !ctx || ctx.state !== "running") return;
  freqs.forEach((f, i) => audioManager.scheduleNote(snd.bus, f, ctx.currentTime + 0.01 + i * step, dur));
}

/** 滑音：撞到時的「咚」、打滑的「咻」 */
function sweep(snd: RaceSound | null, type: OscillatorType, from: number, to: number, dur: number, vol: number): void {
  const ctx = audioManager.context;
  if (!snd || !ctx || ctx.state !== "running") return;
  const t = ctx.currentTime;
  const osc = ctx.createOscillator();
  const env = ctx.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(from, t);
  osc.frequency.exponentialRampToValueAtTime(to, t + dur);
  env.gain.setValueAtTime(vol, t);
  env.gain.exponentialRampToValueAtTime(0.001, t + dur);
  osc.connect(env);
  env.connect(snd.bus);
  osc.start(t);
  osc.stop(t + dur + 0.02);
}

export function playCoin(snd: RaceSound | null): void {
  const ctx = audioManager.context;
  if (!snd || !ctx) return;
  const now = ctx.currentTime;
  snd.streak = now - snd.lastCoinAt < 0.9 ? Math.min(snd.streak + 1, COIN_SCALE.length - 1) : 0;
  snd.lastCoinAt = now;
  tones(snd, [COIN_SCALE[snd.streak]], 0, 0.12);
}

/** 撞到東西：軟軟的「咚」，不用刺耳的錯誤音 */
export function playBonk(snd: RaceSound | null): void {
  sweep(snd, "sine", 260, 110, 0.22, 0.22);
}

export function playSlip(snd: RaceSound | null): void {
  sweep(snd, "triangle", 420, 880, 0.35, 0.09);
}

export function playSmash(snd: RaceSound | null): void {
  sweep(snd, "square", 300, 90, 0.14, 0.07);
  tones(snd, [880, 1174.66], 0.06, 0.1);
}

export function playPower(snd: RaceSound | null, kind: "magnet" | "shield" | "boost" | "heart"): void {
  if (kind === "magnet") tones(snd, [392, 523.25, 659.25], 0.07, 0.14);
  else if (kind === "shield") tones(snd, [523.25, 659.25, 783.99], 0.07, 0.16);
  else if (kind === "boost") tones(snd, [523.25, 659.25, 783.99, 1046.5], 0.05, 0.14);
  else tones(snd, [659.25, 880], 0.1, 0.2);
}

export function playPowerEnd(snd: RaceSound | null): void {
  tones(snd, [659.25, 523.25], 0.08, 0.1);
}

export function playFinish(snd: RaceSound | null): void {
  tones(snd, [523.25, 659.25, 783.99, 1046.5, 783.99, 1046.5], 0.13, 0.22);
}

/** 要休息了：輕輕往下的兩個音，不是失敗的聲音 */
export function playRest(snd: RaceSound | null): void {
  tones(snd, [523.25, 440, 392], 0.18, 0.3);
}

export function playUnlock(snd: RaceSound | null): void {
  tones(snd, [659.25, 783.99, 1046.5, 1318.51], 0.09, 0.2);
}
