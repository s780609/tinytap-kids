/**
 * 介面圖示：同一種圓頭實心畫法，顏色跟著文字（currentColor）。
 * 按鈕上的圖示一律用這裡的，不用 emoji（每台裝置長得不一樣，舊裝置還會變方塊）。
 */
const PATHS = {
  back: <path d="M15 5l-7 7 7 7" />,
  close: <path d="M6 6l12 12M18 6L6 18" />,
  check: <path d="M5 13l4.5 4.5L19 7.5" />,
  plus: <path d="M12 5v14M5 12h14" />,
  next: <path d="M4 12h15M13 6l6 6-6 6" />,
  left: <path d="M20 12H5M11 6l-6 6 6 6" />,
  menu: <path d="M5 7h14M5 12h14M5 17h14" />,
  restart: <path d="M19.5 12a7.5 7.5 0 1 1-2.4-5.5M19.5 3.5v4.2h-4.2" />,
  undo: <path d="M8.5 5L4 9.5 8.5 14M4.5 9.5H14a5.5 5.5 0 0 1 0 11h-3" />,
  redo: <path d="M15.5 5L20 9.5 15.5 14M19.5 9.5H10a5.5 5.5 0 0 0 0 11h3" />,
  swap: <path d="M4 8.5h14M14.5 4.5l4 4-4 4M20 16H6M9.5 12l-4 4 4 4" />,
  download: <path d="M12 4v11M7 10.5l5 5 5-5M5 20h14" />,
  help: <path d="M8.5 9a3.5 3.5 0 1 1 5 3.2c-1 .5-1.5 1.1-1.5 2.3M12 19v.01" />,
  volume: (
    <>
      <path d="M4 10v4h3.5L12 18V6L7.5 10H4z" fill="currentColor" />
      <path d="M15.5 9.5a3.5 3.5 0 0 1 0 5M18 7a7 7 0 0 1 0 10" />
    </>
  ),
  mute: (
    <>
      <path d="M4 10v4h3.5L12 18V6L7.5 10H4z" fill="currentColor" />
      <path d="M16 10l4 4M20 10l-4 4" />
    </>
  ),
  grid: (
    <g fill="currentColor" stroke="none">
      <rect x="4" y="4" width="7" height="7" rx="2" />
      <rect x="13" y="4" width="7" height="7" rx="2" />
      <rect x="4" y="13" width="7" height="7" rx="2" />
      <rect x="13" y="13" width="7" height="7" rx="2" />
    </g>
  ),
  play: <path d="M8 5.5v13l10.5-6.5z" fill="currentColor" />,
  pause: <path d="M8.5 6v12M15.5 6v12" strokeWidth={4} />,
  gear: (
    <>
      <circle cx="12" cy="12" r="5.5" strokeWidth={3.4} />
      <path d="M12 2.8v3M12 18.2v3M2.8 12h3M18.2 12h3M5.5 5.5l2.1 2.1M16.4 16.4l2.1 2.1M18.5 5.5l-2.1 2.1M7.6 16.4l-2.1 2.1" />
    </>
  ),
  lock: (
    <>
      <rect x="5" y="11" width="14" height="9.5" rx="3" fill="currentColor" stroke="none" />
      <path d="M8 11V8a4 4 0 0 1 8 0v3" />
    </>
  ),
  trophy: (
    <>
      <path d="M7.5 4h9v5a4.5 4.5 0 0 1-9 0z" fill="currentColor" />
      <path d="M7 5.5H4.2c0 3 1.2 4.6 3.6 5M17 5.5h2.8c0 3-1.2 4.6-3.6 5M12 14v4M8.5 20h7" />
    </>
  ),
  book: (
    <path
      d="M12 6.5C10 5 7 4.5 4 5v13c3-.5 6 0 8 1.5M12 6.5C14 5 17 4.5 20 5v13c-3-.5-6 0-8 1.5M12 6.5v13"
      strokeWidth={2.4}
    />
  ),
  trash: <path d="M5 7h14M9.5 7V4.5h5V7M7 7l1 13h8l1-13M10.5 11v5M13.5 11v5" strokeWidth={2.4} />,
  image: (
    <>
      <rect x="3.5" y="5" width="17" height="14" rx="3" strokeWidth={2.4} />
      <circle cx="9" cy="10" r="1.6" fill="currentColor" stroke="none" />
      <path d="M5 17l5-4 3 2.5 2.5-3L20 16" strokeWidth={2.4} />
    </>
  ),
  save: (
    <>
      <path d="M12 20.5S4 15.5 4 9.8A4.3 4.3 0 0 1 12 7.6a4.3 4.3 0 0 1 8 2.2c0 5.7-8 10.7-8 10.7z" fill="currentColor" />
    </>
  ),
  music: (
    <>
      <path d="M9 17V6l10-2v11" />
      <circle cx="6.8" cy="17" r="2.4" fill="currentColor" />
      <circle cx="16.8" cy="15" r="2.4" fill="currentColor" />
    </>
  ),
  dice: (
    <>
      <rect x="4" y="4" width="16" height="16" rx="4.5" strokeWidth={2.6} />
      <g fill="currentColor" stroke="none">
        <circle cx="8.8" cy="8.8" r="1.6" />
        <circle cx="15.2" cy="8.8" r="1.6" />
        <circle cx="12" cy="12" r="1.6" />
        <circle cx="8.8" cy="15.2" r="1.6" />
        <circle cx="15.2" cy="15.2" r="1.6" />
      </g>
    </>
  ),
} as const;

export type IconName = keyof typeof PATHS;

export function Icon({ name, size = 24, className = "" }: { name: IconName; size?: number; className?: string }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={3}
      strokeLinecap="round"
      strokeLinejoin="round"
      className={`shrink-0 ${className}`}
      aria-hidden
    >
      {PATHS[name]}
    </svg>
  );
}

const STAR = "M12 2.6l2.8 5.9 6.4.9-4.6 4.5 1.1 6.4L12 17.2l-5.7 3.1 1.1-6.4L2.8 9.4l6.4-.9z";

/** 一顆星；沒拿到是淺淺的凹槽 */
export function Star({ on = true, size = 20, className = "" }: { on?: boolean; size?: number; className?: string }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" className={`shrink-0 ${className}`} aria-hidden>
      <path
        d={STAR}
        fill={on ? "#FFCA3A" : "currentColor"}
        stroke={on ? "#DB9E10" : "currentColor"}
        strokeWidth={2}
        strokeLinejoin="round"
        opacity={on ? 1 : 0.16}
      />
    </svg>
  );
}

/** 一排星星：n 顆亮、其他是凹槽 */
export function Stars({ n, of = 3, size = 20, className = "" }: { n: number; of?: number; size?: number; className?: string }) {
  return (
    <span className={`inline-flex items-center gap-0.5 ${className}`} role="img" aria-label={`${n} / ${of} 顆星`}>
      {Array.from({ length: of }, (_, i) => (
        <Star key={i} on={i < n} size={size} />
      ))}
    </span>
  );
}
