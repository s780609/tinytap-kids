"use client";

import { useState } from "react";
import ArtCanvas from "@/components/toddler/ArtCanvas";
import { Sheet } from "@/components/ui/kit";
import { audioManager } from "@/lib/audio/AudioManager";
import {
  ALL_STICKERS,
  SLOT_STICKERS,
  SPECIAL_STICKERS,
  stickerKinds,
  type StickerBook as Book,
  type StickerDef,
} from "@/lib/pinball/nightMarketRewards";
import { buzz } from "@/lib/utils/haptics";
import { stickerDrawer } from "./stickerArt";

const HOW: Record<string, string> = {
  [SPECIAL_STICKERS.combo.id]: "連續兩顆進同一格",
  [SPECIAL_STICKERS.lucky.id]: "碰亮三顆金星",
  [SPECIAL_STICKERS.allSlots.id]: "一局裡七格都進過",
};
const SPECIALS: StickerDef[] = Object.values(SPECIAL_STICKERS);

/** 貼紙簿：拿到的是彩色貼紙，還沒拿到的是影子；點一下會唸出名字 */
export default function StickerBook({ book, onClose }: { book: Book; onClose: () => void }) {
  const [poked, setPoked] = useState({ id: "", n: 0 });
  const poke = (s: StickerDef) => {
    audioManager.pop();
    buzz();
    audioManager.speak(s.name);
    setPoked((p) => ({ id: s.id, n: p.n + 1 }));
  };
  const tile = (s: StickerDef, wide = false) => {
    const n = book[s.id] ?? 0;
    const art = (
      <span key={poked.id === s.id ? poked.n : 0} className={poked.id === s.id ? "sticker-wiggle" : ""}>
        <ArtCanvas draw={stickerDrawer(s.id)} size={56} className={n > 0 ? "" : "brightness-0 opacity-15"} />
      </span>
    );
    return (
      <button
        key={s.id}
        type="button"
        disabled={n === 0}
        onClick={() => poke(s)}
        className={`relative flex items-center rounded-2xl ${wide ? "p-2 gap-3 text-left" : "flex-col justify-center gap-1 px-1 py-2"} ${
          n > 0 ? "bg-white shadow-[0_3px_0_#ecd9b8]" : "bg-[#F4E9D4]"
        }`}
      >
        {art}
        <span className="text-sm font-black leading-tight">
          {n > 0 ? s.name : wide ? "？" : "還沒有"}
          {wide && <span className="mt-0.5 block text-xs font-bold opacity-70">{HOW[s.id]}</span>}
        </span>
        {n > 1 && (
          <span className="absolute right-1.5 top-1.5 min-w-6 rounded-full bg-[#F0629B] px-1.5 text-center text-xs font-black leading-6 text-white tabular-nums">
            {n}
          </span>
        )}
      </button>
    );
  };
  const kinds = stickerKinds(book);
  return (
    <Sheet title="貼紙簿" wide onClose={onClose}>
      <p className="text-base font-bold">
        {kinds === ALL_STICKERS.length
          ? "全部收集到了，好厲害！"
          : `收集了 ${kinds} 種，還有 ${ALL_STICKERS.length - kinds} 種。彈珠掉進哪一格，就拿到那一格的貼紙。`}
      </p>
      <div className="mt-3 grid grid-cols-4 gap-1.5 landscape:grid-cols-7">{SLOT_STICKERS.map((s) => tile(s))}</div>
      <div className="mt-2 grid gap-2 landscape:grid-cols-3">{SPECIALS.map((s) => tile(s, true))}</div>
    </Sheet>
  );
}
