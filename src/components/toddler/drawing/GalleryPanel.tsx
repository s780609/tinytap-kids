"use client";

import { useEffect, useRef, useState } from "react";
import { Sheet, ToyButton } from "@/components/ui/kit";
import type { GalleryItem } from "@/lib/drawing/gallery";

interface GalleryPanelProps {
  items: GalleryItem[];
  onClose: () => void;
  /** 把這張拿回畫布上繼續畫 */
  onLoad: (item: GalleryItem) => void;
  onDelete: (id: string) => void;
  onDownload: (item: GalleryItem) => void;
}

/** 我的畫：看存過的作品，點一張可以繼續畫、下載或刪除 */
export default function GalleryPanel({ items, onClose, onLoad, onDelete, onDownload }: GalleryPanelProps) {
  const [selectedId, setSelectedId] = useState<string | null>(null);
  // 刪除要按兩次：第一次只是問「確定嗎」，過一下子沒按就取消
  const [confirming, setConfirming] = useState(false);
  const confirmTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const selected = items.find((i) => i.id === selectedId) ?? null;

  useEffect(
    () => () => {
      if (confirmTimer.current) clearTimeout(confirmTimer.current);
    },
    []
  );

  const stopConfirming = () => {
    if (confirmTimer.current) clearTimeout(confirmTimer.current);
    confirmTimer.current = null;
    setConfirming(false);
  };

  const select = (id: string | null) => {
    stopConfirming();
    setSelectedId(id);
  };

  const handleDelete = (id: string) => {
    if (!confirming) {
      setConfirming(true);
      confirmTimer.current = setTimeout(() => setConfirming(false), 2500);
      return;
    }
    stopConfirming();
    setSelectedId(null);
    onDelete(id);
  };

  return (
    <Sheet title="我的畫" onClose={onClose} wide>
      {selected ? (
        <div className="flex flex-col landscape:flex-row items-center justify-center gap-4 pb-1">
          {/* eslint-disable-next-line @next/next/no-img-element -- data URL 縮圖，不需要 next/image 最佳化 */}
          <img
            src={selected.data}
            alt="存起來的畫"
            className="min-w-0 max-h-[46dvh] landscape:max-h-[62dvh] max-w-full landscape:max-w-[60%] rounded-2xl ring-1 ring-ink/15 object-contain"
          />
          <div className="flex landscape:flex-col flex-wrap justify-center gap-2.5 shrink-0">
            <ToyButton tone="green" icon="play" onClick={() => onLoad(selected)}>
              繼續畫
            </ToyButton>
            <ToyButton icon="download" onClick={() => onDownload(selected)}>
              下載
            </ToyButton>
            <ToyButton icon="trash" tone={confirming ? "red" : "white"} onClick={() => handleDelete(selected.id)}>
              {confirming ? "真的丟掉" : "丟掉"}
            </ToyButton>
            <ToyButton icon="grid" onClick={() => select(null)}>
              看全部
            </ToyButton>
          </div>
        </div>
      ) : items.length === 0 ? (
        <p className="py-8 text-center text-lg font-bold text-balance">還沒有存過畫，畫好之後按「存起來」就會收在這裡。</p>
      ) : (
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 pb-1">
          {items.map((item) => (
            <button
              key={item.id}
              type="button"
              className="aspect-square rounded-2xl bg-white ring-1 ring-ink/15 overflow-hidden active:scale-95 transition-transform"
              onClick={() => select(item.id)}
            >
              {/* eslint-disable-next-line @next/next/no-img-element -- data URL 縮圖，不需要 next/image 最佳化 */}
              <img src={item.data} alt="存起來的畫" className="w-full h-full object-contain" />
            </button>
          ))}
        </div>
      )}
    </Sheet>
  );
}
