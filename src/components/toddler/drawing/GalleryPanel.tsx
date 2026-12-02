"use client";

import { useEffect, useRef, useState } from "react";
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
export default function GalleryPanel({
  items,
  onClose,
  onLoad,
  onDelete,
  onDownload,
}: GalleryPanelProps) {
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

  const actionBtn =
    "h-12 px-4 rounded-2xl font-bold text-sm flex items-center gap-1.5 active:scale-95 transition-transform";

  return (
    <div
      className="fixed inset-0 z-50 bg-black/40 flex items-center justify-center p-3"
      onClick={onClose}
    >
      <div
        className="bg-white rounded-3xl shadow-2xl w-full max-w-2xl max-h-full flex flex-col overflow-hidden animate-bounce-in"
        onClick={(e) => e.stopPropagation()}
      >
        {/* 橫向時左上角的返回鍵會蓋到標題列，左邊多留一點空 */}
        <div className="flex items-center justify-between px-4 landscape:pl-12 py-3 border-b border-gray-100">
          {selected ? (
            <button
              className="h-10 px-3 rounded-full bg-gray-100 font-bold text-gray-600 text-sm"
              onClick={() => select(null)}
            >
              ‹ 全部
            </button>
          ) : (
            <h2 className="text-lg font-bold text-gray-700">🖼️ 我的畫</h2>
          )}
          <button
            className="w-10 h-10 rounded-full bg-gray-100 text-gray-600 text-xl font-bold"
            onClick={onClose}
            aria-label="關閉"
          >
            ×
          </button>
        </div>

        {selected ? (
          <div className="flex flex-col landscape:flex-row items-center gap-3 p-4 min-h-0">
            {/* eslint-disable-next-line @next/next/no-img-element -- data URL 縮圖，不需要 next/image 最佳化 */}
            <img
              src={selected.data}
              alt="存起來的畫"
              className="min-h-0 min-w-0 max-h-[55vh] landscape:max-h-[60vh] max-w-full rounded-2xl border border-gray-200 object-contain"
            />
            <div className="flex landscape:flex-col flex-wrap justify-center gap-2 shrink-0">
              <button
                className={`${actionBtn} bg-green-100 text-green-800`}
                onClick={() => onLoad(selected)}
              >
                🖌️ 繼續畫
              </button>
              <button
                className={`${actionBtn} bg-blue-100 text-blue-800`}
                onClick={() => onDownload(selected)}
              >
                ⬇️ 下載
              </button>
              <button
                className={`${actionBtn} ${
                  confirming ? "bg-red-500 text-white" : "bg-gray-100 text-gray-600"
                }`}
                onClick={() => handleDelete(selected.id)}
              >
                🗑️ {confirming ? "再按一次刪除" : "刪除"}
              </button>
            </div>
          </div>
        ) : items.length === 0 ? (
          <div className="p-8 text-center text-gray-500 font-bold">
            <div className="text-5xl mb-3">🎨</div>
            還沒有存過畫
            <div className="text-sm font-normal mt-1">畫好之後按 💾 就會收在這裡</div>
          </div>
        ) : (
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 p-4 overflow-y-auto">
            {items.map((item) => (
              <button
                key={item.id}
                className="aspect-square rounded-2xl border-2 border-gray-200 bg-gray-50 overflow-hidden active:scale-95 transition-transform"
                onClick={() => select(item.id)}
              >
                {/* eslint-disable-next-line @next/next/no-img-element -- data URL 縮圖，不需要 next/image 最佳化 */}
                <img src={item.data} alt="存起來的畫" className="w-full h-full object-contain" />
              </button>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
