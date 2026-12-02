import type { DinoKind } from "@/lib/hatch/hatch";

/**
 * 敲敲蛋恐龍蛋孵出來的小恐龍（100×100，臉朝左，跟動物圖同一種圓圓的畫法）。
 */

function Eye({ x, y }: { x: number; y: number }) {
  return (
    <g>
      <circle cx={x} cy={y} r={5.2} fill="#fff" />
      <circle cx={x - 0.6} cy={y + 0.6} r={3.2} fill="#333" />
      <circle cx={x - 1.6} cy={y - 0.8} r={1.2} fill="#fff" />
    </g>
  );
}

function Cheek({ x, y }: { x: number; y: number }) {
  return <ellipse cx={x} cy={y} rx={4} ry={2.6} fill="#F48FB1" opacity={0.7} />;
}

function Longneck() {
  return (
    <>
      <path d="M78 74 Q96 76 98 64 Q92 72 76 66Z" fill="#64B5F6" />
      <rect x={44} y={78} width={9} height={16} rx={4} fill="#42A5F5" />
      <rect x={70} y={78} width={9} height={16} rx={4} fill="#42A5F5" />
      <ellipse cx={62} cy={72} rx={26} ry={17} fill="#64B5F6" />
      <path d="M44 72 Q30 50 30 30 L42 30 Q44 50 56 64Z" fill="#64B5F6" />
      <ellipse cx={30} cy={26} rx={16} ry={12} fill="#64B5F6" />
      <ellipse cx={62} cy={78} rx={18} ry={8} fill="#BBDEFB" />
      <rect x={52} y={80} width={9} height={14} rx={4} fill="#64B5F6" />
      <rect x={76} y={80} width={9} height={14} rx={4} fill="#64B5F6" />
      <g fill="#1E88E5" opacity={0.5}>
        <circle cx={58} cy={60} r={3.5} />
        <circle cx={70} cy={62} r={2.8} />
        <circle cx={78} cy={70} r={2.4} />
      </g>
      <Eye x={26} y={23} />
      <Cheek x={20} y={31} />
      <path d="M15 30 Q19 34 24 32" stroke="#333" strokeWidth={1.4} fill="none" strokeLinecap="round" />
      <circle cx={16} cy={24} r={1} fill="#333" />
    </>
  );
}

function Triceratops() {
  return (
    <>
      <path d="M80 70 Q98 72 98 60 Q92 68 78 62Z" fill="#FFB74D" />
      <rect x={50} y={78} width={10} height={14} rx={4} fill="#FB8C00" />
      <rect x={76} y={78} width={10} height={14} rx={4} fill="#FB8C00" />
      <ellipse cx={64} cy={70} rx={26} ry={18} fill="#FFB74D" />
      {/* 頭後面的大領子 */}
      <circle cx={42} cy={48} r={22} fill="#FF7043" />
      <g fill="#FFCCBC">
        <circle cx={26} cy={34} r={3} />
        <circle cx={38} cy={27} r={3} />
        <circle cx={52} cy={28} r={3} />
        <circle cx={61} cy={38} r={3} />
      </g>
      <ellipse cx={34} cy={58} rx={18} ry={15} fill="#FFB74D" />
      {/* 角 */}
      <path d="M28 46 L22 30 L34 44Z M42 44 L42 28 L48 44Z" fill="#FFF8E1" stroke="#E0C9A6" strokeWidth={1} />
      <path d="M17 58 L10 52 L19 54Z" fill="#FFF8E1" stroke="#E0C9A6" strokeWidth={1} />
      <ellipse cx={64} cy={76} rx={16} ry={7} fill="#FFE0B2" />
      <rect x={58} y={80} width={10} height={13} rx={4} fill="#FFB74D" />
      <rect x={82} y={78} width={9} height={13} rx={4} fill="#FFB74D" />
      <Eye x={32} y={54} />
      <Cheek x={26} y={63} />
      <path d="M18 64 Q23 68 29 66" stroke="#333" strokeWidth={1.4} fill="none" strokeLinecap="round" />
    </>
  );
}

function Rex() {
  return (
    <>
      <path d="M66 74 Q92 80 98 92 Q84 88 62 84Z" fill="#81C784" />
      <rect x={44} y={80} width={11} height={14} rx={5} fill="#66BB6A" />
      <rect x={60} y={80} width={11} height={14} rx={5} fill="#66BB6A" />
      <ellipse cx={56} cy={66} rx={20} ry={22} fill="#81C784" />
      <ellipse cx={52} cy={70} rx={12} ry={15} fill="#DCEDC8" />
      <ellipse cx={42} cy={34} rx={24} ry={18} fill="#81C784" />
      {/* 背上的小刺 */}
      <path
        d="M58 20 L64 14 L64 24 M66 28 L73 24 L70 34 M70 40 L77 38 L72 47"
        fill="#43A047"
        stroke="#43A047"
        strokeWidth={3}
        strokeLinejoin="round"
      />
      {/* 小手 */}
      <path d="M40 62 Q32 62 32 56" stroke="#66BB6A" strokeWidth={5} fill="none" strokeLinecap="round" />
      <path d="M44 66 Q36 68 34 63" stroke="#66BB6A" strokeWidth={5} fill="none" strokeLinecap="round" />
      <Eye x={38} y={28} />
      <Cheek x={32} y={38} />
      <path d="M20 40 Q32 48 46 42" stroke="#333" strokeWidth={1.6} fill="#fff" strokeLinecap="round" />
      <path d="M26 43 L28 46 L30 44 M34 45 L36 48 L38 45" stroke="#333" strokeWidth={0.8} fill="#fff" />
      <circle cx={22} cy={32} r={1.1} fill="#333" />
    </>
  );
}

function Stego() {
  const plates: [number, number, number, string][] = [
    [40, 54, 9, "#FFB300"],
    [52, 47, 11, "#FB8C00"],
    [65, 46, 11, "#FFB300"],
    [77, 52, 9, "#FB8C00"],
  ];
  return (
    <>
      {plates.map(([x, y, s, c]) => (
        <path
          key={x}
          d={`M${x - s * 0.75} ${y + s} Q${x - s * 0.9} ${y - s * 0.3} ${x} ${y - s} Q${x + s * 0.9} ${y - s * 0.3} ${x + s * 0.75} ${y + s}Z`}
          fill={c}
          stroke="#E65100"
          strokeWidth={1}
          strokeLinejoin="round"
        />
      ))}
      <path d="M82 70 Q96 70 98 80 Q90 76 80 78Z" fill="#CE93D8" />
      <path
        d="M93 73 L97 64 L97 75Z M88 72 L90 64 L92 73Z"
        fill="#FFB300"
        stroke="#E65100"
        strokeWidth={0.8}
        strokeLinejoin="round"
      />
      <rect x={42} y={76} width={10} height={14} rx={4} fill="#AB47BC" />
      <rect x={70} y={76} width={10} height={14} rx={4} fill="#AB47BC" />
      <ellipse cx={60} cy={70} rx={28} ry={16} fill="#CE93D8" />
      <ellipse cx={58} cy={77} rx={18} ry={6} fill="#F3E5F5" />
      <ellipse cx={26} cy={70} rx={15} ry={12} fill="#CE93D8" />
      <rect x={50} y={78} width={10} height={14} rx={4} fill="#CE93D8" />
      <rect x={78} y={76} width={9} height={14} rx={4} fill="#CE93D8" />
      <Eye x={22} y={66} />
      <Cheek x={17} y={75} />
      <path d="M12 75 Q16 79 21 77" stroke="#333" strokeWidth={1.4} fill="none" strokeLinecap="round" />
    </>
  );
}

const ART: Record<DinoKind, () => React.JSX.Element> = {
  longneck: Longneck,
  triceratops: Triceratops,
  rex: Rex,
  stego: Stego,
};

export function DinoArt({ kind, size }: { kind: DinoKind; size: number }) {
  const Comp = ART[kind];
  return (
    <svg width={size} height={size} viewBox="0 0 100 100" aria-hidden>
      <Comp />
    </svg>
  );
}
