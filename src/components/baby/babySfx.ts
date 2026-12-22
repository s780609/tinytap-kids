import { audioManager } from "@/lib/audio/AudioManager";

/**
 * 躲貓貓、敲敲蛋、擦窗戶自己合成的小音效（Web Audio，不用音檔）。
 * 全部接到同一條匯流排，前面掛壓縮器；每種聲音有最短間隔，
 * 寶寶整個手掌拍下去或多指一起擦也不會疊在一起爆音。
 */

let bus: GainNode | null = null;
let busCtx: AudioContext | null = null;
let noise: AudioBuffer | null = null;
const lastAt = new Map<string, number>();

function getBus(): { ctx: AudioContext; out: AudioNode } | null {
  audioManager.init();
  const ctx = audioManager.context;
  if (!ctx) return null;
  if (ctx.state === "suspended") ctx.resume().catch(() => {});
  if (!bus || busCtx !== ctx) {
    const master = audioManager.createMusicBus();
    if (!master) return null;
    const comp = ctx.createDynamicsCompressor();
    comp.threshold.value = -18;
    comp.ratio.value = 8;
    comp.attack.value = 0.003;
    comp.release.value = 0.15;
    comp.connect(master);
    bus = ctx.createGain();
    bus.gain.value = 0.9;
    bus.connect(comp);
    busCtx = ctx;
    noise = null;
  }
  return { ctx, out: bus };
}

/** 同一種聲音在 gapMs 內只響一次 */
export function allowSound(key: string, gapMs: number): boolean {
  const now = performance.now();
  if (now - (lastAt.get(key) ?? -Infinity) < gapMs) return false;
  lastAt.set(key, now);
  return true;
}

function noiseBuffer(ctx: AudioContext): AudioBuffer {
  if (!noise) {
    noise = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate);
    const data = noise.getChannelData(0);
    for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
  }
  return noise;
}

export interface ToneOpts {
  type?: OscillatorType;
  from: number;
  to?: number;
  at?: number;
  dur: number;
  vol?: number;
}

export function tone(ctx: AudioContext, out: AudioNode, o: ToneOpts) {
  const t = ctx.currentTime + (o.at ?? 0);
  const osc = ctx.createOscillator();
  const env = ctx.createGain();
  osc.type = o.type ?? "sine";
  osc.frequency.setValueAtTime(o.from, t);
  if (o.to) osc.frequency.exponentialRampToValueAtTime(o.to, t + o.dur);
  env.gain.setValueAtTime(0.0001, t);
  env.gain.exponentialRampToValueAtTime(o.vol ?? 0.25, t + 0.012);
  env.gain.exponentialRampToValueAtTime(0.0001, t + o.dur);
  osc.connect(env);
  env.connect(out);
  osc.start(t);
  osc.stop(t + o.dur + 0.02);
}

export interface NoiseOpts {
  filter: BiquadFilterType;
  from: number;
  to?: number;
  q?: number;
  at?: number;
  dur: number;
  vol?: number;
}

export function hiss(ctx: AudioContext, out: AudioNode, o: NoiseOpts) {
  const t = ctx.currentTime + (o.at ?? 0);
  const src = ctx.createBufferSource();
  src.buffer = noiseBuffer(ctx);
  const filter = ctx.createBiquadFilter();
  filter.type = o.filter;
  filter.Q.value = o.q ?? 1;
  filter.frequency.setValueAtTime(o.from, t);
  if (o.to) filter.frequency.exponentialRampToValueAtTime(o.to, t + o.dur);
  const env = ctx.createGain();
  env.gain.setValueAtTime(0.0001, t);
  env.gain.exponentialRampToValueAtTime(o.vol ?? 0.25, t + 0.015);
  env.gain.exponentialRampToValueAtTime(0.0001, t + o.dur);
  src.connect(filter);
  filter.connect(env);
  env.connect(out);
  // 每次從雜訊的不同位置開始，聽起來不會一模一樣
  src.start(t, Math.random() * 0.5, o.dur + 0.05);
}

export function play(key: string, gapMs: number, fn: (ctx: AudioContext, out: AudioNode) => void) {
  if (!allowSound(key, gapMs)) return;
  const b = getBus();
  if (b) fn(b.ctx, b.out);
}

export const babySfx = {
  /** 動物偷看時小小聲的「啾啾」 */
  peep() {
    play("peep", 300, (ctx, out) => {
      tone(ctx, out, { from: 1250, to: 1700, dur: 0.09, vol: 0.12 });
      tone(ctx, out, { from: 1500, to: 2000, at: 0.12, dur: 0.1, vol: 0.12 });
    });
  },
  /** 亂拍空白地方的小水滴聲；step 讓連拍時音高一路往上 */
  plink(step = 0) {
    play("plink", 70, (ctx, out) => {
      const f = 520 * Math.pow(2, ((step % 8) * 2) / 12);
      tone(ctx, out, { type: "triangle", from: f, to: f * 1.5, dur: 0.14, vol: 0.16 });
    });
  },
  /** 彈一下（動物跳起來） */
  boing() {
    play("boing", 140, (ctx, out) => {
      tone(ctx, out, { type: "triangle", from: 220, to: 620, dur: 0.22, vol: 0.2 });
    });
  },
  /** 蛋殼裂開：level 越高裂得越大聲、越脆 */
  crack(level: number) {
    play("crack", 60, (ctx, out) => {
      hiss(ctx, out, { filter: "highpass", from: 1800 + level * 500, dur: 0.07, vol: 0.28 });
      hiss(ctx, out, { filter: "bandpass", from: 900 + level * 250, q: 3, at: 0.03, dur: 0.09, vol: 0.2 });
      tone(ctx, out, { type: "square", from: 300 + level * 90, to: 120, dur: 0.05, vol: 0.08 });
    });
  },
  /** 找到全部、金蛋孵出來的小號角 */
  fanfare() {
    play("fanfare", 900, (ctx, out) => {
      [523, 659, 784, 1047, 784, 1047].forEach((f, i) => {
        tone(ctx, out, { type: "triangle", from: f, at: i * 0.11, dur: i === 5 ? 0.5 : 0.16, vol: 0.2 });
      });
    });
  },
  /** 亮晶晶（金蛋、星星） */
  twinkle() {
    play("twinkle", 200, (ctx, out) => {
      [1568, 2093, 2637, 3136].forEach((f, i) => tone(ctx, out, { from: f, at: i * 0.06, dur: 0.25, vol: 0.09 }));
    });
  },
  /** 擦玻璃的吱吱聲 */
  squeak() {
    play("wipe", 150, (ctx, out) => {
      const f = 900 + Math.random() * 500;
      tone(ctx, out, { from: f, to: f * 1.5, dur: 0.13, vol: 0.09 });
      hiss(ctx, out, { filter: "bandpass", from: 2400, q: 6, dur: 0.12, vol: 0.06 });
    });
  },
  /** 踩雪的沙沙聲 */
  crunch() {
    play("wipe", 150, (ctx, out) => {
      hiss(ctx, out, { filter: "highpass", from: 2600, dur: 0.06, vol: 0.2 });
      hiss(ctx, out, { filter: "bandpass", from: 1400, q: 2, at: 0.05, dur: 0.1, vol: 0.16 });
    });
  },
  /** 泥巴的噗嘰聲 */
  squelch() {
    play("wipe", 170, (ctx, out) => {
      hiss(ctx, out, { filter: "lowpass", from: 900, to: 220, q: 6, dur: 0.18, vol: 0.3 });
      tone(ctx, out, { from: 170, to: 90, dur: 0.14, vol: 0.18 });
    });
  },
  /** 落葉的窸窣聲 */
  rustle() {
    play("wipe", 140, (ctx, out) => {
      hiss(ctx, out, { filter: "bandpass", from: 3200, to: 5200, q: 1.2, dur: 0.07, vol: 0.14 });
      hiss(ctx, out, { filter: "bandpass", from: 4200, to: 2600, q: 1.2, at: 0.06, dur: 0.08, vol: 0.12 });
    });
  },
  /** 泡泡破掉 */
  bubblePop() {
    play("wipe", 110, (ctx, out) => {
      const f = 500 + Math.random() * 700;
      tone(ctx, out, { from: f, to: f * 2.2, dur: 0.07, vol: 0.2 });
    });
  },
};

/** 動物的叫聲音檔：同一個檔 gapMs 內不重播，連拍不會疊好幾層 */
export function playCall(path: string, gapMs = 450): boolean {
  if (!allowSound(`file:${path}`, gapMs) || !allowSound("file:any", 160)) return false;
  audioManager.playFile(path);
  return true;
}

/** 唸名字：連拍時不要一直打斷重唸 */
export function sayName(text: string, gapMs = 700): boolean {
  if (!allowSound("speak", gapMs)) return false;
  audioManager.speak(text);
  return true;
}
