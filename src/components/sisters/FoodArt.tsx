import type { ReactNode } from "react";
import type { FoodId } from "@/lib/sisters/feed";

/** 桌上的食物，座標 0~100 */
const ART: Record<FoodId, ReactNode> = {
  carrot: (
    <g transform="rotate(28 50 50)">
      <path d="M50 28Q38 4 30 12q-2 12 18 20M50 28Q62 4 70 12q2 12-18 20M50 30V6" stroke="#38B36A" strokeWidth="8" strokeLinecap="round" fill="none" />
      <path d="M32 34q18-12 36 0-2 36-18 62-16-26-18-62z" fill="#FF8A3D" />
      <path d="M36 48h12M52 58h11M41 70h9" stroke="#D2641B" strokeWidth="4" strokeLinecap="round" />
    </g>
  ),
  honey: (
    <>
      <path d="M20 36q-10 14-6 34 4 22 36 22t36-22q4-20-6-34z" fill="#FFCA3A" />
      <rect x="18" y="20" width="64" height="18" rx="9" fill="#A0714F" />
      <path d="M34 38q0 22 8 22t8-14q0-8 6-8z" fill="#F59E0B" />
      <circle cx="62" cy="68" r="12" fill="#fff" />
      <path d="M55 68h14M57 63q5 4 10 0" stroke="#4A3200" strokeWidth="3.5" strokeLinecap="round" fill="none" />
      <path d="M22 50q-4 10 0 22" stroke="#fff" strokeWidth="5" strokeLinecap="round" fill="none" opacity="0.7" />
    </>
  ),
  fish: (
    <>
      <path d="M70 50l24-20q-4 20 0 40z" fill="#2163C9" />
      <ellipse cx="44" cy="50" rx="36" ry="24" fill="#5AA9FF" />
      <path d="M16 62q28 20 56 0-10 12-28 12t-28-12z" fill="#BFE0FF" />
      <path d="M40 27q12-14 22 2z" fill="#2163C9" />
      <circle cx="26" cy="45" r="7" fill="#fff" />
      <circle cx="25" cy="46" r="4" fill="#24305E" />
      <path d="M46 42q8 8 0 16M58 42q8 8 0 16" stroke="#2163C9" strokeWidth="4" strokeLinecap="round" fill="none" />
    </>
  ),
  bone: (
    <g transform="rotate(-24 50 50)">
      <path d="M24 40a12 12 0 1 0-12 10 12 12 0 1 0 12 10h52a12 12 0 1 0 12-10 12 12 0 1 0-12-10z" fill="#FFF3DC" stroke="#DDB98A" strokeWidth="5" strokeLinejoin="round" />
      <path d="M36 48h26" stroke="#fff" strokeWidth="6" strokeLinecap="round" />
    </g>
  ),
  bamboo: (
    <g transform="rotate(18 50 50)">
      <path d="M58 30q26-22 34-10-8 16-34 16zM42 56Q16 34 8 46q8 16 34 16z" fill="#7BCB5A" />
      <rect x="38" y="6" width="24" height="28" rx="6" fill="#38B36A" />
      <rect x="38" y="36" width="24" height="28" rx="6" fill="#46C27A" />
      <rect x="38" y="66" width="24" height="28" rx="6" fill="#38B36A" />
      <path d="M45 12v16M45 42v16M45 72v16" stroke="#A9E8C0" strokeWidth="4" strokeLinecap="round" />
    </g>
  ),
  banana: (
    <>
      <path d="M20 20q-8 58 46 66 20 2 24-10-32-6-46-26-8-12-10-32z" fill="#FFCA3A" />
      <path d="M30 24q4 38 48 52" stroke="#FFE48A" strokeWidth="6" strokeLinecap="round" fill="none" />
      <path d="M20 22l-2-12 12-2 4 12z" fill="#A0714F" />
      <circle cx="88" cy="78" r="5" fill="#A0714F" />
    </>
  ),
  corn: (
    <>
      <ellipse cx="50" cy="42" rx="22" ry="36" fill="#FFCA3A" />
      <g fill="#F2A81D">
        {[18, 30, 42, 54, 66].map((y) => [38, 50, 62].map((x) => <circle key={`${x}-${y}`} cx={x} cy={y} r="4.6" />))}
      </g>
      <path d="M50 94Q12 90 18 40q24 14 32 54zM50 94q38-4 32-54-24 14-32 54z" fill="#6FBF6B" />
      <path d="M50 94q-20-14-24-38M50 94q20-14 24-38" stroke="#3F9A54" strokeWidth="3.5" fill="none" strokeLinecap="round" />
    </>
  ),
  strawberry: (
    <>
      <path d="M50 92Q12 70 14 40q4-18 36-14 32-4 36 14 2 30-36 52z" fill="#F2545B" />
      <path d="M50 26Q34 38 22 28q8-12 28-10 20-2 28 10-12 10-28-2z" fill="#38B36A" />
      <path d="M50 24V10" stroke="#228049" strokeWidth="6" strokeLinecap="round" />
      <g fill="#FFE48A">
        <ellipse cx="34" cy="48" rx="3" ry="4.5" />
        <ellipse cx="50" cy="54" rx="3" ry="4.5" />
        <ellipse cx="66" cy="48" rx="3" ry="4.5" />
        <ellipse cx="42" cy="68" rx="3" ry="4.5" />
        <ellipse cx="58" cy="68" rx="3" ry="4.5" />
      </g>
    </>
  ),
  apple: (
    <>
      <path d="M50 30Q30 16 16 34q-10 22 8 46 12 16 26 8 14 8 26-8 18-24 8-46-14-18-34-4z" fill="#F2545B" />
      <path d="M50 32q-2-14 6-24" stroke="#754E33" strokeWidth="6" strokeLinecap="round" fill="none" />
      <path d="M56 20q10-14 26-8-6 16-26 8z" fill="#38B36A" />
      <path d="M26 42q-6 10 0 22" stroke="#fff" strokeWidth="6" strokeLinecap="round" fill="none" opacity="0.6" />
    </>
  ),
  watermelon: (
    <>
      <path d="M6 36a44 44 0 0 0 88 0z" fill="#38B36A" />
      <path d="M13 36a37 37 0 0 0 74 0z" fill="#E6F7DC" />
      <path d="M19 36a31 31 0 0 0 62 0z" fill="#F2545B" />
      <g fill="#24305E">
        <ellipse cx="36" cy="44" rx="3" ry="4.5" />
        <ellipse cx="50" cy="52" rx="3" ry="4.5" />
        <ellipse cx="64" cy="44" rx="3" ry="4.5" />
      </g>
    </>
  ),
  milk: (
    <>
      <path d="M32 26h36v8l8 14v38q0 8-8 8H32q-8 0-8-8V48l8-14z" fill="#fff" stroke="#A9C6EE" strokeWidth="5" strokeLinejoin="round" />
      <rect x="30" y="10" width="40" height="16" rx="6" fill="#3D8BFD" />
      <rect x="26" y="54" width="48" height="24" fill="#BFE0FF" />
      <path d="M50 74q-14-8-9-14 5-4 9 1 4-5 9-1 5 6-9 14z" fill="#F0629B" />
    </>
  ),
  cookie: (
    <>
      <circle cx="50" cy="50" r="40" fill="#E0A565" />
      <circle cx="50" cy="50" r="33" fill="#EDBB80" />
      <g fill="#6B3F25">
        <circle cx="36" cy="38" r="6.5" />
        <circle cx="62" cy="34" r="5.5" />
        <circle cx="68" cy="58" r="6.5" />
        <circle cx="46" cy="62" r="6" />
        <circle cx="30" cy="58" r="4.5" />
        <circle cx="56" cy="76" r="4.5" />
      </g>
    </>
  ),
};

/** 只有圖、沒有外框（畫在封面裡） */
export const FoodPicture = ({ id }: { id: FoodId }) => ART[id];

export default function FoodArt({ id, className }: { id: FoodId; className?: string }) {
  return (
    <svg viewBox="0 0 100 100" className={className} aria-hidden>
      {ART[id]}
    </svg>
  );
}
