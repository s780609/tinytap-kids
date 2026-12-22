"use client";

import { useRef } from "react";
import { getCatchType, type CatchKind } from "@/lib/fishing/fishingLogic";
import { junkSlot, type PondLayout } from "@/lib/fishing/layout";
import { CatchIcon } from "./CatchIcon";

export interface JunkItem {
  id: number;
  kind: CatchKind;
}

interface JunkPileProps {
  items: JunkItem[];
  layout: PondLayout;
  /** 回收桶的元素，放開時看是不是在它上面 */
  binRef: React.RefObject<HTMLDivElement | null>;
  /** 拿起來的時候 */
  onPick: () => void;
  /** 拖進回收桶了 */
  onRecycle: (id: number) => void;
  /** 只點了一下沒有拖：提示要拖到回收桶 */
  onTap: () => void;
}

/** 放開時離回收桶多近就算丟進去（px） */
const BIN_PAD = 30;

/**
 * 撿到的垃圾：排在岸上，拖進回收桶。
 * 拖的時候直接改那一個按鈕的位置，不用每動一下就重新 render。
 */
export default function JunkPile({ items, layout, binRef, onPick, onRecycle, onTap }: JunkPileProps) {
  const drag = useRef({ id: -1, pointer: -1, startX: 0, startY: 0, moved: false });

  const onDown = (e: React.PointerEvent<HTMLButtonElement>, item: JunkItem) => {
    if (drag.current.pointer !== -1) return;
    const el = e.currentTarget;
    el.setPointerCapture(e.pointerId);
    drag.current = { id: item.id, pointer: e.pointerId, startX: e.clientX, startY: e.clientY, moved: false };
    el.style.transition = "none";
    el.style.zIndex = "40";
    el.style.transform = "translate(-50%, -50%) scale(1.25)";
    onPick();
  };

  const onMove = (e: React.PointerEvent<HTMLButtonElement>) => {
    const d = drag.current;
    if (d.pointer !== e.pointerId) return;
    if (!d.moved && Math.hypot(e.clientX - d.startX, e.clientY - d.startY) > 8) d.moved = true;
    const el = e.currentTarget;
    el.style.left = `${e.clientX}px`;
    el.style.top = `${e.clientY}px`;
  };

  /** 放回岸上原本的位置 */
  const putBack = (el: HTMLButtonElement, index: number) => {
    const slot = junkSlot(layout, index);
    el.style.transition = "";
    el.style.zIndex = "";
    el.style.transform = "translate(-50%, -50%)";
    el.style.left = `${slot.x}px`;
    el.style.top = `${slot.y}px`;
  };

  const onUp = (e: React.PointerEvent<HTMLButtonElement>, item: JunkItem, index: number, cancelled: boolean) => {
    const d = drag.current;
    if (d.pointer !== e.pointerId) return;
    drag.current = { id: -1, pointer: -1, startX: 0, startY: 0, moved: false };
    const bin = binRef.current?.getBoundingClientRect();
    // 要真的拖過去才算，原地點一下不會被當成丟進回收桶
    const inBin =
      !cancelled &&
      d.moved &&
      !!bin &&
      e.clientX >= bin.left - BIN_PAD &&
      e.clientX <= bin.right + BIN_PAD &&
      e.clientY >= bin.top - BIN_PAD &&
      e.clientY <= bin.bottom + BIN_PAD;
    if (inBin) {
      onRecycle(item.id);
      return;
    }
    putBack(e.currentTarget, index);
    if (!cancelled && !d.moved) onTap();
  };

  return (
    <>
      {items.map((item, i) => {
        const slot = junkSlot(layout, i);
        return (
          <button
            key={item.id}
            type="button"
            aria-label={`把${getCatchType(item.kind).label}拖到回收桶`}
            onPointerDown={(e) => onDown(e, item)}
            onPointerMove={onMove}
            onPointerUp={(e) => onUp(e, item, i, false)}
            onPointerCancel={(e) => onUp(e, item, i, true)}
            className="absolute z-[25] leading-none select-none transition-[left,top] duration-200 p-1"
            style={{ left: slot.x, top: slot.y, transform: "translate(-50%, -50%)", touchAction: "none" }}
          >
            <CatchIcon kind={item.kind} size={44} />
          </button>
        );
      })}
    </>
  );
}
