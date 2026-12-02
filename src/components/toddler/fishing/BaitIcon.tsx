/**
 * 把 lib/fishing/baitArt.ts 自己畫的魚餌用在 canvas（掛在鉤子上）與畫面上的按鈕。
 */
import type { BaitId } from "@/lib/fishing/bait";
import { baitUrl } from "@/lib/fishing/baitArt";

const imgCache = new Map<BaitId, HTMLImageElement>();

function baitImage(id: BaitId): HTMLImageElement {
  let img = imgCache.get(id);
  if (!img) {
    img = new Image();
    img.src = baitUrl(id);
    imgCache.set(id, img);
  }
  return img;
}

/** 先把圖載入（避免第一次出現時閃一下） */
export function preloadBaitArt(ids: BaitId[]): void {
  for (const id of ids) baitImage(id);
}

/** 在 canvas 上畫一個餌（中心在 x,y） */
export function drawBait(ctx: CanvasRenderingContext2D, id: BaitId, x: number, y: number, size: number): void {
  const img = baitImage(id);
  if (!img.complete || img.naturalWidth === 0) return;
  ctx.drawImage(img, x - size / 2, y - size / 2, size, size);
}

/** 畫面上的魚餌圖示 */
export function BaitIcon({
  id,
  size,
  className,
  style,
}: {
  id: BaitId;
  size: number;
  className?: string;
  style?: React.CSSProperties;
}) {
  return (
    // eslint-disable-next-line @next/next/no-img-element -- 自己畫的 SVG data URL，不需要 next/image 的最佳化
    <img
      src={baitUrl(id)}
      width={size}
      height={size}
      alt=""
      aria-hidden
      draggable={false}
      className={`inline-block select-none ${className ?? ""}`}
      style={style}
    />
  );
}
