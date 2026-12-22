import type { ReactNode } from "react";
import { BIG, BLOOM, VASE, isSecret, type FlowerId, type Plant, type SeedId } from "@/lib/sisters/garden";

const INK = "#24305E";
const spin = (n: number, f: (i: number) => ReactNode) => Array.from({ length: n }, (_, i) => <g key={i} transform={`rotate(${(i * 360) / n})`}>{f(i)}</g>);

const Smile = ({ y = 0 }: { y?: number }) => (
  <g transform={`translate(0 ${y})`}>
    <circle cx="-5.5" cy="-2" r="2.4" fill={INK} />
    <circle cx="5.5" cy="-2" r="2.4" fill={INK} />
    <path d="M-4 4q4 4 8 0" fill="none" stroke={INK} strokeWidth="2.4" strokeLinecap="round" />
  </g>
);

const RAINBOW = ["#F2545B", "#FF8A3D", "#FFCA3A", "#38B36A", "#3D8BFD", "#8465E8"];

/** 花頭：中心 (0,0)，半徑大約 34 */
const HEADS: Record<FlowerId, ReactNode> = {
  sunflower: (
    <>
      {spin(12, () => (
        <ellipse cy="-24" rx="8" ry="13" fill="#FFCA3A" />
      ))}
      <circle r="18" fill="#8A5A2C" />
      <circle r="14" fill="#C98B57" />
      <Smile />
    </>
  ),
  tulip: (
    <>
      <path d="M-26-20Q-30 26 0 28 30 26 26-20L13-6 0-28-13-6z" fill="#F2545B" strokeLinejoin="round" />
      <path d="M-13-6L0-28 13-6Q14 18 0 28-14 18-13-6z" fill="#FF8C98" />
      <Smile y={8} />
    </>
  ),
  rose: (
    <>
      {spin(6, () => (
        <circle cy="-17" r="15" fill="#D93A6A" />
      ))}
      <circle r="21" fill="#F0629B" />
      <path d="M0-3q7-5 9 3t-9 11-16-7 6-20 22 0" fill="none" stroke="#C23F76" strokeWidth="4" strokeLinecap="round" />
    </>
  ),
  daisy: (
    <>
      {spin(9, () => (
        <ellipse cy="-21" rx="9" ry="14" fill="#fff" stroke="#DCE3F2" strokeWidth="1.5" />
      ))}
      <circle r="14" fill="#FFCA3A" />
      <Smile />
    </>
  ),
  rainbow: (
    <>
      {spin(6, (i) => (
        <circle cy="-20" r="13.5" fill={RAINBOW[i]} />
      ))}
      <circle r="15" fill="#fff" />
      <Smile />
    </>
  ),
  star: (
    <>
      <path d="M0-32l9.5 20 22 3-16 15 4 22L0 17.5-19.5 28l4-22-16-15 22-3z" fill="#FFCA3A" stroke="#F2A81D" strokeWidth="4" strokeLinejoin="round" />
      <Smile />
    </>
  ),
  heart: (
    <>
      <path d="M0 30C-46 2-32-30-13-28-4-27 0-20 0-15 0-20 4-27 13-28 32-30 46 2 0 30z" fill="#FF6F9F" />
      <path d="M-20-12q1-8 8-9" fill="none" stroke="#FFD0E0" strokeWidth="5" strokeLinecap="round" />
      <Smile />
    </>
  ),
  candy: (
    <>
      <circle r="31" fill="#FF9DBF" />
      <path d="M0 0q6-9 12 1t-9 17-24-11 11-29 34 8-9 34" fill="none" stroke="#fff" strokeWidth="6.5" strokeLinecap="round" />
    </>
  ),
};

export const Flower = ({ id }: { id: FlowerId }) => HEADS[id];

const Leaves = ({ y }: { y: number }) => (
  <g transform={`translate(50 ${y})`} fill="#4CC27C">
    <path d="M0 0q-8-18-28-14 4 18 28 14z" />
    <path d="M0-6q8-18 28-14-4 18-28 14z" />
  </g>
);

const BUD: Partial<Record<FlowerId, string>> = { sunflower: "#FFCA3A", tulip: "#F2545B", rose: "#F0629B", daisy: "#fff" };

const VISITORS: ReactNode[] = [
  <g key="butterfly">
    <g className="garden-flap">
      <ellipse cx="-8" cy="-5" rx="8" ry="10" fill="#8465E8" />
      <ellipse cx="8" cy="-5" rx="8" ry="10" fill="#8465E8" />
      <circle cx="-6" cy="8" r="6" fill="#B9A6F5" />
      <circle cx="6" cy="8" r="6" fill="#B9A6F5" />
    </g>
    <path d="M0-10v22" stroke={INK} strokeWidth="4" strokeLinecap="round" />
  </g>,
  <g key="bee">
    <g className="garden-flap">
      <ellipse cx="-4" cy="-11" rx="6" ry="9" fill="#DFF3FF" />
      <ellipse cx="6" cy="-11" rx="6" ry="9" fill="#DFF3FF" />
    </g>
    <ellipse rx="14" ry="10" fill="#FFCA3A" />
    <path d="M-3-9.5v19M4-9v18" stroke={INK} strokeWidth="4" />
    <circle cx="-9" cy="-2" r="2" fill={INK} />
  </g>,
  <g key="ladybug">
    <circle cy="-9" r="7" fill={INK} />
    <circle r="12" fill="#F2545B" />
    <path d="M0-12v24" stroke={INK} strokeWidth="3" />
    <g fill={INK}>
      <circle cx="-6" cy="-3" r="2.5" />
      <circle cx="6" cy="-3" r="2.5" />
      <circle cx="-5" cy="5" r="2.5" />
      <circle cx="5" cy="5" r="2.5" />
    </g>
  </g>,
  <g key="bird">
    <path d="M8 2l14-6-3 12z" fill="#2C86B8" />
    <ellipse rx="14" ry="12" fill="#5BC0EB" />
    <path d="M-13-3l-9 3 9 4z" fill="#FF8A3D" />
    <circle cx="-6" cy="-4" r="2.5" fill={INK} />
    <g className="garden-flap">
      <ellipse cx="4" cy="0" rx="7" ry="5" fill="#2C86B8" />
    </g>
  </g>,
];

/** 一個洞和裡面長的東西（座標 100 × 130，土在 y 116） */
export function PlotArt({ plant, spot }: { plant: Plant | null; spot: number }) {
  const s = plant?.stage ?? -1;
  const big = s >= BIG;
  const wet = plant ? plant.water : 0;
  return (
    <>
      <ellipse cx="50" cy="117" rx="43" ry="13" fill="#7A4A2A" />
      <ellipse cx="50" cy="114" rx="36" ry="9" fill={s < 0 ? "#5B3A2E" : "#96643F"} />
      {plant && <ellipse cx="50" cy="114" rx={36 * wet} ry={9 * wet} fill="#5B3A2E" />}
      {s === 0 && (
        <g fill="#F6D58C" className="put-drop">
          <ellipse cx="40" cy="113" rx="4.5" ry="3" />
          <ellipse cx="52" cy="116" rx="4.5" ry="3" />
          <ellipse cx="62" cy="112" rx="4.5" ry="3" />
        </g>
      )}
      {plant && s >= 1 && (
        <g key={s} className="garden-grow">
          {s === 1 && (
            <>
              <path d="M50 115V98" stroke="#38B36A" strokeWidth="6" strokeLinecap="round" />
              <g transform="translate(0 6)">
                <Leaves y={96} />
              </g>
            </>
          )}
          {s === 2 && (
            <>
              <path d="M50 115V68" stroke="#38B36A" strokeWidth="6" strokeLinecap="round" />
              <Leaves y={104} />
              <path d="M50 40q17 12 12 24-4 9-12 9t-12-9q-5-12 12-24z" fill={isSecret(plant.flower) ? "#B9A6F5" : BUD[plant.flower]} />
              <path d="M36 60q4 18 14 18t14-18q-6 6-14-2-8 8-14 2z" fill="#38B36A" />
              {isSecret(plant.flower) && <path d="M50 44l2 4.5 4.5 2-4.5 2-2 4.5-2-4.5-4.5-2 4.5-2z" fill="#fff" />}
            </>
          )}
          {s >= BLOOM && (
            <>
              <path d="M50 115V50" stroke="#38B36A" strokeWidth="7" strokeLinecap="round" />
              <Leaves y={106} />
              <g transform={`translate(50 ${big ? 44 : 46}) scale(${big ? 1.24 : 0.92})`}>
                <g className="garden-head">
                  <Flower id={plant.flower} />
                </g>
              </g>
            </>
          )}
        </g>
      )}
      {big && (
        <g transform={`translate(${spot % 2 ? 14 : 86} ${spot % 3 === 1 ? 80 : 16})`}>
          <g className="garden-visit">{VISITORS[spot % VISITORS.length]}</g>
        </g>
      )}
    </>
  );
}

/** 口渴的水滴 */
export const Drop = () => (
  <svg viewBox="0 0 60 60" aria-hidden>
    <circle cx="30" cy="30" r="28" fill="#fff" />
    <path d="M30 10q16 18 16 28a16 16 0 0 1-32 0q0-10 16-28z" fill="#5AB8FF" />
    <path d="M22 38q1 7 7 8" fill="none" stroke="#fff" strokeWidth="4" strokeLinecap="round" />
  </svg>
);

export function SeedPacket({ id }: { id: SeedId }) {
  const c = { sunflower: "#8CC8FF", tulip: "#FFE48A", rose: "#C2F0D4", daisy: "#FFB497", mystery: "#8465E8" }[id];
  return (
    <svg viewBox="0 0 100 100" aria-hidden>
      <path d="M16 8h68v80q0 8-8 8H24q-8 0-8-8z" fill={c} />
      <path d="M16 6l8 6 9-6 8 6 9-6 9 6 8-6 9 6 8-6v14H16z" fill="#fff" />
      {id === "mystery" ? (
        <g fill="none" stroke="#fff" strokeWidth="9" strokeLinecap="round">
          <path d="M37 45q1-13 14-12t12 13q-1 8-8 10-4 2-4 8" />
          <path d="M51 78v1" strokeWidth="11" />
        </g>
      ) : (
        <g transform="translate(50 57) scale(.86)">
          <Flower id={id} />
        </g>
      )}
    </svg>
  );
}

export const Scissors = () => (
  <svg viewBox="0 0 100 100" aria-hidden>
    <path d="M60 56L30 8q-9 12 0 22l22 34zM40 56L70 8q9 12 0 22L48 64z" fill="#CBD3E6" />
    <g fill="none" stroke="#F2545B" strokeWidth="10">
      <circle cx="29" cy="76" r="15" />
      <circle cx="71" cy="76" r="15" />
    </g>
    <circle cx="50" cy="50" r="5" fill={INK} />
  </svg>
);

const STEMS = [
  { x: 60, y: 34, r: 0 },
  { x: 32, y: 48, r: -20 },
  { x: 88, y: 48, r: 20 },
  { x: 45, y: 70, r: -10 },
  { x: 76, y: 70, r: 10 },
];

/** 花瓶，瓶身有五個圓點看還差幾朵 */
export function Vase({ flowers }: { flowers: FlowerId[] }) {
  return (
    <svg viewBox="0 0 120 150" aria-hidden>
      {flowers.map((f, i) => (
        <path key={i} d={`M${STEMS[i].x} ${STEMS[i].y}Q60 84 60 112`} fill="none" stroke="#38B36A" strokeWidth="5" />
      ))}
      {flowers.map((f, i) => (
        <g key={i} transform={`translate(${STEMS[i].x} ${STEMS[i].y}) rotate(${STEMS[i].r}) scale(.72)`}>
          <g className="put-drop">
            <Flower id={f} />
          </g>
        </g>
      ))}
      <path d="M34 88h52l-6 12q14 22 4 44-3 6-10 6H46q-7 0-10-6-10-22 4-44z" fill="#6FC7E8" />
      <rect x="30" y="84" width="60" height="10" rx="5" fill="#BFE9FF" />
      {Array.from({ length: VASE }, (_, i) => (
        <circle key={i} cx={40 + i * 10} cy="124" r="4" fill={i < flowers.length ? "#FFCA3A" : "#4AA5C9"} />
      ))}
    </svg>
  );
}

export const WateringCan = () => (
  <svg viewBox="0 0 120 100" aria-hidden>
    <path d="M86 34q28-4 26 22t-26 22" fill="none" stroke="#2163C9" strokeWidth="9" />
    <path d="M46 62L18 30" stroke="#3D8BFD" strokeWidth="13" />
    <path d="M4 34L26 14l6 7-21 20z" fill="#8CC8FF" />
    <path d="M42 28h48l4 60q0 6-6 6H46q-6 0-6-6z" fill="#3D8BFD" />
    <path d="M40 28h52" stroke="#8CC8FF" strokeWidth="9" strokeLinecap="round" />
    <path d="M66 46l4 9 9 3-9 4-4 9-4-9-9-4 9-3z" fill="#FFCA3A" />
  </svg>
);

export const GardenBack = () => (
  <svg viewBox="0 0 400 300" preserveAspectRatio="xMidYMin slice" className="absolute inset-0 h-full w-full" aria-hidden>
    <path d="M0 0h400v300H0z" fill="#BDE9FB" />
    <g fill="#fff">
      <ellipse cx="120" cy="30" rx="28" ry="10" />
      <circle cx="112" cy="22" r="11" />
      <circle cx="128" cy="19" r="13" />
      <ellipse cx="290" cy="22" rx="24" ry="8" />
      <circle cx="286" cy="15" r="10" />
    </g>
    <path d="M0 62q80-34 170-8t230-10v256H0z" fill="#B5E6A2" />
    <path d="M0 84q120-26 230-6t170-6v230H0z" fill="#97D985" />
  </svg>
);
