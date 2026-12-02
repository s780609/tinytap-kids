"use client";

import { useState } from "react";

/**
 * 鍵盤的鍵「沉下去／亮起來」的狀態：有手指按著，或被自動彈奏點亮。
 * 直接在鍵的元素上加減 data-down 屬性（樣式用 data-[down]: 寫），不經過 React 重畫，
 * 多指亂拍時不會整個鍵盤一直重繪。
 */
function createKeyLights() {
  const els = new Map<number, HTMLElement>();
  /** 每個鍵現在有幾根手指按著 */
  const fingers = new Map<number, number>();
  /** 每個鍵最近一次亮燈的編號（連續亮同一鍵時以最後一次為準） */
  const flashes = new Map<number, number>();

  const refresh = (midi: number) => {
    const down = (fingers.get(midi) ?? 0) > 0 || flashes.has(midi);
    els.get(midi)?.toggleAttribute("data-down", down);
  };

  return {
    /** 掛在鍵的元素上：ref={lights.register(midi)} */
    register: (midi: number) => (el: HTMLElement | null) => {
      if (el) els.set(midi, el);
      else els.delete(midi);
    },
    fingerDown: (midi: number) => {
      fingers.set(midi, (fingers.get(midi) ?? 0) + 1);
      refresh(midi);
    },
    /** 回傳這個鍵上還剩幾根手指 */
    fingerUp: (midi: number): number => {
      const left = Math.max(0, (fingers.get(midi) ?? 0) - 1);
      fingers.set(midi, left);
      refresh(midi);
      return left;
    },
    isHeld: (midi: number) => (fingers.get(midi) ?? 0) > 0,
    /** 亮一下，ms 毫秒後熄掉 */
    flash: (midi: number, ms: number) => {
      const token = (flashes.get(midi) ?? 0) + 1;
      flashes.set(midi, token);
      refresh(midi);
      setTimeout(() => {
        if (flashes.get(midi) !== token) return;
        flashes.delete(midi);
        refresh(midi);
      }, ms);
    },
    /** 全部放開（切到背景、換一組鍵的時候） */
    clear: () => {
      const keys = [...fingers.keys(), ...flashes.keys()];
      fingers.clear();
      flashes.clear();
      keys.forEach(refresh);
    },
  };
}

/** 每個元件一份，整個生命週期都是同一個物件 */
export function useKeyLights() {
  const [lights] = useState(createKeyLights);
  return lights;
}
