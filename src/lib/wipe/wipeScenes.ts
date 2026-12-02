/**
 * 擦窗戶的場景與遮蓋物（純資料與純函式，方便測試）。
 * 每個場景配一種遮蓋物：霧、泡泡、雪、泥巴、落葉，各有自己的畫法、聲音和擦下來的碎屑顏色。
 */

export type CoverKind = "fog" | "bubbles" | "snow" | "mud" | "leaves";

export const COVER_KINDS: CoverKind[] = ["fog", "bubbles", "snow", "mud", "leaves"];

export interface WipeScene {
  id: string;
  /** 底圖的背景 */
  bg: string;
  /** 三個角落的裝飾（左上、左下、右下） */
  deco: [string, string, string];
  cover: CoverKind;
}

export const WIPE_SCENES: WipeScene[] = [
  { id: "meadow", bg: "linear-gradient(#81D4FA, #C5E1A5)", deco: ["☀️", "🌳", "🌼"], cover: "fog" },
  { id: "sea", bg: "linear-gradient(#80DEEA, #4DD0E1 60%, #FFE0B2 60%)", deco: ["☁️", "🐚", "🌊"], cover: "bubbles" },
  { id: "winter", bg: "linear-gradient(#B3E5FC, #FFFFFF)", deco: ["❄️", "⛄", "🌲"], cover: "snow" },
  { id: "farm", bg: "linear-gradient(#FFE082, #DCE775)", deco: ["🌞", "🌾", "🚜"], cover: "mud" },
  { id: "autumn", bg: "linear-gradient(#FFCC80, #FFAB91)", deco: ["🍁", "🍄", "🌰"], cover: "leaves" },
  { id: "rainbow", bg: "linear-gradient(#FFCC80, #FFF59D)", deco: ["🌈", "🌻", "🦋"], cover: "bubbles" },
  { id: "night", bg: "linear-gradient(#5C6BC0, #9FA8DA)", deco: ["🌙", "⭐", "✨"], cover: "fog" },
  { id: "party", bg: "linear-gradient(#CE93D8, #F8BBD0)", deco: ["⭐", "🎈", "🌸"], cover: "snow" },
];

/** 擦下來時飛出去的碎屑顏色 */
export const COVER_FLECKS: Record<CoverKind, string[]> = {
  fog: ["#B3E5FC", "#E1F5FE"],
  bubbles: ["#E1F5FE", "#B3E5FC", "#F8BBD0"],
  snow: ["#FFFFFF", "#E3F2FD"],
  mud: ["#6D4C41", "#8D6E63", "#5D4037"],
  leaves: ["#FF7043", "#FFCA28", "#A1887F", "#E64A19"],
};

/** 場景照順序輪替，霧、泡泡、雪、泥巴、落葉輪流出現 */
export function nextScene(current: number): number {
  return (current + 1) % WIPE_SCENES.length;
}

/** 動物的臉被擦開多少時，動物先探頭叫一聲（還沒全部擦完就有回饋） */
export const PEEK_RATIO = 0.4;

/** 動物的臉在畫面上的範圍（以窗戶的寬高為準、置中、邊長是短邊的 frac） */
export function faceBox(width: number, height: number, frac = 0.34): [number, number, number, number] {
  const half = (Math.min(width, height) * frac) / 2;
  const cx = width / 2;
  const cy = height / 2;
  return [cx - half, cy - half, cx + half, cy + half];
}
