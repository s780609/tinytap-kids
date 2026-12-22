import { RAINBOW, type Ink } from "./brushes";

/** 畫畫板工具列的圖：扁平的實物，筆頭和油漆會變成現在的顏色 */

const RAINBOW_ID = "draw-rainbow";

/** 彩虹筆要用的漸層，整個工具列放一份就好 */
export function RainbowDefs() {
  return (
    <svg width="0" height="0" className="absolute" aria-hidden>
      <defs>
        <linearGradient id={RAINBOW_ID} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#EF4444" />
          <stop offset="0.25" stopColor="#FFC928" />
          <stop offset="0.5" stopColor="#3DB45B" />
          <stop offset="0.75" stopColor="#3D8BFD" />
          <stop offset="1" stopColor="#8B5CF6" />
        </linearGradient>
      </defs>
    </svg>
  );
}

const paintOf = (ink: Ink) => (ink === RAINBOW ? `url(#${RAINBOW_ID})` : ink);

interface ArtProps {
  size?: number;
}

const box = (size: number) => ({ width: size, height: size, viewBox: "0 0 40 40", "aria-hidden": true as const });

/** 一枝蠟筆，筆尖朝上 */
export function CrayonArt({ ink }: { ink: Ink }) {
  const paint = paintOf(ink);
  // 白蠟筆在白底上要有邊才看得到
  const edge = ink === "#FFFFFF" ? "#CBD3E6" : "none";
  return (
    <svg viewBox="0 0 44 80" className="crayon-art" aria-hidden>
      <path d="M15 15 L19 4 Q22 1 25 4 L29 15 L36 24 H8 Z" fill={paint} stroke={edge} strokeWidth="1.5" strokeLinejoin="round" />
      <rect x="5" y="23" width="34" height="60" rx="4" fill={paint} stroke={edge} strokeWidth="1.5" />
      <path d="M5 33 H39 V37 H5 Z M5 41 H39 V43 H5 Z" fill="#24305E" opacity="0.28" />
      <rect x="9" y="23" width="6" height="57" fill="#fff" opacity="0.28" />
    </svg>
  );
}

export function BrushArt({ ink, size = 38 }: ArtProps & { ink: Ink }) {
  return (
    <svg {...box(size)}>
      <path d="M22 18 L33 5 Q36 2 38 5 Q40 7 36 10 L26 22 Z" fill="#E8A15A" />
      <path d="M18 17 L27 25 L22 29 L14 22 Z" fill="#9AA7C4" />
      <path d="M14 21 L23 29 Q20 37 8 37 Q3 37 2 35 Q8 34 8 29 Q9 23 14 21 Z" fill={paintOf(ink)} stroke="#24305E" strokeOpacity="0.15" />
      <path d="M12 27 Q14 25 16 26" stroke="#fff" strokeOpacity="0.7" strokeWidth="2.4" strokeLinecap="round" fill="none" />
    </svg>
  );
}

export function BucketArt({ ink, size = 38 }: ArtProps & { ink: Ink }) {
  return (
    <svg {...box(size)}>
      <path d="M9 15 A11 11 0 0 1 31 15" fill="none" stroke="#7E8BAE" strokeWidth="3" />
      <path d="M6 15 H34 L31 34 Q30.6 37 27.5 37 H12.5 Q9.4 37 9 34 Z" fill="#A9B5D3" />
      <path d="M6 15 H12 L15 37 H12.5 Q9.4 37 9 34 Z" fill="#fff" opacity="0.4" />
      <path
        d="M4 14 Q4 10 20 10 Q36 10 36 14 V19 Q36 22 33.5 22 Q31 22 31 19 V25 Q31 28 28 28 Q25 28 25 25 V19 Q25 17 22.5 17 Q20 17 20 20 Q20 22 17.5 22 Q15 22 15 19 H7 Q4 19 4 16 Z"
        fill={paintOf(ink)}
        stroke="#24305E"
        strokeOpacity="0.15"
      />
    </svg>
  );
}

export function EraserArt({ size = 38 }: ArtProps) {
  return (
    <svg {...box(size)}>
      <path d="M4 36 H25" stroke="#CBD3E6" strokeWidth="3" strokeLinecap="round" />
      <g transform="rotate(-38 20 20)">
        <rect x="4" y="12" width="32" height="17" rx="5" fill="#3D8BFD" />
        <path d="M9 12 H16 V29 H9 Q4 29 4 24 V17 Q4 12 9 12 Z" fill="#F58CA8" />
        <rect x="16" y="12" width="4" height="17" fill="#fff" />
        <rect x="8" y="14.5" width="25" height="3" rx="1.5" fill="#fff" opacity="0.4" />
      </g>
    </svg>
  );
}

export function StampArt({ size = 38 }: ArtProps) {
  return (
    <svg {...box(size)}>
      <path d="M20 2 Q27 2 27 9 Q27 13 24 16 V21 H16 V16 Q13 13 13 9 Q13 2 20 2 Z" fill="#F2545B" />
      <path d="M17 6 Q18 4.5 20 4.5" stroke="#fff" strokeOpacity="0.7" strokeWidth="2.2" strokeLinecap="round" fill="none" />
      <rect x="6" y="20" width="28" height="9" rx="4" fill="#C23540" />
      <path d="M5 35 H35" stroke="#24305E" strokeOpacity="0.2" strokeWidth="5" strokeLinecap="round" />
      <path d="M20 29.5 l1.7 3.4 3.7.5-2.7 2.6.7 3.7-3.4-1.8-3.4 1.8.7-3.7-2.7-2.6 3.7-.5z" fill="#FFCA3A" />
    </svg>
  );
}

export function PictureArt({ size = 38 }: ArtProps) {
  return (
    <svg {...box(size)}>
      <rect x="5" y="4" width="30" height="33" rx="4" fill="#fff" stroke="#9AA7C4" strokeWidth="2.4" />
      <g fill="none" stroke="#24305E" strokeWidth="2" strokeLinejoin="round">
        <path d="M20 20 C16 9 8 10 10 18 C11 22 16 22 20 21 C24 22 29 22 30 18 C32 10 24 9 20 20 Z" fill="#FFD9E6" />
        <path d="M20 21 C13 22 11 30 16 31 C19 31 20 26 20 21 C20 26 21 31 24 31 C29 30 27 22 20 21 Z" />
      </g>
    </svg>
  );
}

/** 左右對稱：半邊的蝴蝶照鏡子 */
export function MirrorArt({ size = 38 }: ArtProps) {
  return (
    <svg {...box(size)}>
      <path d="M20 3 V37" stroke="#9AA7C4" strokeWidth="2.4" strokeDasharray="3 4" strokeLinecap="round" />
      <path d="M16 20 C12 6 2 9 4 17 C5 22 11 22 13 22 C7 24 7 32 12 32 C15 32 16 27 16 20 Z" fill="#3D8BFD" />
      <path d="M24 20 C28 6 38 9 36 17 C35 22 29 22 27 22 C33 24 33 32 28 32 C25 32 24 27 24 20 Z" fill="#F0629B" />
    </svg>
  );
}

/** 一張新的白紙，角落翻起來 */
export function NewPaperArt({ size = 38 }: ArtProps) {
  return (
    <svg {...box(size)}>
      <path d="M8 4 H25 L34 13 V33 Q34 36 31 36 H8 Q5 36 5 33 V7 Q5 4 8 4 Z" fill="#fff" stroke="#9AA7C4" strokeWidth="2.4" />
      <path d="M25 4 V10 Q25 13 28 13 H34 Z" fill="#CBD3E6" />
      <path d="M19.5 17 V29 M13.5 23 H25.5" stroke="#38B36A" strokeWidth="4" strokeLinecap="round" />
    </svg>
  );
}

/** 換新紙時載著畫飛走的紙飛機 */
export function PlaneArt({ size = 110 }: ArtProps) {
  return (
    <svg width={size} height={size} viewBox="0 0 100 100" aria-hidden>
      <path d="M4 52 L96 8 L44 66 Z" fill="#fff" />
      <path d="M96 8 L44 66 L48 92 Z" fill="#DCE6F8" />
      <path d="M96 8 L48 92 L62 72 Z" fill="#B9C8E6" />
      <path d="M96 8 L62 72 L82 82 Z" fill="#fff" />
    </svg>
  );
}
