import { CatSvg } from "@/components/svg/animals";

/** 寶寶鋼琴「換聲音」按鈕上的圖 */
export function TimbreIcon({ id }: { id: string }) {
  if (id === "cat") return <CatSvg size={36} />;
  return (
    <svg viewBox="0 0 32 32" width={32} height={32} aria-hidden>
      {ART[id]}
    </svg>
  );
}

const ART: Record<string, React.ReactNode> = {
  piano: (
    <>
      <rect x={2} y={6} width={28} height={21} rx={4} fill="#24305E" />
      {[0, 1, 2, 3].map((i) => (
        <rect key={i} x={5 + i * 5.7} y={10} width={5} height={14} rx={1.5} fill="#fff" />
      ))}
      {[0, 1, 2].map((i) => (
        <rect key={i} x={8.6 + i * 5.7} y={10} width={3.4} height={8} rx={1} fill="#24305E" />
      ))}
    </>
  ),
  xylophone: (
    <>
      {["#F2545B", "#FFCA3A", "#38B36A", "#3D8BFD"].map((c, i) => (
        <rect key={c} x={2 + i * 7} y={5 + i * 2} width={6} height={23 - i * 4} rx={2.5} fill={c} />
      ))}
      <path d="M10 28L27 6" stroke="#754E33" strokeWidth={2.4} strokeLinecap="round" />
      <circle cx={27} cy={5} r={3.6} fill="#A0714F" />
    </>
  ),
  musicbox: (
    <>
      <path d="M16 4c-6 0-8.5 5-8.5 11 0 4-1.5 6-3.5 8h24c-2-2-3.5-4-3.5-8C24.5 9 22 4 16 4z" fill="#FFCA3A" />
      <path d="M4 23h24v2.5a1.5 1.5 0 0 1-1.5 1.5h-21A1.5 1.5 0 0 1 4 25.5z" fill="#DB9E10" />
      <circle cx={16} cy={28.5} r={2.6} fill="#DB9E10" />
      <circle cx={16} cy={4} r={2.2} fill="#DB9E10" />
      <path d="M12 9c-1.5 2-1.7 4-1.7 6" stroke="#FFF3CC" strokeWidth={2} strokeLinecap="round" fill="none" />
    </>
  ),
  bird: (
    <>
      <path d="M5 17a10 10 0 0 1 19-4.5l5 1.5-4.5 3A10 10 0 0 1 5 18z" fill="#3D8BFD" />
      <path d="M24.5 11l5.5 2.5-5 2z" fill="#FF8A3D" />
      <path d="M9 18c3-4 8-3 10 0-1 5-8 6-10 0z" fill="#9CC6FF" />
      <circle cx={20.5} cy={11.5} r={1.8} fill="#24305E" />
      <path d="M5 17L1 13M5 18.5L1 19" stroke="#2163C9" strokeWidth={2.4} strokeLinecap="round" />
      <path d="M13 27v3M17 27v3" stroke="#FF8A3D" strokeWidth={2} strokeLinecap="round" />
    </>
  ),
};

/** 「跟著彈」：一隻手指按在亮亮的鍵上 */
export function FollowIcon() {
  return (
    <svg viewBox="0 0 28 28" width={28} height={28} aria-hidden>
      <path d="M8 4.5l1.8 3.8 4 .5-3 2.8.8 4L8 13.7l-3.6 1.9.8-4-3-2.8 4-.5z" fill="#FFCA3A" stroke="#DB9E10" strokeWidth={1} />
      <path
        d="M13 12.5a2.2 2.2 0 0 1 4.4 0v5l5.2 1c1.7.4 2.6 1.5 2.4 3.2l-.6 4.8H14.2l-4-6c-1-1.7.9-3.2 2.3-2l.5.5z"
        fill="#fff"
        stroke="#24305E"
        strokeWidth={1.8}
        strokeLinejoin="round"
      />
    </svg>
  );
}
