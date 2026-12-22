import type { ReactNode } from "react";
import type { PalId, Pt } from "@/lib/sisters/pals";
import { TEETH, type BookId, type PajamaId, type SleepStep, type ToyId } from "@/lib/sisters/sleep";
import { DuckPicture } from "./BathArt";
import { FoodPicture } from "./FoodArt";
import { PalBody, type Eyes, type Mouth, type Wear } from "./PalArt";

const INK = "#24305E";
const STAR = "M0-10l2.9 6.2 6.8.9-5 4.7 1.3 6.7L0 5.2-6 8.5l1.3-6.7-5-4.7 6.8-.9z";
const HEART = "M0 8C-14-1-9-10-4-10q3 0 4 4 1-4 4-4c5 0 10 9-4 18z";

const At = ({ x, y, s = 1, r = 0, children }: { x: number; y: number; s?: number; r?: number; children: ReactNode }) => (
  <g transform={`translate(${x} ${y}) rotate(${r}) scale(${s})`}>{children}</g>
);

// ---------- 睡衣和娃娃（直接畫在角色圖的座標上） ----------

const CLOTH: Record<PajamaId, { main: string; deep: string; mark: ReactNode }> = {
  star: { main: "#6FA8FF", deep: "#3D8BFD", mark: <path d={STAR} fill="#FFE48A" transform="scale(.85)" /> },
  heart: { main: "#FF9DBF", deep: "#F0629B", mark: <path d={HEART} fill="#fff" transform="scale(.85)" /> },
  dot: { main: "#7BD3A0", deep: "#38B36A", mark: <circle r="6" fill="#FFF3DC" /> },
};

const Pajama = ({ id }: { id: PajamaId }) => (
  <>
    <path d="M62 128Q100 114 138 128L150 204Q100 222 50 204z" fill={CLOTH[id].main} />
    <path d="M80 122l20 18 20-18" fill="none" stroke="#fff" strokeWidth="6" strokeLinejoin="round" />
    {[
      [74, 158],
      [126, 162],
      [78, 192],
      [122, 194],
      [100, 176],
    ].map(([x, y]) => (
      <At key={`${x}${y}`} x={x} y={y}>
        {CLOTH[id].mark}
      </At>
    ))}
  </>
);

const Nightcap = ({ id }: { id: PajamaId }) => (
  <>
    <path d="M52 42Q54-18 108-18q54 4 60 58-14-22-28-18l8 20z" fill={CLOTH[id].deep} />
    <At x={84} y={14}>
      {CLOTH[id].mark}
    </At>
    <At x={118} y={4}>
      {CLOTH[id].mark}
    </At>
    <rect x="44" y="34" width="112" height="18" rx="9" fill="#fff" />
    <circle cx="168" cy="44" r="12" fill="#FFCA3A" />
  </>
);

/** 衣服和帽子在角色圖裡是兄弟，key 不能一樣，不然帽子會一直重新出現 */
export const pajamaWear = (id: PajamaId): Wear => ({
  sleeve: CLOTH[id].main,
  body: (
    <g key={`body-${id}`} className="dress-on">
      <Pajama id={id} />
    </g>
  ),
  top: (
    <g key={`cap-${id}`} className="dress-on">
      <Nightcap id={id} />
    </g>
  ),
});

export const PajamaIcon = ({ id }: { id: PajamaId }) => (
  <svg viewBox="26 106 148 122" aria-hidden>
    <path d="M62 142L45 164M138 142l17 22" stroke={CLOTH[id].main} strokeWidth="25" strokeLinecap="round" />
    <Pajama id={id} />
  </svg>
);

/** 娃娃，中心在 (0,0)，大約 60 × 90 */
function Toy({ id }: { id: ToyId }) {
  if (id === "duck")
    return (
      <g transform="translate(-44 -48) scale(.92)">
        <DuckPicture />
      </g>
    );
  const c = id === "teddy" ? { a: "#C08B5E", b: "#A0714F", s: "#EBCFAE" } : { a: "#FFE3EC", b: "#F5A9C0", s: "#fff" };
  return (
    <>
      {id === "teddy" ? (
        <g fill={c.b}>
          <circle cx="-16" cy="-34" r="10" />
          <circle cx="16" cy="-34" r="10" />
        </g>
      ) : (
        <g>
          <ellipse cx="-10" cy="-46" rx="8" ry="21" fill={c.a} transform="rotate(-8 -10 -46)" />
          <ellipse cx="10" cy="-46" rx="8" ry="21" fill={c.a} transform="rotate(8 10 -46)" />
          <ellipse cx="-10" cy="-46" rx="3.5" ry="14" fill={c.b} transform="rotate(-8 -10 -46)" />
          <ellipse cx="10" cy="-46" rx="3.5" ry="14" fill={c.b} transform="rotate(8 10 -46)" />
        </g>
      )}
      <circle cx="-22" cy="12" r="9" fill={c.b} />
      <circle cx="22" cy="12" r="9" fill={c.b} />
      <circle cx="-13" cy="40" r="9" fill={c.b} />
      <circle cx="13" cy="40" r="9" fill={c.b} />
      <ellipse cy="20" rx="22" ry="22" fill={c.a} />
      <ellipse cy="22" rx="12" ry="13" fill={c.s} />
      <circle cy="-16" r="26" fill={c.a} />
      <ellipse cy="-8" rx="11" ry="9" fill={c.s} />
      <circle cx="-9" cy="-20" r="3.4" fill={INK} />
      <circle cx="9" cy="-20" r="3.4" fill={INK} />
      <ellipse cy="-11" rx="4.5" ry="3.4" fill={id === "teddy" ? INK : "#F0629B"} />
    </>
  );
}

export const ToyIcon = ({ id }: { id: ToyId }) => (
  <svg viewBox="-58 -68 116 120" aria-hidden>
    <Toy id={id} />
  </svg>
);

// ---------- 床（座標 300 × 330） ----------

export const BED_W = 300;
export const BED_H = 330;
/** 東西穿到哪裡、娃娃放哪裡 */
export const BODY_AT: Pt = { x: 150, y: 186 };
export const TOY_AT: Pt = { x: 240, y: 172 };
/** 被子上緣：摺起來、蓋好 */
const FOLDED = 272;
const COVERED = 190;

export function Bed({
  pal,
  pajama,
  toy,
  eyes,
  mouth = "smile",
  look,
  lift,
  asleep = false,
  hint = false,
}: {
  pal: PalId;
  pajama: PajamaId | null;
  toy: ToyId | null;
  eyes: Eyes;
  mouth?: Mouth;
  look?: Pt;
  /** 被子拉到多高，0～1 */
  lift: number;
  asleep?: boolean;
  /** 被子上的箭頭 */
  hint?: boolean;
}) {
  const top = FOLDED - (FOLDED - COVERED) * lift;
  return (
    <>
      <path d="M22 330V84Q22 40 70 40h160q48 0 48 44v246z" fill="#B98A5E" />
      <path d="M36 330V92q0-38 38-38h152q38 0 38 38v238z" fill="#DDB083" />
      <rect x="32" y="112" width="236" height="218" rx="20" fill="#F4F1FF" />
      <rect x="44" y="92" width="212" height="104" rx="34" fill="#fff" />
      <path d="M62 180q88 14 176 0" stroke="#DAD5F2" strokeWidth="5" strokeLinecap="round" fill="none" />
      <g className={asleep ? "sleep-breath" : undefined}>
        <g transform="translate(60 62) scale(.9)">
          <PalBody id={pal} eyes={eyes} mouth={mouth} look={look} wear={pajama ? pajamaWear(pajama) : undefined} />
        </g>
        {toy && (
          <At x={TOY_AT.x} y={TOY_AT.y} s={0.84} r={6}>
            <g key={toy} className="dress-on">
              <Toy id={toy} />
            </g>
          </At>
        )}
      </g>
      <g className="sleep-blanket" style={{ transform: `translateY(${top}px)` }}>
        <path d="M20 14Q150-6 280 14v330H20z" fill="#8465E8" />
        <path d="M20 14Q150-6 280 14v26Q150 20 20 40z" fill="#EAE4FF" />
        {[
          [64, 66],
          [150, 58],
          [236, 66],
          [106, 104],
          [194, 104],
        ].map(([x, y]) => (
          <path key={x} d={STAR} transform={`translate(${x} ${y}) scale(1.3)`} fill="#FFCA3A" />
        ))}
        {hint && (
          <g className="sleep-up">
            <circle cx="150" cy="10" r="26" fill="#FFCA3A" />
            <path d="M150 24V-2M138 8l12-12 12 12" stroke="#fff" strokeWidth="8" strokeLinecap="round" strokeLinejoin="round" fill="none" />
          </g>
        )}
      </g>
      <path d="M14 340v-32q0-8 8-8h256q8 0 8 8v32z" fill="#A0714F" />
    </>
  );
}

/** 輕輕拍的手 */
export const Hand = () => (
  <>
    <path d="M-26 6q-14-8-8-16 6-6 14 4v-28q0-8 7-8t7 8v-6q0-8 7-8t7 8v6q0-7 7-7t7 7v8q0-6 6-6t6 6v26q0 26-26 26-22 0-34-20z" fill="#FFE1C4" stroke="#C98B57" strokeWidth="4" strokeLinejoin="round" transform="translate(-2 6)" />
  </>
);

export const Lamp = ({ on }: { on: boolean }) => (
  <svg viewBox="0 0 120 150" aria-hidden>
    <path d="M60-400V52" stroke="#A0714F" strokeWidth="5" />
    {on && <path d="M22 96L-30 250h180L98 96z" fill="#FFE48A" opacity="0.4" />}
    <circle cx="60" cy="98" r="17" fill={on ? "#FFF6C9" : "#8D93B8"} />
    <path d="M40 46h40l24 50H16z" fill={on ? "#FFCA3A" : "#7A7FA8"} />
    <path d="M52 40h16v10H52z" fill="#A0714F" />
    <path d="M88 96v34" stroke="#A0714F" strokeWidth="3" />
    <circle cx="88" cy="134" r="7" fill="#F0629B" />
  </svg>
);

export const NightWindow = () => (
  <svg viewBox="0 0 130 130" aria-hidden>
    <rect x="4" y="4" width="122" height="122" rx="18" fill="#fff" />
    <rect x="14" y="14" width="102" height="102" rx="10" fill="#26336F" />
    <circle cx="82" cy="48" r="20" fill="#FFE48A" />
    <circle cx="73" cy="43" r="17" fill="#26336F" />
    {[
      [32, 34],
      [40, 88],
      [98, 94],
    ].map(([x, y]) => (
      <path key={x} d={STAR} transform={`translate(${x} ${y}) scale(.6)`} fill="#FFE48A" />
    ))}
    <path d="M65 10v110M10 65h110" stroke="#fff" strokeWidth="7" />
  </svg>
);

// ---------- 刷牙的大特寫 ----------

export function BrushFace({ pal, teeth, happy }: { pal: PalId; teeth: number[]; happy: boolean }) {
  return (
    <PalBody
      id={pal}
      eyes={happy ? "happy" : "open"}
      look={{ x: 0, y: 0.7 }}
      wear={{
        top: (
          <>
            <rect x="57" y="87" width="86" height="40" rx="18" fill="#8E2F3F" stroke={INK} strokeWidth="3" />
            {TEETH.map((p, i) => (
              <g key={i}>
                <rect x={p.x - 8.5} y={p.y - 7.5} width="17" height="15" rx="4" fill="#fff" />
                <g opacity={1 - teeth[i]}>
                  <rect x={p.x - 8.5} y={p.y - 7.5} width="17" height="15" rx="4" fill="#FFE9A3" />
                  <circle cx={p.x - 2 + (i % 3)} cy={p.y + 1} r="4" fill="#A98A3C" />
                  <circle cx={p.x + 4 - (i % 2) * 8} cy={p.y - 3} r="2.4" fill="#7D9A4A" />
                </g>
                {teeth[i] > 0 && teeth[i] < 1 && <circle cx={p.x + 4} cy={p.y - 4} r="4.5" fill="#E8F7FF" />}
                {teeth[i] >= 1 && <path className="sleep-shine" d="M0-5l1.4 3.6L5 0 1.4 1.4 0 5l-1.4-3.6L-5 0l3.6-1.4z" transform={`translate(${p.x + 3} ${p.y - 2})`} fill="#8CC8FF" />}
              </g>
            ))}
          </>
        ),
      }}
    />
  );
}

/** 刷毛在 (0,0) */
export const Toothbrush = () => (
  <>
    <path d="M2 8q30 14 74 50" stroke="#F0629B" strokeWidth="9" strokeLinecap="round" fill="none" />
    <rect x="-12" y="-2" width="25" height="10" rx="5" fill="#F0629B" />
    <path d="M-10-10v9h21v-9z" fill="#fff" stroke="#8CC8FF" strokeWidth="2" />
    <circle cx="-8" cy="-10" r="5" fill="#E8F7FF" />
    <circle cx="1" cy="-13" r="6" fill="#fff" />
    <circle cx="10" cy="-10" r="4.5" fill="#E8F7FF" />
  </>
);

// ---------- 故事書（每頁 240 × 140） ----------

const Face = ({ asleep = false, s = 1 }: { asleep?: boolean; s?: number }) => (
  <g transform={`scale(${s})`} fill="none" stroke={INK} strokeWidth="3" strokeLinecap="round">
    {asleep ? <path d="M-13-2q4 5 8 0M5-2q4 5 8 0" /> : <path d="M-9-4v3M9-4v3" strokeWidth="5" />}
    <path d="M-4 6q4 4 8 0" />
  </g>
);
const Moon = ({ asleep }: { asleep?: boolean }) => (
  <>
    <circle r="32" fill="#FFE48A" />
    <Face asleep={asleep} s={1.2} />
  </>
);
const StarPal = ({ asleep }: { asleep?: boolean }) => (
  <>
    <path d={STAR} fill="#FFCA3A" stroke="#FFCA3A" strokeWidth="4" strokeLinejoin="round" transform="scale(2.4)" />
    <Face asleep={asleep} s={0.75} />
  </>
);
const CloudPal = ({ asleep }: { asleep?: boolean }) => (
  <>
    <g fill="#fff">
      <ellipse cy="8" rx="44" ry="18" />
      <circle cx="-16" cy="-6" r="19" />
      <circle cx="14" cy="-10" r="24" />
    </g>
    <Face asleep={asleep} />
  </>
);
const Sky = ({ fill = "#33408A" }: { fill?: string }) => (
  <>
    <path d="M0 0h240v140H0z" fill={fill} />
    {[
      [20, 22],
      [64, 112],
      [206, 26],
      [222, 104],
      [112, 14],
    ].map(([x, y]) => (
      <circle key={x} cx={x} cy={y} r="2.5" fill="#fff" />
    ))}
  </>
);
const Sea = ({ fill }: { fill: string }) => (
  <>
    <path d="M0 0h240v140H0z" fill={fill} />
    <path d="M0 122q30-10 60 0t60 0 60 0 60 0v18H0z" fill="#E9C98A" />
    <path d="M26 126q-10-18 0-32t0-26M214 126q10-16 0-30t2-22" stroke="#38B36A" strokeWidth="7" strokeLinecap="round" fill="none" />
  </>
);
const Fish = () => (
  <g transform="translate(-50 -50)">
    <FoodPicture id="fish" />
  </g>
);
const Lantern = () => (
  <>
    <circle cx="-38" cy="-26" r="30" fill="#FFE48A" opacity="0.35" />
    <path d="M-10-18q-8-20-26-10" stroke="#5B4BB0" strokeWidth="4" fill="none" />
    <circle cx="-38" cy="-26" r="8" fill="#FFE48A" />
    <path d="M26 0l18-14v28z" fill="#5B4BB0" />
    <ellipse rx="30" ry="22" fill="#8465E8" />
    <g transform="translate(-10 0)">
      <Face s={0.9} />
    </g>
  </>
);
const Train = ({ asleep, riders }: { asleep?: boolean; riders?: boolean }) => (
  <>
    {riders && (
      <>
        <At x={40} y={-52} s={0.24}>
          <PalBody id="pig" mouth="laugh" eyes="happy" />
        </At>
        <At x={86} y={-52} s={0.24}>
          <PalBody id="bear" mouth="laugh" eyes="happy" />
        </At>
      </>
    )}
    <path d="M44-14h90v34H44z" fill="#3D8BFD" />
    <path d="M89-14v34" stroke="#2163C9" strokeWidth="4" />
    <path d="M-44-22h20v-18h12v18h14v-24h38v66h-84z" fill="#F2545B" />
    <rect x="8" y="-36" width="24" height="20" rx="4" fill="#BFE0FF" />
    <circle cx="-40" cy="0" r="24" fill="#FF8C98" />
    <g transform="translate(-40 0)">
      <Face asleep={asleep} s={0.95} />
    </g>
    {[-34, -6, 24, 62, 114].map((x) => (
      <g key={x}>
        <circle cx={x} cy="24" r="10" fill={INK} />
        <circle cx={x} cy="24" r="4" fill="#CBD3E6" />
      </g>
    ))}
  </>
);
const Rail = () => <path d="M0 118h240" stroke="#A0714F" strokeWidth="6" />;
const Zzz = ({ x, y }: { x: number; y: number }) => (
  <g transform={`translate(${x} ${y})`} fill="none" stroke="#fff" strokeWidth="4" strokeLinecap="round" strokeLinejoin="round">
    <path d="M0 0h10L0 12h10M18-16h14l-14 16h14" />
  </g>
);

const PAGES: Record<BookId, ReactNode[]> = {
  moon: [
    <><Sky /><At x={120} y={70}><Moon /></At></>,
    <><Sky /><At x={92} y={70}><Moon /></At><At x={164} y={64}><StarPal /></At></>,
    <><Sky /><At x={70} y={56}><Moon /></At><At x={128} y={48}><StarPal /></At><At x={174} y={100}><CloudPal /></At></>,
    <><Sky fill="#26336F" /><At x={92} y={66}><Moon asleep /></At><At x={148} y={60}><StarPal asleep /></At><At x={122} y={104}><CloudPal asleep /></At><Zzz x={186} y={44} /></>,
  ],
  fish: [
    <><Sea fill="#5BC0EB" /><At x={118} y={64} s={0.9}><Fish /></At><g fill="#fff" opacity="0.7"><circle cx="60" cy="40" r="6" /><circle cx="48" cy="22" r="4" /><circle cx="186" cy="34" r="5" /></g></>,
    <><Sea fill="#2C4C8F" /><At x={120} y={70} s={0.8}><Fish /></At><g fill="none" stroke="#fff" strokeWidth="5" strokeLinecap="round"><path d="M168 30q2-12 13-10t6 14q-8 4-8 11" /><path d="M179 57v1" /></g></>,
    <><Sea fill="#2C4C8F" /><At x={70} y={76} s={0.7}><Fish /></At><At x={168} y={64}><Lantern /></At></>,
    <><Sea fill="#26336F" /><path d="M58 126q0-86 62-86t62 86z" fill="#C98B57" /><path d="M78 126q0-62 42-62t42 62z" fill="#5B3A2E" /><At x={120} y={100} s={0.62}><Fish /></At><Zzz x={186} y={42} /></>,
  ],
  train: [
    <><path d="M0 0h240v140H0z" fill="#9BDCF7" /><circle cx="206" cy="30" r="16" fill="#FFCA3A" /><path d="M0 100q60-34 120 0t120 0v40H0z" fill="#7BD3A0" /><Rail /><At x={72} y={82}><Train /></At></>,
    <><path d="M0 0h240v140H0z" fill="#FFC79A" /><path d="M0 100q60-34 120 0t120 0v40H0z" fill="#6BBF8A" /><Rail /><At x={72} y={82}><Train riders /></At></>,
    <><Sky /><path d="M0 140V60Q80-10 160 40t80 100z" fill="#5A5F86" /><path d="M14 140V92q0-46 46-46h120q46 0 46 46v48z" fill="#1A2350" /><path d="M24 72L-10 50v66z" fill="#FFE48A" opacity="0.7" /><Rail /><At x={72} y={82}><Train /></At></>,
    <><Sky fill="#26336F" /><path d="M12 52L120 10l108 42v88H12z" fill="#C98B57" /><path d="M24 56h192v84H24z" fill="#5B3A2E" /><Rail /><At x={74} y={82}><Train asleep /></At><Zzz x={92} y={42} /></>,
  ],
};

export const StoryPicture = ({ book, page }: { book: BookId; page: number }) => (
  <svg viewBox="0 0 240 140" aria-hidden>
    {PAGES[book][Math.min(page, PAGES[book].length - 1)]}
  </svg>
);

/** 書的封面 */
export function BookCover({ id }: { id: BookId }) {
  const c = { moon: ["#33408A", "#26336F"], fish: ["#5BC0EB", "#2C86B8"], train: ["#FFCA3A", "#DB9E10"] }[id];
  return (
    <svg viewBox="0 0 100 100" aria-hidden>
      <rect x="10" y="6" width="82" height="90" rx="9" fill="#fff" />
      <rect x="6" y="4" width="82" height="88" rx="9" fill={c[0]} />
      <path d="M15 4h7v88h-7q-9 0-9-9V13q0-9 9-9z" fill={c[1]} />
      <At x={id === "train" ? 45 : 55} y={50} s={id === "moon" ? 0.8 : id === "fish" ? 0.6 : 0.36}>
        {id === "moon" ? <Moon asleep /> : id === "fish" ? <Fish /> : <Train />}
      </At>
    </svg>
  );
}

/** 上面六個步驟的小圖 */
export function SleepStepIcon({ step }: { step: SleepStep }) {
  return (
    <svg viewBox="0 0 100 100" aria-hidden>
      {step === "brush" && (
        <At x={24} y={36}>
          <Toothbrush />
        </At>
      )}
      {step === "dress" && (
        <g transform="translate(-18 -66) scale(.68)">
          <path d="M62 142L45 164M138 142l17 22" stroke={CLOTH.star.main} strokeWidth="25" strokeLinecap="round" />
          <Pajama id="star" />
        </g>
      )}
      {step === "book" && (
        <>
          <path d="M50 26Q30 12 6 20v60q24-8 44 6 20-14 44-6V20q-24-8-44 6z" fill="#fff" stroke="#F2545B" strokeWidth="8" strokeLinejoin="round" />
          <path d="M50 26v58" stroke="#F2545B" strokeWidth="6" />
        </>
      )}
      {step === "tuck" && (
        <>
          <rect x="10" y="12" width="80" height="34" rx="14" fill="#CBC4F2" />
          <path d="M6 44q44-10 88 0v46H6z" fill="#8465E8" />
          <path d={STAR} transform="translate(50 68) scale(1.6)" fill="#FFCA3A" />
        </>
      )}
      {step === "light" && (
        <>
          <path d="M50 4v24" stroke="#A0714F" strokeWidth="6" />
          <circle cx="50" cy="72" r="13" fill="#FFE48A" />
          <path d="M34 24h32l22 46H12z" fill="#FFCA3A" />
        </>
      )}
      {step === "pat" && (
        <At x={50} y={58} s={1.1}>
          <Hand />
        </At>
      )}
    </svg>
  );
}
