import type { CSSProperties } from "react";

/**
 * 玩具積木的顏色：face 是正面、edge 是底下那一截厚度、ink 是上面的字。
 * 全部的按鈕、籤條都從這裡挑，不要在遊戲裡另外寫色碼。
 */
export const TONES = {
  red: { face: "#F2545B", edge: "#C23540", ink: "#FFFFFF", soft: "#FFE3E3" },
  orange: { face: "#FF8A3D", edge: "#D2641B", ink: "#FFFFFF", soft: "#FFE9D9" },
  yellow: { face: "#FFCA3A", edge: "#DB9E10", ink: "#4A3200", soft: "#FFF3CC" },
  green: { face: "#38B36A", edge: "#228049", ink: "#FFFFFF", soft: "#DDF5E5" },
  teal: { face: "#17A8A3", edge: "#0C7A77", ink: "#FFFFFF", soft: "#D7F4F2" },
  blue: { face: "#3D8BFD", edge: "#2163C9", ink: "#FFFFFF", soft: "#DFECFF" },
  purple: { face: "#8465E8", edge: "#5E41BE", ink: "#FFFFFF", soft: "#EAE4FF" },
  pink: { face: "#F0629B", edge: "#C23F76", ink: "#FFFFFF", soft: "#FFE2EE" },
  brown: { face: "#A0714F", edge: "#754E33", ink: "#FFFFFF", soft: "#F3E6DB" },
  white: { face: "#FFFFFF", edge: "#CBD3E6", ink: "#24305E", soft: "#F3F6FC" },
  night: { face: "#363B7C", edge: "#1E2252", ink: "#FFFFFF", soft: "#4A4F96" },
} as const;

export type Tone = keyof typeof TONES;

/** 給 .toy（有厚度的玩具按鈕）用的 CSS 變數 */
export function toneVars(tone: Tone): CSSProperties {
  const t = TONES[tone];
  return { "--face": t.face, "--edge": t.edge, "--on": t.ink, "--soft": t.soft } as CSSProperties;
}
