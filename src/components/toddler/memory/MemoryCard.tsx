import { memo } from "react";
import type { MemoryItem, MemoryLevel } from "@/components/toddler/memory/memoryLevels";
import { CardEmblem, cardBackStyle } from "@/components/toddler/memory/CardBack";

interface CardProps {
  id: number;
  item: MemoryItem;
  level: MemoryLevel;
  shadow: boolean;
  up: boolean;
  matched: boolean;
  /** 兩個人玩時，配到的那一隊的顏色 */
  ring: string | null;
  w: number;
  h: number;
  /** 晚一點才翻（全部一起翻開、蓋回去時像波浪一樣） */
  delay: number;
  /** 悄悄提示：輕輕晃一下 */
  nudge: boolean;
}

const FACE: React.CSSProperties = { backfaceVisibility: "hidden", WebkitBackfaceVisibility: "hidden" };

/** 一張牌：正反兩面疊在一起，翻牌是整張繞直軸轉半圈。只有自己的狀態變了才重畫 */
const MemoryCard = memo(function MemoryCard({ id, item, level, shadow, up, matched, ring, w, h, delay, nudge }: CardProps) {
  const short = Math.min(w, h);
  const icon = Math.round(short * level.iconScale);
  return (
    <button
      type="button"
      data-card={id}
      aria-label={up ? item.name : "還沒翻開的牌"}
      className="block shrink-0 animate-bounce-in select-none"
      style={{
        width: w,
        height: h,
        perspective: short * 5,
        cursor: matched ? "default" : "pointer",
        animationDelay: `${id * 22}ms`,
        animationFillMode: "backwards",
      }}
    >
      <span
        className={`relative block w-full h-full ${nudge ? "memory-nudge" : ""}`}
        style={{
          transformStyle: "preserve-3d",
          transition: `transform 0.34s cubic-bezier(0.3, 1.35, 0.6, 1) ${delay}ms`,
          transform: `${up ? "rotateY(180deg)" : ""} scale(${matched ? 0.94 : 1})`,
        }}
      >
        <span
          className="absolute inset-0 rounded-2xl flex items-center justify-center"
          style={{ ...FACE, ...cardBackStyle(level.id, level.tone) }}
        >
          <CardEmblem levelId={level.id} tone={level.tone} size={Math.round(short * 0.52)} />
        </span>
        <span
          className="absolute inset-0 rounded-2xl flex items-center justify-center overflow-hidden"
          style={{
            ...FACE,
            transform: "rotateY(180deg)",
            // 配好的牌淡一點；透明度要放在這一面，放在翻轉的那層會把立體壓平，反而露出背面
            opacity: matched && !ring ? 0.7 : 1,
            transition: "opacity 0.3s",
            backgroundColor: shadow ? "#E3E8F4" : "#fff",
            boxShadow: ring ? `inset 0 0 0 ${Math.max(4, Math.round(short * 0.06))}px ${ring}` : "0 4px 0 #CBD3E6",
          }}
        >
          {shadow ? item.renderShadow(icon) : item.render(icon)}
        </span>
      </span>
    </button>
  );
});

export default MemoryCard;
