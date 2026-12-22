import { FLAGS, FRUITS, candleX, type CakeStep } from "@/lib/sisters/party";

/** 蛋糕座標 0~240 × 0~210，中間是 x=120；放東西的位置遊戲也會用 */
export const CAKE_W = 240;
export const CAKE_H = 210;
export const CAKE_MID = 120;
export const fruitAt = (i: number) => ({ x: CAKE_MID + (i - (FRUITS - 1) / 2) * 28, y: 112 + (2 - Math.abs(i - 2)) * 3 });
const candleTop = 58;

const SPONGE = [
  { a: "#FF9DB5", b: "#F2718F" },
  { a: "#9A6240", b: "#74452A" },
  { a: "#FFE1A0", b: "#F0BE63" },
];
const CREAM = [
  { a: "#FFB8D4", b: "#F58DB4" },
  { a: "#FFFFFF", b: "#E3E8F5" },
  { a: "#A9D8FF", b: "#74BAF2" },
];
const CANDLE = [
  { a: "#F2545B", b: "#FFC2C5" },
  { a: "#FFCA3A", b: "#FFF0B8" },
  { a: "#38B36A", b: "#C2F0D4" },
];
const COLORS = ["#F2545B", "#FFCA3A", "#38B36A", "#3D8BFD", "#8465E8", "#F0629B"];

function Fruit({ kind }: { kind: number }) {
  if (kind === 0) {
    return (
      <>
        <path d="M-13-6Q-14-14 0-13 14-14 13-6 11 9 0 15-11 9-13-6z" fill="#F2545B" />
        <path d="M-10-12l6 1 4-7 4 7 6-1-4 6H-6z" fill="#38B36A" />
        <path d="M-5-1v2M5-1v2M0 6v2" stroke="#FFE1A0" strokeWidth="2.5" strokeLinecap="round" />
      </>
    );
  }
  if (kind === 1) {
    return (
      <>
        <circle r="14" fill="#FF8A3D" />
        <circle r="10.5" fill="#FFB877" />
        <path d="M0-10V10M-9-5L9 5M-9 5L9-5" stroke="#FF8A3D" strokeWidth="2.5" />
      </>
    );
  }
  return (
    <>
      <circle r="13" fill="#4A63C9" />
      <path d="M-5-4l3 1 2-4 2 4 3-1-2 4H-3z" fill="#2B3E94" />
      <path d="M-8 1q1 6 6 7" stroke="#8FA3F0" strokeWidth="3" strokeLinecap="round" fill="none" />
    </>
  );
}

function Candle({ kind, flame }: { kind: number; flame?: number }) {
  const c = CANDLE[kind];
  return (
    <>
      <rect x="-6" y="0" width="12" height="48" rx="4" fill={c.a} />
      <path d="M-6 14l12-7v8l-12 7zM-6 32l12-7v8l-12 7z" fill={c.b} />
      <path d="M0 0v-6" stroke="#5B3A2E" strokeWidth="3" strokeLinecap="round" />
      {flame !== undefined && flame > 0 && (
        <g className="party-flame" data-weak={flame === 1 || undefined}>
          <circle cy="-20" r="24" fill="#FFE48A" opacity="0.3" />
          <path d="M0-42Q13-24 9-14 6-5 0-5-6-5-9-14-13-24 0-42z" fill="#FF8A3D" />
          <path d="M0-28Q6-18 4-12 2-7 0-7-2-7-4-12-6-18 0-28z" fill="#FFE48A" />
        </g>
      )}
      {flame === 0 && (
        <path className="party-smoke" d="M0-8q-8-9 0-18t0-18" stroke="#DDE3F5" strokeWidth="5" strokeLinecap="round" fill="none" />
      )}
    </>
  );
}

interface CakeProps {
  sponge: number | null;
  cream: number | null;
  fruits: number[];
  candles: number[];
  flames: number[];
  age: number;
  /** 現在這一步要放的地方用虛線畫出來 */
  hint?: CakeStep | null;
}

export function Cake({ sponge, cream, fruits, candles, flames, age, hint }: CakeProps) {
  const s = sponge === null ? null : SPONGE[sponge];
  const c = cream === null ? null : CREAM[cream];
  const dash = { fill: "rgb(255 255 255 / 0.55)", stroke: "#8465E8", strokeWidth: 3.5, strokeDasharray: "7 6", strokeLinecap: "round" as const };
  return (
    <>
      <path d="M96 190h48l12 16H84z" fill="#CBD3E6" />
      <ellipse cx="120" cy="184" rx="100" ry="14" fill="#CBD3E6" />
      <ellipse cx="120" cy="180" rx="100" ry="14" fill="#fff" />
      {s ? (
        <g className="dress-on">
          <path d="M42 112h156v62q0 12-78 12t-78-12z" fill={s.a} />
          <path d="M42 140q78 16 156 0v14q-78 16-156 0z" fill={s.b} />
          <ellipse cx="120" cy="112" rx="78" ry="17" fill={s.a} />
          <ellipse cx="120" cy="112" rx="78" ry="17" fill="#fff" opacity="0.25" />
        </g>
      ) : (
        hint === "sponge" && <path className="party-hint" d="M42 112q78-34 156 0v62q-78 24-156 0z" {...dash} />
      )}
      {c ? (
        <g className="dress-on">
          <path d="M39 110Q39 90 120 90t81 20v14q0 11-10 11t-11-9q-2 20-13 20t-12-16q-2 11-11 11t-11-9q-2 22-13 22t-13-22q-2 9-11 9t-11-11q-2 16-12 16t-12-20q-2 9-11 9t-11-11z" fill={c.a} />
          <ellipse cx="120" cy="109" rx="76" ry="15" fill={c.b} opacity="0.55" />
        </g>
      ) : (
        hint === "cream" && <ellipse className="party-hint" cx="120" cy="112" rx="76" ry="16" {...dash} />
      )}
      {Array.from({ length: age }, (_, i) => {
        const x = CAKE_MID + candleX(i, age);
        if (i < candles.length) {
          return (
            <g key={i} transform={`translate(${x} ${candleTop})`}>
              <Candle kind={candles[i]} flame={flames[i]} />
            </g>
          );
        }
        return hint === "candle" ? <rect key={i} className="party-hint" x={x - 7} y={candleTop} width="14" height="46" rx="5" {...dash} /> : null;
      })}
      {Array.from({ length: FRUITS }, (_, i) => {
        const p = fruitAt(i);
        if (i < fruits.length) {
          return (
            <g key={i} transform={`translate(${p.x} ${p.y})`}>
              <g className="dress-on">
                <Fruit kind={fruits[i]} />
              </g>
            </g>
          );
        }
        return hint === "fruit" ? <circle key={i} className="party-hint" cx={p.x} cy={p.y} r="12" {...dash} /> : null;
      })}
    </>
  );
}

/** 下面可以拿的東西 */
export function ChoiceArt({ step, kind }: { step: CakeStep; kind: number }) {
  switch (step) {
    case "sponge": {
      const s = SPONGE[kind];
      return (
        <svg viewBox="0 0 100 100" aria-hidden>
          <path d="M10 38h80v36q0 10-40 10T10 74z" fill={s.a} />
          <path d="M10 54q40 12 80 0v10q-40 12-80 0z" fill={s.b} />
          <ellipse cx="50" cy="38" rx="40" ry="13" fill={s.a} />
          <ellipse cx="50" cy="38" rx="40" ry="13" fill="#fff" opacity="0.3" />
        </svg>
      );
    }
    case "cream": {
      const c = CREAM[kind];
      return (
        <svg viewBox="0 0 100 100" aria-hidden>
          <path d="M22 8q28-10 56 0L58 66H42z" fill={c.a} stroke={c.b} strokeWidth="3" />
          <path d="M28 14q22-7 44 0" stroke={c.b} strokeWidth="5" fill="none" strokeLinecap="round" />
          <path d="M41 64h18l-5 13h-8z" fill="#8A96B8" />
          <path d="M50 76q16 2 14 11-14 8-28 0-2-9 14-11z" fill={c.a} stroke={c.b} strokeWidth="3" />
        </svg>
      );
    }
    case "fruit":
      return (
        <svg viewBox="-20 -22 40 42" aria-hidden>
          <Fruit kind={kind} />
        </svg>
      );
    case "candle":
      return (
        <svg viewBox="-34 -14 68 68" aria-hidden>
          <Candle kind={kind} />
        </svg>
      );
  }
}

export function PartyHat({ tone = 0 }: { tone?: number }) {
  const [a, b] = [
    ["#F0629B", "#FFCA3A"],
    ["#3D8BFD", "#FFFFFF"],
    ["#38B36A", "#FFCA3A"],
  ][tone];
  return (
    <>
      <path d="M68 36L100-34l32 70q-32 13-64 0z" fill={a} />
      <path d="M81 7l33-6 9 17-51 9zM92-16l8-18 6 13z" fill={b} />
      <circle cx="100" cy="-34" r="10" fill={b} />
    </>
  );
}

export function BalloonArt({ color, popped = false }: { color: number; popped?: boolean }) {
  const fill = COLORS[color];
  if (popped) {
    return (
      <svg viewBox="0 0 100 150" aria-hidden>
        <g className="party-burst" fill={fill}>
          {[0, 45, 90, 135, 180, 225, 270, 315].map((a) => (
            <path key={a} d="M44 8h12l-6 20z" transform={`rotate(${a} 50 52)`} />
          ))}
        </g>
      </svg>
    );
  }
  return (
    <svg viewBox="0 0 100 150" aria-hidden>
      <path d="M50 106q-10 14 0 24t0 20" stroke="#8A96B8" strokeWidth="2.5" fill="none" />
      <ellipse cx="50" cy="52" rx="42" ry="50" fill={fill} />
      <path d="M50 100l-9 11h18z" fill={fill} />
      <path d="M24 38q4-18 18-23" stroke="#fff" strokeWidth="7" strokeLinecap="round" fill="none" opacity="0.65" />
    </svg>
  );
}

/** 一整條彩旗；還沒掛上的是淡淡的虛線 */
export function Flags({ count }: { count: number }) {
  const w = 400;
  const step = w / FLAGS;
  const y = (x: number) => 6 + 30 * (1 - ((x - w / 2) / (w / 2)) ** 2);
  return (
    <svg viewBox={`0 0 ${w} 84`} className="party-flags" aria-hidden>
      <path d={`M0 6Q${w / 2} 66 ${w} 6`} fill="none" stroke="#8465E8" strokeWidth="4" />
      {Array.from({ length: FLAGS }, (_, i) => {
        const x = step * (i + 0.5);
        const d = `M${x - 19} ${y(x)}h38l-19 38z`;
        return i < count ? (
          <path key={`on${i}`} className="party-flag" d={d} fill={COLORS[i % COLORS.length]} />
        ) : (
          <path key={`off${i}`} d={d} fill="rgb(255 255 255 / 0.4)" stroke="#A993EE" strokeWidth="2.5" strokeDasharray="5 5" />
        );
      })}
    </svg>
  );
}

export function Confetti({ n = 36 }: { n?: number }) {
  return (
    <div className="party-confetti" aria-hidden>
      {Array.from({ length: n }, (_, i) => (
        <i
          key={i}
          style={{
            left: `${(i * 41) % 100}%`,
            background: COLORS[i % COLORS.length],
            animationDelay: `${((i * 0.37) % 2.4) - 0.6}s`,
            animationDuration: `${2.2 + ((i * 7) % 10) / 8}s`,
          }}
        />
      ))}
    </div>
  );
}
