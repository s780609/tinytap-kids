"use client";

import { audioManager } from "@/lib/audio/AudioManager";
import { hiss, play, tone } from "@/components/baby/babySfx";
import type { FoodId } from "@/lib/sisters/feed";

/** 姊妹區的音效（跟寶寶區走同一條匯流排，不會爆音） */
export const sisterSfx = {
  /** 吃東西：脆的喀滋喀滋、喝的咕嚕咕嚕、軟的啊嗚啊嗚 */
  munch(food: FoodId) {
    play("munch", 120, (ctx, out) => {
      for (let i = 0; i < 3; i++) {
        const at = i * 0.24;
        if (food === "milk" || food === "honey") {
          tone(ctx, out, { from: 190 + i * 30, to: 420, at, dur: 0.14, vol: 0.24 });
        } else if (food === "carrot" || food === "apple" || food === "bone" || food === "bamboo" || food === "cookie") {
          hiss(ctx, out, { filter: "bandpass", from: 2400, to: 1200, q: 1.4, at, dur: 0.1, vol: 0.4 });
          hiss(ctx, out, { filter: "highpass", from: 3200, at: at + 0.04, dur: 0.05, vol: 0.16 });
        } else {
          hiss(ctx, out, { filter: "lowpass", from: 900, to: 400, at, dur: 0.13, vol: 0.34 });
          tone(ctx, out, { from: 260, to: 170, at, dur: 0.1, vol: 0.14 });
        }
      }
    });
  },
  /** 最愛的：往上一串亮亮的音 */
  yum() {
    play("yum", 200, (ctx, out) => {
      [784, 988, 1319].forEach((f, i) => tone(ctx, out, { type: "triangle", from: f, at: i * 0.08, dur: 0.22, vol: 0.18 }));
    });
  },
  burp() {
    play("burp", 400, (ctx, out) => {
      tone(ctx, out, { type: "sawtooth", from: 130, to: 74, dur: 0.38, vol: 0.2 });
      hiss(ctx, out, { filter: "lowpass", from: 420, to: 180, dur: 0.36, vol: 0.3 });
    });
  },
  giggle() {
    play("giggle", 350, (ctx, out) => {
      for (let i = 0; i < 4; i++) tone(ctx, out, { type: "triangle", from: 620 + (i % 2) * 130, to: 880, at: i * 0.1, dur: 0.09, vol: 0.18 });
    });
  },
  /** 撲通：心跳一下（兩個低音） */
  heart() {
    play("heart", 200, (ctx, out) => {
      tone(ctx, out, { from: 96, to: 58, dur: 0.16, vol: 0.7 });
      tone(ctx, out, { from: 82, to: 50, at: 0.2, dur: 0.18, vol: 0.55 });
    });
  },
  /** 肚子咕嚕 */
  gurgle() {
    play("gurgle", 200, (ctx, out) => {
      for (let i = 0; i < 4; i++) tone(ctx, out, { from: 120 + (i % 2) * 60, to: 230 - i * 20, at: i * 0.09, dur: 0.11, vol: 0.34 });
    });
  },
  /** 海綿搓搓搓 */
  scrub() {
    play("scrub", 150, (ctx, out) => {
      const up = Math.random() < 0.5;
      hiss(ctx, out, { filter: "bandpass", from: up ? 1200 : 2200, to: up ? 2200 : 1200, q: 1.6, dur: 0.14, vol: 0.24 });
      if (Math.random() < 0.3) tone(ctx, out, { from: 900 + Math.random() * 500, to: 1700, at: 0.04, dur: 0.07, vol: 0.09 });
    });
  },
  /** 蓮蓬頭的水 */
  shower() {
    play("shower", 170, (ctx, out) => hiss(ctx, out, { filter: "highpass", from: 1500, to: 1900, q: 0.6, dur: 0.32, vol: 0.2 }));
  },
  towel() {
    play("towel", 170, (ctx, out) => hiss(ctx, out, { filter: "lowpass", from: 1400, to: 700, dur: 0.16, vol: 0.34 }));
  },
  /** 氣球破掉 */
  pop() {
    play("balloonPop", 60, (ctx, out) => {
      hiss(ctx, out, { filter: "bandpass", from: 2600, to: 900, q: 0.8, dur: 0.09, vol: 0.5 });
      tone(ctx, out, { from: 420, to: 150, dur: 0.09, vol: 0.3 });
    });
  },
  /** 吹一口氣 */
  puff() {
    play("puff", 120, (ctx, out) => hiss(ctx, out, { filter: "bandpass", from: 700, to: 1500, q: 0.9, dur: 0.3, vol: 0.4 }));
  },
  /** 音樂盒的一個音（生日歌） */
  chime(midi: number, dur: number) {
    play("chime", 0, (ctx, out) => {
      const f = 440 * 2 ** ((midi - 69) / 12);
      tone(ctx, out, { type: "triangle", from: f, dur: dur + 0.25, vol: 0.3 });
      tone(ctx, out, { from: f * 2, dur: dur * 0.7 + 0.1, vol: 0.12 });
      tone(ctx, out, { from: f / 2, dur: dur + 0.1, vol: 0.12 });
    });
  },
  /** 剪刀喀嚓 */
  snip() {
    play("snip", 130, (ctx, out) => {
      hiss(ctx, out, { filter: "bandpass", from: 3200, to: 5200, q: 2.4, dur: 0.05, vol: 0.34 });
      hiss(ctx, out, { filter: "highpass", from: 4200, at: 0.06, dur: 0.035, vol: 0.26 });
    });
  },
  /** 放進去：木頭咚、籃子噗、金幣叮 */
  drop(kind: "wood" | "soft" | "coin") {
    play("drop", 60, (ctx, out) => {
      if (kind === "coin") {
        tone(ctx, out, { from: 1976, dur: 0.1, vol: 0.16 });
        tone(ctx, out, { from: 2637, at: 0.07, dur: 0.32, vol: 0.16 });
      } else {
        tone(ctx, out, { from: kind === "wood" ? 330 : 240, to: 120, dur: 0.14, vol: 0.5 });
        hiss(ctx, out, { filter: "lowpass", from: kind === "wood" ? 1400 : 700, to: 300, dur: 0.09, vol: 0.4 });
      }
    });
  },
  /** 嘩啦全部倒出來 */
  tumble() {
    play("tumble", 500, (ctx, out) => {
      hiss(ctx, out, { filter: "bandpass", from: 900, to: 2600, q: 0.7, dur: 0.6, vol: 0.34 });
      for (let i = 0; i < 7; i++) tone(ctx, out, { from: 300 + ((i * 7) % 5) * 90, to: 150, at: 0.12 + i * 0.1, dur: 0.1, vol: 0.32 });
    });
  },
  /** 火車嘟嘟 */
  whistle() {
    play("whistle", 200, (ctx, out) => {
      for (const [at, dur] of [
        [0, 0.16],
        [0.22, 0.5],
      ]) {
        for (const f of [587, 740, 880]) tone(ctx, out, { type: "triangle", from: f, to: f * 0.98, at, dur, vol: 0.13 });
        hiss(ctx, out, { filter: "bandpass", from: 1800, to: 1500, q: 1.2, at, dur, vol: 0.12 });
      }
    });
  },
  /** 喀擦喀擦 */
  chug() {
    play("chug", 110, (ctx, out) => {
      hiss(ctx, out, { filter: "bandpass", from: 700, to: 380, q: 1, dur: 0.09, vol: 0.26 });
      tone(ctx, out, { from: 120, to: 70, dur: 0.07, vol: 0.18 });
    });
  },
  /** 車廂接上去 */
  clank() {
    play("clank", 120, (ctx, out) => {
      tone(ctx, out, { type: "triangle", from: 520, to: 340, dur: 0.12, vol: 0.3 });
      tone(ctx, out, { type: "triangle", from: 780, to: 560, at: 0.06, dur: 0.16, vol: 0.18 });
      hiss(ctx, out, { filter: "bandpass", from: 2400, to: 1200, q: 2, dur: 0.05, vol: 0.3 });
    });
  },
  /** 關燈的開關 */
  click() {
    play("click", 100, (ctx, out) => {
      hiss(ctx, out, { filter: "bandpass", from: 2200, to: 1500, q: 2, dur: 0.03, vol: 0.4 });
      tone(ctx, out, { from: 420, to: 240, dur: 0.06, vol: 0.2 });
    });
  },
  /** 輕輕拍 */
  pat() {
    play("pat", 80, (ctx, out) => tone(ctx, out, { from: 130, to: 70, dur: 0.16, vol: 0.5 }));
  },
  cough() {
    play("cough", 400, (ctx, out) => {
      for (const at of [0, 0.32]) {
        hiss(ctx, out, { filter: "bandpass", from: 1100, to: 500, q: 1.2, at, dur: 0.16, vol: 0.5 });
        tone(ctx, out, { type: "sawtooth", from: 300, to: 170, at, dur: 0.14, vol: 0.1 });
      }
    });
  },
  beep(high = false) {
    play(high ? "beepHigh" : "beep", 70, (ctx, out) => tone(ctx, out, { from: high ? 1480 : 990, dur: high ? 0.3 : 0.07, vol: 0.14 }));
  },
  ice() {
    play("ice", 300, (ctx, out) => {
      [1760, 2093, 1568, 2637].forEach((f, i) => tone(ctx, out, { from: f, at: i * 0.12, dur: 0.3, vol: 0.09 }));
    });
  },
  wipe() {
    play("wipeOff", 100, (ctx, out) => hiss(ctx, out, { filter: "bandpass", from: 1600, to: 3000, q: 2, dur: 0.16, vol: 0.3 }));
  },
  stick() {
    play("stick", 80, (ctx, out) => {
      hiss(ctx, out, { filter: "highpass", from: 2600, dur: 0.05, vol: 0.2 });
      tone(ctx, out, { type: "triangle", from: 520, to: 780, dur: 0.12, vol: 0.2 });
    });
  },
  /** 拿錯了：輕輕的兩聲，不是答錯的那種 */
  notYet() {
    play("notYet", 300, (ctx, out) => {
      tone(ctx, out, { type: "triangle", from: 440, dur: 0.12, vol: 0.14 });
      tone(ctx, out, { type: "triangle", from: 392, at: 0.14, dur: 0.16, vol: 0.14 });
    });
  },
};

/** 唸出來（裝置要有中文語音）；進畫面還沒碰過螢幕時瀏覽器可能不出聲，碰一下之後就會 */
export function say(text: string) {
  audioManager.speak(text);
}
