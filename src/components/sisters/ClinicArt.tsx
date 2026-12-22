import type { ReactNode } from "react";
import type { CaseId, StepId } from "@/lib/sisters/clinic";

/** 診所的工具，座標 0~100。使用時也直接疊在動物身上（中心對準目標） */
const TOOL: Record<StepId, ReactNode> = {
  swab: (
    <g transform="rotate(40 50 50)">
      <rect x="45" y="20" width="10" height="66" rx="5" fill="#9CC9F5" />
      <ellipse cx="50" cy="20" rx="14" ry="18" fill="#fff" stroke="#CBD3E6" strokeWidth="4" />
    </g>
  ),
  stetho: (
    <>
      <path d="M22 10v22q0 20 20 20t20-20V10" fill="none" stroke="#3D8BFD" strokeWidth="8" strokeLinecap="round" />
      <path d="M42 52v14q0 18 18 18 16 0 16-16" fill="none" stroke="#3D8BFD" strokeWidth="8" strokeLinecap="round" />
      <circle cx="22" cy="10" r="7" fill="#24305E" />
      <circle cx="62" cy="10" r="7" fill="#24305E" />
      <circle cx="76" cy="56" r="17" fill="#CBD3E6" />
      <circle cx="76" cy="56" r="10" fill="#F0629B" />
    </>
  ),
  thermo: (
    <g transform="rotate(38 50 50)">
      <rect x="37" y="4" width="26" height="70" rx="13" fill="#fff" stroke="#CBD3E6" strokeWidth="5" />
      <rect x="46" y="28" width="8" height="48" rx="4" fill="#F2545B" />
      <circle cx="50" cy="80" r="16" fill="#F2545B" stroke="#fff" strokeWidth="4" />
      <path d="M57 18h-6M57 28h-4M57 38h-6" stroke="#8A96B8" strokeWidth="3" strokeLinecap="round" />
    </g>
  ),
  ice: (
    <>
      <path d="M22 34Q4 56 14 76q8 16 36 16t36-16q10-20-8-42z" fill="#7CC4FF" />
      <path d="M26 34q24 10 48 0l-6-14H32z" fill="#3D8BFD" />
      <rect x="30" y="8" width="40" height="15" rx="7" fill="#F2545B" />
      <g stroke="#fff" strokeWidth="5" strokeLinecap="round">
        <path d="M50 50v30M37 57l26 16M63 57L37 73" />
      </g>
    </>
  ),
  spoon: (
    <>
      <path d="M50 58l38 32" stroke="#CBD3E6" strokeWidth="11" strokeLinecap="round" />
      <ellipse cx="36" cy="46" rx="28" ry="21" fill="#E3E9F5" stroke="#CBD3E6" strokeWidth="5" transform="rotate(38 36 46)" />
      <ellipse cx="35" cy="44" rx="20" ry="13" fill="#F0629B" transform="rotate(38 35 44)" />
      <ellipse cx="28" cy="36" rx="6" ry="3.5" fill="#FFB8D4" transform="rotate(38 28 36)" />
    </>
  ),
  lens: (
    <>
      <path d="M64 64l24 24" stroke="#A0714F" strokeWidth="14" strokeLinecap="round" />
      <circle cx="42" cy="42" r="31" fill="#DFF2FF" stroke="#FFCA3A" strokeWidth="9" />
      <path d="M24 40q4-14 18-17" stroke="#fff" strokeWidth="6" strokeLinecap="round" fill="none" />
    </>
  ),
  bandaid: <Strip face="#F5C08E" pad="#FFE3C4" />,
};

function Strip({ face, pad, children }: { face: string; pad: string; children?: ReactNode }) {
  return (
    <g transform="rotate(-28 50 50)">
      <rect x="4" y="32" width="92" height="36" rx="18" fill={face} />
      <g fill="#fff" opacity="0.7">
        <circle cx="18" cy="43" r="2.6" />
        <circle cx="18" cy="57" r="2.6" />
        <circle cx="82" cy="43" r="2.6" />
        <circle cx="82" cy="57" r="2.6" />
      </g>
      <rect x="30" y="32" width="40" height="36" fill={pad} />
      {children}
    </g>
  );
}

/** 四種 OK 繃圖案 */
export const BANDAIDS: { id: string; name: string; art: ReactNode }[] = [
  {
    id: "heart",
    name: "愛心",
    art: (
      <Strip face="#F0629B" pad="#FFE2EE">
        <path d="M50 64Q32 53 38 43q7-6 12 2 5-8 12-2 6 10-12 21z" fill="#F2545B" />
      </Strip>
    ),
  },
  {
    id: "star",
    name: "星星",
    art: (
      <Strip face="#3D8BFD" pad="#DFECFF">
        <path d="M50 35l4.6 9.4 10.4 1.5-7.5 7.3 1.8 10.3L50 58.6l-9.3 4.9 1.8-10.3-7.5-7.3 10.4-1.5z" fill="#FFCA3A" />
      </Strip>
    ),
  },
  {
    id: "dino",
    name: "恐龍",
    art: (
      <Strip face="#38B36A" pad="#DDF5E5">
        <path d="M35 63q-2-14 11-15v-8q0-5 6-5h8q5 0 5 5t-5 5h-3q8 6 8 18z" fill="#228049" />
        <circle cx="55" cy="40" r="2" fill="#fff" />
      </Strip>
    ),
  },
  {
    id: "flower",
    name: "小花",
    art: (
      <Strip face="#8465E8" pad="#EAE4FF">
        <g fill="#FF8A3D">
          <circle cx="50" cy="41" r="6" />
          <circle cx="59" cy="48" r="6" />
          <circle cx="56" cy="58" r="6" />
          <circle cx="44" cy="58" r="6" />
          <circle cx="41" cy="48" r="6" />
        </g>
        <circle cx="50" cy="51" r="5" fill="#FFCA3A" />
      </Strip>
    ),
  },
];

export function ToolIcon({ id, className }: { id: StepId; className?: string }) {
  return (
    <svg viewBox="0 0 100 100" className={className} aria-hidden>
      {TOOL[id]}
    </svg>
  );
}

export function BandaidIcon({ index, className }: { index: number; className?: string }) {
  return (
    <svg viewBox="0 0 100 100" className={className} aria-hidden>
      {BANDAIDS[index].art}
    </svg>
  );
}

/** 工具接觸身體的那一點在圖裡的位置（聽診器的圓盤、湯匙的匙面…） */
const TIP: Record<StepId, [number, number]> = {
  swab: [70, 26],
  stetho: [76, 56],
  thermo: [32, 74],
  ice: [50, 56],
  spoon: [35, 44],
  lens: [42, 42],
  bandaid: [50, 50],
};

/** 疊在動物身上的工具（角色圖的座標） */
export function ToolOn({ id, x, y, size = 74 }: { id: StepId; x: number; y: number; size?: number }) {
  const k = size / 100;
  return <g transform={`translate(${x - TIP[id][0] * k} ${y - TIP[id][1] * k}) scale(${k})`}>{TOOL[id]}</g>;
}

export function BandaidOn({ index, x, y }: { index: number; x: number; y: number }) {
  return (
    <g transform={`translate(${x - 23} ${y - 23}) scale(0.46)`}>
      <g className="clinic-stick">{BANDAIDS[index].art}</g>
    </g>
  );
}

/** 擦傷；clean 是髒髒的泥巴已經擦掉 */
export function Wound({ x, y, clean }: { x: number; y: number; clean: boolean }) {
  return (
    <g transform={`translate(${x} ${y})`}>
      <ellipse rx="13" ry="10" fill="#F2545B" opacity="0.55" />
      <path d="M-7-3L3 5M-2-6l9 8" stroke="#C23540" strokeWidth="3" strokeLinecap="round" />
      {!clean && (
        <g fill="#7A5236">
          <circle cx="-9" cy="-5" r="6" />
          <circle cx="8" cy="6" r="7" />
          <circle cx="7" cy="-8" r="4" />
          <circle cx="-7" cy="8" r="4.5" />
        </g>
      )}
    </g>
  );
}

const GERM_COLORS = ["#38B36A", "#8465E8", "#FF8A3D", "#17A8A3", "#F0629B"];

export function GermArt({ index }: { index: number }) {
  const c = GERM_COLORS[index % GERM_COLORS.length];
  return (
    <svg viewBox="0 0 100 100" className="h-full w-full" aria-hidden>
      <g stroke={c} strokeWidth="9" strokeLinecap="round">
        <path d="M50 10v80M10 50h80M22 22l56 56M78 22L22 78" />
      </g>
      <circle cx="50" cy="50" r="31" fill={c} />
      <circle cx="40" cy="44" r="8" fill="#fff" />
      <circle cx="60" cy="44" r="8" fill="#fff" />
      <circle cx="41" cy="46" r="4" fill="#24305E" />
      <circle cx="59" cy="46" r="4" fill="#24305E" />
      <path d="M38 64q12-9 24 0" fill="none" stroke="#24305E" strokeWidth="4.5" strokeLinecap="round" />
    </svg>
  );
}

/** 候診室頭上的泡泡：看圖就知道哪裡不舒服 */
export function SymptomArt({ sick }: { sick: CaseId }) {
  const inside: Record<CaseId, ReactNode> = {
    fall: <g transform="translate(18 14) scale(0.64)">{TOOL.bandaid}</g>,
    fever: <g transform="translate(18 14) scale(0.64)">{TOOL.thermo}</g>,
    cough: (
      <>
        <path d="M22 46a18 18 0 1 0 0-1z" fill="#FFCA3A" />
        <path d="M34 38l6 4M34 38l6-4" stroke="#24305E" strokeWidth="3" strokeLinecap="round" />
        <circle cx="50" cy="52" r="5.5" fill="#8E2F3F" />
        <g stroke="#8A96B8" strokeWidth="5" strokeLinecap="round">
          <path d="M66 46l12-6M67 54h14M65 61l12 7" />
        </g>
      </>
    ),
    tummy: (
      <>
        <ellipse cx="50" cy="46" rx="24" ry="25" fill="#FFD9E2" />
        <path d="M54 26L44 42h10L46 62" fill="none" stroke="#F2545B" strokeWidth="6.5" strokeLinecap="round" strokeLinejoin="round" />
      </>
    ),
  };
  return (
    <svg viewBox="0 0 100 106" className="clinic-bubble" aria-hidden>
      <path d="M50 4c28 0 46 17 46 42S78 88 60 88l-10 16-10-16C22 88 4 71 4 46S22 4 50 4z" fill="#fff" />
      {inside[sick]}
    </svg>
  );
}
