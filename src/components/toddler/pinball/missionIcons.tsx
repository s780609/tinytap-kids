import type { GoalKind } from "@/lib/pinball/missions";

/** 任務目標的小圖：跟檯面上要打的東西長得一樣，看不懂字也對得起來 */
const ART: Record<GoalKind, React.ReactNode> = {
  targets: (
    <>
      <circle cx="12" cy="12" r="9.5" fill="#fff" />
      <circle cx="12" cy="12" r="9.5" fill="none" stroke="#F2545B" strokeWidth="3" />
      <circle cx="12" cy="12" r="4" fill="#F2545B" />
    </>
  ),
  wormhole: (
    <>
      <circle cx="12" cy="12" r="9.5" fill="#2A0A4A" stroke="#EA80FC" strokeWidth="2" />
      <path d="M12 12c1-3 5-2 5 1s-4 5-7 3-3-8 2-9" fill="none" stroke="#F3B8FF" strokeWidth="2.2" strokeLinecap="round" />
    </>
  ),
  ramp: (
    <path
      d="M7 21V10a5 5 0 0 1 10 0v3M12.8 10.5L17 14.5l4-4"
      fill="none"
      stroke="#69F0AE"
      strokeWidth="3.2"
      strokeLinecap="round"
      strokeLinejoin="round"
    />
  ),
  planets: (
    <>
      <circle cx="12" cy="12" r="7" fill="#FF80AB" />
      <circle cx="9.5" cy="9.5" r="2" fill="#fff" opacity="0.6" />
      <ellipse cx="12" cy="12.5" rx="11" ry="3.4" fill="none" stroke="#FFE3EE" strokeWidth="2" transform="rotate(-16 12 12)" />
    </>
  ),
  stars: (
    <path
      d="M12 2.6l2.8 5.9 6.4.9-4.6 4.5 1.1 6.4L12 17.2l-5.7 3.1 1.1-6.4L2.8 9.4l6.4-.9z"
      fill="#FFD740"
      stroke="#E0A100"
      strokeWidth="1.5"
      strokeLinejoin="round"
    />
  ),
  slings: (
    <path d="M5 3.5v14l9.5 3z" fill="#B05CE0" stroke="#EFB7FF" strokeWidth="2.4" strokeLinejoin="round" />
  ),
};

export function GoalIcon({ kind, size = 22 }: { kind: GoalKind; size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" className="shrink-0" aria-hidden>
      {ART[kind]}
    </svg>
  );
}

/** 剩下的彈珠：鋼珠，打掉的變成空洞 */
export function BallPip({ on, size = 18 }: { on: boolean; size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 20 20" className="shrink-0" aria-hidden>
      {on ? (
        <>
          <circle cx="10" cy="10" r="8.5" fill="#8FA5BC" />
          <circle cx="9.3" cy="9.2" r="7" fill="#E6EFF7" />
          <circle cx="7" cy="6.8" r="2.3" fill="#fff" />
        </>
      ) : (
        <circle cx="10" cy="10" r="7" fill="rgb(0 0 0 / 0.35)" stroke="rgb(255 255 255 / 0.25)" strokeWidth="1.5" />
      )}
    </svg>
  );
}
