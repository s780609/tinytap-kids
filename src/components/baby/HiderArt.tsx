import { ANIMALS } from "@/components/svg/animals";
import { HATS, HIDERS, type HatKind, type Hider, type Occupant } from "@/lib/peekaboo/peekaboo";
import { playCall, sayName } from "./babySfx";

/** 躲貓貓、擦窗戶裡的動物圖（跟記憶翻牌同一套） */
export function HiderArt({ hider, size }: { hider: Hider; size: number }) {
  const Comp = ANIMALS.find((a) => a.name === hider.name)?.component;
  return Comp ? <Comp size={size} /> : null;
}

/** 有叫聲就叫，沒有就唸名字（連拍時不會疊在一起） */
export function callHider(h: Hider): void {
  if (h.sound) playCall(h.sound);
  else sayName(`${h.label}！`);
}

/** 讓固定尺寸的動物圖撐滿外面的框（框的大小由版面決定） */
const FILL = "[&>svg]:block [&>svg]:w-full [&>svg]:h-full";

/** 帽子戴在哪裡（動物圖 100×100 座標的頭頂）；沒列的用預設 */
const HAT_ANCHOR: Record<string, [number, number]> = {
  duck: [33, 19],
  chicken: [38, 27],
  lion: [50, 12],
  elephant: [50, 19],
  rabbit: [50, 30],
  sheep: [50, 16],
  giraffe: [50, 30],
  panda: [50, 24],
  mouse: [50, 32],
  turkey: [50, 32],
  hippo: [50, 26],
  koala: [50, 26],
  fox: [50, 30],
  crocodile: [50, 24],
};
const DEFAULT_ANCHOR: [number, number] = [50, 22];

function HatShape({ kind }: { kind: HatKind }) {
  if (kind === "party") {
    return (
      <g transform="rotate(8)">
        <path d="M-13 2 L1 -30 L15 2Z" fill="#7E57C2" />
        <path d="M-9.5 -6 L11.5 -6 L9 -12 L-7 -12Z M-4.5 -18 L6.5 -18 L4 -24 L-2 -24Z" fill="#FFD54F" />
        <rect x={-15} y={0} width={32} height={5} rx={2.5} fill="#F06292" />
        <circle cx={1} cy={-31} r={5} fill="#FF7043" />
      </g>
    );
  }
  if (kind === "crown") {
    return (
      <g>
        <path d="M-16 3 L-18 -15 L-9 -6 L0 -19 L9 -6 L18 -15 L16 3Z" fill="#FFCA28" stroke="#F9A825" strokeWidth={1.5} strokeLinejoin="round" />
        <circle cx={0} cy={-3} r={3} fill="#EF5350" />
        <circle cx={-10} cy={-2} r={2} fill="#4FC3F7" />
        <circle cx={10} cy={-2} r={2} fill="#66BB6A" />
        <circle cx={-18} cy={-16} r={2.4} fill="#FFF59D" />
        <circle cx={0} cy={-20} r={2.4} fill="#FFF59D" />
        <circle cx={18} cy={-16} r={2.4} fill="#FFF59D" />
      </g>
    );
  }
  if (kind === "bow") {
    return (
      <g transform="translate(0 -2)">
        <path d="M0 0 L-17 -10 Q-21 0 -17 10Z M0 0 L17 -10 Q21 0 17 10Z" fill="#EC407A" stroke="#C2185B" strokeWidth={1.2} strokeLinejoin="round" />
        <circle r={5} fill="#F48FB1" stroke="#C2185B" strokeWidth={1.2} />
      </g>
    );
  }
  // 草帽
  return (
    <g>
      <ellipse cx={0} cy={2} rx={27} ry={7} fill="#FFE082" stroke="#F9A825" strokeWidth={1.2} />
      <path d="M-15 1 Q-14 -19 0 -19 Q14 -19 15 1Z" fill="#FFD54F" stroke="#F9A825" strokeWidth={1.2} />
      <path d="M-15 -3 Q0 3 15 -3 L15 1 Q0 7 -15 1Z" fill="#E53935" />
    </g>
  );
}

/** 蓋在動物圖上面的帽子（跟動物同一個 100×100 座標） */
export function HatOverlay({ animal, kind }: { animal: string; kind: HatKind }) {
  const [x, y] = HAT_ANCHOR[animal] ?? DEFAULT_ANCHOR;
  return (
    <svg viewBox="0 0 100 100" className="absolute inset-0 w-full h-full overflow-visible" aria-hidden>
      <g transform={`translate(${x} ${y})`}>
        <HatShape kind={kind} />
      </g>
    </svg>
  );
}

function One({ hider, hat, className }: { hider: Hider; hat?: HatKind; className: string }) {
  return (
    <span className={`absolute ${FILL} ${className}`}>
      <HiderArt hider={hider} size={100} />
      {hat && <HatOverlay animal={hider.name} kind={hat} />}
    </span>
  );
}

/**
 * 一個藏身處裡的動物：平常一隻；驚喜時可能帶朋友、媽媽帶寶寶或戴帽子。
 * 外面的框決定大小（正方形），這裡撐滿它。
 */
export function OccupantArt({ occupant }: { occupant: Occupant }) {
  const hider = HIDERS[occupant.hider];
  if (occupant.surprise === "pair" && occupant.friend >= 0) {
    return (
      <span className="relative block w-full h-full">
        <One hider={hider} className="left-[-8%] bottom-0 w-[66%] h-[66%]" />
        <One hider={HIDERS[occupant.friend]} className="right-[-8%] bottom-[6%] w-[66%] h-[66%]" />
      </span>
    );
  }
  if (occupant.surprise === "family") {
    return (
      <span className="relative block w-full h-full">
        <One hider={hider} className="left-[-6%] top-0 w-[86%] h-[86%]" />
        <One hider={hider} className="right-[-8%] bottom-0 w-[46%] h-[46%]" />
      </span>
    );
  }
  return (
    <span className="relative block w-full h-full">
      <One
        hider={hider}
        hat={occupant.surprise === "hat" ? HATS[occupant.hat] : undefined}
        className={occupant.surprise === "hat" ? "inset-x-[6%] bottom-0 top-[12%]" : "inset-0"}
      />
    </span>
  );
}

/** 叫出藏身處裡的動物；帶朋友的時候兩隻都唸到 */
export function callOccupant(o: Occupant): void {
  const hider = HIDERS[o.hider];
  if (o.surprise === "pair" && o.friend >= 0 && !hider.sound) {
    sayName(`${hider.label}和${HIDERS[o.friend].label}！`);
    return;
  }
  if (o.surprise === "family" && !hider.sound) {
    sayName(`${hider.label}媽媽和寶寶！`);
    return;
  }
  callHider(hider);
}
