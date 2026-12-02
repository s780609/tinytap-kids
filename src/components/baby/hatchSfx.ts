import type { VoiceRecipe } from "@/lib/piano/voices";
import type { DinoKind } from "@/lib/hatch/hatch";
import { VoiceBus, withAudio } from "./babyAudio";
import { allowSound } from "./babySfx";

/**
 * 敲敲蛋自己的合成音：小恐龍「嗷～」的叫聲（短短的、可愛不嚇人）。
 * 走寶寶模式共用的 VoiceBus，同時最多幾個聲音，整隻手拍下去也不會爆音。
 */

const ROAR: VoiceRecipe = {
  octave: 0,
  level: 1.3,
  syllables: [
    {
      at: 0,
      dur: 0.38,
      wave: "sawtooth",
      pitch: [1, 0.66],
      gain: 0.3,
      attack: 0.03,
      shape: "hold",
      vibrato: [16, 0.04],
      filter: { type: "lowpass", freq: 1500, q: 5 },
    },
    {
      at: 0,
      dur: 0.38,
      wave: "triangle",
      pitch: [2, 1.35],
      gain: 0.12,
      attack: 0.03,
      shape: "hold",
    },
    {
      at: 0,
      dur: 0.22,
      wave: "noise",
      pitch: [1, 1],
      gain: 0.08,
      shape: "exp",
      filter: { type: "bandpass", freq: 1100, q: 1.5 },
    },
  ],
};

/** 每種恐龍叫的音高（midi）：大隻的低一點 */
const ROAR_PITCH: Record<DinoKind, number> = {
  longneck: 50,
  triceratops: 55,
  rex: 58,
  stego: 62,
};

let bus: VoiceBus | null = null;

export function dinoRoar(kind: DinoKind): void {
  if (!allowSound("dino-roar", 450)) return;
  withAudio(() => {
    bus ??= new VoiceBus(4, 0.75);
    bus.play(ROAR, ROAR_PITCH[kind]);
  });
}
