import { RAINBOW, type Ink } from "./brushes";

export interface Swatch {
  ink: Ink;
  /** 選到時會唸出來 */
  name: string;
}

/** 全部的顏色。前面幾個會插在蠟筆盒裡，其他的在大色盤 */
export const SWATCHES: Swatch[] = [
  { ink: "#EF4444", name: "紅色" },
  { ink: "#FFC928", name: "黃色" },
  { ink: "#3DB45B", name: "綠色" },
  { ink: "#3D8BFD", name: "藍色" },
  { ink: RAINBOW, name: "彩虹" },
  { ink: "#8B5CF6", name: "紫色" },
  { ink: "#FF8A3D", name: "橘色" },
  { ink: "#F472B6", name: "粉紅色" },
  { ink: "#8D5A3B", name: "咖啡色" },
  { ink: "#2B2B33", name: "黑色" },
  { ink: "#5CC8F5", name: "天空藍" },
  { ink: "#A3D94A", name: "草綠色" },
  { ink: "#FFFFFF", name: "白色" },
  { ink: "#9AA3B2", name: "灰色" },
  { ink: "#FFD9B8", name: "皮膚色" },
  { ink: "#FFB3C7", name: "淡粉紅" },
  { ink: "#FFE58A", name: "淡黃色" },
  { ink: "#B9E8C4", name: "淡綠色" },
  { ink: "#B9DCFF", name: "淡藍色" },
  { ink: "#D8C6FF", name: "淡紫色" },
  { ink: "#A81E2D", name: "深紅色" },
  { ink: "#17693A", name: "深綠色" },
  { ink: "#1F3C9B", name: "深藍色" },
  { ink: "#17A8A3", name: "藍綠色" },
];

export const swatchName = (ink: Ink) => SWATCHES.find((s) => s.ink === ink)?.name ?? "";

export const RAINBOW_CSS =
  "conic-gradient(#EF4444, #FF8A3D, #FFC928, #3DB45B, #3D8BFD, #8B5CF6, #F472B6, #EF4444)";

export const PAPERS = [
  { color: "#FFFFFF", name: "白紙" },
  { color: "#FFF6CF", name: "黃紙" },
  { color: "#FFE3EC", name: "粉紅紙" },
  { color: "#DDEFFF", name: "藍紙" },
  { color: "#DFF3DF", name: "綠紙" },
  { color: "#2C3550", name: "晚上的紙" },
];
export const isDarkPaper = (color: string) => color === "#2C3550";

export const SIZES = [
  { px: 6, name: "細" },
  { px: 14, name: "中" },
  { px: 26, name: "粗" },
  { px: 44, name: "超級粗" },
];

export const STAMPS = [
  { emoji: "⭐", label: "星星" },
  { emoji: "❤️", label: "愛心" },
  { emoji: "🐱", label: "貓咪" },
  { emoji: "🐶", label: "小狗" },
  { emoji: "🌸", label: "花朵" },
  { emoji: "🦋", label: "蝴蝶" },
  { emoji: "🌈", label: "彩虹" },
  { emoji: "🚗", label: "車車" },
  { emoji: "🐟", label: "小魚" },
  { emoji: "🍎", label: "蘋果" },
  { emoji: "🌙", label: "月亮" },
  { emoji: "🎈", label: "氣球" },
];
