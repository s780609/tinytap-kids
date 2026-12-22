import { memo } from "react";
import type { PuzzleTheme } from "@/components/toddler/puzzle/theme";
import type { Rect } from "@/lib/dino/puzzle";

/** 碎片上的圖：只在換圖或換大小時重畫，拖曳時不用每一格都重建整張 SVG */
const PieceArt = memo(function PieceArt({
  Art,
  id,
  vx,
  vy,
  vw,
  vh,
}: {
  Art: PuzzleTheme["Art"];
  id: string;
  vx: number;
  vy: number;
  vw: number;
  vh: number;
}) {
  return <Art id={id} view={{ x: vx, y: vy, w: vw, h: vh }} className="w-full h-full" />;
});

interface PieceProps {
  piece: number;
  Art: PuzzleTheme["Art"];
  itemId: string;
  /** 碎片本體（不含榫頭）左上角的位置 */
  x: number;
  y: number;
  state: "tray" | "drag" | "placed";
  cellW: number;
  cellH: number;
  /** 榫頭凸出去的空間 */
  M: number;
  trayScale: number;
  /** 累計轉了幾個 90 度 */
  turn: number;
  /** 這一片的外形 */
  shape: string;
  /** 在原圖上要裁出來的範圍 */
  view: Rect;
  /** 每次放錯方向加一，讓碎片抖一下 */
  wobble: number;
  /** 太久沒動：輕輕晃一下，提示可以拿這片 */
  nudge: boolean;
}

/** 一片拼圖：只有自己的位置、狀態或方向變了才重畫 */
const PuzzlePiece = memo(function PuzzlePiece({
  piece,
  Art,
  itemId,
  x,
  y,
  state,
  cellW,
  cellH,
  M,
  trayScale,
  turn,
  shape,
  view,
  wobble,
  nudge,
}: PieceProps) {
  const isDrag = state === "drag";
  const isPlaced = state === "placed";
  return (
    <div
      className="absolute pointer-events-none"
      style={{
        left: x - M,
        top: y - M,
        width: cellW + 2 * M,
        height: cellH + 2 * M,
        zIndex: isDrag ? 30 : isPlaced ? 5 : 10,
        filter: isPlaced ? "none" : "drop-shadow(0 5px 6px rgb(36 48 94 / 0.35))",
        // 縮放以碎片本體的左上角為準，托盤上的位置才對得上
        transformOrigin: `${M}px ${M}px`,
        transform: isDrag ? "scale(1.06)" : state === "tray" ? `scale(${trayScale})` : "none",
        transition: isDrag ? "transform 0.15s" : "left 0.25s ease, top 0.25s ease, transform 0.15s",
      }}
    >
      {/* key 換了就重播抖一下的動畫 */}
      <div key={nudge ? "nudge" : wobble} className={`w-full h-full ${nudge ? "puzzle-nudge" : wobble > 0 ? "animate-wobble" : ""}`}>
        <div
          className="relative w-full h-full"
          style={{
            // 轉轉模式：繞碎片本體的中心轉
            transformOrigin: `${M + cellW / 2}px ${M + cellH / 2}px`,
            transform: `rotate(${turn * 90}deg)`,
            transition: "transform 0.25s cubic-bezier(0.3, 1.4, 0.6, 1)",
          }}
        >
          <div
            data-piece={piece}
            className="w-full h-full"
            style={{
              clipPath: `path('${shape}')`,
              cursor: isPlaced ? "default" : "grab",
              pointerEvents: isPlaced ? "none" : "auto",
            }}
          >
            <PieceArt Art={Art} id={itemId} vx={view.x} vy={view.y} vw={view.w} vh={view.h} />
          </div>
          {!isPlaced && (
            <svg className="absolute inset-0 w-full h-full overflow-visible">
              <path d={shape} fill="none" stroke="white" strokeWidth={3} strokeLinejoin="round" />
            </svg>
          )}
        </div>
      </div>
    </div>
  );
});

export default PuzzlePiece;
