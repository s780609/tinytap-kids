import type { ReactNode } from "react";
import { HOLE_AT, OUTLINE, styleOf, type Deco, type Garment, type StyleId } from "@/lib/sisters/tailor";
import type { Pt } from "@/lib/sisters/pals";
import type { Wear } from "./PalArt";

/** 每種布的底色（袖子也用）、深一點的邊 */
const CLOTH = [
  { a: "#FF9DC0", b: "#D9568A" },
  { a: "#8CC8FF", b: "#3D8BFD" },
  { a: "#FFD766", b: "#E09B12" },
  { a: "#8EDBA6", b: "#38A565" },
  { a: "#BBA4F7", b: "#7A5BDD" },
  { a: "#FFB26B", b: "#E0702A" },
];

const STAR = "M0-7l2 4.4 4.8.6-3.5 3.3.9 4.7L0 3.7-4.2 6l.9-4.7L-6.8-2l4.8-.6z";
const HEART = "M0 6C-9 0-6-6-3-6q2 0 3 2.5Q1-6 3-6C6-6 9 0 0 6z";

const PRINTS: ReactNode[] = [
  <g key="0" fill="#fff">
    <circle cx="6" cy="6" r="3.6" />
    <circle cx="18" cy="18" r="3.6" />
  </g>,
  <path key="1" d="M6 0v24M18 0v24" stroke="#fff" strokeWidth="5" />,
  <g key="2" fill="#fff">
    <path d={STAR} transform="translate(7 8) scale(.8)" />
    <path d={STAR} transform="translate(19 20) scale(.55)" />
  </g>,
  <g key="3" fill="#fff" opacity="0.6">
    <path d="M0 0h12v24H0z" />
    <path d="M0 0h24v12H0z" />
  </g>,
  <g key="4" fill="#fff">
    <path d={HEART} transform="translate(7 8) scale(.8)" />
    <path d={HEART} transform="translate(19 20) scale(.6)" />
  </g>,
  <g key="5">
    {["#F2545B", "#FFCA3A", "#38B36A", "#3D8BFD"].map((c, i) => (
      <path key={c} d={`M0 ${i * 6}h24v6H0z`} fill={c} />
    ))}
  </g>,
];

/** 花布（畫面上放一份，其他圖用 url(#cloth-n) 拿） */
export function ClothDefs() {
  return (
    <defs>
      {PRINTS.map((print, i) => (
        <pattern key={i} id={`cloth-${i}`} width="24" height="24" patternUnits="userSpaceOnUse">
          <path d="M0 0h24v24H0z" fill={CLOTH[i].a} />
          {print}
        </pattern>
      ))}
    </defs>
  );
}

export const toPath = (pts: Pt[], close = false) => `M${pts.map((q) => `${q.x.toFixed(1)} ${q.y.toFixed(1)}`).join("L")}${close ? "z" : ""}`;

/** 紙樣四周留一點布 */
export const BOARD: Record<StyleId, { x: number; y: number; w: number; h: number }> = {
  dress: { x: 10, y: 102, w: 180, h: 136 },
  shirt: { x: 24, y: 102, w: 152, h: 122 },
  cape: { x: 10, y: 100, w: 180, h: 140 },
  hat: { x: 12, y: -52, w: 176, h: 124 },
};

export function DecoArt({ kind }: { kind: number }) {
  switch (kind) {
    case 0:
      return (
        <>
          <circle r="9" fill="#F2545B" />
          <circle r="6.5" fill="#FF8088" />
          <g fill="#8E1F2B">
            <circle cx="-2.3" cy="-2.3" r="1.5" />
            <circle cx="2.3" cy="-2.3" r="1.5" />
            <circle cx="-2.3" cy="2.3" r="1.5" />
            <circle cx="2.3" cy="2.3" r="1.5" />
          </g>
        </>
      );
    case 1:
      return (
        <>
          <path d="M0 0Q-15-13-16 0t16 0Q15-13 16 0T0 0z" fill="#8465E8" />
          <path d="M-1 2l-7 11M1 2l7 11" stroke="#8465E8" strokeWidth="4" strokeLinecap="round" />
          <circle r="4" fill="#5F42BF" />
        </>
      );
    case 2:
      return <path d={STAR} transform="scale(1.6)" fill="#FFCA3A" stroke="#D98F0B" strokeWidth="1" strokeLinejoin="round" />;
    case 3:
      return <path d={HEART} transform="scale(1.6)" fill="#F0629B" stroke="#fff" strokeWidth="1.2" />;
    case 4:
      return (
        <>
          {[0, 72, 144, 216, 288].map((a) => (
            <circle key={a} cx="0" cy="-7" r="5.5" fill="#fff" stroke="#BBD3F5" strokeWidth="1" transform={`rotate(${a})`} />
          ))}
          <circle r="4.5" fill="#FFCA3A" />
        </>
      );
    default:
      return (
        <>
          {[0, 45, 90, 135, 180, 225, 270, 315].map((a) => (
            <circle key={a} cx="0" cy="-6.5" r="4" fill="#17A8A3" transform={`rotate(${a})`} />
          ))}
          <circle r="7" fill="#3CCBC5" />
        </>
      );
  }
}

export function Decos({ list }: { list: Deco[] }) {
  return list.map((d, i) => (
    <g key={i} transform={`translate(${d.x} ${d.y})`}>
      <g className="dress-on">
        <DecoArt kind={d.kind} />
      </g>
    </g>
  ));
}

/** 縫好的一件（角色圖的座標） */
export function GarmentArt({ g }: { g: Garment }) {
  return (
    <>
      <path d={toPath(OUTLINE[g.style], true)} fill={`url(#cloth-${g.cloth})`} stroke={CLOTH[g.cloth].b} strokeWidth="3" strokeLinejoin="round" />
      <path d={toPath(HOLE_AT[g.style])} fill="none" stroke={CLOTH[g.cloth].b} strokeWidth="2.5" strokeDasharray="6 5" strokeLinecap="round" strokeLinejoin="round" />
      <Decos list={g.decos} />
    </>
  );
}

/** 身上的幾件拆成角色圖的各層：衣服在手下面、斗篷在頭下面、帽子最上面 */
export function wearTailored(list: Garment[]): Wear {
  const wear: Wear = {};
  for (const g of list) {
    const slot = styleOf(g.style).slot;
    if (slot === "body") wear.sleeve = CLOTH[g.cloth].a;
    wear[slot === "body" ? "body" : slot === "over" ? "mid" : "top"] = <GarmentArt g={g} />;
  }
  return wear;
}

/** 衣櫃和選款式的小圖 */
export function GarmentIcon({ g }: { g: Garment }) {
  const b = BOARD[g.style];
  return (
    <svg viewBox={`${b.x + 6} ${b.y + 6} ${b.w - 12} ${b.h - 12}`} aria-hidden>
      {styleOf(g.style).slot === "body" && <path d="M62 142L45 162M138 142l17 20" stroke={CLOTH[g.cloth].a} strokeWidth="25" strokeLinecap="round" />}
      <GarmentArt g={g} />
    </svg>
  );
}

export function ClothIcon({ cloth }: { cloth: number }) {
  return (
    <svg viewBox="0 0 100 100" aria-hidden>
      <rect x="10" y="14" width="80" height="72" rx="10" fill={`url(#cloth-${cloth})`} stroke={CLOTH[cloth].b} strokeWidth="3" />
      <path d="M90 60v16q0 10-10 10H64q20-4 26-26z" fill={CLOTH[cloth].b} opacity="0.55" />
    </svg>
  );
}

/** 剪刀：尖端在 (0,0)、朝右 */
export function Scissors({ snipping = false }: { snipping?: boolean }) {
  return (
    <g className="tailor-scissors" data-snip={snipping || undefined}>
      {[1, -1].map((s) => (
        <g key={s} transform={`scale(1 ${s})`}>
          <g className="tailor-blade">
            <path d="M4 0L-30-7q-5 0-5 5l3 4z" fill="#CBD3E6" stroke="#8A96B8" strokeWidth="1.5" strokeLinejoin="round" />
            <path d="M-31-1L-44 7" stroke="#F2545B" strokeWidth="6" strokeLinecap="round" />
            <circle cx="-52" cy="12" r="8.5" fill="none" stroke="#F2545B" strokeWidth="6" />
          </g>
        </g>
      ))}
      <circle cx="-31" cy="0" r="2.5" fill="#8A96B8" />
    </g>
  );
}

/** 針：針尖在 (0,0) */
export function Needle() {
  return (
    <>
      <path d="M0 0L20-40q4-7 8-4t0 8z" fill="#E4E9F5" stroke="#8A96B8" strokeWidth="2" strokeLinejoin="round" />
      <ellipse cx="24" cy="-39" rx="1.5" ry="4" transform="rotate(27 24 -39)" fill="#24305E" />
    </>
  );
}

/** 上面三個步驟的小圖 */
export function StepIcon({ step }: { step: "cut" | "sew" | "deco" }) {
  return (
    <svg viewBox={step === "cut" ? "-64 -34 72 68" : step === "sew" ? "-12 -52 52 60" : "-13 -13 26 26"} aria-hidden>
      {step === "cut" ? <Scissors /> : step === "sew" ? <Needle /> : <DecoArt kind={0} />}
    </svg>
  );
}

export function HangerIcon() {
  return (
    <svg viewBox="0 0 48 48" aria-hidden>
      <path d="M19 14q0-6 5-6t5 5q0 4-5 6v4L6 35q-3 4 2 4h32q5 0 2-4L24 23" fill="none" stroke="#8465E8" strokeWidth="4" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}
