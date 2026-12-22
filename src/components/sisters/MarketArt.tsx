import type { ReactNode } from "react";
import type { FoodId } from "@/lib/sisters/feed";
import { coinAt, price, scannedCount, type GoodsId, type MarketState, type MarketStep } from "@/lib/sisters/market";
import { FoodPicture } from "./FoodArt";
import { PalBody } from "./PalArt";
import { Thing } from "./PutArt";

const EXTRA: Partial<Record<GoodsId, ReactNode>> = {
  bread: (
    <>
      <path d="M12 44q0-24 22-24h32q22 0 22 24 0 9-7 12v24q0 8-8 8H27q-8 0-8-8V56q-7-3-7-12z" fill="#C98B57" />
      <path d="M20 44q0-16 16-16h28q16 0 16 16 0 6-7 8v24q0 4-4 4H31q-4 0-4-4V52q-7-2-7-8z" fill="#FFE1A0" />
      <path d="M38 48v16M54 44v16" stroke="#E9B45F" strokeWidth="5" strokeLinecap="round" />
    </>
  ),
  egg: (
    <>
      <path d="M50 8q28 22 28 50 0 32-28 32T22 58Q22 30 50 8z" fill="#FFF3DC" stroke="#E9C998" strokeWidth="4" />
      <path d="M36 44q3-12 11-19" stroke="#fff" strokeWidth="7" strokeLinecap="round" fill="none" />
      <path d="M30 70q18 14 40 2" stroke="#F0D9B4" strokeWidth="5" strokeLinecap="round" fill="none" />
    </>
  ),
  paper: (
    <>
      <path d="M16 28v44q0 14 26 14t26-14V28z" fill="#E9EEFA" />
      <path d="M66 28h20v52l-7-5-6 5-7-5z" fill="#fff" stroke="#CBD3E6" strokeWidth="3" strokeLinejoin="round" />
      <ellipse cx="42" cy="28" rx="26" ry="14" fill="#fff" stroke="#CBD3E6" strokeWidth="3" />
      <ellipse cx="42" cy="28" rx="9" ry="5" fill="#B98A5E" />
      <path d="M74 44h6M74 58h6" stroke="#CBD3E6" strokeWidth="3" strokeLinecap="round" />
    </>
  ),
};

/** 架上的東西（座標 0~100） */
export const Goods = ({ id }: { id: GoodsId }) => EXTRA[id] ?? <FoodPicture id={id as FoodId} />;

export function GoodsIcon({ id }: { id: GoodsId }) {
  return (
    <svg viewBox="0 0 100 100" aria-hidden>
      <Goods id={id} />
    </svg>
  );
}

const Piled = ({ ids, at, s }: { ids: { key: number; id: GoodsId }[]; at: (i: number) => { x: number; y: number; r: number }; s: number }) =>
  ids.map((c, i) => {
    const p = at(i);
    return (
      <g key={c.key} transform={`translate(${p.x} ${p.y}) rotate(${p.r}) scale(${s}) translate(-50 -50)`}>
        <g className="put-drop">
          <Goods id={c.id} />
        </g>
      </g>
    );
  });

const CART_PILE = [
  { x: 88, y: 170, r: -10 },
  { x: 208, y: 170, r: 10 },
  { x: 148, y: 164, r: 3 },
  { x: 114, y: 188, r: 12 },
  { x: 180, y: 188, r: -12 },
  { x: 236, y: 186, r: 16 },
];

function Cart({ s }: { s: MarketState }) {
  return (
    <>
      <path d="M262 190l18-46h16" stroke="#F2545B" strokeWidth="11" strokeLinecap="round" strokeLinejoin="round" fill="none" />
      <path d="M34 176h232l-4 26H38z" fill="#1D3F86" />
      <Piled ids={s.cart} at={(i) => CART_PILE[i % CART_PILE.length]} s={0.56} />
      <path d="M28 200h244l-24 84q-3 10-14 10H66q-11 0-14-10z" fill="#3D8BFD" />
      <path d="M36 226h228M44 254h212M84 206l12 84M128 206l5 84M172 206l-5 84M216 206l-12 84" stroke="#8CC8FF" strokeWidth="5" />
      <rect x="18" y="192" width="264" height="18" rx="9" fill="#1F6BD8" />
      <circle cx="92" cy="310" r="14" fill="#24305E" />
      <circle cx="208" cy="310" r="14" fill="#24305E" />
      <circle cx="92" cy="310" r="5" fill="#CBD3E6" />
      <circle cx="208" cy="310" r="5" fill="#CBD3E6" />
    </>
  );
}

const BAG_PILE = [
  { x: 214, y: 134, r: -12 },
  { x: 252, y: 136, r: 12 },
  { x: 232, y: 124, r: 2 },
  { x: 222, y: 146, r: 8 },
  { x: 246, y: 148, r: -8 },
  { x: 234, y: 142, r: 4 },
];

function Counter({ s, step }: { s: MarketState; step: MarketStep }) {
  const total = price(s);
  const shown = scannedCount(s);
  return (
    <>
      <path d="M192 136h82l-3 68h-76z" fill="#B98A5E" />
      <Piled ids={s.cart.filter((c) => c.scanned)} at={(i) => BAG_PILE[i % BAG_PILE.length]} s={0.44} />
      <path d="M190 150l10 7 10-7 10 7 11-7 11 7 10-7 10 7 12-7-4 56h-76z" fill="#E2B98A" />
      <path d="M233 194c-12-8-9-16-4-16q3 0 4 4 1-4 4-4c5 0 8 8-4 16z" fill="#F0629B" />
      <rect x="10" y="202" width="280" height="118" rx="16" fill="#38B36A" />
      <rect x="4" y="194" width="292" height="20" rx="10" fill="#C2F0D4" />
      <path d="M72 188h92l8 14H64z" fill="#24305E" />
      <path key={shown} className={shown ? "market-beam" : undefined} d="M84 195h68" stroke="#F2545B" strokeWidth="4" strokeLinecap="round" />
      <rect x="26" y="230" width="118" height="78" rx="14" fill="#24305E" />
      <text x="66" y="289" textAnchor="middle" fontSize="54" fontWeight="900" fill="#8EF0B0">
        {step === "scan" ? shown : total}
      </text>
      <g transform="translate(114 270) scale(.4) translate(-50 -50)">
        <Thing id="coin" />
      </g>
      {Array.from({ length: step === "scan" ? shown : total }, (_, i) => {
        const p = coinAt(i, total);
        return i < s.paid ? (
          <g key={`c${i}`} transform={`translate(${p.x} ${p.y}) scale(.36) translate(-50 -50)`}>
            <g className="put-drop">
              <Thing id="coin" />
            </g>
          </g>
        ) : (
          <circle key={`o${i}`} cx={p.x} cy={p.y} r="14" fill="#2A8F53" stroke="#C2F0D4" strokeWidth="3" strokeDasharray="6 5" />
        );
      })}
    </>
  );
}

/** 客人在後面，前面是推車或結帳櫃台（座標 300 × 330） */
export function MarketScene({ s, step, mood = "smile" }: { s: MarketState; step: MarketStep; mood?: "smile" | "sad" | "laugh" }) {
  return (
    <>
      <g transform="translate(60 38) scale(.9)">
        <PalBody id={s.pal} mouth={mood} eyes={mood === "laugh" ? "happy" : mood === "sad" ? "sad" : "open"} look={{ x: 0, y: 0.7 }} wave={mood === "laugh"} />
      </g>
      <g key={step === "shop" ? "cart" : "counter"} className="market-front">
        {step === "shop" ? <Cart s={s} /> : <Counter s={s} step={step} />}
      </g>
    </>
  );
}

/** 上面三個步驟的小圖 */
export function MarketStepIcon({ step }: { step: "shop" | "scan" | "pay" }) {
  return (
    <svg viewBox="0 0 100 100" aria-hidden>
      {step === "shop" ? (
        <>
          <path d="M6 16h14l12 46h44l12-34H26" fill="#8CC8FF" stroke="#3D8BFD" strokeWidth="8" strokeLinecap="round" strokeLinejoin="round" />
          <circle cx="38" cy="82" r="9" fill="#24305E" />
          <circle cx="70" cy="82" r="9" fill="#24305E" />
        </>
      ) : step === "scan" ? (
        <>
          <path d="M14 22v56M28 22v56M46 22v56M58 22v56M74 22v56M86 22v56" stroke="#24305E" strokeWidth="7" />
          <path d="M4 50h92" stroke="#F2545B" strokeWidth="7" strokeLinecap="round" />
        </>
      ) : (
        <Thing id="coin" />
      )}
    </svg>
  );
}
