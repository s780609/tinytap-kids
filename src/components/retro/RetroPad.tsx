"use client";

import { useRef, useState } from "react";
import type { Dir } from "@/lib/tank/constants";
import { dirFromPadSticky, followOrigin } from "@/lib/tank/input";
import { buzz } from "@/lib/utils/haptics";

/**
 * 紅白機手把（坦克大戰、小精靈共用）。放在 .retro-layout 的 pad / fire 區。
 * - 整塊區域都能按，不用剛好按在十字鍵或按鈕上，方向以十字鍵中心為準。
 * - 按住滑動就換方向；斜角附近不會抖來抖去。手指滑到外面時中心會跟著手指走，
 *   往回一點點就能換方向，不會斷掉。
 */

/** 十字鍵四個方向的箭頭（100×100） */
const ARROWS: { dir: Dir; path: string }[] = [
  { dir: 0, path: "M50 14 L60 27 H40 Z" },
  { dir: 1, path: "M86 50 L73 60 V40 Z" },
  { dir: 2, path: "M50 86 L40 73 H60 Z" },
  { dir: 3, path: "M14 50 L27 40 V60 Z" },
];
const CROSS = "M42 6 H58 Q66 6 66 14 V34 H86 Q94 34 94 42 V58 Q94 66 86 66 H66 V86 Q66 94 58 94 H42 Q34 94 34 86 V66 H14 Q6 66 6 58 V42 Q6 34 14 34 H34 V14 Q34 6 42 6 Z";
/** 按下去時整個十字往那邊沉 */
const TILT = ["rotateX(13deg)", "rotateY(13deg)", "rotateX(-13deg)", "rotateY(-13deg)"];

function capture(e: React.PointerEvent<HTMLElement>): void {
  try {
    e.currentTarget.setPointerCapture(e.pointerId);
  } catch {
    // 指標已失效時略過
  }
}

export function DPad({ onDir }: { onDir: (dir: Dir | null) => void }) {
  const [dir, setDir] = useState<Dir | null>(null);
  const discRef = useRef<HTMLDivElement>(null);
  const pointer = useRef<number | null>(null);
  const lastDir = useRef<Dir | null>(null);
  const origin = useRef({ x: 0, y: 0, r: 1 });

  const emit = (d: Dir | null) => {
    if (d === lastDir.current) return;
    lastDir.current = d;
    setDir(d);
    onDir(d);
    if (d !== null) buzz();
  };

  const track = (e: React.PointerEvent) => {
    const o = origin.current;
    const p = followOrigin(o.x, o.y, e.clientX, e.clientY, o.r);
    o.x = p.x;
    o.y = p.y;
    const d = dirFromPadSticky(e.clientX - o.x, e.clientY - o.y, o.r, lastDir.current);
    // 滑過正中間時維持原本的方向，換方向才不會頓一下
    if (d !== null) emit(d);
  };

  const release = (e: React.PointerEvent) => {
    if (pointer.current !== e.pointerId) return;
    pointer.current = null;
    emit(null);
  };

  return (
    <div
      role="group"
      aria-label="方向鍵"
      className="retro-pad"
      onPointerDown={(e) => {
        e.preventDefault();
        e.stopPropagation();
        const disc = discRef.current;
        // 已經有一根手指在控制方向時，第二根手指不搶
        if (pointer.current !== null || !disc) return;
        pointer.current = e.pointerId;
        capture(e);
        const r = disc.getBoundingClientRect();
        const cx = r.left + r.width / 2;
        const cy = r.top + r.height / 2;
        origin.current = { x: cx, y: cy, r: r.width / 2 };
        // 第一下按在圓盤外面也照中心算方向，之後中心才跟著手指
        emit(dirFromPadSticky(e.clientX - cx, e.clientY - cy, r.width / 2, null));
      }}
      onPointerMove={(e) => {
        if (pointer.current === e.pointerId) track(e);
      }}
      onPointerUp={release}
      onPointerCancel={release}
      onLostPointerCapture={release}
    >
      <div ref={discRef} className="retro-pad-disc">
        <svg viewBox="0 0 100 100" className="retro-pad-cross" style={{ transform: dir === null ? "none" : TILT[dir] }} aria-hidden>
          <path d={CROSS} fill="#0d0f26" transform="translate(0 4)" />
          <path d={CROSS} fill="#3b4170" />
          <circle cx="50" cy="50" r="10" fill="#2c3158" />
          {ARROWS.map((a) => (
            <path key={a.dir} d={a.path} fill={dir === a.dir ? "#FFCA3A" : "#a9b0dc"} strokeLinejoin="round" />
          ))}
        </svg>
      </div>
    </div>
  );
}

export function FireButton({ onFire }: { onFire: (down: boolean) => void }) {
  const [firing, setFiring] = useState(false);
  const pointers = useRef<Set<number>>(new Set());
  const up = (e: React.PointerEvent) => {
    if (!pointers.current.delete(e.pointerId) || pointers.current.size > 0) return;
    setFiring(false);
    onFire(false);
  };
  return (
    <div
      role="button"
      aria-label="發射（按住連發）"
      aria-pressed={firing}
      className="retro-fire"
      onPointerDown={(e) => {
        e.preventDefault();
        capture(e);
        pointers.current.add(e.pointerId);
        if (pointers.current.size > 1) return;
        setFiring(true);
        onFire(true);
        buzz();
      }}
      onPointerUp={up}
      onPointerCancel={up}
      onLostPointerCapture={up}
    >
      <div className="retro-round" data-on={firing || undefined}>
        發射
      </div>
    </div>
  );
}
