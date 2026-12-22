import type { CSSProperties, ReactNode } from "react";
import type { SpotKind } from "@/lib/peekaboo/peekaboo";

/**
 * 躲貓貓的藏身處，每個都畫在 100×180 的格子裡（格子大約就是這個比例，稍微拉伸沒關係）。
 * 分前後兩層：CoverBack 在動物後面（門框、枕頭…），CoverFront 在動物前面（門板、盒子…）。
 * open 是打開的程度：0 關著、PEEK 偷看（開一條縫）、1 全開，會動的零件都照這個比例移動，
 * 同一套畫法就能做出「偷偷探頭」和「整個打開」。盒子、草叢這類打開後還留一截在前面，動物像是從裡面冒出來。
 */

/** 蓋子關回去的動畫時間，關好了才換動物，換的瞬間看不到 */
export const CLOSE_MS = 450;
/** 偷看時打開多少 */
export const PEEK = 0.28;

/** 每種藏身處後面的底色 */
export const SPOT_BACKGROUNDS: Record<SpotKind, string> = {
  bush: "linear-gradient(#BFE9FF 60%, #A9D98A 60%)",
  door: "linear-gradient(#FFE3C2 86%, #C99A6B 86%)",
  box: "linear-gradient(#E9DDFF 80%, #C9B3EE 80%)",
  curtain: "linear-gradient(#3C3F86, #6B5BB5 80%, #A0714F 80%)",
  blanket: "linear-gradient(#FFF3CC, #FFE1B8)",
  umbrella: "linear-gradient(#BDEBFF 55%, #FFE2A8 55%)",
  rock: "linear-gradient(#D5EEFF 70%, #BFE0A0 70%)",
  window: "linear-gradient(#FFD9C9, #FFC7B0)",
  leaf: "linear-gradient(#DDF5E5, #A9D98A)",
  basket: "linear-gradient(#E3F6D8 72%, #A9D98A 72%)",
  shell: "linear-gradient(#A6ECEA 70%, #FFE2A8 70%)",
  castle: "linear-gradient(#BDEBFF 72%, #FFE2A8 72%)",
  bucket: "linear-gradient(#CFF1FF 70%, #FFE2A8 70%)",
};

const EASE = `transform ${CLOSE_MS}ms cubic-bezier(0.34, 1.3, 0.64, 1)`;

interface MoveProps {
  /** 打開的程度 0～1 */
  open: number;
  /** 全開時移動多少（格子座標） */
  x?: number;
  y?: number;
  /** 全開時轉幾度 */
  rotate?: number;
  /** 全開時變多窄（門板、窗簾往旁邊收，看起來像轉開） */
  narrow?: number;
  /** 變窄時斜一點，有往外開的感覺 */
  skew?: number;
  /** 轉動、變窄的軸心 */
  at?: [number, number];
  children: ReactNode;
}

function Move({ open, x = 0, y = 0, rotate = 0, narrow = 1, skew = 0, at = [50, 90], children }: MoveProps) {
  const style: CSSProperties = {
    transformBox: "view-box",
    transformOrigin: `${at[0]}px ${at[1]}px`,
    transform: `translate(${x * open}px, ${y * open}px) rotate(${rotate * open}deg) skewY(${skew * open}deg) scaleX(${
      1 - (1 - narrow) * open
    })`,
    transition: EASE,
  };
  return <g style={style}>{children}</g>;
}

/** 藏身處自己也有一張笑臉 */
function Smile({ x, y, k = 1, color = "#24305E" }: { x: number; y: number; k?: number; color?: string }) {
  return (
    <g transform={`translate(${x} ${y}) scale(${k})`}>
      <circle cx={-9} cy={0} r={2.6} fill={color} />
      <circle cx={9} cy={0} r={2.6} fill={color} />
      <path d="M-5 5 Q0 10 5 5" fill="none" stroke={color} strokeWidth={2.2} strokeLinecap="round" />
      <ellipse cx={-15} cy={5} rx={3.6} ry={2.4} fill="#FF7C8A" opacity={0.6} />
      <ellipse cx={15} cy={5} rx={3.6} ry={2.4} fill="#FF7C8A" opacity={0.6} />
    </g>
  );
}

const HEART = "M0 5 C-10 -2 -8 -9 -4 -9 C-2 -9 -0.6 -7.6 0 -6 C0.6 -7.6 2 -9 4 -9 C8 -9 10 -2 0 5Z";

function Flower({ x, y, color, r = 4 }: { x: number; y: number; color: string; r?: number }) {
  return (
    <g transform={`translate(${x} ${y})`}>
      {[0, 72, 144, 216, 288].map((a) => (
        <circle key={a} cy={-r} r={r * 0.72} fill={color} transform={`rotate(${a})`} />
      ))}
      <circle r={r * 0.6} fill="#FFF3CC" />
    </g>
  );
}

function backOf(kind: SpotKind): ReactNode {
  switch (kind) {
    case "door":
      return (
        <>
          <rect x={7} y={16} width={86} height={142} rx={10} fill="#8A5A3C" />
          <rect x={14} y={23} width={72} height={135} rx={5} fill="#FFF6DF" />
          <path d="M14 128h72v30H14z" fill="#F0C48A" />
          <path d="M14 42h72" stroke="#FFDCA8" strokeWidth={3} />
          <ellipse cx={50} cy={148} rx={26} ry={6} fill="#F2545B" opacity={0.35} />
        </>
      );
    case "window":
      return (
        <>
          <rect x={6} y={20} width={88} height={128} rx={10} fill="#8A5A3C" />
          <rect x={13} y={27} width={74} height={114} rx={5} fill="#A9E2FF" />
          <circle cx={72} cy={44} r={9} fill="#FFDD6B" />
          <path d="M22 60a7 7 0 0 1 8-9 10 10 0 0 1 18 3 6 6 0 0 1 1 12H26a5 5 0 0 1-4-6z" fill="#fff" />
          <path d="M13 118q20-16 38-4t36-4v31H13z" fill="#9FD07A" />
        </>
      );
    case "box":
      return <path d="M16 104h68l-5 14H21z" fill="#7A2A56" />;
    case "curtain":
      return (
        <g fill="#FFE27A">
          {[
            [30, 40, 2.4],
            [68, 34, 1.8],
            [50, 62, 1.6],
            [24, 82, 1.8],
            [76, 74, 2.4],
          ].map(([x, y, r]) => (
            <circle key={`${x}${y}`} cx={x} cy={y} r={r} />
          ))}
        </g>
      );
    case "blanket":
      return (
        <>
          <path d="M4 180V44Q4 24 24 24h52q20 0 20 20v136z" fill="#C98A5A" />
          <path d="M12 180V48q0-16 16-16h44q16 0 16 16v132z" fill="#E0A877" />
          <rect x={14} y={52} width={72} height={44} rx={18} fill="#fff" />
          <path d="M24 60q26-6 52 0" stroke="#D9E4F5" strokeWidth={3} fill="none" strokeLinecap="round" />
        </>
      );
    case "leaf":
      return (
        <>
          <Flower x={22} y={40} color="#F0629B" r={5} />
          <Flower x={78} y={32} color="#FFCA3A" r={5} />
          <Flower x={52} y={20} color="#8465E8" r={4} />
        </>
      );
    case "shell":
      return (
        <g fill="none" stroke="#fff" strokeWidth={2} opacity={0.8}>
          <circle cx={18} cy={36} r={5} />
          <circle cx={82} cy={24} r={4} />
          <circle cx={74} cy={46} r={2.5} />
        </g>
      );
    case "basket":
      return <path d="M14 104h72l-4 14H18z" fill="#5E3E28" />;
    default:
      return (
        <path d="M14 34a7 7 0 0 1 8-9 10 10 0 0 1 18 3 6 6 0 0 1 1 12H18a5 5 0 0 1-4-6z" fill="#fff" opacity={0.85} />
      );
  }
}

function frontOf(kind: SpotKind, open: number): ReactNode {
  switch (kind) {
    case "door":
      return (
        <>
          <Move open={open} narrow={0.17} skew={-9} at={[14, 90]}>
            <rect x={14} y={23} width={72} height={135} rx={5} fill="#17A8A3" />
            <path d="M80 23h1a5 5 0 0 1 5 5v125a5 5 0 0 1-5 5h-1z" fill="#0C7A77" />
            <rect x={22} y={108} width={52} height={40} rx={6} fill="#12918D" />
            {/* 愛心小窗，窗裡透著光 */}
            <circle cx={48} cy={62} r={23} fill="#12918D" />
            <path d={HEART} transform="translate(48 66) scale(1.9)" fill="#FFE9A8" />
            {/* 門把 */}
            <circle cx={74} cy={98} r={5} fill="#FFCA3A" stroke="#DB9E10" strokeWidth={1.6} />
          </Move>
          {/* 腳踏墊 */}
          <path d="M16 160h68l8 14H8z" fill="#F2545B" />
          <path d="M20 164h60M15 170h70" stroke="#FFE3E3" strokeWidth={2} strokeDasharray="5 4" />
        </>
      );
    case "window":
      return (
        <>
          {([0, 1] as const).map((side) => (
            <Move key={side} open={open} narrow={0.2} skew={side ? 9 : -9} at={[side ? 87 : 13, 84]}>
              <g transform={side ? "translate(100 0) scale(-1 1)" : undefined}>
                <rect x={13} y={27} width={37} height={114} rx={4} fill="#3D8BFD" />
                <path d="M19 84h25v8H19zM19 98h25v8H19zM19 112h25v8H19zM19 126h25v8H19z" fill="#2E74DE" />
                <path d={HEART} transform="translate(31.5 58) scale(1.25)" fill="#1E4F9F" />
                <path d="M48 27h2v114h-2z" fill="#2163C9" />
              </g>
            </Move>
          ))}
          {/* 窗台的花 */}
          {[16, 33, 50, 67, 84].map((x, i) => (
            <Flower key={x} x={x} y={i % 2 ? 143 : 138} r={5.5} color={["#F2545B", "#FFCA3A", "#F0629B", "#fff", "#8465E8"][i]} />
          ))}
          <path d="M4 146h92l-6 20H10z" fill="#A0714F" />
          <path d="M4 146h92v5H4z" fill="#C08B63" />
        </>
      );
    case "box":
      return (
        <>
          <Move open={open} y={22}>
            <path d="M12 86h76v78a6 6 0 0 1-6 6H18a6 6 0 0 1-6-6z" fill="#F0629B" />
            <g fill="#FF9BC2">
              {[
                [23, 104],
                [76, 104],
                [24, 146],
                [77, 146],
                [31, 160],
                [69, 160],
              ].map(([x, y]) => (
                <circle key={`${x}${y}`} cx={x} cy={y} r={3.4} />
              ))}
            </g>
            <path d="M43 86h14v84H43z" fill="#FFCA3A" />
            <path d="M12 86h76v7H12z" fill="#C23F76" opacity={0.45} />
            <g>
              <circle cx={50} cy={124} r={17} fill="#FFF3CC" />
              <Smile x={50} y={122} k={0.72} />
            </g>
          </Move>
          <Move open={open} y={-128} x={16} rotate={34} at={[50, 74]}>
            <rect x={7} y={66} width={86} height={22} rx={5} fill="#F77FAF" />
            <path d="M43 66h14v22H43z" fill="#FFDD6B" />
            <path
              d="M50 64C38 40 16 42 20 56c2 8 18 10 30 8 12 2 28 0 30-8 4-14-18-16-30 8z"
              fill="#FFCA3A"
              stroke="#DB9E10"
              strokeWidth={2}
            />
            <circle cx={50} cy={63} r={6} fill="#DB9E10" />
          </Move>
        </>
      );
    case "curtain":
      return (
        <>
          {([0, 1] as const).map((side) => (
            <Move key={side} open={open} narrow={0.24} at={[side ? 100 : 0, 90]}>
              <g transform={side ? "translate(100 0) scale(-1 1)" : undefined}>
                <path d="M0 10h51v146q-6 7-12.7 0-6 7-12.7 0-6 7-12.7 0-6 7-12.9 0z" fill="#F2545B" />
                <path d="M9 10h5v148l-5 1zM22 10h5v148l-5 1zM35 10h5v148l-5 1zM47 10h4v147l-4 2z" fill="#C23540" opacity={0.6} />
                <path d="M0 140h51v6H0z" fill="#FFCA3A" />
              </g>
            </Move>
          ))}
          {/* 上面一排波浪布，中間一顆星星 */}
          <path d="M0 0h100v22q-10 14-20 0-10 14-20 0-10 14-20 0-10 14-20 0-10 14-20 0z" fill="#C23540" />
          <path d="M0 0h100v6H0z" fill="#FFCA3A" />
        </>
      );
    case "blanket":
      return (
        <Move open={open} y={56}>
          <path d="M2 180V80q0-16 16-14 32 8 64 0 16-2 16 14v100z" fill="#8465E8" />
          {[0, 1, 2, 3, 4].map((row) =>
            [0, 1, 2].map((col) => (
              <g key={`${row}${col}`}>
                <rect
                  x={7 + col * 30}
                  y={94 + row * 30}
                  width={26}
                  height={26}
                  rx={5}
                  fill={["#FFCA3A", "#5FC98A", "#FF9BC2", "#6FB2FF"][(row * 2 + col) % 4]}
                />
                <path d={HEART} transform={`translate(${20 + col * 30} ${109 + row * 30}) scale(0.75)`} fill="#fff" opacity={0.85} />
              </g>
            ))
          )}
          {/* 翻出來的白色被頭 */}
          <path d="M2 82q0-18 16-16 32 8 64 0 16-2 16 16-48 10-96 0z" fill="#fff" />
        </Move>
      );
    case "bush":
      return (
        <Move open={open} y={80}>
          <g fill="#38A55F">
            <circle cx={24} cy={84} r={24} />
            <circle cx={76} cy={82} r={24} />
            <circle cx={50} cy={66} r={28} />
          </g>
          <path d="M2 180V104q0-20 20-20h56q20 0 20 20v76z" fill="#38A55F" />
          <g fill="#5CC27E">
            <circle cx={42} cy={58} r={14} />
            <circle cx={18} cy={80} r={10} />
            <circle cx={78} cy={74} r={11} />
          </g>
          {[
            [16, 104],
            [84, 106],
            [66, 52],
            [28, 144],
            [74, 150],
          ].map(([x, y]) => (
            <circle key={`${x}${y}`} cx={x} cy={y} r={4} fill="#F2545B" />
          ))}
          <Flower x={36} y={78} color="#fff" r={4.5} />
          <Smile x={50} y={108} k={1.15} />
        </Move>
      );
    case "rock":
      return (
        <Move open={open} x={128} rotate={150} at={[50, 120]}>
          <path d="M6 138C-2 112 18 84 46 78c32-6 52 20 48 56-2 22-18 34-44 34-26 0-38-10-44-30z" fill="#93A0B8" />
          <path d="M20 104c6-12 18-17 30-16 6 1 4 8-4 10-8 1-12 5-16 11-3 5-13 2-10-5z" fill="#B9C4D6" />
          <path d="M9 146c20 14 64 12 82-4-6 18-18 26-42 26-22 0-34-6-40-22z" fill="#7885A0" />
          <path d="M46 78c16-6 36 2 44 22-10 2-14-5-22-4s-10-9-22-18z" fill="#6FBF62" />
          <Smile x={50} y={126} k={1.25} />
        </Move>
      );
    case "leaf":
      return ([0, 1] as const).map((side) => (
        <Move key={side} open={open} rotate={side ? 82 : -82} at={[side ? 78 : 22, 182]}>
          <g transform={side ? "translate(100 0) scale(-1 1)" : undefined}>
            <path d="M18 184C-14 128 0 52 78 14c22 66 6 140-60 170z" fill={side ? "#38B36A" : "#55C67F"} />
            <path d="M18 184Q48 100 74 26" fill="none" stroke="#228049" strokeWidth={3.5} strokeLinecap="round" />
            <path
              d="M36 130L14 112M46 104L18 84M57 76L34 58M44 122l28-8M55 92l28-12M66 62l16-10"
              stroke="#228049"
              strokeWidth={2.4}
              strokeLinecap="round"
              opacity={0.55}
            />
            {side === 1 && (
              // 葉子上的瓢蟲
              <g transform="translate(60 118) rotate(-30)">
                <ellipse rx={8} ry={6.5} fill="#F2545B" />
                <circle cx={-8} r={3.6} fill="#24305E" />
                <path d="M-5 0H8" stroke="#24305E" strokeWidth={1.4} />
                <circle cx={0} cy={-3} r={1.5} fill="#24305E" />
                <circle cx={3} cy={3} r={1.5} fill="#24305E" />
              </g>
            )}
          </g>
        </Move>
      ));
    case "basket":
      return (
        <>
          <Move open={open} y={10}>
            <path d="M10 98h80l-6 64a8 8 0 0 1-8 7H24a8 8 0 0 1-8-7z" fill="#C98A5A" />
            {[0, 1, 2, 3].map((row) =>
              [0, 1, 2, 3, 4].map((col) => (
                <rect
                  key={`${row}${col}`}
                  x={17 + col * 14 + (row % 2) * 4}
                  y={112 + row * 13}
                  width={9}
                  height={7}
                  rx={3}
                  fill="#A66C40"
                />
              ))
            )}
            <rect x={6} y={96} width={88} height={12} rx={6} fill="#A0714F" />
          </Move>
          {/* 蓋著的格子布，掀開飛走 */}
          <Move open={open} y={-150} rotate={-24} at={[50, 80]}>
            <path d="M22 96C16 40 84 40 78 96" fill="none" stroke="#A0714F" strokeWidth={6} />
            <path d="M4 92Q8 58 50 56q42 2 46 36l-8 18-9-8-10 12-9-10-10 12-10-12-9 10-10-12-9 8z" fill="#fff" />
            <g fill="#F2545B">
              <path d="M22 66l12-6 2 44-6 6-7-8zM44 57h12l1 56-7 9-7-9zM66 60l12 6-1 38-6 6-7-6z" opacity={0.75} />
              <path d="M6 82h88l2 10H4z" opacity={0.45} />
            </g>
          </Move>
        </>
      );
    case "umbrella":
      return (
        <>
          <Move open={open} x={118} y={14} rotate={150} at={[50, 112]}>
            {Array.from({ length: 8 }, (_, i) => {
              const a = (i * Math.PI) / 4;
              const b = a + Math.PI / 4;
              // 取到小數一位，伺服器和瀏覽器畫的才一模一樣
              const p = (t: number, r: number) =>
                `${(50 + Math.cos(t) * r).toFixed(1)} ${(112 + Math.sin(t) * r).toFixed(1)}`;
              return (
                <path
                  key={i}
                  d={`M50 112L${p(a, 46)}Q${p((a + b) / 2, 54)} ${p(b, 46)}Z`}
                  fill={["#F2545B", "#FFF3CC", "#3D8BFD", "#FFF3CC"][i % 4]}
                  stroke="#24305E"
                  strokeOpacity={0.08}
                  strokeWidth={1}
                />
              );
            })}
            <circle cx={50} cy={112} r={6} fill="#FFCA3A" />
          </Move>
          <path d="M0 180v-16q26-10 50-2t50-4v22z" fill="#FFD48A" />
          {/* 小螃蟹 */}
          <g fill="#F2545B" transform="translate(20 166)">
            <ellipse rx={9} ry={6} />
            <circle cx={-10} cy={-6} r={3.4} />
            <circle cx={10} cy={-6} r={3.4} />
            <circle cx={-3} cy={-2} r={1.4} fill="#24305E" />
            <circle cx={3} cy={-2} r={1.4} fill="#24305E" />
          </g>
        </>
      );
    case "shell": {
      const ribs = "M50 112L18 74M50 112L32 56M50 112V48M50 112l18-56M50 112l32-38";
      return (
        <>
          <Move open={open} y={18}>
            <path d="M6 110q44-16 88 0-4 46-44 54Q10 156 6 110z" fill="#FF9A6B" />
            <path d="M50 158L20 118M50 158l-14-46M50 158v-50M50 158l14-46M50 158l30-40" stroke="#E4713C" strokeWidth={3} strokeLinecap="round" opacity={0.55} />
          </Move>
          <Move open={open} y={-84} rotate={-10} at={[50, 112]}>
            <path
              d="M4 112C-2 84 8 70 18 68c2-14 14-20 22-16 4-10 16-10 20 0 8-4 20 2 22 16 10 2 20 16 14 44-30 12-62 12-92 0z"
              fill="#FFB48F"
            />
            <path d={ribs} stroke="#F28A58" strokeWidth={3.4} strokeLinecap="round" />
            <circle cx={50} cy={106} r={17} fill="#FFC9AD" />
            <Smile x={50} y={104} k={0.8} />
          </Move>
        </>
      );
    }
    case "castle":
      return (
        <Move open={open} y={70}>
          <path d="M17 56V26" stroke="#A0714F" strokeWidth={2.4} />
          <path d="M17 25l19 8-19 8z" fill="#F2545B" />
          <g fill="#F7C873">
            <path d="M4 180V62h7v-9h7v9h6v-9h7v9h5v118z" />
            <path d="M64 180V62h5v-9h7v9h6v-9h7v9h7v118z" />
          </g>
          <path d="M24 180V66h8v-9h8v9h6v-9h8v9h6v-9h8v9h8v114z" fill="#FFDB94" />
          <path d="M24 86h52v5H24z" fill="#F0B95C" />
          <path d="M40 180v-34q10-13 20 0v34z" fill="#B97A35" />
          <Smile x={50} y={106} k={1.1} />
          <g fill="#E3A74A">
            <circle cx={14} cy={88} r={2.6} />
            <circle cx={86} cy={96} r={2.6} />
            <circle cx={12} cy={130} r={2} />
            <circle cx={88} cy={136} r={2} />
          </g>
          <path d={HEART} transform="translate(30 138) scale(0.7)" fill="#FF9BC2" />
          <path d={HEART} transform="translate(70 138) scale(0.7)" fill="#FF9BC2" />
        </Move>
      );
    case "bucket":
      return (
        <>
          <Move open={open} y={-128} rotate={16} at={[50, 60]}>
            <path d="M28 54Q50 18 72 54" fill="none" stroke="#2163C9" strokeWidth={4} strokeLinecap="round" />
            <path d="M20 50h60l14 112H6z" fill="#3D8BFD" />
            <path d="M20 50h14L24 162H6z" fill="#6FB2FF" />
            <rect x={2} y={154} width={96} height={14} rx={7} fill="#2163C9" />
            <path d="M12.5 126h75l2.5 14H10z" fill="#FFCA3A" />
            <Smile x={52} y={96} k={1.3} color="#fff" />
          </Move>
          <path d="M0 180v-14q26-8 50-2t50-2v18z" fill="#FFD48A" />
        </>
      );
  }
}

function Art({ children }: { children: ReactNode }) {
  return (
    <svg
      viewBox="0 0 100 180"
      preserveAspectRatio="none"
      className="absolute inset-0 w-full h-full pointer-events-none"
      aria-hidden
    >
      {children}
    </svg>
  );
}

export function CoverBack({ kind }: { kind: SpotKind }) {
  return <Art>{backOf(kind)}</Art>;
}

export function CoverFront({ kind, open }: { kind: SpotKind; open: number }) {
  return <Art>{frontOf(kind, open)}</Art>;
}
