/**
 * 數一數的圖：水果沿用共用的 SVG，其他可以數的東西（星星、小魚、小鴨…）畫在這裡，
 * 都是 100×100 的座標，外層給多大就畫多大。另外還有貼紙外框與小圖示。
 */

import type { ReactNode } from "react";
import { AppleSvg, BananaSvg, GrapeSvg, OrangeSvg, StrawberrySvg } from "@/components/svg/fruits";
import type { KindId } from "@/lib/counting/counting";

function starPoints(cx: number, cy: number, outer: number, inner: number): string {
  const pts: string[] = [];
  for (let i = 0; i < 10; i++) {
    const r = i % 2 === 0 ? outer : inner;
    const a = (Math.PI * i) / 5 - Math.PI / 2;
    pts.push(`${(cx + Math.cos(a) * r).toFixed(1)},${(cy + Math.sin(a) * r).toFixed(1)}`);
  }
  return pts.join(" ");
}

function Star() {
  return (
    <>
      <polygon points={starPoints(50, 53, 42, 19)} fill="#FFD54F" stroke="#FFB300" strokeWidth={5} strokeLinejoin="round" />
      <circle cx={41} cy={52} r={3.2} fill="#5D4037" />
      <circle cx={59} cy={52} r={3.2} fill="#5D4037" />
      <path d="M43 61 Q50 67 57 61" stroke="#5D4037" strokeWidth={2.5} fill="none" strokeLinecap="round" />
      <ellipse cx={38} cy={38} rx={5} ry={3} fill="#fff" opacity={0.6} transform="rotate(-30 38 38)" />
    </>
  );
}

function Fish() {
  return (
    <>
      <path d="M70 50 L94 30 Q90 50 94 70Z" fill="#FF8A65" />
      <path d="M40 26 Q52 10 64 28Z" fill="#FF8A65" />
      <ellipse cx={44} cy={50} rx={36} ry={25} fill="#FFA726" />
      <path d="M50 32 Q60 50 50 68" stroke="#FB8C00" strokeWidth={4} fill="none" strokeLinecap="round" />
      <path d="M62 36 Q69 50 62 64" stroke="#FB8C00" strokeWidth={4} fill="none" strokeLinecap="round" />
      <path d="M36 56 Q44 66 52 58Z" fill="#FF8A65" />
      <circle cx={25} cy={44} r={7} fill="#fff" />
      <circle cx={24} cy={45} r={4} fill="#333" />
      <path d="M12 56 Q17 60 22 57" stroke="#BF360C" strokeWidth={2.2} fill="none" strokeLinecap="round" />
      <ellipse cx={36} cy={36} rx={9} ry={4} fill="#fff" opacity={0.35} transform="rotate(-15 36 36)" />
    </>
  );
}

function Duck() {
  return (
    <>
      <ellipse cx={54} cy={66} rx={34} ry={24} fill="#FFD54F" />
      <path d="M82 54 Q96 48 90 66 Q86 70 78 68Z" fill="#FFCA28" />
      <circle cx={34} cy={36} r={21} fill="#FFD54F" />
      <path d="M17 36 L2 40 Q6 48 18 45Z" fill="#FF8F00" />
      <circle cx={29} cy={31} r={4} fill="#333" />
      <circle cx={30.2} cy={29.8} r={1.3} fill="#fff" />
      <ellipse cx={38} cy={42} rx={5} ry={3} fill="#FFAB91" opacity={0.7} />
      <path d="M46 62 Q62 52 74 64 Q62 78 46 62Z" fill="#FFB300" />
    </>
  );
}

function Balloon() {
  return (
    <>
      <path d="M50 68 Q44 80 52 86 Q58 92 50 98" stroke="#90A4AE" strokeWidth={2.5} fill="none" strokeLinecap="round" />
      <path d="M44 70 L56 70 L50 62Z" fill="#1E88E5" />
      <ellipse cx={50} cy={36} rx={29} ry={33} fill="#42A5F5" />
      <ellipse cx={38} cy={24} rx={7} ry={11} fill="#fff" opacity={0.45} transform="rotate(-20 38 24)" />
    </>
  );
}

function Flower() {
  return (
    <>
      {[0, 1, 2, 3, 4, 5].map((i) => (
        <ellipse key={i} cx={50} cy={24} rx={15} ry={20} fill={i % 2 ? "#F06292" : "#F48FB1"} transform={`rotate(${i * 60} 50 50)`} />
      ))}
      <circle cx={50} cy={50} r={15} fill="#FFD54F" />
      <circle cx={44} cy={48} r={2.4} fill="#5D4037" />
      <circle cx={56} cy={48} r={2.4} fill="#5D4037" />
      <path d="M44 55 Q50 60 56 55" stroke="#5D4037" strokeWidth={2.2} fill="none" strokeLinecap="round" />
    </>
  );
}

function Car() {
  return (
    <>
      <path d="M26 46 Q30 24 46 24 L62 24 Q74 24 80 46Z" fill="#EF5350" />
      <path d="M34 44 Q36 31 46 31 L50 31 L50 44Z" fill="#E3F2FD" />
      <path d="M56 31 L62 31 Q69 31 72 44 L56 44Z" fill="#E3F2FD" />
      <rect x={6} y={44} width={88} height={28} rx={12} fill="#E53935" />
      <rect x={84} y={50} width={8} height={7} rx={3} fill="#FFF59D" />
      <rect x={12} y={50} width={30} height={5} rx={2.5} fill="#fff" opacity={0.3} />
      <circle cx={28} cy={74} r={13} fill="#37474F" />
      <circle cx={28} cy={74} r={5.5} fill="#CFD8DC" />
      <circle cx={72} cy={74} r={13} fill="#37474F" />
      <circle cx={72} cy={74} r={5.5} fill="#CFD8DC" />
    </>
  );
}

function Cookie() {
  return (
    <>
      <circle cx={50} cy={52} r={40} fill="#D7A86E" />
      <circle cx={50} cy={50} r={38} fill="#E6BE8A" />
      {[
        [34, 36, 6],
        [60, 30, 5],
        [68, 54, 6.5],
        [44, 58, 5.5],
        [30, 62, 4.5],
        [56, 74, 5],
      ].map(([x, y, r]) => (
        <circle key={`${x},${y}`} cx={x} cy={y} r={r} fill="#5D4037" />
      ))}
      <ellipse cx={36} cy={24} rx={10} ry={4} fill="#fff" opacity={0.3} transform="rotate(-25 36 24)" />
    </>
  );
}

const DRAWN: Partial<Record<KindId, () => ReactNode>> = {
  star: Star,
  fish: Fish,
  duck: Duck,
  balloon: Balloon,
  flower: Flower,
  car: Car,
  cookie: Cookie,
};

const FRUIT: Partial<Record<KindId, (props: { size?: number }) => ReactNode>> = {
  apple: AppleSvg,
  banana: BananaSvg,
  grape: GrapeSvg,
  orange: OrangeSvg,
  strawberry: StrawberrySvg,
};

/** 一個可以數的東西，填滿外層的框 */
export function KindArt({ id }: { id: KindId }) {
  const Drawn = DRAWN[id];
  if (Drawn) {
    return (
      <svg viewBox="0 0 100 100" className="block w-full h-full" aria-hidden>
        <Drawn />
      </svg>
    );
  }
  const Fruit = FRUIT[id];
  // 共用的水果圖用 width／height 屬性定大小，這裡用 CSS 蓋過去
  return <span className="block w-full h-full [&>svg]:block [&>svg]:w-full [&>svg]:h-full">{Fruit && <Fruit />}</span>;
}

/** 花邊圓形貼紙；還沒拿到的時候只有灰色的輪廓 */
export function Sticker({ id, color, earned }: { id: KindId; color: string; earned: boolean }) {
  const bumps = 14;
  let d = "";
  for (let i = 0; i < bumps; i++) {
    const a0 = (Math.PI * 2 * i) / bumps;
    const a1 = (Math.PI * 2 * (i + 1)) / bumps;
    const am = (a0 + a1) / 2;
    const p = (a: number, r: number) => `${(50 + Math.cos(a) * r).toFixed(1)} ${(50 + Math.sin(a) * r).toFixed(1)}`;
    if (i === 0) d += `M${p(a0, 43)}`;
    d += ` Q${p(am, 53)} ${p(a1, 43)}`;
  }
  return (
    <span className="relative block w-full h-full">
      <svg viewBox="0 0 100 100" className="absolute inset-0 w-full h-full" aria-hidden>
        <path d={`${d}Z`} fill={earned ? color : "#ECEFF1"} stroke={earned ? "#fff" : "#CFD8DC"} strokeWidth={3} />
        <circle cx={50} cy={50} r={35} fill="#fff" opacity={earned ? 0.92 : 0.6} />
      </svg>
      <span className="absolute inset-[21%]" style={earned ? undefined : { filter: "grayscale(1)", opacity: 0.25 }}>
        <KindArt id={id} />
      </span>
    </span>
  );
}

export function StarIcon({ filled = true }: { filled?: boolean }) {
  return (
    <svg viewBox="0 0 100 100" className="block w-full h-full" aria-hidden>
      <polygon
        points={starPoints(50, 53, 44, 19)}
        fill={filled ? "#FFD54F" : "#fff"}
        stroke={filled ? "#FFB300" : "#D7CCC8"}
        strokeWidth={6}
        strokeLinejoin="round"
      />
    </svg>
  );
}

export function SpeakerIcon() {
  return (
    <svg viewBox="0 0 24 24" className="block w-full h-full" fill="none" stroke="currentColor" strokeWidth={2.4} strokeLinecap="round" strokeLinejoin="round" aria-hidden>
      <path d="M4 9.5h3.5L12 6v12l-4.5-3.5H4z" fill="currentColor" />
      <path d="M15.5 9.5a3.5 3.5 0 0 1 0 5M18 7a7 7 0 0 1 0 10" />
    </svg>
  );
}

/** 關卡圖示：九宮格 */
export function GridIcon() {
  return (
    <svg viewBox="0 0 24 24" className="block w-full h-full" fill="currentColor" aria-hidden>
      {[3, 10, 17].map((y) => [3, 10, 17].map((x) => <rect key={`${x},${y}`} x={x} y={y} width={4.6} height={4.6} rx={1.4} />))}
    </svg>
  );
}

/** 「拿幾個」的盤子 */
export function PlateArt() {
  return (
    <svg viewBox="0 0 200 40" preserveAspectRatio="none" className="block w-full h-full" aria-hidden>
      <ellipse cx={100} cy={24} rx={98} ry={15} fill="#000" opacity={0.08} />
      <ellipse cx={100} cy={20} rx={98} ry={16} fill="#fff" stroke="#E0E0E0" strokeWidth={2} />
      <ellipse cx={100} cy={19} rx={74} ry={9} fill="none" stroke="#EEEEEE" strokeWidth={2} />
    </svg>
  );
}
