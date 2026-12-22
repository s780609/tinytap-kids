"use client";

import { useEffect, useRef, type ReactNode } from "react";
import { buzz } from "@/lib/utils/haptics";

/** 手指移動不到這麼多就算只點了一下（px） */
const TAP = 12;
const FLY_MS = 240;

export interface Spot {
  x: number;
  y: number;
}

interface DragItemProps {
  label: string;
  className?: string;
  disabled?: boolean;
  children: ReactNode;
  onGrab?: () => void;
  /** 手指移動中（畫面座標）。回傳一個位置就不等放手，直接飛過去 */
  onDrag?: (x: number, y: number) => Spot | null;
  /** 放手或點一下（at 是 null）。回傳要飛去哪裡；null 是回原位 */
  onDrop: (at: Spot | null) => Spot | null;
  /** 飛到了 */
  onArrive?: () => void;
  /** 沒有飛過去，回到原位 */
  onHome?: () => void;
}

/**
 * 可以用手指拿起來的東西（食物、工具）。跟著手指走、放開會自己飛過去或回原位；
 * 只點一下、用鍵盤按也可以。每一個自己管自己的手指，好幾根手指可以同時拿不同的。
 */
export default function DragItem({ label, className = "", disabled = false, children, onGrab, onDrag, onDrop, onArrive, onHome }: DragItemProps) {
  const ref = useRef<HTMLButtonElement>(null);
  const held = useRef<{ id: number; sx: number; sy: number; hx: number; hy: number; moved: boolean } | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const flying = useRef(false);

  useEffect(
    () => () => {
      if (timer.current) clearTimeout(timer.current);
    },
    []
  );

  const place = (dx: number, dy: number, scale: number, ms: number) => {
    const el = ref.current;
    if (!el) return;
    el.style.transition = ms ? `transform ${ms}ms ease-out` : "none";
    el.style.transform = dx || dy || scale !== 1 ? `translate(${dx}px, ${dy}px) scale(${scale})` : "";
  };

  const home = () => {
    const r = ref.current?.getBoundingClientRect();
    return r ? { hx: r.left + r.width / 2, hy: r.top + r.height / 2 } : { hx: 0, hy: 0 };
  };

  const lift = (on: boolean) => {
    if (on) ref.current?.setAttribute("data-held", "");
    else ref.current?.removeAttribute("data-held");
  };

  const settle = (to: Spot | null, hx: number, hy: number) => {
    held.current = null;
    if (!to) {
      place(0, 0, 1, 200);
      lift(false);
      onHome?.();
      return;
    }
    flying.current = true;
    place(to.x - hx, to.y - hy, 0.7, FLY_MS);
    timer.current = setTimeout(() => {
      flying.current = false;
      lift(false);
      place(0, 0, 1, 0);
      onArrive?.();
    }, FLY_MS);
  };

  const release = (e: React.PointerEvent, cancelled: boolean) => {
    const h = held.current;
    if (!h || h.id !== e.pointerId) return;
    const at = h.moved ? { x: e.clientX, y: e.clientY } : null;
    // 被系統打斷（來電、系統手勢）：不算放下，回原位
    settle(cancelled ? null : onDrop(at), h.hx, h.hy);
  };

  return (
    <button
      ref={ref}
      type="button"
      aria-label={label}
      disabled={disabled}
      className={`drag-item ${className}`}
      onPointerDown={(e) => {
        if (held.current || flying.current) return;
        e.preventDefault();
        try {
          e.currentTarget.setPointerCapture(e.pointerId);
        } catch {
          // 指標已失效時略過
        }
        // 上一次還在滑回原位的話先歸位再量
        place(0, 0, 1, 0);
        held.current = { id: e.pointerId, sx: e.clientX, sy: e.clientY, ...home(), moved: false };
        lift(true);
        place(0, 0, 1.12, 90);
        buzz();
        onGrab?.();
      }}
      onPointerMove={(e) => {
        const h = held.current;
        if (!h || h.id !== e.pointerId) return;
        if (!h.moved && Math.hypot(e.clientX - h.sx, e.clientY - h.sy) < TAP) return;
        h.moved = true;
        place(e.clientX - h.hx, e.clientY - h.hy, 1.12, 0);
        const to = onDrag?.(e.clientX, e.clientY);
        if (to) settle(to, h.hx, h.hy);
      }}
      onPointerUp={(e) => release(e, false)}
      onPointerCancel={(e) => release(e, true)}
      onLostPointerCapture={(e) => release(e, true)}
      onClick={(e) => {
        // 鍵盤按的（手指按的上面處理過了）
        if (e.detail !== 0 || held.current || flying.current) return;
        const { hx, hy } = home();
        onGrab?.();
        settle(onDrop(null), hx, hy);
      }}
    >
      {children}
    </button>
  );
}
