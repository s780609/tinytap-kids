import type { ReactNode } from "react";
import type { PieceId, StackId } from "@/lib/sisters/stack";
import { Animal } from "./BubbleArt";

const INK = "#24305E";

const Face = ({ y }: { y: number }) => (
  <g>
    <circle cx="-14" cy={y} r="4" fill={INK} />
    <circle cx="14" cy={y} r="4" fill={INK} />
    <path d={`M-7 ${y + 6}q7 7 14 0`} fill="none" stroke={INK} strokeWidth="3.5" strokeLinecap="round" />
  </g>
);

const Layer = ({ sponge, cream, dot }: { sponge: string; cream: string; dot: string }) => (
  <>
    <path d="M-62-46H62v38q0 8-8 8H-54q-8 0-8-8z" fill={sponge} />
    <path d="M-62-16H62" stroke={dot} strokeWidth="6" opacity="0.6" />
    <path d="M-66-44q0-6 6-6H60q6 0 6 6v8q0 9-9 9t-9-9q0 14-10 14T28-36q0 8-9 8t-9-8q0 18-10 18t-10-18q0 10-9 10t-9-10q0 14-10 14t-10-14q0 9-9 9t-9-9z" fill={cream} />
    <g fill={dot}>
      <circle cx="-44" cy="-43" r="3.5" />
      <circle cx="-14" cy="-42" r="3.5" />
      <circle cx="18" cy="-43" r="3.5" />
      <circle cx="46" cy="-42" r="3.5" />
    </g>
  </>
);

const Beast = ({ name, size = 84 }: { name: string; size?: number }) => (
  <svg x={-size / 2} y={-size + size * 0.06} width={size} height={size} viewBox="0 0 100 100">
    <Animal name={name} />
  </svg>
);

/** 每一塊：中間是 x = 0，底是 y = 0，往上畫 */
const ART: Record<PieceId, ReactNode> = {
  cube: (
    <>
      <rect x="-56" y="-50" width="112" height="50" rx="8" fill="#F2545B" />
      <rect x="-46" y="-42" width="92" height="34" rx="6" fill="#FF7F84" />
      <Face y={-27} />
    </>
  ),
  arch: (
    <>
      <path d="M-62-50H62q6 0 6 6V-6q0 6-6 6H28q0-28-28-28T-28 0h-34q-6 0-6-6v-38q0-6 6-6z" fill="#3D8BFD" />
      <path d="M-56-40H56" stroke="#8CC8FF" strokeWidth="6" strokeLinecap="round" />
    </>
  ),
  drum: (
    <>
      <path d="M-46-44v38q0 6 46 6t46-6v-38z" fill="#FFCA3A" />
      <ellipse cy="-43" rx="46" ry="7" fill="#FFE48A" />
      <Face y={-24} />
    </>
  ),
  dots: (
    <>
      <rect x="-68" y="-50" width="136" height="50" rx="12" fill="#38B36A" />
      <circle cx="-38" cy="-25" r="11" fill="#C2F0D4" />
      <circle cy="-25" r="11" fill="#C2F0D4" />
      <circle cx="38" cy="-25" r="11" fill="#C2F0D4" />
    </>
  ),
  star: (
    <>
      <rect x="-52" y="-50" width="104" height="50" rx="8" fill="#8465E8" />
      <path d="M0-45l6 13 14 2-10 10 2 14-12-7-12 7 2-14-10-10 14-2z" fill="#FFCA3A" />
    </>
  ),
  roof: (
    <>
      <path d="M-66 0L-6-46q6-5 12 0L66 0z" fill="#F2545B" />
      <path d="M-34-10L0-36l34 26z" fill="#FF9A9E" />
      <path d="M0-46v-24" stroke={INK} strokeWidth="4" strokeLinecap="round" />
      <path d="M2-70l26 8-26 9z" fill="#FFCA3A" />
    </>
  ),
  lettuce: (
    <>
      <path d="M-74-22q-6 20 8 20 8 6 16-2 8 8 18 0 8 8 16 0 8 8 16 0 8 8 16 0 10 8 18 0 8 8 16 2 14 0 8-20-4-20-24-18H-50q-20-2-24 18z" fill="#6CC46A" />
      <path d="M-60-24q30-10 60-4t60 2" stroke="#A9E39B" strokeWidth="6" strokeLinecap="round" fill="none" />
    </>
  ),
  tomato: (
    <>
      <rect x="-66" y="-40" width="132" height="40" rx="18" fill="#E63946" />
      <rect x="-58" y="-33" width="116" height="26" rx="13" fill="#FF7A6E" />
      <g fill="#FFE0A6">
        <ellipse cx="-36" cy="-20" rx="7" ry="4" />
        <ellipse cx="-12" cy="-20" rx="7" ry="4" />
        <ellipse cx="12" cy="-20" rx="7" ry="4" />
        <ellipse cx="36" cy="-20" rx="7" ry="4" />
      </g>
    </>
  ),
  cheese: (
    <>
      <path d="M-70-40H70v20q-14 0-20 12-6 14-18 0-6-10-16-10-14 0-20 14-8 10-16-2-6-12-20-12-20 0-30-2z" fill="#FFCA3A" />
      <path d="M-70-40H70v10H-70z" fill="#FFE07A" />
      <circle cx="-38" cy="-26" r="5" fill="#E9A91F" />
      <circle cx="32" cy="-26" r="6" fill="#E9A91F" />
    </>
  ),
  patty: (
    <>
      <rect x="-68" y="-40" width="136" height="40" rx="18" fill="#7A4A2B" />
      <path d="M-50-28h22M-12-24h26M30-29h20M-38-13h20M8-12h26" stroke="#A06A42" strokeWidth="6" strokeLinecap="round" />
    </>
  ),
  egg: (
    <>
      <path d="M-70-14q-4-18 18-18 14-10 34-6 20-6 40 0 26-4 38 8 20 4 12 20-10 14-30 8-18 6-40 2-30 6-46-2-24 0-26-12z" fill="#fff" stroke="#E4DCCB" strokeWidth="3" />
      <ellipse cx="0" cy="-26" rx="28" ry="15" fill="#FFB627" />
      <ellipse cx="-9" cy="-31" rx="8" ry="4" fill="#FFE07A" />
    </>
  ),
  bun: (
    <>
      <path d="M-70-8q0-54 70-54t70 54q0 8-8 8H-62q-8 0-8-8z" fill="#E9A45B" />
      <g fill="#FFF3CC">
        <ellipse cx="-32" cy="-36" rx="5" ry="3" />
        <ellipse cx="-8" cy="-49" rx="5" ry="3" />
        <ellipse cx="22" cy="-45" rx="5" ry="3" />
        <ellipse cx="44" cy="-28" rx="5" ry="3" />
      </g>
      <Face y={-26} />
    </>
  ),
  berry: <Layer sponge="#FF9DBF" cream="#FFF" dot="#F2545B" />,
  choco: <Layer sponge="#8A5535" cream="#FFE0C2" dot="#5E3820" />,
  matcha: <Layer sponge="#9CCB6B" cream="#F4FFE3" dot="#5F9A3C" />,
  lemon: <Layer sponge="#FFD95A" cream="#FFF8D8" dot="#F59E2E" />,
  grape: <Layer sponge="#A98BEF" cream="#F0E8FF" dot="#6B49CF" />,
  cherry: (
    <>
      <path d="M-34 0q-8-22 14-26 6-16 20-16t20 16q22 4 14 26z" fill="#fff" stroke="#F1DCE4" strokeWidth="3" />
      <path d="M0-52q4-14 18-18" stroke="#5F9A3C" strokeWidth="4" fill="none" strokeLinecap="round" />
      <circle cy="-40" r="17" fill="#E63946" />
      <circle cx="-6" cy="-46" r="4.5" fill="#fff" opacity="0.8" />
    </>
  ),
  cat: <Beast name="cat" />,
  panda: <Beast name="panda" />,
  pig: <Beast name="pig" />,
  bear: <Beast name="bear" />,
  monkey: <Beast name="monkey" />,
  duck: <Beast name="duck" size={64} />,
};
export const Piece = ({ id }: { id: PieceId }) => ART[id];

/** 桌上的一塊，放在正方形中間 */
export const PieceIcon = ({ id }: { id: PieceId }) => (
  <svg viewBox="-72 -98 144 144" aria-hidden>
    {ART[id]}
  </svg>
);

/** 最下面那一層：漢堡的下層麵包、蛋糕盤、大象；積木直接疊在地上 */
export function StackBase({ id }: { id: StackId }) {
  if (id === "burger")
    return (
      <>
        <ellipse cy="0" rx="92" ry="9" fill="#fff" />
        <path d="M-68-38H68v18q0 18-20 18h-96q-20 0-20-18z" fill="#E9A45B" />
        <path d="M-68-38H68v9H-68z" fill="#FBD9A5" />
      </>
    );
  if (id === "cake")
    return (
      <>
        <path d="M-18-16h36l12 18h-60z" fill="#8CC8FF" />
        <rect x="-86" y="-26" width="172" height="13" rx="6.5" fill="#CFEFFF" />
      </>
    );
  if (id === "animals")
    return (
      <svg x="-68" y="-122" width="136" height="136" viewBox="0 0 100 100">
        <Animal name="elephant" />
      </svg>
    );
  return null;
}
