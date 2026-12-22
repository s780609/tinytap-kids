import type { Tone } from "@/components/ui/tones";
import type { Rect } from "@/lib/dino/puzzle";

/** 拼圖主題：恐龍、魚……換圖、名字、顏色與拼完的聲音，玩法共用 */
export interface PuzzleTheme {
  /** 存紀錄用的代號，例如 "dino" */
  id: string;
  title: string;
  items: { id: string; name: string; color: string }[];
  /** 整張圖或其中一塊（view 是要裁出來的範圍，座標同 0~ART_SIZE 的原圖） */
  Art: (props: { id: string; view?: Rect; className?: string; style?: React.CSSProperties }) => React.JSX.Element;
  /** 按鈕的主色、背景風景 */
  tone: Tone;
  scene: "meadow" | "sea";
  /** 拼完後換下一張的按鈕，例如「下一隻」 */
  nextLabel: string;
  /** 要先載入的音檔 */
  preload?: string[];
  /** 拼完後（彩帶之後）的音效，例如恐龍吼一聲 */
  cheer: () => void;
}
