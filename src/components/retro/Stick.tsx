"use client";

import { useRef, useState } from "react";
import { stickVector } from "@/lib/raiden/stick";
import { followOrigin } from "@/lib/tank/input";
import { buzz } from "@/lib/utils/haptics";

/** 搖桿頭最多離中心多遠（佔底座半徑的比例） */
const TRAVEL = 0.55;
/** 手指離中心超過幾倍底座半徑時，底座跟著手指走 */
const REACH = 1.15;

interface StickProps {
  /** 方向 -1～1（往下、往右是正）；放開時給 0,0 */
  onMove: (dx: number, dy: number) => void;
  /** 感應區的位置與大小；搖桿平常停在裡面（.retro-stick-zone 決定靠哪邊） */
  className?: string;
}

const REST = { ox: 0, oy: 0, kx: 0, ky: 0 };

/**
 * 虛擬搖桿（雷電、城市共用）：推越遠越快、可以斜著推。
 * 感應區裡按哪裡，底座就移到手指底下，不用低頭找；滑太遠時底座跟著走，隨時都能馬上回頭。
 * 自己吃掉 pointerdown，不會同時觸發「畫面任何地方拖曳」。
 */
export default function Stick({ onMove, className = "" }: StickProps) {
  const baseRef = useRef<HTMLDivElement>(null);
  const pointer = useRef<number | null>(null);
  /** 底座原本的中心、現在的中心、半徑 */
  const at = useRef({ rx: 0, ry: 0, x: 0, y: 0, r: 1 });
  const [pos, setPos] = useState(REST);
  const [active, setActive] = useState(false);

  const update = (cx: number, cy: number) => {
    const a = at.current;
    const o = followOrigin(a.x, a.y, cx, cy, a.r * REACH);
    a.x = o.x;
    a.y = o.y;
    const radius = a.r * TRAVEL;
    const dx = cx - a.x;
    const dy = cy - a.y;
    const d = Math.hypot(dx, dy);
    const k = d > radius ? radius / d : 1;
    setPos({ ox: a.x - a.rx, oy: a.y - a.ry, kx: dx * k, ky: dy * k });
    const v = stickVector(dx, dy, radius);
    onMove(v.dx, v.dy);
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
