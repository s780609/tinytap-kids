import type { ReactNode } from "react";
import type { PalId } from "@/lib/sisters/pals";
import type { CarId, PlaceId } from "@/lib/sisters/train";
import { Animal } from "./BubbleArt";
import { FoodPicture } from "./FoodArt";
import { PalBody } from "./PalArt";

const INK = "#24305E";

function Wheel({ x, r = 12 }: { x: number; r?: number }) {
  return (
    <g transform={`translate(${x} ${129 - r})`}>
      <g className="train-wheel">
        <circle r={r} fill={INK} />
        <circle r={r * 0.62} fill="#FFCA3A" />
        <path d={`M0 ${-r * 0.55}V${r * 0.55}M${-r * 0.55} 0H${r * 0.55}`} stroke={INK} strokeWidth={r * 0.2} />
      </g>
    </g>
  );
}

const Rider = ({ id, x, y, w, happy }: { id: PalId; x: number; y: number; w: number; happy?: boolean }) => (
  <svg x={x} y={y} width={w} height={w * 1.43} viewBox="0 -46 200 286">
    <PalBody id={id} mouth={happy ? "laugh" : "smile"} eyes={happy ? "happy" : "open"} wave={happy} />
  </svg>
);

/** 車廂的樣子（座標 100 × 130，上面坐動物，下面是輪子） */
const BODY: Record<CarId, ReactNode> = {
  coach: (
    <>
      <path d="M6 70h88v42q0 6-6 6H12q-6 0-6-6z" fill="#F2545B" />
      <rect x="2" y="66" width="96" height="11" rx="5.5" fill="#FFCA3A" />
      <path d="M14 96h72" stroke="#fff" strokeWidth="6" strokeLinecap="round" />
    </>
  ),
  candy: (
    <>
      <path d="M6 72h88l-6 40q-1 6-7 6H19q-6 0-7-6z" fill="#FF9DBF" />
      <path d="M26 72l4 46M50 72v46M74 72l-4 46" stroke="#fff" strokeWidth="8" />
      <path d="M4 72q0-10 12-10 6-7 16-2 8-7 18-1 10-6 18 1 10-5 16 2 12 0 12 10-6 9-14 3-8 8-16 0-8 8-16 0-8 8-16 0-8 8-16 0-8 5-14-3z" fill="#fff" />
    </>
  ),
  fruit: (
    <>
      <path d="M8 74h84v38q0 6-6 6H14q-6 0-6-6z" fill="#B98A5E" />
      <svg x="10" y="80" width="26" height="26" viewBox="0 0 100 100">
        <FoodPicture id="apple" />
      </svg>
      <svg x="37" y="80" width="26" height="26" viewBox="0 0 100 100">
        <FoodPicture id="banana" />
      </svg>
      <svg x="64" y="80" width="26" height="26" viewBox="0 0 100 100">
        <FoodPicture id="strawberry" />
      </svg>
      <rect x="4" y="66" width="92" height="11" rx="4" fill="#38B36A" />
    </>
  ),
  bath: (
    <>
      <path d="M4 72h92q-2 46-32 46H36Q6 118 4 72z" fill="#3D8BFD" />
      <rect x="0" y="66" width="100" height="11" rx="5.5" fill="#fff" />
      <g fill="#E3F5FF" stroke="#8CC8FF" strokeWidth="2">
        <circle cx="16" cy="64" r="9" />
        <circle cx="31" cy="67" r="7" />
        <circle cx="84" cy="63" r="10" />
        <circle cx="68" cy="67" r="6" />
      </g>
      <path d="M22 88q6 16 18 20" stroke="#8CC8FF" strokeWidth="5" strokeLinecap="round" fill="none" />
    </>
  ),
  bed: (
    <>
      <path d="M2 50q0-8 7-8t7 8v68H2zM84 62q0-7 7-7t7 7v56H84z" fill="#A0714F" />
      <path d="M10 76h80v42H10z" fill="#8465E8" />
      <path d="M10 70h80v13q-10 6-20 0-10 6-20 0-10 6-20 0-10 6-20 0z" fill="#fff" />
      <path d="M50 90l3 7 7 1-5 5 1 7-6-3-6 3 1-7-5-5 7-1z" fill="#FFCA3A" />
    </>
  ),
  gift: (
    <>
      <path d="M8 74h84v38q0 6-6 6H14q-6 0-6-6z" fill="#17A8A3" />
      <path d="M42 74h16v44H42z" fill="#FFCA3A" />
      <rect x="3" y="66" width="94" height="12" rx="4" fill="#5CCFC9" />
      <path d="M50 78q-22 2-20 14 10 4 20-14zM50 78q22 2 20 14-10 4-20-14z" fill="#FFCA3A" stroke="#DB9E10" strokeWidth="2.5" />
    </>
  ),
};

export function Car({ id, rider, happy, link = true }: { id: CarId; rider?: PalId | null; happy?: boolean; link?: boolean }) {
  return (
    <svg viewBox="0 0 100 130" aria-hidden>
      {rider && <Rider id={rider} x={11} y={-6} w={78} happy={happy} />}
      {BODY[id]}
      {link && <path d="M92 112h12" stroke={INK} strokeWidth="6" />}
      <Wheel x={25} />
      <Wheel x={75} />
    </svg>
  );
}

/** 還沒接上車廂的位子 */
export const EmptySlot = () => (
  <svg viewBox="0 0 100 130" aria-hidden>
    <rect x="9" y="58" width="82" height="58" rx="10" fill="rgb(255 255 255 / 0.4)" stroke="#fff" strokeWidth="5" strokeDasharray="11 9" />
    <path d="M50 76v24M38 88h24" stroke="#fff" strokeWidth="6" strokeLinecap="round" />
  </svg>
);

/** 火車頭（座標 130 × 130，往右開） */
export function Engine({ driver, happy }: { driver: PalId; happy?: boolean }) {
  return (
    <svg viewBox="0 0 130 130" aria-hidden>
      <path d="M6 30h52v80H6z" fill="#1D3F86" />
      <path d="M13 38h38v34H13z" fill="#CFEFFF" />
      <svg x="13" y="38" width="38" height="34" viewBox="26 -4 148 132">
        <PalBody id={driver} mouth={happy ? "laugh" : "smile"} eyes={happy ? "happy" : "open"} />
      </svg>
      <path d="M13 38h38v34H13z" fill="none" stroke="#FFCA3A" strokeWidth="4" />
      <path d="M0 24q30-14 64 0v9H0z" fill="#F2545B" />
      <path d="M88 34h18l5-14H83z" fill="#F2545B" />
      <path d="M90 34h14v26H90z" fill={INK} />
      <path d="M58 58h50q16 2 16 24v28H58z" fill="#3D8BFD" />
      <path d="M72 58v52M88 58v52" stroke="#1F6BD8" strokeWidth="4" />
      <path d="M66 58q0-12 8-12t8 12z" fill="#FFCA3A" />
      <circle cx="118" cy="76" r="8" fill="#FFF3CC" stroke="#FFCA3A" strokeWidth="4" />
      <path d="M4 106h120l6 14h-20l-6-6H4z" fill="#F2545B" />
      <Wheel x={30} r={17} />
      <Wheel x={74} />
      <Wheel x={102} />
    </svg>
  );
}

const Tree = ({ x, y, s = 1, snow = false }: { x: number; y: number; s?: number; snow?: boolean }) => (
  <g transform={`translate(${x} ${y}) scale(${s})`}>
    <path d="M-6-26H6V0H-6z" fill="#8A5A2C" />
    {snow ? (
      <>
        <path d="M0-120l40 58h-14l26 40h-104l26-40h-14z" fill="#3FA58A" />
        <path d="M0-120l22 32-11 8-11-9-11 9-11-8z" fill="#fff" />
      </>
    ) : (
      <>
        <circle cy="-60" r="38" fill="#4FB26A" />
        <circle cx="-13" cy="-72" r="9" fill="#7CCB86" />
      </>
    )}
  </g>
);

function Lighthouse() {
  return (
    <>
      <path d="M-22 0l8-110h28l8 110z" fill="#fff" />
      <path d="M-20-28l2-26h36l2 26zM-16-76l2-26h28l2 26z" fill="#F2545B" />
      <path d="M-13-134h26v24h-26z" fill="#FFE48A" />
      <path d="M-20-134L0-154l20 20z" fill={INK} />
    </>
  );
}
function Barn() {
  return (
    <>
      <path d="M-54 0v-62l54-40 54 40V0z" fill="#E0564A" />
      <path d="M-62-58L0-106l62 48" fill="none" stroke="#fff" strokeWidth="9" strokeLinecap="round" strokeLinejoin="round" />
      <path d="M-20 0v-42h40V0z" fill="#fff" />
      <path d="M-20 0l40-42M20 0l-40-42" stroke="#E0564A" strokeWidth="5" />
      <circle cy="-66" r="9" fill="#fff" />
    </>
  );
}
function Snowman() {
  return (
    <>
      <circle cy="-30" r="32" fill="#fff" stroke="#CFE3F5" strokeWidth="3" />
      <circle cy="-82" r="24" fill="#fff" stroke="#CFE3F5" strokeWidth="3" />
      <path d="M-24-62q24 12 48 0v10q-24 12-48 0zM10-58l14 26-12 4-10-26z" fill="#F2545B" />
      <circle cx="-9" cy="-88" r="3.5" fill={INK} />
      <circle cx="9" cy="-88" r="3.5" fill={INK} />
      <path d="M0-82l22 6-22 3z" fill="#FF9A3C" />
      <path d="M-18-100h36M-11-102v-20h22v20z" fill={INK} stroke={INK} strokeWidth="6" strokeLinecap="round" />
    </>
  );
}

export const LOOK: Record<PlaceId, { sky: string; far: string; near: string; ground: string }> = {
  sea: { sky: "#A9E0FA", far: "#7CC8F2", near: "#F6DFA4", ground: "#F0CF86" },
  farm: { sky: "#C6ECFB", far: "#BFE6A2", near: "#97D67C", ground: "#7FC765" },
  snow: { sky: "#CFE3FA", far: "#B4CCEE", near: "#F2F8FF", ground: "#E1ECF9" },
};

/** 遠景（800 × 400 一塊，左右接得起來） */
export function Far({ place }: { place: PlaceId }) {
  const c = LOOK[place];
  return (
    <svg viewBox="0 0 800 400" aria-hidden>
      {place === "snow" ? (
        <>
          <path d="M0 330L120 170l90 100L370 90l170 200 90-90 170 130v70H0z" fill={c.far} />
          <path d="M370 90l52 62-24 14-28-20-26 22-26-18zM120 170l34 38-32 10-26-16z" fill="#fff" />
        </>
      ) : place === "sea" ? (
        <>
          <path d="M0 270h800v130H0z" fill={c.far} />
          <path d="M60 300h60M260 320h80M470 296h60M650 326h70" stroke="#fff" strokeWidth="6" strokeLinecap="round" opacity="0.7" />
          <path d="M560 290h90l-16 22h-60z" fill="#F2545B" />
          <path d="M602 286v-80l44 72z" fill="#fff" stroke="#fff" strokeWidth="4" />
        </>
      ) : (
        <path d="M0 290q100-70 200-20t200 0 200-10 200 30v110H0z" fill={c.far} />
      )}
      <g fill="#fff" opacity="0.85">
        <path d="M90 90q4-24 30-22 14-24 40-10 26-6 28 18 18 4 12 14H92z" />
        <path d="M500 60q4-20 26-18 12-20 34-8 22-5 24 15 14 4 10 11h-92z" />
      </g>
    </svg>
  );
}

/** 近一點的景（800 × 400 一塊） */
export function Near({ place }: { place: PlaceId }) {
  const c = LOOK[place];
  const prop = (x: number, s: number, art: ReactNode) => <g transform={`translate(${x} 352) scale(${s})`}>{art}</g>;
  return (
    <svg viewBox="0 0 800 400" aria-hidden>
      {place === "sea" ? (
        <>
          <path d="M0 350q200-24 400 0t400 0v50H0z" fill={c.near} />
          {prop(150, 1, <Lighthouse />)}
          {prop(
            420,
            1,
            <>
              <path d="M0 0q10-60-6-110" stroke="#A0714F" strokeWidth="12" fill="none" />
              <path d="M-6-110q-46-26-64 14 34-10 64-14zM-6-110q46-26 64 14-34-10-64-14zM-6-110q-14-42-48-34 28 12 48 34zM-6-110q14-42 48-34-28 12-48 34z" fill="#38A36A" />
            </>
          )}
          {prop(
            650,
            1,
            <>
              <path d="M0 0v-92" stroke="#fff" strokeWidth="7" />
              <path d="M-62-70q10-50 62-50t62 50z" fill="#F0629B" />
              <path d="M-22-70q2-48 22-50 20 2 22 50z" fill="#fff" />
            </>
          )}
        </>
      ) : place === "farm" ? (
        <>
          <path d="M0 340q200-30 400 0t400 0v60H0z" fill={c.near} />
          {prop(170, 1.15, <Barn />)}
          <Tree x={330} y={350} />
          <Tree x={720} y={354} s={1.15} />
          <svg x="430" y="270" width="96" height="96" viewBox="0 0 100 100">
            <Animal name="cow" />
          </svg>
          <path d="M560 354v-44M600 354v-44M640 354v-44M548 322h104M548 340h104" stroke="#fff" strokeWidth="8" strokeLinecap="round" />
        </>
      ) : (
        <>
          <path d="M0 344q200-34 400 0t400 0v56H0z" fill={c.near} />
          <Tree x={110} y={350} snow />
          <Tree x={210} y={354} s={0.8} snow />
          {prop(400, 1, <Snowman />)}
          {prop(
            600,
            1,
            <>
              <path d="M-64 0q0-72 64-72T64 0z" fill="#fff" stroke="#B9D3EE" strokeWidth="5" />
              <path d="M-58-26H58M-44-50h88M-22-70v20M20-50v24M-34-26V0" stroke="#B9D3EE" strokeWidth="5" />
              <path d="M10 0v-18q0-18 18-18t18 18V0z" fill="#6E8FBF" />
            </>
          )}
          <Tree x={740} y={352} s={1.05} snow />
        </>
      )}
    </svg>
  );
}

/** 選地方的圖、也是終點月台上的牌子（200 × 200） */
export function PlacePicture({ id }: { id: PlaceId }) {
  const c = LOOK[id];
  return (
    <svg viewBox="0 0 200 200" aria-hidden>
      <path d="M-400-200h1000v600H-400z" fill={c.sky} />
      <path d={id === "snow" ? "M-400 400V170L-200 80l130 80L20 60l70 70 60-50 130 80 120-80 200 100v220z" : "M-500 400V120q150-30 300 0t300 0 300 0 300 0v280z"} fill={c.far} />
      <path d="M-500 400V166q150-26 300 0t300 0 300 0 300 0v234z" fill={c.near} />
      {id === "sea" ? (
        <>
          <g transform="translate(64 176)">
            <Lighthouse />
          </g>
          <path d="M112 150h64l-12 18h-40z" fill="#F2545B" />
          <path d="M142 146V92l32 50z" fill="#fff" />
        </>
      ) : id === "farm" ? (
        <>
          <g transform="translate(76 178)">
            <Barn />
          </g>
          <svg x="122" y="118" width="70" height="70" viewBox="0 0 100 100">
            <Animal name="cow" />
          </svg>
        </>
      ) : (
        <>
          <g transform="translate(74 180) scale(1.1)">
            <Snowman />
          </g>
          <Tree x={150} y={182} snow />
        </>
      )}
    </svg>
  );
}

/** 山洞：一座山從前面蓋過去，火車會整台不見再出來 */
export const Tunnel = ({ place }: { place: PlaceId }) => (
  <svg viewBox="0 0 600 300" preserveAspectRatio="none" aria-hidden>
    <path d="M0 300V130Q40 20 160 34T330 10t170 34q100 10 100 100v156z" fill={place === "snow" ? "#A9BFE0" : "#7DB36A"} />
    <path d="M120 90q40-30 90-8M330 60q50-18 90 10M200 170q40-20 80 0M430 180q30-16 60 4" stroke="#fff" strokeWidth="9" strokeLinecap="round" fill="none" opacity="0.55" />
    <path d="M0 300V136q14-20 28 0v164zM600 300V144q-14-20-28 0v156z" fill="#8A7A6B" />
    <path d="M0 176h28M0 216h28M0 256h28M572 184h28M572 224h28M572 264h28" stroke="#6B5D50" strokeWidth="5" />
  </svg>
);

/** 綠色的「開」和黃色的汽笛 */
export const GoIcon = () => (
  <svg viewBox="0 0 100 100" aria-hidden>
    <circle cx="50" cy="54" r="44" fill="#22804A" />
    <circle cx="50" cy="48" r="44" fill="#38B36A" />
    <path d="M28 30l22 18-22 18zM52 30l22 18-22 18z" fill="#fff" stroke="#fff" strokeWidth="6" strokeLinejoin="round" />
  </svg>
);
export const HornIcon = () => (
  <svg viewBox="0 0 100 100" aria-hidden>
    <circle cx="50" cy="54" r="44" fill="#DB9E10" />
    <circle cx="50" cy="48" r="44" fill="#FFCA3A" />
    <path d="M24 42h16l24-16v44L40 54H24z" fill={INK} stroke={INK} strokeWidth="5" strokeLinejoin="round" />
    <path d="M73 36q8 12 0 24" fill="none" stroke={INK} strokeWidth="6" strokeLinecap="round" />
  </svg>
);
