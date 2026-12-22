import type { ReactNode } from "react";
import type { ItemId, Outfit, SceneId } from "@/lib/sisters/dress";
import type { Wear } from "./PalArt";

/**
 * 換衣服的衣服與場景。衣服直接畫在角色圖的座標上（頭頂 y 約 23、脖子約 126、左手約 (40,178)），
 * 衣櫃裡的圖示是把同一張圖裁出來，所以拿到的跟穿上的一定長一樣。
 */

interface Garment {
  art: ReactNode;
  /** 疊在哪一層：衣服在手下面、圍巾和背帶在頭下面、其他在最上面 */
  layer: "body" | "mid" | "top";
  /** 袖子的顏色 */
  sleeve?: string;
  /** 圖示裁哪裡 */
  box: string;
}

const HAT = "32 -34 136 94";
const TOP = "26 112 148 116";
const star = "M0-10l2.9 6.2 6.8.9-5 4.7 1.3 6.7L0 5.2-6 8.5l1.3-6.7-5-4.7 6.8-.9z";
const Star = ({ x, y, s = 1, fill = "#FFCA3A" }: { x: number; y: number; s?: number; fill?: string }) => (
  <path d={star} transform={`translate(${x} ${y}) scale(${s})`} fill={fill} />
);

const COAT = "M62 128Q100 114 138 128L156 206Q100 222 44 206z";

const GARMENTS: Record<ItemId, Garment> = {
  rainhat: {
    layer: "top",
    box: HAT,
    art: (
      <>
        <path d="M56 42Q56-8 100-8T144 42z" fill="#FFCA3A" />
        <path d="M40 40Q100 22 160 40q8 14-6 14-54-16-108 0-14 0-6-14z" fill="#F2A81D" />
        <path d="M70 20q4-14 18-18" stroke="#FFF0B8" strokeWidth="6" strokeLinecap="round" fill="none" />
      </>
    ),
  },
  raincoat: {
    layer: "body",
    sleeve: "#FFCA3A",
    box: TOP,
    art: (
      <>
        <path d={COAT} fill="#FFCA3A" />
        <path d="M100 124v90" stroke="#F2A81D" strokeWidth="5" />
        <g fill="#3D8BFD">
          <circle cx="110" cy="150" r="5" />
          <circle cx="111" cy="170" r="5" />
          <circle cx="112" cy="190" r="5" />
        </g>
        <path d="M60 184h24v14q-14 0-27-3z" fill="#F2A81D" />
      </>
    ),
  },
  umbrella: {
    layer: "top",
    box: "-16 -46 112 250",
    art: (
      <>
        <path d="M40 0v178q0 14 12 14t12-10" fill="none" stroke="#A0714F" strokeWidth="7" strokeLinecap="round" />
        <g transform="translate(43 0) scale(0.86 1) translate(-40 0)">
          <path d="M-12 14Q-6-40 40-40T92 14q-13-10-26 0-13-10-26 0-13-10-26 0-13-10-26 0z" fill="#F2545B" />
          <path d="M14 14Q18-28 40-40 62-28 66 14q-13-10-26 0-13-10-26 0z" fill="#FF8C98" />
        </g>
      </>
    ),
  },
  beanie: {
    layer: "top",
    box: HAT,
    art: (
      <>
        <path d="M50 42Q48-12 100-12T150 42z" fill="#F2545B" />
        <path d="M62 22l12-12 12 12 14-12 14 12 12-12 12 12" fill="none" stroke="#fff" strokeWidth="6" strokeLinecap="round" strokeLinejoin="round" />
        <rect x="42" y="34" width="116" height="19" rx="9.5" fill="#FFCA3A" />
        <circle cx="100" cy="-15" r="15" fill="#FFCA3A" />
      </>
    ),
  },
  coat: {
    layer: "body",
    sleeve: "#3D8BFD",
    box: TOP,
    art: (
      <>
        <path d={COAT} fill="#3D8BFD" />
        <path d="M58 150q42 12 84 0M53 172q47 13 94 0M48 192q52 14 104 0" fill="none" stroke="#2163C9" strokeWidth="5" />
        <path d="M100 124v92" stroke="#DFECFF" strokeWidth="5" />
      </>
    ),
  },
  scarf: {
    layer: "mid",
    box: "50 108 100 88",
    art: (
      <>
        <path d="M112 132l22 48-20 8-16-48z" fill="#228049" />
        <path d="M56 120q44 22 88 0 8 18-4 22-40 16-80 0-12-4-4-22z" fill="#38B36A" />
        <path d="M74 130l-3 16M100 134v16M126 130l3 16" stroke="#fff" strokeWidth="6" />
      </>
    ),
  },
  strawhat: {
    layer: "top",
    box: "18 -40 164 104",
    art: (
      <>
        <ellipse cx="100" cy="38" rx="78" ry="16" fill="#E8BE6A" />
        <path d="M60 34Q60-14 100-14T140 34q-40 14-80 0z" fill="#F6D58C" />
        <path d="M60 22q40 12 80 0v12q-40 14-80 0z" fill="#F2545B" />
        <path d="M74 10q4-12 16-15" stroke="#fff" strokeWidth="5" strokeLinecap="round" fill="none" opacity="0.7" />
      </>
    ),
  },
  swimsuit: {
    layer: "body",
    box: TOP,
    art: (
      <>
        <path d="M70 128l14-2q16 14 32 0l14 2q6 22 18 40 4 22-6 36-22 4-28 16H86q-6-12-28-16-10-14-6-36 12-18 18-40z" fill="#FF6F7D" />
        <path d="M61 158q39 12 78 0l7 13q-46 14-92 0zM53 186q47 14 94 0l-4 14q-43 12-86 0z" fill="#fff" />
        <Star x={100} y={146} s={0.9} />
      </>
    ),
  },
  shades: {
    layer: "top",
    box: "50 38 100 56",
    art: (
      <>
        <path d="M44 62h112M92 64q8-6 16 0" stroke="#24305E" strokeWidth="6" strokeLinecap="round" fill="none" />
        <path d="M58 56h36q4 32-18 32T58 56zM106 56h36q4 32-18 32t-18-32z" fill="#24305E" />
        <path d="M66 63l8 14M114 63l8 14" stroke="#7CC4FF" strokeWidth="5" strokeLinecap="round" />
      </>
    ),
  },
  crown: {
    layer: "top",
    box: HAT,
    art: (
      <>
        <path d="M62 42L54-8l24 22L100-22l22 36 24-22-8 50q-38-12-76 0z" fill="#FFCA3A" stroke="#F2A81D" strokeWidth="4" strokeLinejoin="round" />
        <circle cx="100" cy="18" r="8" fill="#F0629B" />
        <circle cx="76" cy="26" r="5.5" fill="#3D8BFD" />
        <circle cx="124" cy="26" r="5.5" fill="#38B36A" />
        <circle cx="100" cy="-22" r="5" fill="#fff" />
      </>
    ),
  },
  gown: {
    layer: "body",
    box: "12 112 176 116",
    art: (
      <>
        <path d="M60 160h80q32 20 40 46-16 12-32 2-14 14-32 4-16 12-32 0-18 10-32-4-16 10-32-2 8-26 40-46z" fill="#FFB8D4" />
        <path d="M68 128l12-4q20 18 40 0l12 4 8 38q-40 14-80 0z" fill="#F0629B" />
        <path d="M100 166q-20-14-24 2 4 14 24-2 20-14 24 2-4 14-24-2z" fill="#fff" />
        <g fill="#fff">
          <circle cx="54" cy="190" r="4" />
          <circle cx="82" cy="196" r="4" />
          <circle cx="118" cy="196" r="4" />
          <circle cx="146" cy="190" r="4" />
        </g>
      </>
    ),
  },
  wand: {
    layer: "top",
    box: "-4 92 88 112",
    art: (
      <>
        <path d="M44 194L26 128" stroke="#8465E8" strokeWidth="8" strokeLinecap="round" />
        <Star x={24} y={120} s={2.4} />
        <Star x={54} y={118} s={0.7} fill="#F0629B" />
        <Star x={2} y={148} s={0.6} fill="#F0629B" />
      </>
    ),
  },
  nightcap: {
    layer: "top",
    box: "34 -40 150 100",
    art: (
      <>
        <path d="M52 42Q54-18 108-18q54 4 60 58-14-22-28-18l8 20z" fill="#8465E8" />
        <Star x={84} y={14} s={0.8} />
        <Star x={118} y={4} s={0.8} />
        <rect x="44" y="34" width="112" height="18" rx="9" fill="#EAE4FF" />
        <circle cx="168" cy="44" r="12" fill="#FFCA3A" />
      </>
    ),
  },
  pajamas: {
    layer: "body",
    sleeve: "#A78BF0",
    box: TOP,
    art: (
      <>
        <path d="M62 128Q100 114 138 128L150 204Q100 222 50 204z" fill="#A78BF0" />
        <path d="M80 122l20 18 20-18" fill="none" stroke="#fff" strokeWidth="6" strokeLinejoin="round" />
        <Star x={72} y={160} s={0.8} />
        <Star x={128} y={166} s={0.8} />
        <Star x={84} y={194} s={0.8} />
        <Star x={118} y={196} s={0.8} />
        <g fill="#fff">
          <circle cx="100" cy="158" r="4.5" />
          <circle cx="100" cy="178" r="4.5" />
        </g>
      </>
    ),
  },
  teddy: {
    layer: "top",
    box: "8 128 68 84",
    art: (
      <g transform="translate(42 170)">
        <circle cx="-14" cy="-30" r="9" fill="#B07A4F" />
        <circle cx="14" cy="-30" r="9" fill="#B07A4F" />
        <ellipse cy="20" rx="20" ry="20" fill="#B07A4F" />
        <circle cx="-20" cy="10" r="8" fill="#B07A4F" />
        <circle cx="20" cy="10" r="8" fill="#B07A4F" />
        <circle cx="-12" cy="36" r="8" fill="#855634" />
        <circle cx="12" cy="36" r="8" fill="#855634" />
        <ellipse cy="21" rx="11" ry="12" fill="#EBCFAE" />
        <circle cy="-14" r="23" fill="#C08B5E" />
        <ellipse cy="-7" rx="10" ry="8" fill="#EBCFAE" />
        <circle cx="-8" cy="-18" r="3" fill="#24305E" />
        <circle cx="8" cy="-18" r="3" fill="#24305E" />
        <ellipse cy="-10" rx="4" ry="3" fill="#24305E" />
      </g>
    ),
  },
  cap: {
    layer: "top",
    box: "38 -34 140 94",
    art: (
      <>
        <path d="M52 42Q52-10 100-10T148 42z" fill="#38B36A" />
        <path d="M94 34q56-6 76 14 0 9-10 7-32-9-66-3z" fill="#228049" />
        <path d="M100-10v44M76-4q-10 16-10 40M124-4q10 16 10 40" stroke="#228049" strokeWidth="4" fill="none" />
        <circle cx="100" cy="-11" r="6" fill="#FFCA3A" />
      </>
    ),
  },
  uniform: {
    layer: "body",
    sleeve: "#FFFFFF",
    box: TOP,
    art: (
      <>
        <path d="M62 128Q100 114 138 128L148 182Q100 194 52 182z" fill="#fff" stroke="#DCE3F2" strokeWidth="3" />
        <path d="M54 174q46 12 92 0l12 32q-58 18-116 0z" fill="#2F4B94" />
        <path d="M74 182l-6 28M100 184v30M126 182l6 28" stroke="#1F3570" strokeWidth="4" />
        <path d="M92 130h16l-4 8 6 26-10 8-10-8 6-26z" fill="#F2545B" />
      </>
    ),
  },
  bag: {
    layer: "mid",
    box: "56 118 112 104",
    art: (
      <>
        <path d="M66 130L136 184" stroke="#A84A10" strokeWidth="8" strokeLinecap="round" />
        <rect x="112" y="172" width="50" height="42" rx="11" fill="#FF8A3D" />
        <path d="M112 186q25 14 50 0v-4q0-10-11-10h-28q-11 0-11 10z" fill="#D2641B" />
        <rect x="131" y="187" width="12" height="12" rx="4" fill="#FFCA3A" />
      </>
    ),
  },
};

/** 整套衣服拆成角色圖的各層 */
export function wearOf(o: Outfit): Wear {
  const wear: Wear = {};
  for (const id of [o.body, o.extra, o.head]) {
    if (!id) continue;
    const g = GARMENTS[id];
    if (g.sleeve) wear.sleeve = g.sleeve;
    wear[g.layer] = (
      <>
        {wear[g.layer]}
        <g key={id} className="dress-on">
          {g.art}
        </g>
      </>
    );
  }
  return wear;
}

/** 衣櫃裡的圖示 */
export function ItemIcon({ id }: { id: ItemId }) {
  const g = GARMENTS[id];
  return (
    <svg viewBox={g.box} aria-hidden>
      {g.sleeve && (
        <g stroke={g.sleeve} strokeWidth="25" strokeLinecap="round">
          <path d="M62 142L45 162M138 142l17 20" />
          {id === "uniform" && <path d="M62 142L45 162M138 142l17 20" stroke="#DCE3F2" strokeWidth="27" />}
          {id === "uniform" && <path d="M62 142L45 162M138 142l17 20" />}
        </g>
      )}
      {g.art}
    </svg>
  );
}

const slice = "absolute inset-0 h-full w-full";
const drops = (n: number, kind: string) => (
  <div className={`dress-sky dress-${kind}`} aria-hidden>
    {Array.from({ length: n }, (_, i) => (
      <i key={i} style={{ left: `${(i * 37) % 100}%`, animationDelay: `${-((i * 0.53) % 3)}s` }} />
    ))}
  </div>
);

const Cloud = ({ x, y, s = 1, fill = "#fff" }: { x: number; y: number; s?: number; fill?: string }) => (
  <g transform={`translate(${x} ${y}) scale(${s})`} fill={fill}>
    <ellipse rx="34" ry="16" />
    <circle cx="-12" cy="-12" r="16" />
    <circle cx="12" cy="-15" r="19" />
  </g>
);

/** 重點都放在中間，手機直拿裁掉左右也看得出是什麼地方 */
const PLACES: Record<SceneId, ReactNode> = {
  rain: (
    <>
      <path d="M0 0h400v300H0z" fill="#A9C1DA" />
      <Cloud x={150} y={48} s={1.1} fill="#7F97B8" />
      <Cloud x={248} y={40} s={1.2} fill="#8CA3C2" />
      <path d="M0 214h400v86H0z" fill="#7FB08A" />
      <ellipse cx="160" cy="246" rx="34" ry="8" fill="#BFD9F2" />
      <ellipse cx="256" cy="262" rx="40" ry="9" fill="#BFD9F2" />
    </>
  ),
  snow: (
    <>
      <path d="M0 0h400v300H0z" fill="#BFDDF5" />
      <path d="M0 190q100-60 200-10t200-20v140H0z" fill="#E4F1FC" />
      <path d="M0 226q120-26 220-6t180-10v90H0z" fill="#fff" />
      <g fill="#4F9A78">
        <path d="M146 200l18-46 18 46zM150 176l14-36 14 36z" />
        <path d="M232 206l20-52 20 52zM237 180l15-40 15 40z" />
      </g>
    </>
  ),
  beach: (
    <>
      <path d="M0 0h400v300H0z" fill="#8ED8FF" />
      <circle cx="246" cy="50" r="27" fill="#FFCA3A" />
      <Cloud x={150} y={62} s={0.8} />
      <path d="M0 150h400v80H0z" fill="#2FA4DE" />
      <path d="M0 168q20-10 40 0t40 0 40 0 40 0 40 0 40 0 40 0 40 0 40 0 40 0" fill="none" stroke="#BFE9FF" strokeWidth="5" />
      <path d="M0 214q100-22 200 0t200 0v86H0z" fill="#F8DFA2" />
      <Star x={262} y={252} s={1.2} fill="#FF8A3D" />
    </>
  ),
  party: (
    <>
      <path d="M0 0h400v300H0z" fill="#FFE2EE" />
      <path d="M0 14q100 52 200 0t200 0" fill="none" stroke="#C23F76" strokeWidth="3" />
      {[20, 60, 100, 140, 180, 220, 260, 300, 340, 380].map((x, i) => (
        <path key={x} d={`M${x - 11} ${28 + (i % 5 === 2 || i % 5 === 3 ? 10 : 2)}h22l-11 22z`} fill={["#F2545B", "#FFCA3A", "#38B36A", "#3D8BFD", "#8465E8"][i % 5]} />
      ))}
      <path d="M0 220h400v80H0z" fill="#F5B9D0" />
      <g>
        <path d="M148 150v60M254 144v64" stroke="#8A96B8" strokeWidth="2" />
        <ellipse cx="148" cy="122" rx="20" ry="25" fill="#3D8BFD" />
        <ellipse cx="254" cy="114" rx="20" ry="25" fill="#FFCA3A" />
      </g>
    </>
  ),
  sleep: (
    <>
      <path d="M0 0h400v300H0z" fill="#3B3F86" />
      <path d="M262 34a26 26 0 1 0 14 44 30 30 0 0 1-14-44z" fill="#FFE48A" />
      {[
        [140, 40],
        [180, 76],
        [210, 30],
        [150, 110],
        [252, 120],
        [60, 60],
        [340, 60],
      ].map(([x, y]) => (
        <Star key={x} x={x} y={y} s={0.8} fill="#FFE48A" />
      ))}
      <path d="M0 226h400v74H0z" fill="#5A5FB0" />
      <ellipse cx="200" cy="262" rx="120" ry="22" fill="#8A8FDB" />
    </>
  ),
  school: (
    <>
      <path d="M0 0h400v300H0z" fill="#BDE6FF" />
      <Cloud x={150} y={40} s={0.8} />
      <path d="M110 112h180v112H110z" fill="#FFF3DC" />
      <path d="M100 114l100-52 100 52z" fill="#F2545B" />
      <circle cx="200" cy="96" r="12" fill="#fff" />
      <path d="M200 89v7l5 4" stroke="#24305E" strokeWidth="3" fill="none" strokeLinecap="round" />
      <g fill="#7CC4FF">
        <path d="M126 130h26v26h-26zM248 130h26v26h-26zM126 172h26v26h-26zM248 172h26v26h-26z" />
      </g>
      <path d="M0 220h400v80H0z" fill="#A9DE96" />
    </>
  ),
};

export function Place({ id }: { id: SceneId }) {
  return (
    <div key={id} className="absolute inset-0 menu-fade" aria-hidden>
      <svg viewBox="0 0 400 300" preserveAspectRatio="xMidYMid slice" className={slice}>
        {PLACES[id]}
      </svg>
      {id === "rain" && drops(26, "rain")}
      {id === "snow" && drops(22, "snow")}
    </div>
  );
}

/** 地方的小圖（換地方的按鈕） */
export function PlaceIcon({ id }: { id: SceneId }) {
  return (
    <svg viewBox="110 20 180 220" preserveAspectRatio="xMidYMid slice" className="h-full w-full" aria-hidden>
      {PLACES[id]}
    </svg>
  );
}

/** 位置的小圖：帽子、衣服、配件（還沒穿是灰的） */
export const SLOT_ICON = { head: "cap", body: "raincoat", extra: "bag" } as const satisfies Record<string, ItemId>;
