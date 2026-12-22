import type { ReactNode } from "react";
import type { FoodId } from "@/lib/sisters/feed";
import { HOLE, type PutState, type ThingId } from "@/lib/sisters/put";
import { DuckPicture } from "./BathArt";
import { FoodPicture } from "./FoodArt";
import { PalBody } from "./PalArt";

const SHAPES = {
  circle: { d: "M50 8a42 42 0 1 0 0 84 42 42 0 1 0 0-84z", fill: "#F2545B" },
  square: { d: "M20 10h60q10 0 10 10v60q0 10-10 10H20q-10 0-10-10V20q0-10 10-10z", fill: "#FFCA3A" },
  triangle: { d: "M44 12q6-9 12 0l37 66q5 11-7 11H14Q2 89 7 78z", fill: "#38B36A" },
  star: { d: "M50 5q4 0 6 5l9 22 24 2q9 2 3 9L74 59l6 24q1 9-8 5L50 75 28 88q-9 4-8-5l6-24L8 43q-6-7 3-9l24-2 9-22q2-5 6-5z", fill: "#F0629B" },
} as const;
type ShapeId = keyof typeof SHAPES;
const isShape = (id: ThingId): id is ShapeId => id in SHAPES;

const TOYS: Partial<Record<ThingId, ReactNode>> = {
  ball: (
    <>
      <circle cx="50" cy="50" r="42" fill="#F2545B" />
      <path d="M12 32q38 22 76 0M12 68q38-22 76 0" stroke="#fff" strokeWidth="9" fill="none" />
      <path d="M26 24q8-9 18-10" stroke="#FFC2C5" strokeWidth="6" strokeLinecap="round" fill="none" />
    </>
  ),
  car: (
    <>
      <path d="M22 46q6-24 18-24h20q14 0 22 24z" fill="#8CC8FF" />
      <path d="M50 22v24" stroke="#3D8BFD" strokeWidth="5" />
      <path d="M8 46h80q8 4 8 14v14H4V56q0-8 4-10z" fill="#3D8BFD" />
      <circle cx="26" cy="74" r="13" fill="#24305E" />
      <circle cx="74" cy="74" r="13" fill="#24305E" />
      <circle cx="26" cy="74" r="5" fill="#fff" />
      <circle cx="74" cy="74" r="5" fill="#fff" />
      <circle cx="90" cy="58" r="5" fill="#FFE48A" />
    </>
  ),
  blocks: (
    <>
      <rect x="6" y="50" width="42" height="42" rx="7" fill="#38B36A" />
      <rect x="52" y="50" width="42" height="42" rx="7" fill="#FFCA3A" />
      <rect x="29" y="6" width="42" height="42" rx="7" fill="#8465E8" />
      <circle cx="27" cy="71" r="10" fill="#fff" />
      <path d="M73 61l11 19H62z" fill="#fff" />
      <rect x="41" y="18" width="18" height="18" rx="3" fill="#fff" />
    </>
  ),
  duck: <DuckPicture />,
  rocket: (
    <>
      <path d="M36 78l14 18 14-18z" fill="#FF8A3D" />
      <path d="M30 50L12 74v10l20-8zM70 50l18 24v10l-20-8z" fill="#F2545B" />
      <path d="M50 4q26 26 20 76H30Q24 30 50 4z" fill="#E9EEFA" />
      <path d="M50 4q14 14 19 30H31Q36 18 50 4z" fill="#F2545B" />
      <circle cx="50" cy="52" r="11" fill="#3D8BFD" />
      <circle cx="50" cy="52" r="6" fill="#BFE0FF" />
    </>
  ),
  drum: (
    <>
      <path d="M12 38v36q0 16 38 16t38-16V38z" fill="#F0629B" />
      <path d="M12 44l18 40 20-36 20 36 18-40" stroke="#fff" strokeWidth="5" fill="none" strokeLinejoin="round" />
      <ellipse cx="50" cy="38" rx="38" ry="15" fill="#FFF3DC" stroke="#FFCA3A" strokeWidth="6" />
      <path d="M30 6l18 28M72 6L56 34" stroke="#A0714F" strokeWidth="6" strokeLinecap="round" />
    </>
  ),
  coin: (
    <>
      <circle cx="50" cy="53" r="42" fill="#D98F0B" />
      <circle cx="50" cy="49" r="42" fill="#FFCA3A" />
      <circle cx="50" cy="49" r="32" fill="none" stroke="#F2A81D" strokeWidth="5" />
      <path d={SHAPES.star.d} transform="translate(27 25) scale(.46)" fill="#fff" />
    </>
  ),
};

/** 要放進去的東西（座標 0~100） */
export function Thing({ id }: { id: ThingId }) {
  if (isShape(id)) {
    const s = SHAPES[id];
    return (
      <>
        <path d={s.d} transform="translate(0 4)" fill="#24305E" opacity="0.18" />
        <path d={s.d} fill={s.fill} />
        <path d={s.d} transform="translate(14 14) scale(.72)" fill="#fff" opacity="0.28" />
      </>
    );
  }
  return TOYS[id] ?? <FoodPicture id={id as FoodId} />;
}

/** 疊在箱口的位置：後排三個、前排兩個 */
const PILE = [
  { x: 86, y: 170, r: -10 },
  { x: 214, y: 170, r: 12 },
  { x: 150, y: 166, r: 4 },
  { x: 116, y: 184, r: 14 },
  { x: 184, y: 184, r: -12 },
];

const Pile = ({ s }: { s: PutState }) =>
  s.order.map((key, i) => {
    const t = s.things.find((x) => x.key === key);
    const p = PILE[i % PILE.length];
    return (
      t && (
        <g key={key} transform={`translate(${p.x} ${p.y}) rotate(${p.r}) scale(.6) translate(-50 -50)`}>
          <g className="put-drop">
            <Thing id={t.id} />
          </g>
        </g>
      )
    );
  });

/** 容器：裡面 → 放進去的東西 → 前面 */
function Container({ s }: { s: PutState }) {
  switch (s.box) {
    case "toys":
      return (
        <>
          <path d="M36 176h228l6 30H30z" fill="#7A4A2A" />
          <Pile s={s} />
          <rect x="24" y="198" width="252" height="122" rx="16" fill="#E2A265" />
          <path d="M24 238h252M24 280h252" stroke="#C98B57" strokeWidth="5" />
          <rect x="16" y="192" width="268" height="24" rx="12" fill="#C98B57" />
          <path d={SHAPES.star.d} transform="translate(116 226) scale(.68)" fill="#FFCA3A" stroke="#fff" strokeWidth="7" />
        </>
      );
    case "shapes":
      return (
        <>
          <rect x="22" y="164" width="256" height="158" rx="24" fill="#3D8BFD" />
          <path d="M46 164h208q20 0 24 14H22q4-14 24-14z" fill="#8CC8FF" />
          {(Object.keys(SHAPES) as ShapeId[]).map((id) => {
            const p = HOLE[id];
            const full = s.things.some((t) => t.id === id && t.done);
            return (
              p && (
                <g key={id} transform={`translate(${p.x} ${p.y}) scale(.62) translate(-50 -50)`}>
                  <path d={SHAPES[id].d} fill="#1D3F86" stroke="#1D3F86" strokeWidth="9" strokeLinejoin="round" />
                  {full && (
                    <g className="put-drop">
                      <Thing id={id} />
                    </g>
                  )}
                </g>
              )
            );
          })}
        </>
      );
    case "basket":
      return (
        <>
          <path d="M34 178h232l4 26H30z" fill="#8A5A2C" />
          <Pile s={s} />
          <path d="M24 204h252l-22 106q-3 12-16 12H62q-13 0-16-12z" fill="#E9B45F" />
          <path d="M30 232h240M36 260h228M42 288h216" stroke="#C48A35" strokeWidth="6" />
          <path d="M74 206l12 114M112 206l6 114M150 206v114M188 206l-6 114M226 206l-12 114" stroke="#C48A35" strokeWidth="6" />
          <rect x="14" y="194" width="272" height="24" rx="12" fill="#C48A35" />
          <path d="M28 206h244" stroke="#F6D58C" strokeWidth="5" strokeDasharray="14 10" strokeLinecap="round" />
        </>
      );
    case "bank":
      return (
        <>
          <path d="M262 246q22-4 16-20-10-10-12 4 2 12 18 6" stroke="#F0809C" strokeWidth="7" strokeLinecap="round" fill="none" />
          <path d="M84 298h32v24H84zM184 298h32v24h-32z" fill="#F0809C" />
          <path d="M62 214l-8-32q24 0 40 18zM238 214l8-32q-24 0-40 18z" fill="#F0809C" />
          <ellipse cx="150" cy="252" rx="120" ry="66" fill="#FFB0C2" />
          <rect x="112" y="190" width="76" height="13" rx="6.5" fill="#8E3150" />
          <circle cx="104" cy="230" r="8" fill="#24305E" />
          <circle cx="196" cy="230" r="8" fill="#24305E" />
          <circle cx="78" cy="250" r="11" fill="#FF8FA9" />
          <circle cx="222" cy="250" r="11" fill="#FF8FA9" />
          <ellipse cx="150" cy="244" rx="28" ry="19" fill="#F0809C" />
          <circle cx="140" cy="244" r="5" fill="#8E3150" />
          <circle cx="160" cy="244" r="5" fill="#8E3150" />
          {s.things.map((t, i) => {
            const x = 150 + (i - (s.things.length - 1) / 2) * 32;
            return i < s.order.length ? (
              <g key={t.key} transform={`translate(${x} 288) scale(.27) translate(-50 -50)`}>
                <g className="put-drop">
                  <Thing id="coin" />
                </g>
              </g>
            ) : (
              <circle key={t.key} cx={x} cy="288" r="11" fill="#FFD3DD" stroke="#F0809C" strokeWidth="2.5" strokeDasharray="5 4" />
            );
          })}
        </>
      );
  }
}

/** 動物在後面探頭，前面是容器（座標 300 × 330） */
export function PutScene({ s, mood = "smile" }: { s: PutState; mood?: "smile" | "wow" | "laugh" }) {
  return (
    <>
      <g transform="translate(60 38) scale(.9)">
        <PalBody id={s.pal} mouth={mood === "wow" ? "open" : mood} eyes={mood === "laugh" ? "happy" : "open"} look={{ x: 0, y: 0.8 }} wave={mood === "laugh"} />
      </g>
      <g className="put-box">
        <Container s={s} />
      </g>
    </>
  );
}
