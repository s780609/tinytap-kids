"use client";

import { useRef } from "react";

/**
 * 鍵盤的多指觸控：按下時觸發那個鍵，手指按著滑到別的鍵也會觸發（像真的鋼琴刷鍵）。
 * 鍵的元素要帶 data-key 屬性，把回傳的 handler 掛在包住所有鍵的容器上。
 * 有給 onRelease 的話，手指離開那個鍵（放開或滑走）時會通知，可以做「按著不放」的效果。
 */
export function useGlissando(onKey: (key: string) => void, onRelease?: (key: string) => void) {
  /** 每根手指現在按在哪個鍵上；null = 還按著但滑到鍵盤外面了 */
  const pointers = useRef(new Map<number, string | null>());

  const keyAt = (x: number, y: number) =>
    document.elementFromPoint(x, y)?.closest<HTMLElement>("[data-key]")?.dataset.key ?? null;

  const end = (e: React.PointerEvent) => {
    const prev = pointers.current.get(e.pointerId);
    pointers.current.delete(e.pointerId);
    if (prev != null) onRelease?.(prev);
  };

  return {
    onPointerDown: (e: React.PointerEvent<HTMLElement>) => {
      const key = keyAt(e.clientX, e.clientY);
      if (key === null) return;
      // 手指滑出鍵盤再放開也收得到放開的事件，不會有鍵卡住
      e.currentTarget.setPointerCapture?.(e.pointerId);
      pointers.current.set(e.pointerId, key);
      onKey(key);
    },
    onPointerMove: (e: React.PointerEvent) => {
      const prev = pointers.current.get(e.pointerId);
      if (prev === undefined) return;
      const key = keyAt(e.clientX, e.clientY);
      if (key === prev) return;
      pointers.current.set(e.pointerId, key);
      if (prev !== null) onRelease?.(prev);
      if (key !== null) onKey(key);
    },
    onPointerUp: end,
    onPointerCancel: end,
  };
}
