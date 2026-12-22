/** 城市狂飆的圖示（24×24）；顏色固定，畫在哪種底色上都看得清楚 */
const LINE = "#24305E";

function icon(children: React.ReactNode) {
  return function CityIcon({ size = 24 }: { size?: number }) {
    return (
      <svg width={size} height={size} viewBox="0 0 24 24" fill="none" strokeLinecap="round" strokeLinejoin="round" className="shrink-0" aria-hidden>
        {children}
      </svg>
    );
  };
}

export const CashIcon = icon(
  <>
    <circle cx="12" cy="12" r="9.5" fill="#FFCA3A" stroke="#DB9E10" strokeWidth="2" />
    <path d="M15 8.5c-.8-1-5.5-1.5-5.5 1.2 0 2.8 5.5 1.7 5.5 4.5 0 2.6-5 2.3-6 .9M12 5.8v12.4" stroke="#7A5300" strokeWidth="1.9" />
  </>
);

export const WantedStar = ({ on, size = 20 }: { on: boolean; size?: number }) => (
  <svg width={size} height={size} viewBox="0 0 24 24" className="shrink-0" aria-hidden>
    <path
      d="M12 2.5l2.9 6 6.6.9-4.8 4.6 1.2 6.5L12 17.4l-5.9 3.1 1.2-6.5L2.5 9.4l6.6-.9z"
      fill={on ? "#FFCA3A" : "rgb(255 255 255 / 0.22)"}
      stroke={on ? "#C23540" : "none"}
      strokeWidth="1.5"
      strokeLinejoin="round"
    />
  </svg>
);

/** 車子（上車、坐車） */
export const CarIcon = icon(
  <>
    <path d="M4 12l2-5.5h12l2 5.5" fill="#DFECFF" stroke={LINE} strokeWidth="1.8" />
    <rect x="2.5" y="11" width="19" height="6.5" rx="2.5" fill="#F2545B" stroke={LINE} strokeWidth="1.8" />
    <circle cx="7" cy="18" r="2.3" fill={LINE} />
    <circle cx="17" cy="18" r="2.3" fill={LINE} />
    <path d="M5 13.8h2M17 13.8h2" stroke="#FFF3CC" strokeWidth="1.8" />
  </>
);

/** 下車：從門走出去 */
export const ExitIcon = icon(
  <>
    <path d="M11 4H5.5v16H11" stroke="#fff" strokeWidth="2.6" />
    <path d="M10 12h10M16 7.5l4.5 4.5-4.5 4.5" stroke="#fff" strokeWidth="2.6" />
  </>
);

export const FistIcon = icon(
  <>
    <path d="M5 9.5A3.5 3.5 0 0 1 8.5 6h7A4.5 4.5 0 0 1 20 10.5V13a5 5 0 0 1-5 5H9a4 4 0 0 1-4-4z" fill="#F2545B" stroke="#fff" strokeWidth="1.6" />
    <path d="M5 12.5h5a2 2 0 0 0 0-4" stroke="#fff" strokeWidth="1.6" />
    <rect x="8" y="17.5" width="8" height="3.5" rx="1.2" fill="#fff" />
  </>
);

export const WaterIcon = icon(
  <>
    <path d="M3 8.5h11v4H9.5L8.5 18H4.5l1-5.5H3z" fill="#FF8A3D" stroke="#fff" strokeWidth="1.5" />
    <rect x="5" y="4.5" width="6" height="4" rx="1.5" fill="#BFE6FF" stroke="#fff" strokeWidth="1.5" />
    <path d="M17 10.5h1.2M20.5 7.5l.8-.7M20.5 13.5l.8.7M21 10.5h1" stroke="#fff" strokeWidth="2" />
  </>
);

export const HornIcon = icon(
  <>
    <path d="M3.5 10v4h3.5l8 4.5v-13L7 10z" fill="#FFF3CC" stroke={LINE} strokeWidth="1.7" />
    <path d="M18 9.5a4 4 0 0 1 0 5M20.5 7a8 8 0 0 1 0 10" stroke={LINE} strokeWidth="2" />
  </>
);

export const SirenIcon = icon(
  <>
    <path d="M6.5 17v-4.5a5.5 5.5 0 0 1 11 0V17z" fill="#F2545B" stroke="#fff" strokeWidth="1.7" />
    <rect x="4.5" y="17" width="15" height="3.5" rx="1.5" fill="#fff" />
    <path d="M12 2.5v1.5M4.5 5.5l1.2 1.2M19.5 5.5l-1.2 1.2" stroke="#fff" strokeWidth="2.2" />
  </>
);

/** 甩尾：車輪拉出的彎彎胎痕 */
export const DriftIcon = icon(
  <>
    <path d="M4 20c0-7 3-10.5 9-11M8.5 20.5c0-5 2-7.5 6-8" stroke="#fff" strokeWidth="2.2" strokeDasharray="3.2 2.6" />
    <rect x="13" y="4" width="8" height="8" rx="2.2" transform="rotate(28 17 8)" fill="#FFCA3A" stroke="#fff" strokeWidth="1.5" />
  </>
);

export const TaxiIcon = icon(
  <>
    <rect x="9.5" y="3" width="5" height="3" rx="1" fill="#fff" stroke={LINE} strokeWidth="1.5" />
    <path d="M4.5 12l1.8-5h11.4l1.8 5" fill="#DFECFF" stroke={LINE} strokeWidth="1.7" />
    <rect x="2.5" y="11" width="19" height="6.5" rx="2.2" fill="#FFCA3A" stroke={LINE} strokeWidth="1.7" />
    <path d="M6 14.2h2M10 14.2h2M14 14.2h2" stroke={LINE} strokeWidth="2" strokeLinecap="butt" />
    <circle cx="7" cy="18.5" r="2" fill={LINE} />
    <circle cx="17" cy="18.5" r="2" fill={LINE} />
  </>
);

export const PersonIcon = icon(
  <>
    <circle cx="12" cy="7.5" r="4" fill="#FFD9B8" stroke="#fff" strokeWidth="1.5" />
    <path d="M4.5 21c0-5 3-8 7.5-8s7.5 3 7.5 8z" fill="#3D8BFD" stroke="#fff" strokeWidth="1.5" />
  </>
);

export const RadioIcon = icon(
  <>
    <path d="M7 7.5L16.5 3" stroke="currentColor" strokeWidth="2" />
    <rect x="3" y="7.5" width="18" height="12.5" rx="3" fill="currentColor" />
    <circle cx="8.5" cy="13.7" r="3" fill="#fff" />
    <path d="M14.5 11.5h3.5M14.5 15.5h3.5" stroke="#fff" strokeWidth="2" />
  </>
);

export const HeliIcon = icon(
  <>
    <path d="M3 5h15M10.5 5v3.5" stroke="#fff" strokeWidth="1.9" />
    <path d="M4.5 13a5.5 5 0 0 1 5.5-4.5h3c2.5 0 3.5 1.5 4 3l4.5.5v2.5h-5c-1 2-2.5 3-5 3H9A4.5 4.5 0 0 1 4.5 13z" fill="#3D8BFD" stroke="#fff" strokeWidth="1.5" />
    <path d="M6 20.5h10" stroke="#fff" strokeWidth="1.9" />
  </>
);

export const MoonIcon = icon(<path d="M19.5 14.5A8.5 8.5 0 0 1 9.5 4.5a8.5 8.5 0 1 0 10 10z" fill="#FFF3CC" />);

export const SunIcon = icon(
  <>
    <circle cx="12" cy="12" r="4.5" fill="#FFCA3A" />
    <path d="M12 2.5v2.5M12 19v2.5M2.5 12H5M19 12h2.5M5.3 5.3L7 7M17 17l1.7 1.7M18.7 5.3L17 7M7 17l-1.7 1.7" stroke="#FFCA3A" strokeWidth="2.2" />
  </>
);

export const BagIcon = icon(
  <>
    <path d="M4.5 8.5h15l1 12h-17z" fill="#FF8A3D" stroke="#fff" strokeWidth="1.6" />
    <path d="M8.5 11V7a3.5 3.5 0 0 1 7 0v4" stroke="#fff" strokeWidth="2" />
  </>
);

export const DonutIcon = icon(
  <>
    <circle cx="12" cy="12" r="9" fill="#D9A066" />
    <circle cx="12" cy="11.5" r="7.8" fill="#F0629B" />
    <circle cx="12" cy="12" r="2.8" fill="#14173F" />
    <path d="M8 8.5l.8.8M15.5 7.5l-.6 1M7.5 14.5h1M16.5 14l.8.6M11.5 6.5h1" stroke="#fff" strokeWidth="1.7" />
  </>
);
