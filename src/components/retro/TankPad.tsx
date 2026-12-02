"use client";

import { useRef, useState } from "react";
import type { Dir } from "@/lib/tank/constants";
import { dirFromPadSticky } from "@/lib/tank/input";

interface TankPadProps {
  onDir: (dir: Dir | null) => void;
  onFire: (down: boolean) => void;
}

/** col / row：在 3×3 格裡的位置（0 起算） */
const ARROWS: { dir: Dir; col: number; row: number; label: string; path: string }[] = [
  { dir: 0, col: 1, row: 0, label: "上", path: "M12 6l6 9H6z" },
  { dir: 1, col: 2, row: 1, label: "右", path: "M18 12l-9 6V6z" },
  { dir: 2, col: 1, row: 2, label: "下", path: "M12 18l-6-9h12z" },
  { dir: 3, col: 0, row: 1, label: "左", path: "M6 12l9-6v12z" },
];

/** 十字鍵每一格都用絕對定位（iOS Safari 的 grid 會被 SVG 預設寬度撐爆，見 NesPad） */
const CELL = "calc(var(--pad-size) * 0.88 / 3)";
const cellPos = (n: number) => `calc(var(--pad-size) * 0.06 + var(--pad-size) * 0.88 / 3 * ${n})`;
const cellStyle = (col: number, row: number): React.CSSProperties => ({
  position: "absolute",
  left: cellPos(col),
  top: cellPos(row),
  width: CELL,
  height: CELL,
});

function capture(e: React.PointerEvent<HTMLElement>): void {
  try {
    e.currentTarget.setPointerCapture(e.pointerId);
  } catch {
    // 指標已失效時略過
  }
}

/**
 * 坦克大戰專用手把（外觀跟 NesPad 一樣，手感不同）：
 * - 整個左下／右下區塊都能按，不用剛好按在圓盤或按鈕上；方向一律以十字鍵中心為準。
 * - 方向有黏性（dirFromPadSticky）：手指在斜角附近不會在兩個方向之間抖動。
 * 回傳兩個 grid 子元素，分別放在 .tank-layout 的 pad / fire 區。
 */
export default function TankPad({ onDir, onFire }: TankPadProps) {
  const [dir, setDir] = useState<Dir | null>(null);
  const [firing, setFiring] = useState(false);
  const discRef = useRef<HTMLDivElement>(null);
  const padPointer = useRef<number | null>(null);
  const lastDir = useRef<Dir | null>(null);
  const firePointers = useRef<Set<number>>(new Set());

  const emitDir = (d: Dir | null) => {
    if (d === lastDir.current) return;
    lastDir.current = d;
    setDir(d);
    onDir(d);
  };

  const padFromEvent = (e: React.PointerEvent<HTMLDivElement>) => {
    const disc = discRef.current;
    if (!disc) return;
    const rect = disc.getBoundingClientRect();
    const dx = e.clientX - (rect.left + rect.width / 2);
    const dy = e.clientY - (rect.top + rect.height / 2);
    emitDir(dirFromPadSticky(dx, dy, rect.width / 2, lastDir.current));
  };

  const onPadDown = (e: React.PointerEvent<HTMLDivElement>) => {
    e.preventDefault();
    // 已經有一根手指在控制方向時，第二根手指不搶
    if (padPointer.current !== null) return;
    padPointer.current = e.pointerId;
    capture(e);
    padFromEvent(e);
  };
  const onPadMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (padPointer.current !== e.pointerId) return;
    padFromEvent(e);
  };
  const onPadUp = (e: React.PointerEvent<HTMLDivElement>) => {
    if (padPointer.current !== e.pointerId) return;
    padPointer.current = null;
    emitDir(null);
  };

  const onFireDown = (e: React.PointerEvent<HTMLDivElement>) => {
    e.preventDefault();
    capture(e);
    firePointers.current.add(e.pointerId);
    if (firePointers.current.size === 1) {
      setFiring(true);
      onFire(true);
    }
  };
  const onFireUp = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!firePointers.current.delete(e.pointerId)) return;
    if (firePointers.current.size === 0) {
      setFiring(false);
      onFire(false);
    }
  };

  return (
    <>
      <div
        role="group"
        aria-label="方向鍵"
        className="flex items-center justify-center"
        style={{ gridArea: "pad", touchAction: "none" }}
        onPointerDown={onPadDown}
        onPointerMove={onPadMove}
        onPointerUp={onPadUp}
        onPointerCancel={onPadUp}
        onLostPointerCapture={onPadUp}
      >
        <div
          ref={discRef}
          className="pointer-events-none relative shrink-0 rounded-full bg-black/20"
          style={{ width: "var(--pad-size)", height: "var(--pad-size)" }}
        >
          <div className="bg-[#222]" style={cellStyle(1, 1)} />
          {ARROWS.map((a) => (
            <div
              key={a.dir}
              aria-label={a.label}
              className={`flex items-center justify-center overflow-hidden bg-[#222] shadow-[inset_0_-3px_0_rgba(0,0,0,0.5)] ${
                dir === a.dir ? "brightness-200" : ""
              } ${a.dir === 0 ? "rounded-t-md" : a.dir === 2 ? "rounded-b-md" : a.dir === 1 ? "rounded-r-md" : "rounded-l-md"}`}
              style={cellStyle(a.col, a.row)}
            >
              <svg
                viewBox="0 0 24 24"
                fill={dir === a.dir ? "#FFE082" : "#777"}
                className="block shrink-0"
                style={{ width: "calc(var(--pad-size) * 0.17)", height: "calc(var(--pad-size) * 0.17)" }}
              >
                <path d={a.path} />
              </svg>
            </div>
          ))}
        </div>
      </div>
      <div
        role="button"
        aria-label="發射"
        aria-pressed={firing}
        className="flex items-center justify-center"
        style={{ gridArea: "fire", touchAction: "none" }}
        onPointerDown={onFireDown}
        onPointerUp={onFireUp}
        onPointerCancel={onFireUp}
        onLostPointerCapture={onFireUp}
        onContextMenu={(e) => e.preventDefault()}
      >
        <div
          className={`pointer-events-none flex items-center justify-center rounded-full border-4 border-[#3a0d0d] font-black text-white shadow-[0_6px_0_#3a0d0d] transition-transform ${
            firing ? "translate-y-1 bg-[#ff5a4f] shadow-[0_2px_0_#3a0d0d]" : "bg-[#D32F2F]"
          }`}
          style={{
            width: "var(--fire-size)",
            height: "var(--fire-size)",
            fontSize: "calc(var(--fire-size) * 0.2)",
          }}
        >
          發射
        </div>
      </div>
    </>
  );
}
