import type { CSSProperties, ReactNode } from "react";
import { TONES, type Tone } from "@/components/ui/tones";

/**
 * 牌背的圖樣：每一關一種（24×24 的單色圖），鋪成淡淡的底紋，中間再放一個大的。
 * 底紋用同一張 data URL 當背景，二十幾張牌只要解一次圖。
 */
const EMBLEMS: Record<string, string> = {
  // 農場：幸運草
  farm:
    '<path d="M12 12Q15 17 13.5 22.5" fill="none" stroke="#C" stroke-width="2.2" stroke-linecap="round"/>' +
    '<g fill="#C"><circle cx="8.2" cy="7" r="4.3"/><circle cx="15.8" cy="7" r="4.3"/><circle cx="7.4" cy="13" r="4.1"/><circle cx="16.6" cy="13" r="4.1"/><circle cx="12" cy="10" r="4"/></g>',
  // 動物園：腳掌印
  zoo: '<g fill="#C"><ellipse cx="12" cy="16" rx="5.6" ry="4.7"/><ellipse cx="4.6" cy="11.4" rx="2.1" ry="2.8"/><ellipse cx="9" cy="6.6" rx="2.2" ry="3"/><ellipse cx="15" cy="6.6" rx="2.2" ry="3"/><ellipse cx="19.4" cy="11.4" rx="2.1" ry="2.8"/></g>',
  // 恐龍：三根腳趾的腳印
  dino: '<path d="M12 22C8.4 22 7 19.6 7.6 17 5 15.8 3 12.4 2.6 8.2 5 9.2 7.6 11.2 9.2 13.2 9.4 9.2 10.4 5 12 2 13.6 5 14.6 9.2 14.8 13.2 16.4 11.2 19 9.2 21.4 8.2 21 12.4 19 15.8 16.4 17 17 19.6 15.6 22 12 22Z" fill="#C"/>',
  // 海裡的朋友：海浪
  sea: '<g fill="none" stroke="#C" stroke-width="2.8" stroke-linecap="round"><path d="M2.5 8q3.2-4.4 6.4 0t6.4 0 6.4 0"/><path d="M2.5 14q3.2-4.4 6.4 0t6.4 0 6.4 0"/><path d="M2.5 20q3.2-4.4 6.4 0t6.4 0 6.4 0"/></g>',
  // 海底世界：小魚
  fish: '<path d="M2 12C5 6.4 12.4 5.4 16.4 10.4L22 6.4Q20.6 12 22 17.6L16.4 13.6C12.4 18.6 5 17.6 2 12Z" fill="#C"/><circle cx="7.4" cy="10.8" r="1.4" fill="#fff"/>',
  // 大集合：星星
  mix: '<path d="M12 2.2l2.9 6.1 6.7.9-4.9 4.6 1.2 6.6L12 17.2l-5.9 3.2 1.2-6.6L2.4 9.2l6.7-.9z" fill="#C" stroke="#C" stroke-width="1.6" stroke-linejoin="round"/>',
};

/** 斜斜交錯的底紋 */
function patternUrl(levelId: string): string {
  const mark = EMBLEMS[levelId].replaceAll("#C", "#fff");
  const at = (x: number, y: number, r: number) => `<g transform="translate(${x} ${y}) rotate(${r}) scale(.62) translate(-12 -12)">${mark}</g>`;
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="44" height="44" viewBox="0 0 44 44"><g opacity=".24">${at(11, 11, -14)}${at(33, 33, 14)}</g></svg>`;
  return `url("data:image/svg+xml,${encodeURIComponent(svg)}")`;
}

const styles = new Map<string, CSSProperties>();

/** 牌背的底色、底紋與厚度 */
export function cardBackStyle(levelId: string, tone: Tone): CSSProperties {
  let s = styles.get(levelId);
  if (!s) {
    const t = TONES[tone];
    s = {
      backgroundColor: t.face,
      backgroundImage: patternUrl(levelId),
      backgroundPosition: "center",
      boxShadow: `inset 0 0 0 4px rgb(255 255 255 / 0.55), 0 4px 0 ${t.edge}`,
    };
    styles.set(levelId, s);
  }
  return s;
}

/** 牌背中間的白色圓章 */
export function CardEmblem({ levelId, tone, size }: { levelId: string; tone: Tone; size: number }): ReactNode {
  return (
    <span className="flex items-center justify-center rounded-full bg-white" style={{ width: size, height: size }}>
      <svg
        viewBox="0 0 24 24"
        width={size * 0.66}
        height={size * 0.66}
        aria-hidden
        dangerouslySetInnerHTML={{ __html: EMBLEMS[levelId].replaceAll("#C", TONES[tone].face) }}
      />
    </span>
  );
}
