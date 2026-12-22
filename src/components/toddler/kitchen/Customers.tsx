/**
 * 小小廚房「客人點餐」的動物客人：小熊、小兔、小貓、小豬（100×100 的 SVG）。
 * mood = "happy" 時瞇眼大笑、臉紅紅；"wait" 是等餐時的樣子；"open" 張大嘴巴準備咬。
 */

import type { CustomerId } from "@/lib/kitchen/kitchen";

export type Mood = "wait" | "happy" | "open";

interface Look {
  face: string;
  inner: string;
  ears: (face: string, inner: string) => React.ReactNode;
  muzzle?: React.ReactNode;
  whiskers?: boolean;
}

const LOOKS: Record<CustomerId, Look> = {
  bear: {
    face: "#A1887F",
    inner: "#D7CCC8",
    ears: (f, i) => (
      <>
        <circle cx={24} cy={26} r={13} fill={f} />
        <circle cx={76} cy={26} r={13} fill={f} />
        <circle cx={24} cy={26} r={7} fill={i} />
        <circle cx={76} cy={26} r={7} fill={i} />
      </>
    ),
    muzzle: <ellipse cx={50} cy={66} rx={15} ry={11} fill="#D7CCC8" />,
  },
  rabbit: {
    face: "#FAFAFA",
    inner: "#F8BBD0",
    ears: (f, i) => (
      <>
        <ellipse cx={36} cy={14} rx={8} ry={20} fill={f} stroke="#E0E0E0" strokeWidth={1.5} />
        <ellipse cx={64} cy={14} rx={8} ry={20} fill={f} stroke="#E0E0E0" strokeWidth={1.5} />
        <ellipse cx={36} cy={15} rx={4} ry={14} fill={i} />
        <ellipse cx={64} cy={15} rx={4} ry={14} fill={i} />
      </>
    ),
  },
  cat: {
    face: "#FFB74D",
    inner: "#FFE0B2",
    ears: (f, i) => (
      <>
        <path d="M16 38 L20 8 L42 24Z" fill={f} />
        <path d="M84 38 L80 8 L58 24Z" fill={f} />
        <path d="M22 32 L24 16 L36 25Z" fill={i} />
        <path d="M78 32 L76 16 L64 25Z" fill={i} />
      </>
    ),
    whiskers: true,
  },
  pig: {
    face: "#F8BBD0",
    inner: "#F48FB1",
    ears: (f, i) => (
      <>
        <path d="M18 34 L22 10 L40 24Z" fill={f} stroke={i} strokeWidth={2} strokeLinejoin="round" />
        <path d="M82 34 L78 10 L60 24Z" fill={f} stroke={i} strokeWidth={2} strokeLinejoin="round" />
      </>
    ),
    muzzle: (
      <>
        <ellipse cx={50} cy={64} rx={13} ry={9} fill="#F48FB1" />
        <ellipse cx={45} cy={64} rx={2.4} ry={3.2} fill="#AD1457" />
        <ellipse cx={55} cy={64} rx={2.4} ry={3.2} fill="#AD1457" />
      </>
    ),
  },
};

export function CustomerFace({ id, mood }: { id: CustomerId; mood: Mood }) {
  return (
    <svg viewBox="0 0 100 100" className="block w-full h-full" aria-hidden>
      <Face id={id} mood={mood} />
    </svg>
  );
}

/** 坐在桌子後面、圍著餐巾等著吃的客人 */
export function CustomerSeat({ id, mood }: { id: CustomerId; mood: Mood }) {
  const look = LOOKS[id];
  const line = id === "rabbit" ? "#E0E0E0" : "none";
  return (
    <svg viewBox="-20 -8 140 150" className="block w-full h-full overflow-visible" aria-hidden>
      <path d="M8 200 C4 118 24 84 50 84 C76 84 96 118 92 200Z" fill={look.face} stroke={line} strokeWidth={1.5} />
      <path d="M20 90 Q50 104 80 90 L68 122 Q50 140 32 122Z" fill="#fff" stroke="#E4E8F2" strokeWidth={1.5} strokeLinejoin="round" />
      <path d="M28 106 Q50 118 72 106 M32 117 Q50 130 68 117" stroke="#FF8FB1" strokeWidth={3} fill="none" />
      <Face id={id} mood={mood} />
    </svg>
  );
}

function Face({ id, mood }: { id: CustomerId; mood: Mood }) {
  const look = LOOKS[id];
  const happy = mood === "happy";
  const mouthY = id === "pig" ? 76 : 72;
  return (
    <>
      {look.ears(look.face, look.inner)}
      <ellipse cx={50} cy={56} rx={38} ry={35} fill={look.face} stroke={id === "rabbit" ? "#E0E0E0" : "none"} strokeWidth={1.5} />
      {look.muzzle}
      {happy ? (
        <>
          <path d="M30 48 Q36 40 42 48" stroke="#3E2723" strokeWidth={3.5} fill="none" strokeLinecap="round" />
          <path d="M58 48 Q64 40 70 48" stroke="#3E2723" strokeWidth={3.5} fill="none" strokeLinecap="round" />
        </>
      ) : (
        <>
          <circle cx={36} cy={47} r={4.5} fill="#3E2723" />
          <circle cx={64} cy={47} r={4.5} fill="#3E2723" />
          <circle cx={37.5} cy={45.5} r={1.5} fill="#fff" />
          <circle cx={65.5} cy={45.5} r={1.5} fill="#fff" />
        </>
      )}
      {id !== "pig" && <ellipse cx={50} cy={60} rx={5} ry={3.6} fill={id === "bear" ? "#4E342E" : "#EC407A"} />}
      {mood === "open" ? (
        <ellipse cx={50} cy={mouthY + 5} rx={13} ry={12} fill="#C62828" stroke="#3E2723" strokeWidth={2} />
      ) : happy ? (
        <path d={`M38 ${mouthY - 4} Q50 ${mouthY + 12} 62 ${mouthY - 4}Z`} fill="#C62828" stroke="#3E2723" strokeWidth={2} strokeLinejoin="round" />
      ) : (
        <path d={`M43 ${mouthY - 3} Q50 ${mouthY + 3} 57 ${mouthY - 3}`} stroke="#3E2723" strokeWidth={2.5} fill="none" strokeLinecap="round" />
      )}
      <ellipse cx={24} cy={62} rx={7} ry={4.5} fill="#FF8A80" opacity={happy ? 0.75 : 0.35} />
      <ellipse cx={76} cy={62} rx={7} ry={4.5} fill="#FF8A80" opacity={happy ? 0.75 : 0.35} />
      {look.whiskers && (
        <g stroke="#8D6E63" strokeWidth={1.5} strokeLinecap="round">
          <path d="M14 58 L30 61 M14 66 L30 64" />
          <path d="M86 58 L70 61 M86 66 L70 64" />
        </g>
      )}
    </>
  );
}

/** 開心時冒出來的愛心 */
export function HeartIcon({ color = "#EC407A" }: { color?: string }) {
  return (
    <svg viewBox="0 0 24 24" className="block w-full h-full" aria-hidden>
      <path d="M12 21 C5 15.5 2 12.5 2 8.5 A4.8 4.8 0 0 1 12 6 A4.8 4.8 0 0 1 22 8.5 C22 12.5 19 15.5 12 21Z" fill={color} />
      <ellipse cx={7.5} cy={8} rx={2} ry={1.3} fill="#fff" opacity={0.5} transform="rotate(-30 7.5 8)" />
    </svg>
  );
}

/** 打勾：點菜單上的配料放上去了 */
export function CheckIcon() {
  return (
    <svg viewBox="0 0 24 24" className="block w-full h-full" aria-hidden>
      <circle cx={12} cy={12} r={11} fill="#66BB6A" stroke="#fff" strokeWidth={2} />
      <path d="M7 12.5 L10.5 16 L17 8.5" stroke="#fff" strokeWidth={3} fill="none" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}
