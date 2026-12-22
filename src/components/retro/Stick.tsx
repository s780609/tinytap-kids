"use client";

import { useRef, useState } from "react";
import { CITY_FEEL, moveStick, type StickFeel } from "@/lib/raiden/stick";
import { buzz } from "@/lib/utils/haptics";

interface StickProps {
  /** 方向 -1～1（往下、往右是正）；放開時給 0,0 */
  onMove: (dx: number, dy: number) => void;
  /** 感應區的位置與大小；搖桿平常停在裡面（.retro-stick-zone 決定靠哪邊） */
  className?: string;
  /** 手感：行程多長、回頭多快 */
  feel?: StickFeel;
}

const REST = { ox: 0, oy: 0, kx: 0, ky: 0 };

/**
 * 虛擬搖桿（雷電、城市共用）：推越遠越快、可以斜著推。
 * 感應區裡按哪裡，底座就移到手指底下，不用低頭找；滑太遠時底座跟著走，隨時都能馬上回頭。
 * 自己吃掉 pointerdown，不會同時觸發「畫面任何地方拖曳」。
 */
export default function Stick({ onMove, className = "", feel = CITY_FEEL }: StickProps) {
  const baseRef = useRef<HTMLDivElement>(null);
  const pointer = useRef<number | null>(null);
  /** 底座原本的中心、現在的中心、半徑 */
  const at = useRef({ rx: 0, ry: 0, x: 0, y: 0, r: 1 });
  const [pos, setPos] = useState(REST);
  const [active, setActive] = useState(false);

  const update = (cx: number, cy: number) => {
    const a = at.current;
    const s = moveStick(a, cx, cy, a.r, feel);
    a.x = s.x;
    a.y = s.y;
    onMove(s.dx, s.dy);
    setPos({ ox: a.x - a.rx, oy: a.y - a.ry, kx: s.kx, ky: s.ky });
  };

  const release = (e: React.PointerEvent) => {
    if (pointer.current !== e.pointerId) return;
    pointer.current = null;
    setActive(false);
    setPos(REST);
    onMove(0, 0);
  };

  return (
    <div
      role="application"
      aria-label="搖桿：按住往想去的方向推"
      className={`retro-stick-zone ${className}`}
      onPointerDown={(e) => {
        e.stopPropagation();
        const base = baseRef.current;
        if (pointer.current !== null || !base) return;
        pointer.current = e.pointerId;
        try {
          e.currentTarget.setPointerCapture(e.pointerId);
        } catch {
          // 指標已失效時略過
        }
        // 用 offset 算停放的位置：底座可能還在滑回去的動畫裡，不能直接量它
        const zone = e.currentTarget.getBoundingClientRect();
        const half = base.offsetWidth / 2;
        const rx = zone.left + base.offsetLeft + half;
        const ry = zone.top + base.offsetTop + half;
        // 按在搖桿上：直接往那邊推；按在外面：底座移到手指底下
        const inside = Math.hypot(e.clientX - rx, e.clientY - ry) <= half;
        at.current = { rx, ry, x: inside ? rx : e.clientX, y: inside ? ry : e.clientY, r: half };
        setActive(true);
        buzz();
        update(e.clientX, e.clientY);
      }}
      onPointerMove={(e) => {
        if (pointer.current === e.pointerId) update(e.clientX, e.clientY);
      }}
      onPointerUp={release}
      onPointerCancel={release}
      onLostPointerCapture={release}
    >
      <div
        ref={baseRef}
        className="retro-stick"
        data-on={active || undefined}
        style={{ transform: `translate(${pos.ox}px, ${pos.oy}px)`, transition: active ? "none" : "transform 0.12s ease-out" }}
      >
        <svg viewBox="0 0 100 100" className="absolute inset-0 h-full w-full" aria-hidden>
          {[0, 90, 180, 270].map((rot) => (
            <path key={rot} d="M50 7 L59 18 H41 Z" fill="#a9b0dc" transform={`rotate(${rot} 50 50)`} />
          ))}
        </svg>
        <div
          className="retro-stick-knob"
          style={{
            transform: `translate(calc(-50% + ${pos.kx}px), calc(-50% + ${pos.ky}px))`,
            transition: active ? "none" : "transform 0.12s ease-out",
          }}
        />
      </div>
    </div>
  );
}
