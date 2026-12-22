import type { ComponentType, ReactNode } from "react";
import { CatSvg, CowSvg, DuckSvg, ElephantSvg, LionSvg } from "@/components/svg/animals";
import BearSvg from "@/components/svg/animals/BearSvg";
import FoxSvg from "@/components/svg/animals/FoxSvg";
import PandaSvg from "@/components/svg/animals/PandaSvg";
import RabbitSvg from "@/components/svg/animals/RabbitSvg";
import { EggHalf, Nest } from "@/components/baby/EggArt";
import { ToolOn, BandaidOn } from "@/components/sisters/ClinicArt";
import { FoodPicture } from "@/components/sisters/FoodArt";
import { SpotArt, TubFront } from "@/components/sisters/BathArt";
import { wearOf } from "@/components/sisters/DressArt";
import { Animal, BubbleArt } from "@/components/sisters/BubbleArt";
import { Car, Engine } from "@/components/sisters/TrainArt";
import { Piece } from "@/components/sisters/StackArt";
import { MarketScene } from "@/components/sisters/MarketArt";
import { Flower, WateringCan } from "@/components/sisters/GardenArt";
import { Bed } from "@/components/sisters/SleepArt";
import { PutScene, Thing } from "@/components/sisters/PutArt";
import { ClothDefs, GarmentArt, Needle, Scissors } from "@/components/sisters/TailorArt";
import { Cake } from "@/components/sisters/PartyArt";
import { PalBody } from "@/components/sisters/PalArt";
import { DINO_STYLE } from "@/lib/hatch/hatch";

/*
 * 首頁每個遊戲的封面。座標 0~160 的正方形，外面用 slice 裁切：
 * 卡片可能是直的也可能是扁的，所以重點都畫在中間（x 20~140、y 34~126），四邊只放背景。
 */

function At({ x, y, s, children, rot = 0 }: { x: number; y: number; s: number; children: ReactNode; rot?: number }) {
  return <g transform={`translate(${x} ${y}) rotate(${rot}) scale(${s})`}>{children}</g>;
}

const Bg = ({ fill }: { fill: string }) => <rect width="160" height="160" fill={fill} />;

function Cloud({ x, y, s = 1 }: { x: number; y: number; s?: number }) {
  return (
    <g transform={`translate(${x} ${y}) scale(${s})`} fill="#fff" opacity="0.9">
      <ellipse rx="14" ry="8" />
      <ellipse cx="11" cy="-5" rx="10" ry="8" />
      <ellipse cx="21" rx="11" ry="7" />
    </g>
  );
}

const starPath = "M0-10l2.9 6.2 6.8.9-5 4.7 1.3 6.7L0 5.2-6 8.5l1.3-6.7-5-4.7 6.8-.9z";
function StarAt({ x, y, s = 1, fill = "#FFCA3A" }: { x: number; y: number; s?: number; fill?: string }) {
  return <path d={starPath} transform={`translate(${x} ${y}) scale(${s})`} fill={fill} stroke={fill} strokeWidth="2" strokeLinejoin="round" />;
}

function Balloon({ x, y, r, fill, face = false }: { x: number; y: number; r: number; fill: string; face?: boolean }) {
  return (
    <g transform={`translate(${x} ${y}) scale(${r / 20})`}>
      <path d="M0 25q-6 14 1 26t-2 26" fill="none" stroke="#5B6B8C" strokeWidth="1.6" />
      <path d="M-5 28h10L0 21z" fill={fill} />
      <ellipse rx="20" ry="24" fill={fill} />
      <ellipse cx="-8" cy="-10" rx="4" ry="8" fill="#fff" opacity="0.5" transform="rotate(20 -8 -10)" />
      {face && (
        <g fill="none" stroke="#24305E" strokeWidth="2.2" strokeLinecap="round">
          <path d="M-9 1q3-4 6 0M4 1q3-4 6 0M-5 8q5.5 6 11 0" />
        </g>
      )}
    </g>
  );
}

function Balloons() {
  return (
    <>
      <Bg fill="#A9DEFF" />
      <Cloud x={24} y={48} />
      <Cloud x={118} y={104} s={0.9} />
      <Balloon x={46} y={78} r={19} fill="#FFCA3A" />
      <Balloon x={114} y={64} r={20} fill="#38B36A" />
      <Balloon x={79} y={70} r={27} fill="#F2545B" face />
    </>
  );
}

function Piano() {
  const keys = ["#F2545B", "#FF8A3D", "#FFCA3A", "#38B36A", "#3D8BFD", "#8465E8"];
  return (
    <>
      <Bg fill="#FFE3B8" />
      <At x={54} y={14} s={0.52}>
        <PandaSvg />
      </At>
      <rect x="16" y="62" width="128" height="78" rx="14" fill="#C23540" />
      <rect x="16" y="58" width="128" height="78" rx="14" fill="#F2545B" />
      {keys.map((k, i) => (
        <g key={k}>
          <rect x={24 + i * 19} y={70} width="17" height="60" rx="5" fill="#fff" />
          <rect x={24 + i * 19} y={108} width="17" height="22" rx="5" fill={k} />
        </g>
      ))}
      {[0, 1, 3, 4].map((i) => (
        <rect key={i} x={36 + i * 19} y={70} width="12" height="33" rx="4" fill="#24305E" />
      ))}
    </>
  );
}

function AnimalKeys() {
  const cells: [ComponentType<{ size?: number }>, string][] = [
    [LionSvg, "#FFE27A"],
    [CowSvg, "#8FD8A8"],
    [DuckSvg, "#8CC6FF"],
    [ElephantSvg, "#FFB3CF"],
  ];
  return (
    <>
      <Bg fill="#A0714F" />
      {cells.map(([A, c], i) => {
        const x = 24 + (i % 2) * 58;
        const y = 24 + (i >> 1) * 58;
        return (
          <g key={i}>
            <rect x={x} y={y + 5} width="54" height="52" rx="12" fill="#24305E" opacity="0.3" />
            <rect x={x} y={y} width="54" height="52" rx="12" fill={c} />
            <At x={x + 5} y={y + 4} s={0.44}>
              <A />
            </At>
          </g>
        );
      })}
    </>
  );
}

function Peekaboo() {
  return (
    <>
      <Bg fill="#BFEBD0" />
      <rect y="122" width="160" height="38" fill="#7CCB94" />
      <At x={44} y={28} s={0.72}>
        <CatSvg />
      </At>
      <rect x="34" y="82" width="92" height="52" rx="8" fill="#F0629B" />
      <rect x="72" y="82" width="16" height="52" fill="#FFCA3A" />
      <path d="M28 88l-14-22 40-14 6 30z" fill="#F98AB5" />
      <path d="M132 88l14-22-40-14-6 30z" fill="#F98AB5" />
      <path d="M34 82h92v8H34z" fill="#C23F76" />
    </>
  );
}

function Hatch() {
  return (
    <>
      <Bg fill="#FFD9A8" />
      <path d="M0 112q80-22 160 0v48H0z" fill="#9BD67F" />
      <circle cx="80" cy="72" r="52" fill="#fff" opacity="0.4" />
      <svg x="42" y="24" width="76" height="91">
        <EggHalf style={DINO_STYLE} cracks={2} part="top" />
      </svg>
      <svg x="42" y="24" width="76" height="91">
        <EggHalf style={DINO_STYLE} cracks={2} part="bottom" />
      </svg>
      <svg x="24" y="92" width="112" height="41">
        <Nest />
      </svg>
    </>
  );
}

function Wipe() {
  return (
    <>
      <Bg fill="#7CC5F5" />
      <path d="M0 116q80-18 160 0v44H0z" fill="#8ED17A" />
      <circle cx="124" cy="46" r="13" fill="#FFCA3A" />
      <At x={42} y={46} s={0.74}>
        <RabbitSvg />
      </At>
      {/* 還沒擦的霧 */}
      <path d="M0 0h160v28Q120 22 104 44T52 66 34 104 0 126z" fill="#E9F2F8" opacity="0.94" />
      <path d="M160 160H90q34-6 44-28t26-26z" fill="#E9F2F8" opacity="0.94" />
      <g fill="#fff" stroke="#B9D3E3" strokeWidth="2">
        <circle cx="30" cy="54" r="8" />
        <circle cx="52" cy="38" r="5" />
        <circle cx="20" cy="84" r="5" />
      </g>
      <g transform="rotate(-28 104 52)">
        <rect x="84" y="42" width="40" height="22" rx="7" fill="#FFCA3A" />
        <rect x="84" y="55" width="40" height="9" rx="4" fill="#38B36A" />
      </g>
    </>
  );
}

function Drawing() {
  return (
    <>
      <Bg fill="#FFD3E3" />
      <rect x="22" y="34" width="112" height="86" rx="8" fill="#fff" transform="rotate(-4 78 77)" />
      <g fill="none" strokeWidth="7" strokeLinecap="round" transform="rotate(-4 78 77)">
        <path d="M36 98a36 36 0 0 1 72 0" stroke="#F2545B" />
        <path d="M46 98a26 26 0 0 1 52 0" stroke="#FFCA3A" />
        <path d="M56 98a16 16 0 0 1 32 0" stroke="#3D8BFD" />
      </g>
      <g transform="translate(118 74) rotate(32)">
        <rect x="-8" y="-46" width="16" height="62" rx="4" fill="#8465E8" />
        <path d="M-8 16h16L0 34z" fill="#FFE3B8" />
        <path d="M-3 27h6L0 34z" fill="#24305E" />
        <rect x="-8" y="-46" width="16" height="10" rx="4" fill="#F0629B" />
      </g>
    </>
  );
}

function Memory() {
  return (
    <>
      <Bg fill="#8FD8A8" />
      <g transform="rotate(-10 52 82)">
        <rect x="24" y="48" width="54" height="70" rx="10" fill="#228049" />
        <rect x="24" y="44" width="54" height="70" rx="10" fill="#fff" />
        <At x={27} y={54} s={0.48}>
          <FoxSvg />
        </At>
      </g>
      <g transform="rotate(8 108 82)">
        <rect x="82" y="48" width="54" height="70" rx="10" fill="#228049" />
        <rect x="82" y="44" width="54" height="70" rx="10" fill="#fff" />
        <At x={85} y={54} s={0.48}>
          <FoxSvg />
        </At>
      </g>
      <StarAt x={80} y={40} s={0.9} />
    </>
  );
}

function Counting() {
  const apple = (x: number, y: number, n: number) => (
    <g key={n} transform={`translate(${x} ${y})`}>
      <path d="M0-15q0-8 6-11" stroke="#754E33" strokeWidth="4" fill="none" strokeLinecap="round" />
      <path d="M3-20q9-7 15 0-8 6-15 0z" fill="#38B36A" />
      <path d="M0-14c-26-10-30 34-6 34 4 0 4-2 6-2s2 2 6 2c24 0 20-44-6-34z" fill="#F2545B" />
      <text y="11" textAnchor="middle" fontSize="24" fontWeight="900" fill="#fff" fontFamily="TinyTap, sans-serif">
        {n}
      </text>
    </g>
  );
  return (
    <>
      <Bg fill="#FFE08A" />
      <ellipse cx="80" cy="122" rx="62" ry="9" fill="#DB9E10" opacity="0.4" />
      {apple(44, 98, 1)}
      {apple(116, 98, 2)}
      {apple(80, 62, 3)}
    </>
  );
}

function Racing() {
  return (
    <>
      <Bg fill="#8FD37E" />
      <path d="M46 0h68l26 160H20z" fill="#575E78" />
      <path d="M80 0v20M80 32v24M80 126v34" stroke="#fff" strokeWidth="5" />
      <g transform="translate(80 88)">
        <rect x="-36" y="-22" width="13" height="22" rx="4" fill="#24305E" />
        <rect x="23" y="-22" width="13" height="22" rx="4" fill="#24305E" />
        <rect x="-37" y="16" width="14" height="24" rx="4" fill="#24305E" />
        <rect x="23" y="16" width="14" height="24" rx="4" fill="#24305E" />
        <path d="M-28 34v-54q0-20 28-20t28 20v54q0 10-10 10h-36q-10 0-10-10z" fill="#F2545B" />
        <path d="M-6-40h12v84H-6z" fill="#fff" />
        <path d="M-19-8q19-9 38 0l-4 14h-30z" fill="#BFE6FF" />
        <rect x="-16" y="12" width="32" height="17" rx="5" fill="#C23540" />
        <circle cx="-18" cy="-28" r="4" fill="#FFE27A" />
        <circle cx="18" cy="-28" r="4" fill="#FFE27A" />
      </g>
    </>
  );
}

function Sand() {
  return (
    <>
      <Bg fill="#9FDCF7" />
      <circle cx="126" cy="42" r="14" fill="#FFCA3A" />
      <path d="M0 116q80-16 160 0v44H0z" fill="#EBC27E" />
      <g fill="#F4D59A">
        <path d="M34 118V66h7v7h7v-7h8v7h7v-7h7v52z" />
        <path d="M90 118V66h7v7h7v-7h8v7h7v-7h7v52z" />
        <path d="M58 118V82h44v36z" />
        <path d="M66 66h28v18H66z" />
        <path d="M62 68l18-24 18 24z" />
      </g>
      <path d="M72 118v-12a8 8 0 0 1 16 0v12z" fill="#A0714F" />
      <path d="M80 44V24" stroke="#754E33" strokeWidth="3" />
      <path d="M80 24l18 6-18 7z" fill="#F2545B" />
      <StarAt x={36} y={128} s={0.8} fill="#FF8A3D" />
    </>
  );
}

function Fishing() {
  return (
    <>
      <Bg fill="#BDEBFA" />
      <path d="M0 56q20-9 40 0t40 0 40 0 40 0v104H0z" fill="#3D8BFD" />
      <path d="M0 96q20-7 40 0t40 0 40 0 40 0v64H0z" fill="#2163C9" opacity="0.5" />
      <path d="M116 10v48" stroke="#24305E" strokeWidth="1.8" />
      <circle cx="116" cy="54" r="7" fill="#fff" />
      <path d="M109 54a7 7 0 0 1 14 0z" fill="#F2545B" />
      <g transform="translate(72 92)">
        <path d="M30 0l26-18q-5 18 0 36z" fill="#D2641B" />
        <ellipse rx="37" ry="25" fill="#FF8A3D" />
        <path d="M-8-24Q4-40 18-20z" fill="#D2641B" />
        <path d="M-2-24Q-10 0-2 24h12Q2 0 10-23z" fill="#fff" />
        <circle cx="-20" cy="-5" r="6.5" fill="#fff" />
        <circle cx="-21.5" cy="-5" r="3.5" fill="#24305E" />
        <path d="M-32 8q6 6 12 1" stroke="#24305E" strokeWidth="2.5" fill="none" strokeLinecap="round" />
      </g>
      <g fill="#fff" opacity="0.7">
        <circle cx="26" cy="76" r="4" />
        <circle cx="20" cy="64" r="2.5" />
      </g>
    </>
  );
}

function Pinball() {
  return (
    <>
      <Bg fill="#1D1B52" />
      <g fill="#fff">
        <circle cx="30" cy="40" r="1.5" />
        <circle cx="134" cy="34" r="2" />
        <circle cx="126" cy="112" r="1.5" />
        <circle cx="24" cy="104" r="2" />
      </g>
      <circle cx="78" cy="64" r="27" fill="#FF8A3D" />
      <path d="M53 55h50M52 68h52M58 81h40" stroke="#D2641B" strokeWidth="5" strokeLinecap="round" />
      <ellipse cx="78" cy="65" rx="45" ry="11" fill="none" stroke="#FFCA3A" strokeWidth="5" transform="rotate(-16 78 65)" />
      <path d="M52 58a27 27 0 0 1 52 0L80 60z" fill="#FF8A3D" />
      <circle cx="118" cy="88" r="9" fill="#DDE6F7" />
      <circle cx="115" cy="85" r="3" fill="#fff" />
      <g strokeLinecap="round" strokeWidth="13">
        <path d="M40 112l30 13" stroke="#F0629B" />
        <path d="M120 112l-30 13" stroke="#17A8A3" />
      </g>
    </>
  );
}

function NightMarket() {
  const lantern = (x: number, y: number, c: string) => (
    <g transform={`translate(${x} ${y})`}>
      <path d="M0-24v8M0 16v10" stroke="#FFCA3A" strokeWidth="3" />
      <ellipse rx="19" ry="16" fill={c} />
      <path d="M-7-15q-6 15 0 30M7-15q6 15 0 30" stroke="#000" opacity="0.18" strokeWidth="2.5" fill="none" />
      <rect x="-9" y="-19" width="18" height="5" rx="2" fill="#FFCA3A" />
      <rect x="-9" y="14" width="18" height="5" rx="2" fill="#FFCA3A" />
    </g>
  );
  return (
    <>
      <Bg fill="#5A2A6E" />
      <path d="M0 30q80 26 160 0" stroke="#FFCA3A" strokeWidth="2.5" fill="none" />
      {lantern(40, 60, "#F2545B")}
      {lantern(120, 60, "#FF8A3D")}
      <g fill="#FFE9A8">
        {[34, 57, 80, 103, 126].map((x) => (
          <circle key={x} cx={x} cy={96} r="4" />
        ))}
        {[46, 69, 92, 115].map((x) => (
          <circle key={x} cx={x} cy={114} r="4" />
        ))}
        <circle cx="68" cy="80" r="4" />
        <circle cx="92" cy="80" r="4" />
      </g>
      <circle cx="80" cy="66" r="11" fill="#DDE6F7" />
      <circle cx="76" cy="62" r="3.5" fill="#fff" />
    </>
  );
}

function Rhythm() {
  return (
    <>
      <Bg fill="#24305E" />
      <path d="M80 0L18 160h124z" fill="#3D8BFD" opacity="0.4" />
      <path d="M0 122h160v38H0z" fill="#A0714F" />
      <At x={40} y={38} s={0.8}>
        <BearSvg />
      </At>
      <g transform="translate(80 118)">
        <path d="M-30-10v16q30 14 60 0v-16z" fill="#F2545B" />
        <path d="M-30-6l12 16 12-13L6 12 18-2l12 7" stroke="#FFCA3A" strokeWidth="3" fill="none" />
        <ellipse cy="-10" rx="30" ry="9" fill="#FFF3CC" />
      </g>
      <StarAt x={30} y={60} s={1.1} />
      <StarAt x={132} y={52} s={0.8} fill="#F0629B" />
      <StarAt x={128} y={92} s={0.7} fill="#38B36A" />
    </>
  );
}

function Puzzle() {
  // 一片公母頭都有的拼圖
  const piece = "M0 0h17c-5-15 21-15 16 0h17v17c15-5 15 21 0 16v17H33c5-15-21-15-16 0H0V33c-15 5-15-21 0-16z";
  return (
    <>
      <Bg fill="#CDEB9B" />
      <g transform="translate(38 42) rotate(-6) scale(1.02)">
        <path d={piece} transform="translate(0 5)" fill="#228049" />
        <path d={piece} fill="#38B36A" />
        <circle cx="17" cy="25" r="4" fill="#24305E" />
        <circle cx="35" cy="25" r="4" fill="#24305E" />
        <path d="M20 33q6 6 12 0" stroke="#24305E" strokeWidth="3" fill="none" strokeLinecap="round" />
      </g>
      <g transform="translate(94 78) rotate(14) scale(0.82)">
        <path d={piece} transform="translate(0 5)" fill="#D2641B" />
        <path d={piece} fill="#FF8A3D" />
      </g>
      <g transform="translate(98 32) rotate(-16) scale(0.56)">
        <path d={piece} transform="translate(0 6)" fill="#2163C9" />
        <path d={piece} fill="#3D8BFD" />
      </g>
    </>
  );
}

function Kitchen() {
  return (
    <>
      <Bg fill="#FFC9A3" />
      <ellipse cx="80" cy="120" rx="60" ry="12" fill="#fff" />
      <ellipse cx="80" cy="117" rx="46" ry="7" fill="#E3E8F4" />
      {[106, 94, 82].map((y, i) => (
        <g key={y}>
          <rect x={40 - i * 1} y={y} width={80 + i * 2} height="15" rx="7.5" fill="#C98645" />
          <rect x={40 - i * 1} y={y - 3} width={80 + i * 2} height="12" rx="6" fill="#F0B568" />
        </g>
      ))}
      <path d="M46 80q0-12 34-12t34 12q0 5-6 5t-5 10-10 0-9-6-9 12-10 0-8-12-8 0-7-4q-6 0-6-5z" fill="#A0522D" />
      <rect x="68" y="60" width="24" height="14" rx="4" fill="#FFE27A" />
      <g transform="translate(80 48)">
        <path d="M-12-4q12-8 24 0 0 14-12 20-12-6-12-20z" fill="#F2545B" />
        <path d="M-10-5l5-6 5 4 5-4 5 6-10 4z" fill="#38B36A" />
      </g>
    </>
  );
}

/** 用一格一格的字串畫像素圖 */
function Pixels({ rows, colors, x, y, p }: { rows: string[]; colors: Record<string, string>; x: number; y: number; p: number }) {
  return (
    <g transform={`translate(${x} ${y})`} shapeRendering="crispEdges">
      {rows.flatMap((row, j) =>
        [...row].map((c, i) =>
          colors[c] ? <rect key={`${i}-${j}`} x={i * p} y={j * p} width={p + 0.1} height={p + 0.1} fill={colors[c]} /> : null
        )
      )}
    </g>
  );
}

function Brick({ x, y }: { x: number; y: number }) {
  return (
    <g transform={`translate(${x} ${y})`}>
      <rect width="32" height="24" fill="#7A3B22" />
      <g fill="#C8643A">
        <rect width="15" height="7" />
        <rect x="17" width="15" height="7" />
        <rect y="8.5" width="7" height="7" />
        <rect x="9" y="8.5" width="15" height="7" />
        <rect x="26" y="8.5" width="6" height="7" />
        <rect y="17" width="15" height="7" />
        <rect x="17" y="17" width="15" height="7" />
      </g>
    </g>
  );
}

function TankCover() {
  return (
    <>
      <Bg fill="#15161C" />
      <Brick x={0} y={34} />
      <Brick x={0} y={102} />
      <Brick x={128} y={34} />
      <Brick x={128} y={102} />
      <Pixels
        x={50}
        y={38}
        p={5}
        colors={{ a: "#FFCA3A", b: "#DB9E10", c: "#7A5200" }}
        rows={[
          ".....ab.....",
          ".....ab.....",
          "cb...ab...cb",
          "bc..aabb..bc",
          "cbaaaabbbbcb",
          "bcaacccbbbbc",
          "cbaaacccbbcb",
          "bcaaaccbbbbc",
          "cbaaaabbbbcb",
          "bcaaaabbbbbc",
          "cbbbbbbbbbcb",
          "bc........bc",
        ]}
      />
      <rect x="77" y="16" width="6" height="12" fill="#fff" />
    </>
  );
}

function Pacman() {
  return (
    <>
      <Bg fill="#0C0D33" />
      <g fill="none" stroke="#3D5BFF" strokeWidth="4" strokeLinejoin="round" strokeLinecap="round">
        <path d="M-4 38h168M-4 122h168" />
        <path d="M30 138h100M30 22h100" />
      </g>
      <path d="M52 80L77 62a30 30 0 1 0 0 36z" fill="#FFCA3A" />
      <g fill="#FFD9C2">
        <circle cx="80" cy="80" r="4" />
        <circle cx="96" cy="80" r="4" />
      </g>
      <g transform="translate(124 80)">
        <path d="M-19 23V-3a19 19 0 0 1 38 0v26l-6.5-6-6.5 6-6-6-6 6-6.5-6z" fill="#F0629B" />
        <circle cx="-9" cy="-4" r="6" fill="#fff" />
        <circle cx="7" cy="-4" r="6" fill="#fff" />
        <circle cx="-11.5" cy="-4" r="3" fill="#24305E" />
        <circle cx="4.5" cy="-4" r="3" fill="#24305E" />
      </g>
    </>
  );
}

function Raiden() {
  return (
    <>
      <Bg fill="#5BA84D" />
      <path d="M104 0h30v160h-30z" fill="#4C95D9" />
      <path d="M100 0h6v160h-6zM132 0h6v160h-6z" fill="#EBC27E" />
      <g fill="#3F8238">
        <circle cx="30" cy="46" r="11" />
        <circle cx="44" cy="54" r="8" />
        <circle cx="26" cy="116" r="10" />
      </g>
      <Pixels
        x={52}
        y={56}
        p={5}
        colors={{ a: "#F4F7FF", b: "#F2545B", c: "#C23540", d: "#8CC6FF", e: "#24305E", f: "#FFCA3A" }}
        rows={[
          ".....e.....",
          "....eae....",
          "....eae....",
          "...ebdbe...",
          "...ebdbe...",
          ".eeebbbeee.",
          "ebbbbabbbbe",
          "ebccbabccbe",
          "eee.ebe.eee",
          "...ebbbe...",
          "...efefe...",
          "....f.f....",
        ]}
      />
      <g fill="#FFE27A">
        <rect x="68" y="30" width="5" height="16" />
        <rect x="86" y="30" width="5" height="16" />
        <rect x="68" y="6" width="5" height="16" />
        <rect x="86" y="6" width="5" height="16" />
      </g>
    </>
  );
}

function City() {
  return (
    <>
      <Bg fill="#FFB37A" />
      <circle cx="112" cy="54" r="22" fill="#FFE27A" />
      <g fill="#8465E8">
        <path d="M6 56h30v80H6zM42 36h28v100H42zM76 62h24v74H76zM124 48h32v88h-32z" />
      </g>
      <g fill="#FFE27A">
        {[
          [14, 66], [24, 66], [14, 80], [49, 48], [59, 48], [49, 62], [59, 76], [49, 76], [83, 74], [90, 88], [133, 60], [144, 60], [133, 76],
        ].map(([x, y]) => (
          <rect key={`${x}-${y}`} x={x} y={y} width="6" height="7" />
        ))}
      </g>
      <rect y="118" width="160" height="42" fill="#3C4266" />
      <g transform="translate(80 108)">
        <path d="M-46 14v-12q0-8 9-9l12-3q8-15 21-15h12q12 0 21 15l10 2q9 2 9 11v11z" fill="#17A8A3" />
        <path d="M-17-9q6-10 14-10v10zM3-9v-10h5q8 0 13 10z" fill="#D7F4F2" />
        <circle cx="-26" cy="14" r="10" fill="#24305E" />
        <circle cx="27" cy="14" r="10" fill="#24305E" />
        <circle cx="-26" cy="14" r="4" fill="#CBD3E6" />
        <circle cx="27" cy="14" r="4" fill="#CBD3E6" />
      </g>
    </>
  );
}

function RandomCover() {
  return (
    <>
      <Bg fill="#FFCA3A" />
      <g stroke="#FFD968" strokeWidth="16">
        <path d="M80 80L0 20M80 80L160 20M80 80v-90M80 80L-10 110M80 80l90 30M80 80l-40 90M80 80l40 90" />
      </g>
      <g transform="rotate(-10 80 82)">
        <rect x="42" y="50" width="76" height="76" rx="20" fill="#CBD3E6" />
        <rect x="42" y="42" width="76" height="76" rx="20" fill="#fff" />
        <circle cx="62" cy="62" r="7.5" fill="#F2545B" />
        <circle cx="98" cy="62" r="7.5" fill="#3D8BFD" />
        <circle cx="80" cy="80" r="7.5" fill="#38B36A" />
        <circle cx="62" cy="98" r="7.5" fill="#8465E8" />
        <circle cx="98" cy="98" r="7.5" fill="#FF8A3D" />
      </g>
    </>
  );
}

function Feed() {
  return (
    <>
      <Bg fill="#FFE3B8" />
      <At x={20} y={34} s={0.6}>
        <PalBody id="rabbit" mouth="open" look={{ x: 1, y: 0.4 }} belly={0.5} />
      </At>
      <rect y="132" width="160" height="28" fill="#B9794A" />
      <At x={96} y={74} s={0.46}>
        <FoodPicture id="carrot" />
      </At>
      <At x={20} y={106} s={0.3}>
        <FoodPicture id="apple" />
      </At>
      <At x={112} y={108} s={0.3}>
        <FoodPicture id="banana" />
      </At>
    </>
  );
}

function Bath() {
  return (
    <>
      <Bg fill="#BFE6F7" />
      <path d="M0 40h160M0 80h160M0 120h160M20 0v160M60 0v160M100 0v160M140 0v160" stroke="#D9F1FC" strokeWidth="4" />
      <At x={24} y={26} s={0.56}>
        <PalBody id="panda" mouth="laugh" eyes="happy" />
        {[
          [62, 38],
          [100, 24],
          [138, 38],
          [50, 152],
          [100, 146],
          [152, 150],
        ].map(([x, y], i) => (
          <SpotArt key={x} i={i} x={x} y={y} level={1} />
        ))}
        <g transform="translate(0 -20)">
          <TubFront />
        </g>
      </At>
    </>
  );
}

function Dress() {
  return (
    <>
      <Bg fill="#FFD3E4" />
      <rect y="128" width="160" height="32" fill="#F5B9D0" />
      <At x={24} y={30} s={0.56}>
        <PalBody id="cat" wear={wearOf({ head: "crown", body: "gown", extra: "wand" })} />
      </At>
    </>
  );
}

/** 這張卡片直拿時是寬的、會裁掉上下，重點都放在中間一條 */
function Party() {
  return (
    <>
      <Bg fill="#D9CCFF" />
      <path d="M0 20q80 30 160 0" fill="none" stroke="#8465E8" strokeWidth="2.5" />
      {[14, 46, 80, 114, 146].map((x, i) => (
        <path key={x} d={`M${x - 9} ${i === 2 ? 34 : i % 4 ? 30 : 24}h18l-9 18z`} fill={["#F2545B", "#FFCA3A", "#38B36A", "#3D8BFD", "#F0629B"][i]} />
      ))}
      <At x={2} y={62} s={0.27}>
        <PalBody id="rabbit" mouth="laugh" eyes="happy" />
      </At>
      <At x={104} y={62} s={0.27}>
        <PalBody id="bear" mouth="laugh" eyes="happy" />
      </At>
      <rect y="108" width="160" height="52" fill="#F5B9D0" />
      <At x={42} y={50} s={0.32}>
        <Cake sponge={0} cream={1} fruits={[0, 0, 0, 0, 0]} candles={[0, 1, 2]} flames={[1, 1, 1]} age={3} />
      </At>
    </>
  );
}

function Tailor() {
  return (
    <>
      <ClothDefs />
      <Bg fill="#3FA79F" />
      <path d="M0 40h160M0 80h160M0 120h160M40 0v160M80 0v160M120 0v160" stroke="#5DBBB3" strokeWidth="2" />
      <At x={8} y={-46} s={0.72}>
        <GarmentArt g={{ style: "dress", cloth: 0, decos: [{ kind: 1, x: 100, y: 160 }, { kind: 3, x: 76, y: 192 }, { kind: 3, x: 124, y: 192 }] }} />
      </At>
      <g transform="translate(106 44) rotate(145)">
        <Scissors />
      </g>
      <g transform="translate(60 136) scale(.7)">
        <Needle />
      </g>
    </>
  );
}

function Put() {
  return (
    <>
      <Bg fill="#D8F0C8" />
      <rect y="130" width="160" height="30" fill="#A9DE96" />
      <At x={14} y={8} s={0.44}>
        <PutScene
          s={{ box: "toys", pal: "dog", order: [0, 1, 2], things: [{ key: 0, id: "ball", done: true }, { key: 1, id: "rocket", done: true }, { key: 2, id: "duck", done: true }] }}
          mood="laugh"
        />
      </At>
      <At x={112} y={112} s={0.34}>
        <Thing id="car" />
      </At>
    </>
  );
}

function Market() {
  return (
    <>
      <Bg fill="#FFE3B8" />
      <path d="M0 0h160v14H0z" fill="#F2545B" />
      <path d="M16 0h16v14H16zM48 0h16v14H48zM80 0h16v14H80zM112 0h16v14h-16zM144 0h16v14h-16z" fill="#fff" />
      <At x={14} y={12} s={0.44}>
        <MarketScene
          step="shop"
          mood="laugh"
          s={{ pal: "pig", served: 0, list: [], shelf: [], paid: 0, cart: [{ key: 0, id: "apple", scanned: false }, { key: 1, id: "milk", scanned: false }, { key: 2, id: "banana", scanned: false }] }}
        />
      </At>
    </>
  );
}

function Sleep() {
  return (
    <>
      <Bg fill="#33408A" />
      <path d="M134 14a13 13 0 1 0 9 20 11 11 0 0 1-9-20z" fill="#FFE48A" />
      <g fill="#FFE48A">
        <circle cx="18" cy="22" r="2.5" />
        <circle cx="36" cy="10" r="2" />
        <circle cx="146" cy="58" r="2" />
        <circle cx="10" cy="60" r="2" />
      </g>
      <At x={13} y={14} s={0.45}>
        <Bed pal="cat" pajama="heart" toy="teddy" eyes="closed" lift={1} />
      </At>
    </>
  );
}

function Garden() {
  return (
    <>
      <Bg fill="#BDE9FB" />
      <path d="M0 96q80-18 160 0v64H0z" fill="#97D985" />
      <g stroke="#38B36A" strokeWidth="6" strokeLinecap="round">
        <path d="M80 140V80M42 144v-40M120 144v-36" />
      </g>
      <g fill="#7A4A2A">
        <ellipse cx="80" cy="142" rx="24" ry="7" />
        <ellipse cx="40" cy="147" rx="20" ry="6" />
        <ellipse cx="121" cy="147" rx="20" ry="6" />
      </g>
      <At x={80} y={78} s={1.05}>
        <Flower id="sunflower" />
      </At>
      <At x={41} y={102} s={0.66}>
        <Flower id="rainbow" />
      </At>
      <At x={121} y={104} s={0.66}>
        <Flower id="tulip" />
      </At>
      <svg x="92" y="14" width="50" height="42" viewBox="0 0 120 100">
        <WateringCan />
      </svg>
    </>
  );
}

function Stack() {
  const at = (x: number, y: number, r: number, id: "star" | "drum" | "dots" | "arch" | "roof") => (
    <g transform={`translate(${x} ${y}) rotate(${r}) scale(.48)`}>
      <Piece id={id} />
    </g>
  );
  return (
    <>
      <Bg fill="#FFF0C9" />
      <path d="M-80 114h320v80H-80z" fill="#F58D6B" />
      {at(80, 120, 0, "arch")}
      {at(82, 96, 4, "star")}
      {at(79, 72, -4, "roof")}
      {at(18, 122, 0, "drum")}
      {at(146, 122, 0, "dots")}
    </>
  );
}

function Train() {
  return (
    <>
      <Bg fill="#C6ECFB" />
      <path d="M0 96q40-26 84-8t76-6v78H0z" fill="#97D67C" />
      <path d="M0 126h160v34H0z" fill="#7FC765" />
      <path d="M0 125h160" stroke="#8A5A2C" strokeWidth="7" strokeDasharray="8 7" />
      <path d="M0 121h160" stroke="#6B7599" strokeWidth="4" />
      <g fill="#fff">
        <circle cx="122" cy="30" r="9" />
        <circle cx="108" cy="18" r="12" />
        <circle cx="90" cy="8" r="14" />
      </g>
      <svg x="66" y="32" width="88" height="88" viewBox="0 0 130 130">
        <Engine driver="bear" />
      </svg>
      <svg x="-2" y="32" width="68" height="88" viewBox="0 0 100 130">
        <Car id="coach" rider="rabbit" />
      </svg>
    </>
  );
}

function Shadows() {
  const pic = (x: number, y: number, d: number, name: string) => (
    <svg x={x} y={y} width={d} height={d} viewBox="0 0 100 100">
      <Animal name={name} />
    </svg>
  );
  return (
    <>
      <Bg fill="#4A4486" />
      <circle cx="80" cy="66" r="42" fill="#FFE9A8" />
      <g className="shadow-ink">{pic(49, 34, 62, "rabbit")}</g>
      <path d="M0 118h160v42H0z" fill="#E0A265" />
      {pic(98, 76, 50, "rabbit")}
      {pic(12, 78, 50, "elephant")}
    </>
  );
}

function Bubbles() {
  const ball = (x: number, y: number, d: number, tint: number, animal: string | null) => (
    <foreignObject x={x} y={y} width={d} height={d}>
      <div className="bub-ball bub-cover">
        <BubbleArt animal={animal} tint={tint} />
      </div>
    </foreignObject>
  );
  return (
    <>
      <Bg fill="#A9E0FA" />
      <path d="M0 122q80-20 160 0v38H0z" fill="#8FD67E" />
      {ball(48, 22, 66, 0, "cat")}
      {ball(4, 62, 44, 1, "duck")}
      {ball(118, 58, 36, 2, null)}
      {ball(112, 14, 22, 1, null)}
      <svg x="94" y="96" width="48" height="48" viewBox="0 0 100 100">
        <Animal name="elephant" />
      </svg>
    </>
  );
}

function Clinic() {
  return (
    <>
      <Bg fill="#BFE9E5" />
      <rect y="126" width="160" height="34" fill="#8FD0C9" />
      <At x={20} y={24} s={0.58}>
        <PalBody id="bear" />
        <BandaidOn index={0} x={134} y={40} />
        <ToolOn id="stetho" x={100} y={160} size={96} />
      </At>
      <g transform="translate(130 48)">
        <rect x="-16" y="-16" width="32" height="32" rx="9" fill="#fff" />
        <path d="M-4-11H4v7h7v8H4v7h-8V4h-7v-8h7z" fill="#F2545B" />
      </g>
    </>
  );
}

const COVERS: Record<string, () => ReactNode> = {
  "/sisters/feed": Feed,
  "/sisters/bath": Bath,
  "/sisters/clinic": Clinic,
  "/sisters/dress": Dress,
  "/sisters/party": Party,
  "/sisters/put": Put,
  "/sisters/bubbles": Bubbles,
  "/sisters/stack": Stack,
  "/sisters/train": Train,
  "/sisters/sleep": Sleep,
  "/sisters/garden": Garden,
  "/sisters/market": Market,
  "/sisters/shadow": Shadows,
  "/sisters/tailor": Tailor,
  "/baby/balloons": Balloons,
  "/baby/piano": Piano,
  "/baby/animals": AnimalKeys,
  "/baby/peekaboo": Peekaboo,
  "/baby/hatch": Hatch,
  "/baby/wipe": Wipe,
  "/toddler/drawing": Drawing,
  "/toddler/memory": Memory,
  "/toddler/counting": Counting,
  "/toddler/racing": Racing,
  "/toddler/sand": Sand,
  "/toddler/fishing": Fishing,
  "/toddler/pinball": Pinball,
  "/toddler/night-market": NightMarket,
  "/toddler/rhythm": Rhythm,
  "/toddler/puzzle": Puzzle,
  "/toddler/kitchen": Kitchen,
  "/retro/tank": TankCover,
  "/retro/pacman": Pacman,
  "/retro/raiden": Raiden,
  "/retro/city": City,
};

/** path 為 null 是「隨便玩」的骰子 */
export default function GameCover({ path, className }: { path: string | null; className?: string }) {
  const Cover = path ? COVERS[path] : RandomCover;
  return (
    <svg viewBox="0 0 160 160" preserveAspectRatio="xMidYMid slice" className={className} aria-hidden>
      {Cover ? <Cover /> : <Bg fill="#CBD3E6" />}
    </svg>
  );
}
