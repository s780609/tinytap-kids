/**
 * 畫畫板的小畫廊：把作品的縮圖（data URL）存在 localStorage。
 * 沙畫也用這一份，只是 key 不同。
 * 只留最新的幾張，存不下（超過瀏覽器容量）就再丟掉最舊的。
 */

export const GALLERY_KEY = "tinytap-drawing-gallery";
/** 最多留幾張 */
export const GALLERY_MAX = 8;
/** 縮圖長邊最多幾個像素 */
export const GALLERY_THUMB_SIDE = 560;

export interface GalleryItem {
  id: string;
  /** 存檔時間（毫秒） */
  at: number;
  w: number;
  h: number;
  /** 縮圖的 data URL */
  data: string;
}

type ReadStorage = Pick<Storage, "getItem">;
type WriteStorage = Pick<Storage, "setItem">;

const isItem = (v: unknown): v is GalleryItem => {
  if (typeof v !== "object" || v === null) return false;
  const o = v as Record<string, unknown>;
  return (
    typeof o.id === "string" &&
    typeof o.at === "number" &&
    typeof o.w === "number" &&
    typeof o.h === "number" &&
    o.w > 0 &&
    o.h > 0 &&
    typeof o.data === "string" &&
    o.data.startsWith("data:image/")
  );
};

/** 解析存起來的字串；格式不對的項目直接略過，整個壞掉就當成空的。 */
export function parseGallery(raw: string | null): GalleryItem[] {
  if (!raw) return [];
  try {
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.filter(isItem).slice(0, GALLERY_MAX);
  } catch {
    return [];
  }
}

/** 新的排最前面，超過 max 張就丟掉最舊的。 */
export function addToGallery(
  items: GalleryItem[],
  item: GalleryItem,
  max = GALLERY_MAX
): GalleryItem[] {
  return [item, ...items.filter((i) => i.id !== item.id)].slice(0, max);
}

export const removeFromGallery = (items: GalleryItem[], id: string) =>
  items.filter((i) => i.id !== id);

export function loadGallery(storage: ReadStorage, key = GALLERY_KEY): GalleryItem[] {
  try {
    return parseGallery(storage.getItem(key));
  } catch {
    return [];
  }
}

/**
 * 存進 storage；存不下就從最舊的開始丟，直到存得下。
 * 回傳實際存進去的清單（連一張都存不下時是空陣列）。
 */
export function saveGallery(storage: WriteStorage, items: GalleryItem[], key = GALLERY_KEY): GalleryItem[] {
  let list = items;
  for (;;) {
    try {
      storage.setItem(key, JSON.stringify(list));
      return list;
    } catch {
      if (list.length === 0) return list;
      list = list.slice(0, -1);
    }
  }
}

/**
 * 把新的一張放到最前面再存：存不下就丟掉最舊的；連新的這張自己都存不下時什麼都不寫，
 * 原本存的畫保持原樣（saved 為 false）。
 */
export function addAndSave(
  storage: WriteStorage,
  items: GalleryItem[],
  item: GalleryItem,
  max = GALLERY_MAX,
  key = GALLERY_KEY
): { items: GalleryItem[]; saved: boolean } {
  let list = addToGallery(items, item, max);
  while (list.length > 0) {
    try {
      storage.setItem(key, JSON.stringify(list));
      return { items: list, saved: true };
    } catch {
      list = list.slice(0, -1);
    }
  }
  return { items, saved: false };
}

/** 等比例縮到長邊不超過 maxSide（不放大），回傳整數大小。 */
export function fitWithin(w: number, h: number, maxSide: number): { w: number; h: number } {
  const k = Math.min(1, maxSide / Math.max(w, h));
  return { w: Math.max(1, Math.round(w * k)), h: Math.max(1, Math.round(h * k)) };
}

/** 把 srcW × srcH 的圖等比例放進 dstW × dstH 裡置中，回傳要畫的位置與大小。 */
export function containRect(
  srcW: number,
  srcH: number,
  dstW: number,
  dstH: number
): { x: number; y: number; w: number; h: number } {
  const k = Math.min(dstW / srcW, dstH / srcH);
  const w = srcW * k;
  const h = srcH * k;
  return { x: (dstW - w) / 2, y: (dstH - h) / 2, w, h };
}
