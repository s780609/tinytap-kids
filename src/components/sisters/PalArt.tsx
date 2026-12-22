import type { ReactNode } from "react";
import { PAL_H, PAL_W, type PalId, type Pt } from "@/lib/sisters/pals";

/**
 * 姊妹區共用的動物朋友：八隻同一個身體，換耳朵和顏色；表情、手勢、肚子大小由遊戲給。
 * 座標 0~200 × 0~240，嘴巴、額頭、胸口的位置寫在 lib/sisters/pals.ts。
 */

export type Mouth = "smile" | "open" | "chew" | "laugh" | "sad";
export type Eyes = "open" | "happy" | "sad" | "sleepy" | "closed";

interface Look {
  /** 身體、深一點的（耳朵內側、斑紋）、肚子和嘴邊 */
  fur: string;
  dark: string;
  soft: string;
}

const LOOKS: Record<PalId, Look> = {
  rabbit: { fur: "#F7EEF2", dark: "#F5A9C0", soft: "#FFFFFF" },
  bear: { fur: "#B07A4F", dark: "#855634", soft: "#EBCFAE" },
  cat: { fur: "#FFB25B", dark: "#E98528", soft: "#FFF0DC" },
  dog: { fur: "#F0D2A4", dark: "#A8703F", soft: "#FFF6E6" },
  panda: { fur: "#FFFFFF", dark: "#3A3F55", soft: "#FFFFFF" },
  monkey: { fur: "#96643F", dark: "#74492B", soft: "#F6D5B0" },
  pig: { fur: "#FFB9C9", dark: "#F0809C", soft: "#FFD9E2" },
  fox: { fur: "#F5803E", dark: "#5B3A2E", soft: "#FFF3E6" },
};

const INK = "#24305E";

function Ears({ id, c }: { id: PalId; c: Look }) {
  switch (id) {
    case "rabbit":
      return (
        <>
          <g transform="rotate(-9 72 40)">
            <ellipse cx="72" cy="4" rx="17" ry="42" fill={c.fur} />
            <ellipse cx="72" cy="6" rx="8" ry="30" fill={c.dark} />
          </g>
          <g transform="rotate(9 128 40)">
            <ellipse cx="128" cy="4" rx="17" ry="42" fill={c.fur} />
            <ellipse cx="128" cy="6" rx="8" ry="30" fill={c.dark} />
          </g>
        </>
      );
    case "cat":
    case "fox":
      return (
        <>
          <path d="M48 56L44 8q-1-8 7-4l42 26z" fill={c.fur} />
          <path d="M152 56l4-48q1-8-7-4l-42 26z" fill={c.fur} />
          <path d="M55 42l-2-24 24 14z" fill={id === "fox" ? c.dark : "#FFC9B0"} />
          <path d="M145 42l2-24-24 14z" fill={id === "fox" ? c.dark : "#FFC9B0"} />
        </>
      );
    case "monkey":
      return (
        <>
          <circle cx="42" cy="74" r="20" fill={c.fur} />
          <circle cx="158" cy="74" r="20" fill={c.fur} />
          <circle cx="42" cy="74" r="12" fill={c.soft} />
          <circle cx="158" cy="74" r="12" fill={c.soft} />
        </>
      );
    case "pig":
      return (
        <>
          <path d="M50 50Q38 14 58 14q18 2 32 18z" fill={c.dark} />
          <path d="M150 50q12-36-8-36-18 2-32 18z" fill={c.dark} />
        </>
      );
    case "dog":
      return null;
    default:
      return (
        <>
          <circle cx="58" cy="32" r="20" fill={id === "panda" ? c.dark : c.fur} />
          <circle cx="142" cy="32" r="20" fill={id === "panda" ? c.dark : c.fur} />
          {id === "bear" && (
            <>
              <circle cx="58" cy="32" r="11" fill={c.soft} />
              <circle cx="142" cy="32" r="11" fill={c.soft} />
            </>
          )}
        </>
      );
  }
}

/** 臉上的花紋（畫在頭上面、眼睛下面） */
function Marks({ id, c }: { id: PalId; c: Look }) {
  switch (id) {
    case "panda":
      return (
        <>
          <ellipse cx="76" cy="67" rx="16" ry="19" fill={c.dark} transform="rotate(24 76 67)" />
          <ellipse cx="124" cy="67" rx="16" ry="19" fill={c.dark} transform="rotate(-24 124 67)" />
        </>
      );
    case "dog":
      return (
        <>
          <path d="M52 36Q20 36 24 78q3 28 20 24 16-6 14-44z" fill={c.dark} />
          <path d="M148 36q32 0 28 42-3 28-20 24-16-6-14-44z" fill={c.dark} />
          <ellipse cx="124" cy="64" rx="18" ry="21" fill={c.dark} opacity="0.45" />
        </>
      );
    case "cat":
      return (
        <g stroke={c.dark} strokeWidth="6" strokeLinecap="round">
          <path d="M100 28v14M85 30l3 11M115 30l-3 11" />
        </g>
      );
    case "monkey":
      return (
        <path d="M100 50q-10-12-26-8-20 6-14 30 2 9 0 18 4 32 40 32t40-32q-2-9 0-18 6-24-14-30-16-4-26 8z" fill={c.soft} />
      );
    case "fox":
      return <path d="M46 78q30 0 54 14 24-14 54-14-6 44-54 46-48-2-54-46z" fill={c.soft} />;
    default:
      return null;
  }
}

function Eye({ x, eyes, look }: { x: number; eyes: Eyes; look: Pt }) {
  if (eyes === "happy") return <path d={`M${x - 10} 70q10-13 20 0`} fill="none" stroke={INK} strokeWidth="5" strokeLinecap="round" />;
  if (eyes === "closed") return <path d={`M${x - 10} 66q10 12 20 0`} fill="none" stroke={INK} strokeWidth="5" strokeLinecap="round" />;
  if (eyes === "sleepy")
    return (
      <>
        <path d={`M${x - 11} 67h22a11 11 0 0 1-22 0z`} fill="#fff" />
        <path d={`M${x - 7} 67h14a7 7 0 0 1-14 0z`} fill={INK} />
        <path d={`M${x - 12} 67h24`} stroke={INK} strokeWidth="5" strokeLinecap="round" />
      </>
    );
  return (
    <>
      <circle cx={x} cy="67" r="11" fill="#fff" />
      <circle cx={x + look.x * 4} cy={67 + look.y * 4} r="7.5" fill={INK} />
      <circle cx={x + look.x * 4 + 2.6} cy={64 + look.y * 4} r="2.6" fill="#fff" />
      {eyes === "sad" && (
        <path
          d={x < 100 ? `M${x - 13} 57q9-1 20-9` : `M${x + 13} 57q-9-1-20-9`}
          fill="none"
          stroke={INK}
          strokeWidth="4"
          strokeLinecap="round"
        />
      )}
    </>
  );
}

function MouthArt({ mouth }: { mouth: Mouth }) {
  switch (mouth) {
    case "open":
      return (
        <>
          <ellipse cx="100" cy="103" rx="19" ry="17" fill="#8E2F3F" />
          <ellipse cx="100" cy="113" rx="12" ry="7" fill="#FF8C98" />
        </>
      );
    case "laugh":
      return (
        <>
          <path d="M80 95h40q-2 24-20 24T80 95z" fill="#8E2F3F" strokeLinejoin="round" />
          <path d="M89 113q11-8 22 0-5 6-11 6t-11-6z" fill="#FF8C98" />
        </>
      );
    case "chew":
      return <ellipse className="pal-chew" cx="100" cy="101" rx="10" ry="6" fill="#8E2F3F" />;
    case "sad":
      return <path d="M88 106q12-11 24 0" fill="none" stroke={INK} strokeWidth="4.5" strokeLinecap="round" />;
    default:
      return <path d="M84 97q8 11 16 0 8 11 16 0" fill="none" stroke={INK} strokeWidth="4.5" strokeLinecap="round" strokeLinejoin="round" />;
  }
}

/** 穿在身上的東西，照圖層分：衣服（手下面）、圍巾背帶（頭下面）、帽子眼鏡和手上拿的（最上面） */
export interface Wear {
  body?: ReactNode;
  mid?: ReactNode;
  top?: ReactNode;
  /** 袖子的顏色 */
  sleeve?: string;
}

export interface PalProps {
  id: PalId;
  mouth?: Mouth;
  eyes?: Eyes;
  /** 看哪裡，-1～1 */
  look?: Pt;
  /** 肚子多圓，0～1 */
  belly?: number;
  /** 手舉起來揮 */
  wave?: boolean;
  /** 臉紅紅的程度 0～1（發燒） */
  fever?: number;
  wear?: Wear;
}

const AHEAD: Pt = { x: 0, y: 0 };

/** 一隻手；有袖子就蓋住靠肩膀的那一段，露出手掌 */
function Arm({ d, limb, sleeve }: { d: string; limb: string; sleeve?: string }) {
  return (
    <g strokeLinecap="round" fill="none">
      <path d={d} stroke={limb} strokeWidth="23" />
      {sleeve && <path d={d} stroke={sleeve} strokeWidth="27" pathLength={1} strokeDasharray="0.6 2" />}
    </g>
  );
}

export function PalBody({ id, mouth = "smile", eyes = "open", look = AHEAD, belly = 0, wave = false, fever = 0, wear }: PalProps) {
  const c = LOOKS[id];
  const limb = id === "panda" || id === "fox" ? c.dark : c.fur;
  const muzzle = id === "monkey" || id === "fox" ? "none" : c.soft;
  return (
    <>
      {(id === "cat" || id === "monkey" || id === "fox") && (
        <path
          d="M140 206q44 6 42-34"
          fill="none"
          stroke={id === "fox" ? c.fur : c.dark}
          strokeWidth={id === "fox" ? 26 : 13}
          strokeLinecap="round"
        />
      )}
      <ellipse cx="74" cy="222" rx="24" ry="15" fill={limb} />
      <ellipse cx="126" cy="222" rx="24" ry="15" fill={limb} />
      <ellipse cx="100" cy="172" rx={46 + belly * 17} ry={50 + belly * 4} fill={c.fur} className="pal-soft" />
      {id === "panda" && <path d="M58 146q42-24 84 0l-4 16q-38-14-76 0z" fill={c.dark} />}
      <ellipse cx="100" cy="182" rx={29 + belly * 19} ry={34 + belly * 5} fill={c.soft} className="pal-soft" />
      <path d="M97 196q3 3 6 0" fill="none" stroke={c.dark} strokeWidth="3" strokeLinecap="round" opacity="0.6" />
      {wear?.body}
      <Arm d="M62 146Q44 156 40 178" limb={limb} sleeve={wear?.sleeve} />
      <g className={wave ? "pal-wave" : undefined}>
        <Arm d={wave ? "M138 146q26-6 32-34" : "M138 146q18 10 22 32"} limb={limb} sleeve={wear?.sleeve} />
      </g>
      {wear?.mid}
      <Ears id={id} c={c} />
      <ellipse cx="100" cy="74" rx="59" ry="51" fill={c.fur} />
      <Marks id={id} c={c} />
      <ellipse cx="100" cy="74" rx="58" ry="50" fill="#F2545B" opacity={fever * 0.42} className="pal-soft" />
      <ellipse cx="57" cy="90" rx="10" ry="7" fill="#F0629B" opacity="0.4" />
      <ellipse cx="143" cy="90" rx="10" ry="7" fill="#F0629B" opacity="0.4" />
      <Eye x={78} eyes={eyes} look={look} />
      <Eye x={122} eyes={eyes} look={look} />
      <ellipse cx="100" cy="96" rx="28" ry="21" fill={muzzle} />
      <MouthArt mouth={mouth} />
      {id === "pig" ? (
        <>
          <ellipse cx="100" cy="82" rx="15" ry="10" fill={c.dark} />
          <circle cx="95" cy="82" r="2.8" fill="#A93F5C" />
          <circle cx="105" cy="82" r="2.8" fill="#A93F5C" />
        </>
      ) : (
        <path d="M92 80q8-5 16 0 1 6-8 11-9-5-8-11z" fill={id === "rabbit" ? c.dark : id === "cat" ? "#E2637C" : INK} />
      )}
      {wear?.top}
    </>
  );
}

/** 角色圖上面多留給長耳朵的高度 */
const EAR = 46;

/** 畫面座標 → 角色圖的座標（el 是 PalArt 的 svg） */
export function toPal(el: Element, x: number, y: number): Pt {
  const r = el.getBoundingClientRect();
  return { x: ((x - r.left) / r.width) * PAL_W, y: ((y - r.top) / r.height) * (PAL_H + EAR) - EAR };
}

/** 角色圖的座標 → 畫面座標 */
export function fromPal(el: Element, p: Pt): Pt {
  const r = el.getBoundingClientRect();
  return { x: r.left + (p.x / PAL_W) * r.width, y: r.top + ((p.y + EAR) / (PAL_H + EAR)) * r.height };
}

/** 整隻動物；children 用同一個座標疊在身上（OK 繃、工具…） */
export default function PalArt({ children, className, ...pal }: PalProps & { children?: ReactNode; className?: string }) {
  return (
    <svg viewBox={`0 ${-EAR} ${PAL_W} ${PAL_H + EAR}`} className={`pal ${className ?? ""}`} aria-hidden>
      <PalBody {...pal} />
      {children}
    </svg>
  );
}
