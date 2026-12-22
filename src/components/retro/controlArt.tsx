/** 「怎麼玩」裡的操作示意圖（56×48），四款共用 */
const svg = (children: React.ReactNode) => (
  <svg width="56" height="48" viewBox="0 0 56 48" fill="none" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
    {children}
  </svg>
);

const HAND = "#FFD9B8";

export const DpadArt = svg(
  <>
    <path d="M22 6h12v12h12v12H34v12H22V30H10V18h12z" fill="#3b4170" stroke="#6a72b5" strokeWidth="2" />
    <path d="M44 24l-6-4.5v9z" fill="#FFCA3A" stroke="#FFCA3A" strokeWidth="2" />
  </>
);

export const StickArt = svg(
  <>
    <circle cx="28" cy="24" r="20" fill="#3b4170" stroke="#6a72b5" strokeWidth="2" />
    <circle cx="35" cy="18" r="9" fill="#F2545B" stroke="#A32833" strokeWidth="2" />
  </>
);

export const ButtonArt = svg(
  <>
    <circle cx="28" cy="27" r="17" fill="#A32833" />
    <circle cx="28" cy="22" r="17" fill="#F2545B" />
    <path d="M20 17a10 10 0 0 1 7-6" stroke="#fff" strokeWidth="3" opacity="0.6" />
  </>
);

export const SwipeArt = svg(
  <>
    <path d="M10 32h22a8 8 0 0 0 8-8V12M33 18l7-8 7 8" stroke="#FFCA3A" strokeWidth="4" />
    <circle cx="10" cy="32" r="6" fill={HAND} />
  </>
);

export const DragArt = svg(
  <>
    <path d="M28 6v36M8 24h40M22 11l6-6 6 6M22 37l6 6 6-6M13 18l-6 6 6 6M43 18l6 6-6 6" stroke="#8f97dd" strokeWidth="3" />
    <circle cx="28" cy="24" r="8" fill={HAND} />
  </>
);

export const KeysArt = svg(
  <g fontSize="11" fontWeight="800" fill="#24305E" textAnchor="middle" fontFamily="inherit">
    {[
      [28, 4, "W"],
      [12, 24, "A"],
      [28, 24, "S"],
      [44, 24, "D"],
    ].map(([x, y, k]) => (
      <g key={k}>
        <rect x={Number(x) - 7.5} y={Number(y)} width="15" height="18" rx="4" fill="#8f97dd" />
        <rect x={Number(x) - 7.5} y={Number(y)} width="15" height="15" rx="4" fill="#fff" />
        <text x={x} y={Number(y) + 11.5}>
          {k}
        </text>
      </g>
    ))}
  </g>
);
