/**
 * 小精靈新增的音效（道具、獎勵關）：Web Audio 方波 / 三角波合成，旋律全部原創。
 * 接在 audioManager 的子匯流排上，跟著主音量走。
 */
import { audioManager } from "@/lib/audio/AudioManager";

type Note = [freq: number, at: number, dur: number];

function play(notes: Note[], type: OscillatorType, vol: number): void {
  const ctx = audioManager.context;
  if (!ctx || ctx.state !== "running") return;
  const bus = audioManager.createMusicBus();
  if (!bus) return;
  bus.gain.value = vol;
  const t0 = ctx.currentTime + 0.01;
  let end = 0;
  for (const [freq, at, dur] of notes) {
    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.type = type;
    osc.frequency.value = freq;
    const t = t0 + at;
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(1, t + 0.008);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    osc.connect(g);
    g.connect(bus);
    osc.start(t);
    osc.stop(t + dur + 0.02);
    end = Math.max(end, at + dur);
  }
  setTimeout(() => bus.disconnect(), (end + 0.2) * 1000);
}

/** 音名 → 頻率（A4 = 440，n = 距離 A4 幾個半音） */
const hz = (n: number) => 440 * 2 ** (n / 12);

export const pacSfx = {
  /** 道具出現：兩聲叮咚 */
  itemAppear() {
    play(
      [
        [hz(7), 0, 0.09],
        [hz(14), 0.1, 0.14],
      ],
      "square",
      0.12
    );
  },
  /** 吃到道具：往上跑的琶音 */
  itemGet() {
    play(
      [0, 4, 7, 12, 16].map((n, i): Note => [hz(n + 3), i * 0.045, 0.08]),
      "square",
      0.12
    );
  },
  /** 道具效果結束：往下兩聲 */
  powerEnd() {
    play(
      [
        [hz(10), 0, 0.1],
        [hz(3), 0.1, 0.16],
      ],
      "triangle",
      0.25
    );
  },
  /** 獎勵關收到星星：高音叮（兩種音高輪流） */
  star(high: boolean) {
    play([[hz(high ? 22 : 19), 0, 0.07]], "triangle", 0.28);
  },
  bigStar() {
    play(
      [12, 19, 24, 28].map((n, i): Note => [hz(n), i * 0.04, 0.1]),
      "triangle",
      0.3
    );
  },
  /** 獎勵關開場 */
  bonusStart() {
    const tune = [7, 11, 14, 19, 16, 19, 23];
    play(
      tune.map((n, i): Note => [hz(n), i * 0.11, i === tune.length - 1 ? 0.35 : 0.1]),
      "square",
      0.1
    );
  },
  /** 獎勵關結束：全收是長一點的上行，沒全收是短短兩聲 */
  bonusEnd(perfect: boolean) {
    const tune = perfect ? [12, 16, 19, 24, 19, 24, 28] : [7, 4];
    play(
      tune.map((n, i): Note => [hz(n), i * 0.12, i === tune.length - 1 ? 0.4 : 0.11]),
      "square",
      0.1
    );
  },
};
