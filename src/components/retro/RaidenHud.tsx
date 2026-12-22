import type { MissileKind, WeaponKind } from "@/lib/raiden/constants";

/** 復古雷電的資訊：左邊關卡分數、右邊命與炸彈、另外一塊武器與勳章 */

export interface Hud {
  stage: number;
  score: number;
  lives: number;
  bombs: number;
  weapon: { kind: WeaponKind; level: number };
  missile: { kind: MissileKind; level: number } | null;
  warn: boolean;
  loop: number;
  /** 下一個勳章值多少分 */
  medal: number;
}

const WEAPON_INFO: Record<WeaponKind, { label: string; color: string }> = {
  vulcan: { label: "散彈", color: "#F2545B" },
  laser: { label: "雷射", color: "#3D8BFD" },
  plasma: { label: "電漿", color: "#B06BE0" },
};
const MISSILE_INFO: Record<MissileKind, { label: string; color: string }> = {
  homing: { label: "追蹤", color: "#38B36A" },
  nuclear: { label: "核彈", color: "#FFCA3A" },
};
/** 武器滿級、飛彈滿級各幾格 */
const WEAPON_BARS = 8;
const MISSILE_BARS = 4;

export function PlaneIcon({ size }: { size: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" className="shrink-0" aria-hidden>
      <path d="M12 2c1.4 0 2 2.2 2 4.5V9l7.5 5v3L14 15v3.5l2.5 2V22L12 21l-4.5 1v-1.500l2.5-2V15l-7.5 2v-3L10 9V6.500C10 4.2 10.6 2 12 2z" fill="#7FB2FF" stroke="#fff" strokeWidth="1.2" strokeLinejoin="round" />
    </svg>
  );
}

export function BombIcon({ size }: { size: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" className="shrink-0" aria-hidden>
      <circle cx="10.5" cy="14.5" r="7.5" fill="#2B2D42" stroke="#fff" strokeWidth="1.4" />
      <path d="M15 8.500l2-2.500c1-1.2 2.5-.8 3 .3" fill="none" stroke="#fff" strokeWidth="2" strokeLinecap="round" />
      <path d="M21 3.500l-.8 2.3 2.3.9-2.5.6" fill="#FFCA3A" stroke="#FF8A3D" strokeWidth="1.2" strokeLinejoin="round" />
      <path d="M7 12.500a4 4 0 0 1 2.5-2" fill="none" stroke="#fff" strokeWidth="1.6" strokeLinecap="round" opacity=".7" />
    </svg>
  );
}

export function MedalIcon({ size }: { size: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" className="shrink-0" aria-hidden>
      <circle cx="12" cy="12" r="9" fill="#FFCA3A" stroke="#DB9E10" strokeWidth="2" />
      <path d="M12 7l1.5 3.2 3.5.4-2.6 2.4.7 3.500L12 14.8 8.9 16.500l.7-3.500L7 10.600l3.5-.4z" fill="#fff" />
    </svg>
  );
}

export function OrbIcon({ color, size = 15 }: { color: string; size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 16 16" className="shrink-0" aria-hidden>
      <circle cx="8" cy="8" r="6.5" fill={color} stroke="#fff" strokeWidth="1.5" />
    </svg>
  );
}

function Gauge({ label, color, level, of }: { label: string; color: string; level: number; of: number }) {
  return (
    <div className="flex flex-col gap-1" aria-label={`${label} ${level} 級`}>
      <span className="flex items-center gap-1.5 text-sm whitespace-nowrap">
        <OrbIcon color={color} />
        {label}
      </span>
      <span className="flex gap-0.5" aria-hidden>
        {Array.from({ length: of }, (_, i) => (
          <span key={i} className="h-2 rounded-xs" style={{ width: of > 4 ? 8 : 18, backgroundColor: i < level ? color : "rgb(255 255 255 / 0.16)" }} />
        ))}
      </span>
    </div>
  );
}

export function RaidenTop({ hud, best, show }: { hud: Hud; best: number; show: boolean }) {
  return (
    <div className="retro-hud">
      <div className="retro-hud-a">
        {show && (
          <>
            <span className="text-base whitespace-nowrap">{hud.loop > 1 ? `第 ${hud.loop} 輪 ${hud.stage} 關` : `第 ${hud.stage} 關`}</span>
            <span className={`${hud.score >= 1000000 ? "text-xl" : "text-2xl"} text-[#FFCA3A]`} aria-label={`分數 ${hud.score}`}>
              {hud.score}
            </span>
            <span className="hidden text-sm text-white/75 whitespace-nowrap landscape:block">最高 {best}</span>
          </>
        )}
      </div>
      <div className="retro-hud-b">
        {show && (
          <>
            <span className="flex items-center gap-1.5 text-xl" aria-label={`${hud.lives} 條命`}>
              <PlaneIcon size={24} />
              {hud.lives}
            </span>
            <span className="flex items-center gap-1.5 text-base whitespace-nowrap" aria-label={`下一個勳章 ${hud.medal} 分`}>
              <MedalIcon size={20} />
              {hud.medal}
            </span>
          </>
        )}
      </div>
    </div>
  );
}

export function RaidenWeapons({ hud }: { hud: Hud }) {
  const w = WEAPON_INFO[hud.weapon.kind];
  return (
    <>
      <Gauge label={w.label} color={w.color} level={hud.weapon.level} of={WEAPON_BARS} />
      {hud.missile ? (
        <Gauge label={`${MISSILE_INFO[hud.missile.kind].label}飛彈`} color={MISSILE_INFO[hud.missile.kind].color} level={hud.missile.level} of={MISSILE_BARS} />
      ) : (
        <Gauge label="沒有飛彈" color="#6a72b5" level={0} of={MISSILE_BARS} />
      )}
    </>
  );
}
