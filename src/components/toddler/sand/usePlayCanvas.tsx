"use client";

import { useEffect, useRef } from "react";
import { audioManager } from "@/lib/audio/AudioManager";

/** 自己跑迴圈、自己管手指的畫布（沙子機關、彩色沙瓶） */
interface PlayView {
  resize(w: number, h: number): void;
  dispose(): void;
  /** 回傳 true 表示要一直跟著這根手指 */
  down(id: number, x: number, y: number): boolean;
  move(id: number, x: number, y: number): void;
  up(id: number, cancelled?: boolean): void;
}

/** 把畫布掛上去。create 只在一開始用；latest() 拿到的永遠是這次畫面的 callbacks。 */
export function usePlayCanvas<V extends PlayView, C>(create: (canvas: HTMLCanvasElement, latest: () => C) => V, callbacks: C) {
  const wrapperRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const viewRef = useRef<V | null>(null);
  const createRef = useRef(create);
  const latest = useRef(callbacks);
  useEffect(() => {
    latest.current = callbacks;
  });

  useEffect(() => {
    const wrapper = wrapperRef.current;
    if (!wrapper || !canvasRef.current) return;
    const view = createRef.current(canvasRef.current, () => latest.current);
    viewRef.current = view;
    const measure = () => view.resize(wrapper.clientWidth, wrapper.clientHeight);
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(wrapper);
    return () => {
      ro.disconnect();
      view.dispose();
      viewRef.current = null;
    };
  }, []);

  const pos = (e: React.PointerEvent<HTMLCanvasElement>): [number, number] => {
    const rect = e.currentTarget.getBoundingClientRect();
    return [e.clientX - rect.left, e.clientY - rect.top];
  };
  const board = (
    <div ref={wrapperRef} className="absolute inset-0">
      <canvas
        ref={canvasRef}
        className="absolute inset-0 w-full h-full"
        style={{ touchAction: "none" }}
        onPointerDown={(e) => {
          audioManager.init();
          if (viewRef.current?.down(e.pointerId, ...pos(e))) e.currentTarget.setPointerCapture(e.pointerId);
        }}
        onPointerMove={(e) => viewRef.current?.move(e.pointerId, ...pos(e))}
        onPointerUp={(e) => viewRef.current?.up(e.pointerId)}
        onPointerCancel={(e) => viewRef.current?.up(e.pointerId, true)}
        onContextMenu={(e) => e.preventDefault()}
      />
    </div>
  );
  return { board, viewRef };
}
