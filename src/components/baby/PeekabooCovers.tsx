import type { SpotKind } from "@/lib/peekaboo/peekaboo";

/**
 * 躲貓貓的藏身處（蓋子）。open 是打開的程度：0 關著、PEEK 偷看（開一條縫）、1 全開，
 * 每種蓋子都照這個比例移動，同一套畫法就能做出「偷偷探頭」和「整個打開」。
 */

/** 蓋子關回去的動畫時間，關好了才換動物，換的瞬間看不到 */
export const CLOSE_MS = 450;
/** 偷看時打開多少 */
export const PEEK = 0.26;

/** 每種藏身處後面的底色 */
export const SPOT_BACKGROUNDS: Record<SpotKind, string> = {
  bush: "linear-gradient(#B3E5FC, #C8E6C9)",
  door: "linear-gradient(#FFF3E0, #FFE0B2)",
  box: "linear-gradient(#F3E5F5, #E1BEE7)",
  curtain: "linear-gradient(#FFFDE7, #FFF59D)",
  blanket: "linear-gradient(#FFF8E1, #FFE0B2)",
  umbrella: "linear-gradient(#E1F5FE, #B3E5FC)",
  rock: "linear-gradient(#E3F2FD, #DCEDC8)",
  window: "linear-gradient(#B3E5FC, #81D4FA)",
  leaf: "linear-gradient(#E8F5E9, #C5E1A5)",
  basket: "linear-gradient(#F1F8E9, #DCEDC8)",
  shell: "linear-gradient(#B2EBF2, #FFE0B2)",
  castle: "linear-gradient(#B3E5FC, #FFECB3)",
  bucket: "linear-gradient(#E1F5FE, #FFE0B2)",
};

export function Cover({ kind, open }: { kind: SpotKind; open: number }) {
  const a = open;
  const t = `transform ${CLOSE_MS}ms cubic-bezier(0.34, 1.3, 0.64, 1)`;
  if (kind === "bush") {
    return (
      <div
        className="absolute inset-x-0 bottom-0 h-[85%] pointer-events-none"
        style={{ transform: `translateY(${80 * a}%)`, transition: t }}
      >
        {[
          ["8%", "30%", "46%"],
          ["38%", "18%", "52%"],
          ["62%", "32%", "44%"],
          ["22%", "50%", "58%"],
        ].map(([left, top, size], i) => (
          <span
            key={i}
            className="absolute rounded-full"
            style={{
              left,
              top,
              width: size,
              aspectRatio: "1",
              background: "radial-gradient(circle at 35% 30%, #81C784, #388E3C)",
            }}
          />
        ))}
        <span className="absolute inset-x-0 bottom-0 h-[45%] bg-[#388E3C] rounded-t-3xl" />
      </div>
    );
  }
  if (kind === "door") {
    return (
      <div className="absolute inset-[8%] pointer-events-none" style={{ perspective: "600px" }}>
        <div
          className="absolute inset-0 rounded-2xl bg-[#8D6E63] border-[6px] border-[#5D4037]"
          style={{
            transformOrigin: "left center",
            transform: `rotateY(${-110 * a}deg)`,
            transition: t,
          }}
        >
          <span className="absolute left-[12%] right-[12%] top-[10%] h-[34%] rounded-lg border-4 border-[#6D4C41]" />
          <span className="absolute left-[12%] right-[12%] bottom-[10%] h-[34%] rounded-lg border-4 border-[#6D4C41]" />
          <span className="absolute right-[10%] top-1/2 w-5 h-5 -mt-2.5 rounded-full bg-[#FFD54F] border-2 border-[#F9A825]" />
        </div>
      </div>
    );
  }
  if (kind === "box") {
    return (
      <div className="absolute inset-0 pointer-events-none overflow-hidden rounded-3xl">
        <div
          className="absolute left-[10%] right-[10%] bottom-[6%] h-[58%] rounded-xl bg-[#EC407A]"
          style={{ transform: `translateY(${110 * a}%)`, transition: t }}
        >
          <span className="absolute left-1/2 -ml-[9%] w-[18%] inset-y-0 bg-[#FFD54F]" />
        </div>
        <div
          className="absolute left-[5%] right-[5%] top-[24%] h-[16%] rounded-lg bg-[#F06292]"
          style={{
            transform: `translateY(${-190 * a}%) rotate(${-18 * a}deg)`,
            transition: t,
          }}
        >
          <span className="absolute left-1/2 -ml-[8%] w-[16%] inset-y-0 bg-[#FFD54F]" />
          <span className="absolute left-1/2 -translate-x-1/2 -top-7 text-4xl leading-none">🎀</span>
        </div>
      </div>
    );
  }
  if (kind === "blanket") {
    // 格子花的棉被往下滑開
    return (
      <div
        className="absolute inset-x-[4%] bottom-0 h-[80%] pointer-events-none rounded-t-[2rem] border-4 border-[#0288D1]"
        style={{
          transform: `translateY(${88 * a}%)`,
          transition: t,
          background:
            "repeating-linear-gradient(0deg, rgba(255,255,255,0.35) 0 12px, transparent 12px 24px), repeating-linear-gradient(90deg, #4FC3F7 0 24px, #29B6F6 24px 48px)",
        }}
      >
        <span className="absolute inset-x-[10%] top-[8%] h-[14%] rounded-full bg-white/80" />
      </div>
    );
  }
  if (kind === "umbrella") {
    // 雨傘往上掀開
    return (
      <div
        className="absolute inset-0 pointer-events-none"
        style={{
          transform: `translateY(${-80 * a}%) rotate(${-14 * a}deg)`,
          transition: t,
        }}
      >
        {/* 傘柄（從傘面中間往下，最後彎一個勾） */}
        <span className="absolute left-1/2 -ml-1 top-[60%] w-2 h-[26%] bg-[#5D4037]" />
        <span className="absolute left-1/2 -ml-1 top-[82%] w-8 h-8 rounded-b-full border-b-[8px] border-l-[8px] border-[#5D4037]" />
        {/* 上半圓的傘面，紅黃相間 */}
        <span
          className="absolute -left-[4%] -right-[4%] top-[16%] h-[48%]"
          style={{
            borderRadius: "50% 50% 0 0 / 100% 100% 0 0",
            background: "repeating-conic-gradient(from -90deg at 50% 100%, #E53935 0 22.5deg, #FFEB3B 22.5deg 45deg)",
          }}
        />
        {/* 傘面下緣一圈波浪 */}
        <span
          className="absolute -left-[4%] -right-[4%] top-[61%] h-[8%]"
          style={{
            background: "radial-gradient(circle at 50% 0, #C62828 60%, transparent 62%) 0 0 / 25% 100% repeat-x",
          }}
        />
        <span className="absolute left-1/2 -ml-2 top-[12%] w-4 h-4 rounded-full bg-[#5D4037]" />
      </div>
    );
  }
  if (kind === "rock") {
    // 大石頭滾到旁邊
    return (
      <div
        className="absolute left-[6%] right-[6%] bottom-[4%] h-[78%] pointer-events-none"
        style={{
          transform: `translateX(${125 * a}%) rotate(${100 * a}deg)`,
          transition: t,
          borderRadius: "48% 52% 42% 58% / 58% 54% 46% 42%",
          background: "radial-gradient(circle at 35% 30%, #BDBDBD, #757575)",
          boxShadow: "inset -10px -12px 0 rgba(0,0,0,0.15)",
        }}
      >
        <span className="absolute left-[20%] top-[28%] w-[16%] h-[10%] rounded-full bg-white/30" />
        <span className="absolute right-[22%] bottom-[24%] w-[12%] h-[8%] rounded-full bg-black/15" />
      </div>
    );
  }
  if (kind === "window") {
    // 兩片木窗板往外打開
    return (
      <div className="absolute inset-[8%] pointer-events-none" style={{ perspective: "600px" }}>
        <span className="absolute inset-0 rounded-xl border-[6px] border-[#5D4037]" />
        {(["left", "right"] as const).map((side) => (
          <span
            key={side}
            className="absolute top-0 bottom-0 w-1/2 bg-[#A1887F] border-4 border-[#6D4C41]"
            style={{
              [side]: 0,
              transformOrigin: `${side} center`,
              transform: `rotateY(${(side === "left" ? -105 : 105) * a}deg)`,
              transition: t,
              backgroundImage: "repeating-linear-gradient(0deg, #8D6E63 0 4px, transparent 4px 18px)",
            }}
          />
        ))}
      </div>
    );
  }
  if (kind === "leaf") {
    // 兩片大葉子往兩邊倒
    return (
      <div className="absolute inset-0 pointer-events-none overflow-hidden rounded-3xl">
        {([-1, 1] as const).map((side) => (
          <svg
            key={side}
            viewBox="0 0 100 140"
            preserveAspectRatio="none"
            className="absolute bottom-[-4%] w-[78%] h-[104%]"
            style={{
              [side < 0 ? "left" : "right"]: "-6%",
              transformOrigin: side < 0 ? "20% 100%" : "80% 100%",
              transform: `rotate(${side * 78 * a}deg)`,
              transition: t,
            }}
            aria-hidden
          >
            <g transform={side > 0 ? "translate(100 0) scale(-1 1)" : undefined}>
              <path
                d="M18 140 C-6 96 4 30 88 2 C104 60 84 120 18 140Z"
                fill={side < 0 ? "#66BB6A" : "#4CAF50"}
                stroke="#2E7D32"
                strokeWidth={3}
              />
              <path d="M18 140 Q46 80 84 10" fill="none" stroke="#2E7D32" strokeWidth={3.5} strokeLinecap="round" />
              <path
                d="M36 98 L14 84 M48 74 L22 58 M60 52 L36 34 M44 92 L72 86 M56 68 L86 58 M66 46 L90 32"
                stroke="#2E7D32"
                strokeWidth={2.5}
                strokeLinecap="round"
                opacity={0.7}
              />
            </g>
          </svg>
        ))}
      </div>
    );
  }
  if (kind === "basket") {
    // 野餐籃：格子布往上掀、籃子往下沉
    return (
      <div className="absolute inset-0 pointer-events-none overflow-hidden rounded-3xl">
        <div
          className="absolute left-[6%] right-[6%] bottom-[3%] h-[62%] rounded-b-[2.2rem] rounded-t-xl border-4 border-[#8D6E63]"
          style={{
            transform: `translateY(${104 * a}%)`,
            transition: t,
            background:
              "repeating-linear-gradient(45deg, rgba(141,110,99,0.55) 0 6px, transparent 6px 16px), repeating-linear-gradient(-45deg, rgba(141,110,99,0.55) 0 6px, transparent 6px 16px), #D7B98E",
          }}
        >
          <span className="absolute inset-x-0 top-0 h-[16%] bg-[#A1887F]" />
        </div>
        <div
          className="absolute left-[2%] right-[2%] top-[6%] h-[44%] rounded-t-[2rem] rounded-b-lg"
          style={{
            transform: `translateY(${-160 * a}%) rotate(${-16 * a}deg)`,
            transition: t,
            background:
              "repeating-linear-gradient(0deg, rgba(255,255,255,0.75) 0 14px, transparent 14px 28px), repeating-linear-gradient(90deg, #E53935 0 14px, #FFFFFF 14px 28px)",
            boxShadow: "0 4px 0 rgba(0,0,0,0.12)",
          }}
        >
          <span className="absolute left-1/2 -translate-x-1/2 -top-3 w-[38%] h-6 rounded-full border-[6px] border-[#8D6E63] border-b-transparent" />
        </div>
      </div>
    );
  }
  if (kind === "shell") {
    // 大貝殼：上半片往上翻開、下半片往下
    const ridges = "M50 8 L50 96 M50 8 L22 92 M50 8 L78 92 M50 8 L8 74 M50 8 L92 74";
    return (
      <div className="absolute inset-0 pointer-events-none overflow-hidden rounded-3xl">
        <svg
          viewBox="0 0 100 100"
          preserveAspectRatio="none"
          className="absolute inset-x-[2%] bottom-[2%] h-[46%] w-[96%]"
          style={{ transform: `translateY(${100 * a}%)`, transition: t }}
          aria-hidden
        >
          <path d="M2 10 Q50 -4 98 10 Q94 84 50 98 Q6 84 2 10Z" fill="#FFAB91" stroke="#E64A19" strokeWidth={3} />
          <path
            d="M50 4 L50 96 M50 4 L24 90 M50 4 L76 90 M50 4 L8 60 M50 4 L92 60"
            stroke="#F4511E"
            strokeWidth={3}
            opacity={0.5}
          />
        </svg>
        <svg
          viewBox="0 0 100 100"
          preserveAspectRatio="none"
          className="absolute inset-x-0 top-[4%] h-[60%] w-full"
          style={{
            transformOrigin: "50% 100%",
            transform: `translateY(${-110 * a}%) rotate(${-12 * a}deg)`,
            transition: t,
          }}
          aria-hidden
        >
          <path
            d="M4 96 Q0 30 50 4 Q100 30 96 96 Q72 86 50 96 Q28 86 4 96Z"
            fill="#FFCCBC"
            stroke="#E64A19"
            strokeWidth={3}
          />
          <path d={ridges} stroke="#FF8A65" strokeWidth={4} strokeLinecap="round" />
          <path d="M40 98 L60 98 L56 88 L44 88Z" fill="#FF8A65" />
        </svg>
      </div>
    );
  }
  if (kind === "castle") {
    // 沙堡：整座往下陷進沙子裡
    return (
      <div className="absolute inset-0 pointer-events-none overflow-hidden rounded-3xl">
        <svg
          viewBox="0 0 100 100"
          preserveAspectRatio="none"
          className="absolute inset-x-[2%] bottom-0 h-[92%] w-[96%]"
          style={{ transform: `translateY(${98 * a}%)`, transition: t }}
          aria-hidden
        >
          <g fill="#FFD180" stroke="#E0A040" strokeWidth={2} strokeLinejoin="round">
            <path d="M4 100 L4 30 L10 30 L10 24 L16 24 L16 30 L22 30 L22 24 L28 24 L28 30 L32 30 L32 100Z" />
            <path d="M68 100 L68 30 L72 30 L72 24 L78 24 L78 30 L84 30 L84 24 L90 24 L90 30 L96 30 L96 100Z" />
            <path d="M24 100 L24 44 L32 44 L32 38 L40 38 L40 44 L46 44 L46 38 L54 38 L54 44 L60 44 L60 38 L68 38 L68 44 L76 44 L76 100Z" />
          </g>
          <path d="M42 100 L42 74 Q50 64 58 74 L58 100Z" fill="#C8963E" />
          <g fill="#E0A040" opacity={0.6}>
            <circle cx={14} cy={52} r={2.2} />
            <circle cx={84} cy={60} r={2.2} />
            <circle cx={34} cy={62} r={1.8} />
            <circle cx={66} cy={56} r={1.8} />
            <circle cx={20} cy={78} r={2} />
            <circle cx={80} cy={84} r={2} />
          </g>
          <path d="M50 38 L50 14" stroke="#795548" strokeWidth={2} />
          <path d="M50 14 L64 19 L50 24Z" fill="#E53935" />
          <path d="M0 100 Q50 90 100 100Z" fill="#FFE0A3" />
        </svg>
      </div>
    );
  }
  // curtain
  if (kind === "curtain") {
    return (
      <div className="absolute inset-0 pointer-events-none overflow-hidden rounded-3xl">
        <span className="absolute inset-x-0 top-0 h-[10%] bg-[#B71C1C] z-10" />
        {(["left", "right"] as const).map((side) => (
          <span
            key={side}
            className="absolute top-0 bottom-0 w-1/2"
            style={{
              [side]: 0,
              background: "repeating-linear-gradient(90deg, #E53935 0 14px, #C62828 14px 28px)",
              transform: `translateX(${(side === "left" ? -92 : 92) * a}%)`,
              transition: t,
            }}
          />
        ))}
      </div>
    );
  }
  // bucket：倒扣的小水桶往上提起來
  return (
    <div
      className="absolute inset-0 pointer-events-none"
      style={{
        transform: `translateY(${-86 * a}%) rotate(${16 * a}deg)`,
        transition: t,
      }}
    >
      <svg
        viewBox="0 0 100 100"
        preserveAspectRatio="none"
        className="absolute inset-x-[4%] top-[6%] bottom-[2%] w-[92%] h-[92%]"
        aria-hidden
      >
        <path d="M30 14 Q50 -6 70 14" fill="none" stroke="#1565C0" strokeWidth={4} strokeLinecap="round" />
        <path d="M22 14 L78 14 L96 96 L4 96Z" fill="#42A5F5" stroke="#1565C0" strokeWidth={3} strokeLinejoin="round" />
        <rect x={2} y={88} width={96} height={10} rx={4} fill="#1E88E5" stroke="#1565C0" strokeWidth={3} />
        <path d="M30 40 L70 40 M24 62 L76 62" stroke="#90CAF9" strokeWidth={5} strokeLinecap="round" />
        <circle cx={50} cy={51} r={7} fill="#FFEB3B" />
      </svg>
    </div>
  );
}
