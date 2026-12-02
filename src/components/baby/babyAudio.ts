"use client";

import { audioManager } from "@/lib/audio/AudioManager";
import { midiToFreq } from "@/lib/rhythm/music";
import type { VoiceRecipe } from "@/lib/piano/voices";

/**
 * 寶寶遊戲共用的發聲匯流排：照配方合成聲音或播放變調的錄音，
 * 同時響的聲音有上限（整隻手拍下去也不會爆音或卡住），最後過一個壓縮器再接到主音量。
 */

export interface VoiceHandle {
  /** 這個聲音預計響到什麼時候（AudioContext 時間） */
  end: number;
  /** 提早收掉（放開琴鍵） */
  stop: (fade?: number) => void;
}

export interface PlayOptions {
  /** 什麼時候開始（AudioContext 時間）；不給就是現在 */
  when?: number;
  /** 最多響多久（秒），超過就收掉 */
  maxDur?: number;
  gain?: number;
  /** 聲音太多時不要把這個收掉（歡呼、拍手這種比較長的錄音） */
  keep?: boolean;
}

interface ActiveVoice {
  start: number;
  end: number;
  master: GainNode;
  sources: AudioScheduledSourceNode[];
  keep: boolean;
}

export class VoiceBus {
  private comp: DynamicsCompressorNode | null = null;
  private out: GainNode | null = null;
  private voices: ActiveVoice[] = [];
  private noise: AudioBuffer | null = null;
  private samples = new Map<string, AudioBuffer>();
  private loading = new Map<string, Promise<void>>();
  private maxVoices: number;
  private level: number;

  /** level：整條匯流排的音量。預設留一點餘裕，滿手都按下去、音量開到最大也不會破音 */
  constructor(maxVoices: number, level = 0.8) {
    this.maxVoices = maxVoices;
    this.level = level;
  }

  private ensure(): { ctx: AudioContext; dest: AudioNode } | null {
    const ctx = audioManager.context;
    if (!ctx) return null;
    if (!this.comp || !this.out) {
      const out = audioManager.createMusicBus();
      if (!out) return null;
      out.gain.value = this.level;
      const comp = ctx.createDynamicsCompressor();
      comp.threshold.value = -16;
      comp.knee.value = 12;
      comp.ratio.value = 6;
      comp.attack.value = 0.003;
      comp.release.value = 0.2;
      comp.connect(out);
      this.comp = comp;
      this.out = out;
    }
    return { ctx, dest: this.comp };
  }

  private fade(voice: ActiveVoice, at: number, seconds: number) {
    voice.master.gain.cancelScheduledValues(at);
    voice.master.gain.setTargetAtTime(0, at, seconds / 3);
    voice.end = Math.min(voice.end, at + seconds);
    for (const src of voice.sources) {
      try {
        src.stop(at + seconds + 0.05);
      } catch {
        // 已經停了
      }
    }
  }

  /** 登記一個新聲音；正在響的太多就把最早的收掉 */
  private claim(ctx: AudioContext, dest: AudioNode, start: number, gain: number, keep = false): ActiveVoice {
    const now = ctx.currentTime;
    this.voices = this.voices.filter((v) => v.end > now);
    const sounding = this.voices.filter((v) => v.start <= now + 0.05 && !v.keep);
    for (let i = 0; i <= sounding.length - this.maxVoices; i++) {
      this.fade(sounding[i], now, 0.04);
      this.voices.splice(this.voices.indexOf(sounding[i]), 1);
    }
    const master = ctx.createGain();
    master.gain.value = gain;
    master.connect(dest);
    const voice: ActiveVoice = { start, end: start, master, sources: [], keep };
    this.voices.push(voice);
    return voice;
  }

  private handle(ctx: AudioContext, voice: ActiveVoice, maxDur: number | undefined): VoiceHandle {
    if (maxDur !== undefined && voice.start + maxDur < voice.end) {
      this.fade(voice, voice.start + maxDur, 0.08);
    }
    return {
      end: voice.end,
      stop: (fade = 0.1) => {
        if (voice.end > ctx.currentTime) this.fade(voice, ctx.currentTime, fade);
      },
    };
  }

  private noiseBuffer(ctx: AudioContext): AudioBuffer {
    if (!this.noise) {
      const buffer = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate);
      const data = buffer.getChannelData(0);
      for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
      this.noise = buffer;
    }
    return this.noise;
  }

  /** 照配方合成一個聲音，基頻是 midi 的音高（可以有小數）再移 recipe.octave 個八度 */
  play(recipe: VoiceRecipe, midi: number, opts: PlayOptions = {}): VoiceHandle | null {
    const node = this.ensure();
    if (!node) return null;
    const { ctx, dest } = node;
    const t0 = Math.max(opts.when ?? 0, ctx.currentTime);
    const freq = midiToFreq(midi) * Math.pow(2, recipe.octave);
    const voice = this.claim(ctx, dest, t0, (opts.gain ?? 1) * (recipe.level ?? 1), opts.keep);

    for (const s of recipe.syllables) {
      if (opts.maxDur !== undefined && s.at >= opts.maxDur) continue;
      const start = t0 + s.at;
      const stop = start + s.dur;
      const attack = Math.min(s.attack ?? 0.008, s.dur / 2);

      const env = ctx.createGain();
      env.gain.setValueAtTime(0.0001, start);
      env.gain.linearRampToValueAtTime(s.gain, start + attack);
      if (s.shape === "exp") {
        env.gain.exponentialRampToValueAtTime(0.0001, stop);
      } else {
        env.gain.setValueAtTime(s.gain, Math.max(start + attack, stop - 0.04));
        env.gain.linearRampToValueAtTime(0.0001, stop);
      }
      env.connect(voice.master);

      let source: AudioScheduledSourceNode;
      if (s.wave === "noise") {
        const src = ctx.createBufferSource();
        src.buffer = this.noiseBuffer(ctx);
        src.loop = true;
        source = src;
      } else {
        const osc = ctx.createOscillator();
        osc.type = s.wave;
        osc.frequency.setValueAtTime(freq * s.pitch[0], start);
        if (s.pitch[1] !== s.pitch[0]) osc.frequency.exponentialRampToValueAtTime(freq * s.pitch[1], stop);
        if (s.vibrato) {
          const lfo = ctx.createOscillator();
          const depth = ctx.createGain();
          lfo.frequency.value = s.vibrato[0];
          depth.gain.value = freq * s.vibrato[1];
          lfo.connect(depth);
          depth.connect(osc.frequency);
          lfo.start(start);
          lfo.stop(stop + 0.05);
          voice.sources.push(lfo);
        }
        source = osc;
      }

      let head: AudioNode = source;
      if (s.filter) {
        const filter = ctx.createBiquadFilter();
        filter.type = s.filter.type;
        filter.frequency.value = s.filter.freq;
        filter.Q.value = s.filter.q;
        head.connect(filter);
        head = filter;
      }
      if (s.tremolo) {
        const trem = ctx.createGain();
        const lfo = ctx.createOscillator();
        const depth = ctx.createGain();
        trem.gain.value = 1 - s.tremolo[1] / 2;
        lfo.frequency.value = s.tremolo[0];
        depth.gain.value = s.tremolo[1] / 2;
        lfo.connect(depth);
        depth.connect(trem.gain);
        lfo.start(start);
        lfo.stop(stop + 0.05);
        voice.sources.push(lfo);
        head.connect(trem);
        head = trem;
      }
      head.connect(env);

      source.start(start);
      source.stop(stop + 0.05);
      voice.sources.push(source);
      voice.end = Math.max(voice.end, stop);
    }
    return this.handle(ctx, voice, opts.maxDur);
  }

  /** 先把錄音載好（重複呼叫只會載一次）；載不到就當作沒有這個聲音 */
  load(path: string): Promise<void> {
    const pending = this.loading.get(path);
    if (pending) return pending;
    const ctx = audioManager.context;
    // AudioContext 還沒建立：這次先不載，下次呼叫再試
    if (!ctx) return Promise.resolve();
    const job = (async () => {
      try {
        const res = await fetch(path);
        const buffer = await ctx.decodeAudioData(await res.arrayBuffer());
        this.samples.set(path, buffer);
      } catch {
        this.loading.delete(path);
      }
    })();
    this.loading.set(path, job);
    return job;
  }

  hasSample(path: string): boolean {
    return this.samples.has(path);
  }

  /** 播放變調的錄音（rate 同時改變速度與音高）；還沒載好就回 null */
  playSample(path: string, rate: number, opts: PlayOptions = {}): VoiceHandle | null {
    const buffer = this.samples.get(path);
    const node = this.ensure();
    if (!buffer || !node) return null;
    const { ctx, dest } = node;
    const t0 = Math.max(opts.when ?? 0, ctx.currentTime);
    const voice = this.claim(ctx, dest, t0, opts.gain ?? 0.9, opts.keep);
    const src = ctx.createBufferSource();
    src.buffer = buffer;
    src.playbackRate.value = rate;
    src.connect(voice.master);
    src.start(t0);
    voice.sources.push(src);
    voice.end = t0 + buffer.duration / rate;
    return this.handle(ctx, voice, opts.maxDur);
  }

  /** 全部靜音（包含已經排好還沒響的） */
  stopAll() {
    this.out?.disconnect();
    this.comp = null;
    this.out = null;
    this.voices = [];
  }
}

/**
 * 在使用者手勢裡發聲：AudioContext 已經在跑就立刻執行（不多等一拍），
 * 還沒啟動才先喚醒再執行。
 */
export function withAudio(fn: (ctx: AudioContext) => void) {
  const ctx = audioManager.context;
  if (ctx?.state === "running") {
    fn(ctx);
    return;
  }
  audioManager.resume().then((resumed) => {
    if (resumed) fn(resumed);
  });
}

if (typeof window !== "undefined") (window as unknown as { __audio: unknown }).__audio = audioManager; // DEBUG-TEMP
