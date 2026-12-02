/**
 * 魚餌自己畫的圖（SVG，100×100），掛在鉤子上和選餌的按鈕共用同一份。
 */
import type { BaitId } from "./bait.ts";

export const BAIT_ART: Record<BaitId, string> = {
  worm:
    `<path d="M22,70 Q14,48 34,44 Q54,40 50,58 Q46,76 66,70 Q84,64 78,40" fill="none" stroke="#C2185B" stroke-width="15" stroke-linecap="round"/>` +
    `<path d="M22,70 Q14,48 34,44 Q54,40 50,58 Q46,76 66,70 Q84,64 78,40" fill="none" stroke="#F06292" stroke-width="10" stroke-linecap="round"/>` +
    `<path d="M30,47 l2,9 M44,46 l-3,8 M56,70 l2,-9 M70,67 l-4,-8" stroke="#C2185B" stroke-width="2" stroke-linecap="round"/>` +
    `<circle cx="76" cy="38" r="2.2" fill="#263238"/><circle cx="82" cy="40" r="2.2" fill="#263238"/>`,

  bread:
    `<path d="M16,52 Q10,28 34,26 Q42,14 58,22 Q80,18 86,40 Q92,54 82,60 L82,76 Q82,82 76,82 L24,82 Q18,82 18,76 L18,60 Q14,58 16,52 Z" fill="#FFCC80" stroke="#A1662F" stroke-width="3" stroke-linejoin="round"/>` +
    `<path d="M24,58 Q22,40 38,36 Q46,28 58,32 Q74,30 78,44 Q82,54 76,58 L76,74 L24,74 Z" fill="#FFF3E0"/>` +
    `<circle cx="40" cy="52" r="3" fill="#FFE0B2"/><circle cx="56" cy="46" r="2.5" fill="#FFE0B2"/><circle cx="62" cy="62" r="3" fill="#FFE0B2"/><circle cx="46" cy="66" r="2" fill="#FFE0B2"/>`,

  fishball:
    `<path d="M50,6 L50,94" stroke="#A1887F" stroke-width="5" stroke-linecap="round"/>` +
    `<circle cx="50" cy="28" r="17" fill="#FFF8E1" stroke="#BCAAA4" stroke-width="3"/>` +
    `<circle cx="50" cy="60" r="17" fill="#FFE0B2" stroke="#BCAAA4" stroke-width="3"/>` +
    `<path d="M40,22 q6,-8 14,-4" stroke="#FFFFFF" stroke-width="3" fill="none" stroke-linecap="round"/>` +
    `<path d="M40,54 q6,-8 14,-4" stroke="#FFFFFF" stroke-width="3" fill="none" stroke-linecap="round"/>` +
    `<circle cx="44" cy="64" r="2" fill="#FF8A65"/><circle cx="56" cy="58" r="2" fill="#81C784"/><circle cx="54" cy="68" r="1.8" fill="#FF8A65"/>`,

  magnet:
    `<path d="M20,22 L20,52 A30,30 0 0 0 80,52 L80,22 L60,22 L60,52 A10,10 0 0 1 40,52 L40,22 Z" fill="#E53935" stroke="#8E1B1B" stroke-width="3" stroke-linejoin="round"/>` +
    `<rect x="20" y="22" width="20" height="16" fill="#ECEFF1" stroke="#8E1B1B" stroke-width="3"/>` +
    `<rect x="60" y="22" width="20" height="16" fill="#ECEFF1" stroke="#8E1B1B" stroke-width="3"/>` +
    `<path d="M10,12 l6,6 M30,6 l0,8 M70,6 l0,8 M90,12 l-6,6" stroke="#FFB300" stroke-width="3.5" stroke-linecap="round"/>`,

  star:
    `<path d="M50,8 L61,36 L92,38 L68,57 L76,88 L50,71 L24,88 L32,57 L8,38 L39,36 Z" fill="#FFD54F" stroke="#F9A825" stroke-width="3" stroke-linejoin="round"/>` +
    `<path d="M50,20 L57,40 L76,42 L62,54" fill="none" stroke="#FFF9C4" stroke-width="4" stroke-linecap="round" stroke-linejoin="round"/>` +
    `<circle cx="42" cy="50" r="3" fill="#5D4037"/><circle cx="58" cy="50" r="3" fill="#5D4037"/>` +
    `<path d="M44,60 q6,6 12,0" stroke="#5D4037" stroke-width="2.5" fill="none" stroke-linecap="round"/>`,
};

export function baitSvg(id: BaitId): string {
  return `<svg xmlns="http://www.w3.org/2000/svg" width="100" height="100" viewBox="0 0 100 100">${BAIT_ART[id]}</svg>`;
}

const urlCache = new Map<BaitId, string>();

/** 給 <img> 或 canvas 用的 data URL */
export function baitUrl(id: BaitId): string {
  let url = urlCache.get(id);
  if (!url) {
    url = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(baitSvg(id))}`;
    urlCache.set(id, url);
  }
  return url;
}
