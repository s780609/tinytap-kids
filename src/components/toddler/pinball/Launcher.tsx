/** 拉桿往下拉的距離（圖上的單位） */
const TRAVEL = 54;
const BARS = 9;
const BAR_COLORS = ["#8BE28B", "#8BE28B", "#C6E36A", "#FFE066", "#FFE066", "#FFC04D", "#FF9A4D", "#FF7A5C", "#FF5C6C"];

/**
 * 彈珠等發射時跳出來的大拉桿：發射軌道的放大圖。畫面上任何地方往下拖都算在拉，
 * 這裡只負責看得清楚（彈珠、彈簧、力道），所以不擋手指。
 */
export default function Launcher({
  ratio,
  last,
  pulling,
  warm = false,
  style,
}: {
  /** 拉了多少，0～1 */
  ratio: number;
  /** 上一次放開時拉到哪裡：旁邊留一個記號，下次可以拉多一點或少一點 */
  last: number | null;
  pulling: boolean;
  /** 夜市的暖色；不給就是太空的霓虹藍 */
  warm?: boolean;
  style?: React.CSSProperties;
}) {
  const dy = ratio * TRAVEL;
  const base = 118;
  const plate = 46 + dy;
  const coils = Array.from({ length: 9 }, (_, i) => `${i % 2 ? 78 : 58},${plate + 6 + ((base - plate - 6) * i) / 8}`).join(" ");
  const barY = (i: number) => 206 - i * 21;
  const strong = ratio > 0.08;
  return (
    <div className={`launcher ${warm ? "launcher-warm" : ""}`} style={style} aria-hidden>
      <div className="launcher-label">{pulling && strong ? "放開！" : "往下拉"}</div>
      <svg viewBox="0 0 112 226" className="block w-full">
        <rect x="42" y="4" width="52" height="116" rx="14" className="launcher-lane" />
        {/* 力道 */}
        {BAR_COLORS.map((c, i) => (
          <rect
            key={i}
            x="8"
            y={barY(i)}
            width="20"
            height="15"
            rx="5"
            fill={c}
            opacity={strong && ratio * BARS > i ? 1 : 0.22}
          />
        ))}
        {last !== null && (
          <path d={`M30 ${221 - last * 189} l9 -6 v12 z`} fill="#fff" stroke="#24305E" strokeWidth="1.5" strokeLinejoin="round" />
        )}
        {/* 彈簧、拉桿與把手 */}
        <polyline points={coils} fill="none" stroke="#DCE4EE" strokeWidth="4" strokeLinejoin="round" strokeLinecap="round" />
        <rect x="64" y={plate} width="8" height="106" rx="4" fill="#B8C4D6" />
        <rect x="42" y={base} width="52" height="9" rx="4" fill="#5B6B8C" />
        <rect x="50" y={plate} width="36" height="8" rx="4" fill="#F4F7FB" />
        <circle cx="68" cy={plate - 14} r="13" fill="#9DB1C6" />
        <circle cx="67" cy={plate - 15} r="11" fill="#E3EDF6" />
        <circle cx="63" cy={plate - 19} r="3.5" fill="#fff" />
        <g transform={`translate(68 ${142 + dy})`}>
          <circle r="27" cy="3" fill="#A81F33" />
          <circle r="27" fill="#F2545B" />
          <circle cx="-8" cy="-9" r="7" fill="#fff" opacity="0.55" />
        </g>
        {!pulling && (
          <g className="launcher-hint" fill="none" stroke="#FFE066" strokeWidth="6" strokeLinecap="round" strokeLinejoin="round">
            <path d="M56 182 l12 10 l12 -10" />
            <path d="M56 199 l12 10 l12 -10" />
          </g>
        )}
      </svg>
    </div>
  );
}
