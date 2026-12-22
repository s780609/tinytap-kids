/**
 * 數一數的圖：可以數的東西（水果、星星、小魚、小鴨…）都是 100×100 的座標，盡量畫滿整格，
 * 外層給多大就畫多大。另外還有貼紙外框與盤子。
 */

import type { ReactNode } from "react";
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

function Apple() {
  return (
    <>
      <path d="M50 24 Q49 12 56 5" stroke="#7A5136" strokeWidth={6} fill="none" strokeLinecap="round" />
      <path d="M56 17 Q64 3 82 8 Q76 23 56 17Z" fill="#5DBB63" />
      <path d="M50 25 C38 14 7 19 9 52 C10 77 27 96 40 95 C45 95 47 92 50 92 C53 92 55 95 60 95 C73 96 90 77 91 52 C93 19 62 14 50 25Z" fill="#F2545B" />
      <path d="M91 52 C90 77 73 96 60 95 C55 95 53 92 50 92 C66 90 78 72 78 48 C78 36 76 27 72 20 C84 22 92 34 91 52Z" fill="#D8414B" />
      <ellipse cx={29} cy={42} rx={8} ry={13} fill="#fff" opacity={0.45} transform="rotate(18 29 42)" />
    </>
  );
}

function Banana() {
  return (
    <>
      <path d="M72 6 L84 4 L85 18 C99 50 74 90 26 92 C16 92 10 88 9 81 C38 78 66 54 74 20Z" fill="#FFD54A" />
      <path d="M85 18 C99 50 74 90 26 92 C16 92 10 88 9 81 C56 86 82 56 80 12 L84 12Z" fill="#F4B929" />
      <path d="M72 6 L84 4 L85 15 L74 17Z" fill="#8A6A3B" />
      <path d="M9 81 Q10 90 20 92 L22 80Z" fill="#8A6A3B" />
      <path d="M68 42 Q58 62 38 73" stroke="#fff" strokeWidth={5} opacity={0.5} fill="none" strokeLinecap="round" />
    </>
  );
}

const GRAPES = [
  [30, 36],
  [50, 34],
  [70, 36],
  [22, 54],
  [40, 54],
  [60, 54],
  [78, 54],
  [31, 71],
  [50, 72],
  [69, 71],
  [41, 86],
  [59, 86],
];

function Grape() {
  return (
    <>
      <path d="M50 28 Q50 14 46 5" stroke="#7A5136" strokeWidth={6} fill="none" strokeLinecap="round" />
      <path d="M52 20 Q62 3 84 12 Q78 28 52 20Z" fill="#5DBB63" />
      {GRAPES.map(([x, y], i) => (
        <g key={`${x},${y}`}>
          <circle cx={x} cy={y} r={12.5} fill={i % 2 ? "#8465E8" : "#7353DB"} />
          <circle cx={x - 4} cy={y - 4} r={3.2} fill="#fff" opacity={0.45} />
        </g>
      ))}
    </>
  );
}

function Orange() {
  return (
    <>
      <circle cx={50} cy={54} r={42} fill="#FF9A3D" />
      <path d="M78 23 A42 42 0 0 1 32 92 A46 46 0 0 0 78 23Z" fill="#EE7F1F" />
      <path d="M50 17 Q58 0 80 7 Q74 25 50 17Z" fill="#5DBB63" />
      <circle cx={50} cy={17} r={4.5} fill="#7A5136" />
      {[
        [40, 66],
        [58, 72],
        [62, 50],
        [46, 46],
      ].map(([x, y]) => (
        <circle key={x} cx={x} cy={y} r={2.2} fill="#D96F14" opacity={0.6} />
      ))}
      <ellipse cx={28} cy={42} rx={7} ry={12} fill="#fff" opacity={0.45} transform="rotate(28 28 42)" />
    </>
  );
}

function Strawberry() {
  return (
    <>
      <path d="M50 22 C80 12 98 32 88 57 C81 76 62 97 50 97 C38 97 19 76 12 57 C2 32 20 12 50 22Z" fill="#F2545B" />
      <path d="M88 57 C81 76 62 97 50 97 C62 86 76 62 74 19 C90 20 96 38 88 57Z" fill="#D8414B" />
      <path d="M50 30 Q42 38 32 31 Q22 34 18 22 Q28 14 40 18 Q42 8 50 3 Q58 8 60 18 Q72 14 82 22 Q78 34 68 31 Q58 38 50 30Z" fill="#5DBB63" />
      {[
        [30, 48],
        [50, 47],
        [70, 48],
        [38, 62],
        [60, 63],
        [49, 78],
      ].map(([x, y]) => (
        <ellipse key={x} cx={x} cy={y} rx={2.6} ry={3.6} fill="#FFE08A" />
      ))}
    </>
  );
}

const ART: Record<KindId, () => ReactNode> = {
  apple: Apple,
  banana: Banana,
  grape: Grape,
  orange: Orange,
  strawberry: Strawberry,
  star: Star,
  fish: Fish,
  duck: Duck,
  balloon: Balloon,
  flower: Flower,
  car: Car,
  cookie: Cookie,
};

/** 一個可以數的東西，填滿外層的框 */
export function KindArt({ id }: { id: KindId }) {
  const Art = ART[id];
  return (
    <svg viewBox="0 0 100 100" className="block w-full h-full" aria-hidden>
      <Art />
    </svg>
  );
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

/** 「拿幾個」的盤子：從上面往下看，大小跟著外層 */
export function PlateArt() {
  return (
    <svg viewBox="0 0 200 200" preserveAspectRatio="none" className="absolute inset-[3%] h-[94%] w-[94%]" aria-hidden>
      <ellipse cx={100} cy={104} rx={97} ry={95} fill="#24305E" opacity={0.14} />
      <ellipse cx={100} cy={99} rx={97} ry={95} fill="#fff" stroke="#CBD3E6" strokeWidth={2} vectorEffect="non-scaling-stroke" />
      <ellipse cx={100} cy={99} rx={82} ry={79} fill="#F3F6FC" stroke="#DDE4F2" strokeWidth={3} vectorEffect="non-scaling-stroke" />
    </svg>
  );
}
