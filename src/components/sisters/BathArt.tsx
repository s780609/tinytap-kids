import type { BathStep } from "@/lib/sisters/bath";

/** 身上一個地方現在的樣子：泥巴、泡泡、水滴 */
export function SpotArt({ x, y, level, i }: { x: number; y: number; level: number; i: number }) {
  const turn = (i * 67) % 360;
  if (level === 0) {
    return (
      <g transform={`translate(${x} ${y}) rotate(${turn})`} fill="#7A5236">
        <path d="M-15-4Q-14-15-2-13 10-18 14-6 22 4 11 11 2 19-7 12-19 9-15-4z" />
        <circle cx="19" cy="-11" r="4" />
        <circle cx="-17" cy="13" r="3" />
      </g>
    );
  }
  if (level === 1) {
    return (
      <g transform={`translate(${x} ${y})`} className="bath-foam">
        <g fill="#fff" stroke="#BFE0FF" strokeWidth="2.5">
          <circle cx="-13" cy="5" r="12" />
          <circle cx="13" cy="6" r="13" />
          <circle cx="0" cy="-9" r="14" />
          <circle cx="1" cy="9" r="13" />
        </g>
        <circle cx="-5" cy="-12" r="3.5" fill="#DFF2FF" />
        <circle cx="16" cy="2" r="3" fill="#FFE2EE" />
      </g>
    );
  }
  if (level === 2) {
    return (
      <g transform={`translate(${x} ${y})`} fill="#5AB8FF" opacity="0.85">
        <path d="M-8-9q8 11 0 15-8-4 0-15zM9-2q8 11 0 15-8-4 0-15z" />
      </g>
    );
  }
  return null;
}

/** 海綿、蓮蓬頭、毛巾（座標 0~100） */
export function BathTool({ step }: { step: BathStep }) {
  switch (step) {
    case "soap":
      return (
        <svg viewBox="0 0 100 100" aria-hidden>
          <rect x="10" y="30" width="80" height="48" rx="18" fill="#FFCA3A" />
          <path d="M10 62h80q0 16-18 16H28Q10 78 10 62z" fill="#F2A81D" />
          <g fill="#F2A81D">
            <circle cx="30" cy="44" r="5" />
            <circle cx="52" cy="50" r="4" />
            <circle cx="72" cy="42" r="6" />
          </g>
          <g fill="#fff" stroke="#BFE0FF" strokeWidth="2.5">
            <circle cx="24" cy="26" r="13" />
            <circle cx="46" cy="20" r="16" />
            <circle cx="70" cy="26" r="13" />
          </g>
        </svg>
      );
    case "rinse":
      return (
        <svg viewBox="0 0 100 100" aria-hidden>
          <path d="M66 8q24 0 24 26v8" fill="none" stroke="#8A96B8" strokeWidth="12" strokeLinecap="round" />
          <path d="M50 12h20v22H50z" fill="#8A96B8" />
          <path d="M18 62Q18 30 60 30T96 62z" fill="#CBD3E6" />
          <rect x="12" y="58" width="88" height="14" rx="7" fill="#8A96B8" />
        </svg>
      );
    case "dry":
      return (
        <svg viewBox="0 0 100 100" aria-hidden>
          <path d="M12 26q38-16 76 0l4 52q-12 10-22 0-10 10-20 0-10 10-20 0-10 10-22 0z" fill="#F0629B" />
          <path d="M12 44q38-14 78 0l1 12q-40-14-80 0z" fill="#fff" />
          <path d="M22 30q28-10 56 0" stroke="#FFB8D4" strokeWidth="5" strokeLinecap="round" fill="none" />
        </svg>
      );
  }
}

/** 浴缸前面（角色圖的座標），蓋住腳；底下一直延伸到畫面外 */
export function TubFront() {
  return (
    <>
      <path d="M-26 196h252l-14 56q-6 20-28 20H16q-22 0-28-20z" fill="#fff" />
      <path d="M-16 238h232l-4 14q-6 20-28 20H16q-22 0-28-20z" fill="#DCE8F7" />
      <rect x="-34" y="186" width="268" height="20" rx="10" fill="#EAF2FC" />
      <path d="M4 272q-2 16-14 18h26l4-18zM196 272q2 16 14 18h-26l-4-18z" fill="#FFCA3A" />
      <g fill="#fff" stroke="#BFE0FF" strokeWidth="2.5">
        <circle cx="6" cy="186" r="13" />
        <circle cx="26" cy="190" r="10" />
        <circle cx="-12" cy="190" r="9" />
      </g>
    </>
  );
}

/** 黃色小鴨（座標 0~100，放進去也會用） */
export function DuckPicture() {
  return (
    <>
      <path d="M12 58q12 6 26 0 36-4 52-16 8 48-40 50Q12 92 12 58z" fill="#FFCA3A" />
      <circle cx="36" cy="38" r="24" fill="#FFCA3A" />
      <path d="M16 38Q-2 38 2 46q6 8 18 4z" fill="#FF8A3D" />
      <circle cx="30" cy="33" r="5" fill="#24305E" />
      <path d="M50 66q16 8 28-6-2 20-16 20-10 0-12-14z" fill="#F2A81D" />
    </>
  );
}

/** 坐在浴缸邊的黃色小鴨 */
export function Duck() {
  return (
    <svg viewBox="0 0 100 100" aria-hidden>
      <DuckPicture />
    </svg>
  );
}
