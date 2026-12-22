"use client";

import { useState, type ReactNode, type RefObject } from "react";
import { toneVars, type Tone } from "@/components/ui/tones";
import type { District } from "@/lib/city/map";
import { MAX_WANTED, hasSiren, type CarKind, type Mission, type MissionKind } from "@/lib/city/sim";
import { buzz } from "@/lib/utils/haptics";
import {
  CarIcon,
  CashIcon,
  DriftIcon,
  ExitIcon,
  FistIcon,
  HeliIcon,
  HornIcon,
  MoonIcon,
  PersonIcon,
  RadioIcon,
  SirenIcon,
  SunIcon,
  TaxiIcon,
  WantedStar,
  WaterIcon,
} from "./cityIcons";
import { SPOT_ART } from "./CityMenu";

export interface MissionHud {
  kind: MissionKind;
  phase: Mission["phase"];
  secs: number;
  done: number;
  total: number;
  earned: number;
}

export interface Hud {
  cash: number;
  wanted: number;
  inCar: CarKind | null;
  canEnter: boolean;
  hp: number;
  busted: boolean;
  siren: boolean;
  night: boolean;
  heli: boolean;
  district: District;
  mission: MissionHud | null;
}

export const HUD0: Hud = {
  cash: 0,
  wanted: 0,
  inCar: null,
  canEnter: false,
  hp: 1,
  busted: false,
  siren: false,
  night: false,
  heli: false,
  district: "downtown",
  mission: null,
};

function missionLabel(m: MissionHud): string {
  if (m.kind === "taxi") return m.phase === "pickup" ? "去接客人" : "送客人到目的地";
  if (m.kind === "delivery") return `送包裹 ${m.done + 1}/${m.total}`;
  return `檢查點 ${m.done + 1}/${m.total}`;
}

/** 返回鍵右邊：錢、通緝星、車子還剩多少血 */
export function CityStatus({ hud }: { hud: Hud }) {
  return (
    <div className="city-status">
      <div className="flex items-center gap-1.5 text-2xl leading-none text-white" aria-label={`身上有 ${hud.cash} 元`}>
        <CashIcon size={24} />
        {hud.cash}
        <span className="ml-auto pl-2">{hud.night ? <MoonIcon size={18} /> : <SunIcon size={18} />}</span>
      </div>
      <div className="flex items-center gap-0.5" role="img" aria-label={`通緝 ${hud.wanted} 顆星`}>
        {Array.from({ length: MAX_WANTED }, (_, i) => (
          <span key={i} className={i < hud.wanted ? "animate-pulse" : ""}>
            <WantedStar on={i < hud.wanted} />
          </span>
        ))}
        {hud.heli && (
          <span className="ml-1 animate-pulse">
            <HeliIcon size={22} />
          </span>
        )}
      </div>
      {hud.inCar && (
        <div className="h-2.5 overflow-hidden rounded-full bg-white/20" role="img" aria-label={`車子還有 ${Math.round(hud.hp * 100)}%`}>
          <div
            className="h-full origin-left rounded-full transition-transform"
            style={{
              transform: `scaleX(${Math.min(1, Math.max(0.05, hud.hp))})`,
              backgroundColor: hud.hp > 0.5 ? "#38B36A" : hud.hp > 0.25 ? "#FFCA3A" : "#F2545B",
            }}
          />
        </div>
      )}
    </div>
  );
}

export function CityMission({ m }: { m: MissionHud }) {
  return (
    <div className="flex items-center gap-2.5 rounded-2xl bg-[#14173f]/85 px-3 py-2 text-white shadow-lg ring-2 ring-[#FFCA3A]">
      {m.kind === "taxi" ? <TaxiIcon size={34} /> : SPOT_ART[m.kind]}
      <div>
        <div className="text-base font-black leading-tight">{missionLabel(m)}</div>
        <div className="flex items-center gap-3 text-base font-black leading-tight tabular-nums">
          <span className={m.secs <= 6 ? "animate-pulse text-[#FF8A8F]" : "text-[#FFCA3A]"}>剩 {m.secs} 秒</span>
          {m.kind === "taxi" && m.done > 0 && (
            <span className="flex items-center gap-1">
              <PersonIcon size={16} />
              {m.done}
            </span>
          )}
          {m.earned > 0 && <span>${m.earned}</span>}
        </div>
      </div>
    </div>
  );
}

/** 小地圖，點一下打開整座城市的地圖 */
export function MiniMap({ canvasRef, onOpen }: { canvasRef: RefObject<HTMLCanvasElement | null>; onOpen: () => void }) {
  return (
    <button type="button" aria-label="打開城市地圖" onClick={onOpen} className="city-mini">
      <canvas ref={canvasRef} className="block h-full w-full rounded-full" />
    </button>
  );
}

export function RadioButton({ on, onPress }: { on: boolean; onPress: () => void }) {
  return (
    <button type="button" aria-label="收音機換台" onClick={onPress} style={toneVars(on ? "teal" : "night")} className="toy city-radio">
      <RadioIcon size={26} />
    </button>
  );
}

interface KeyProps {
  label: string;
  icon: ReactNode;
  tone: Tone;
  /** main 最大、在右下角；其他三顆繞著它 */
  at: "main" | "left" | "top" | "mid";
  /** 給了就是「按住」的鍵：按下 true、放開 false */
  onHold?: (down: boolean) => void;
  onPress?: () => void;
  /** 提醒現在可以按 */
  hot?: boolean;
  dim?: boolean;
}

/** 動作鍵：手指滑出去也不會斷，放開才算放開；多指時 :active 不可靠，所以自己記有沒有按著 */
function Key({ label, icon, tone, at, onHold, onPress, hot, dim }: KeyProps) {
  const [down, setDown] = useState(false);
  const up = () => {
    if (!down) return;
    setDown(false);
    onHold?.(false);
  };
  return (
    <button
      type="button"
      aria-label={onHold ? `${label}（按住）` : label}
      className={`city-key city-key-${at}`}
      style={toneVars(tone)}
      data-on={down || undefined}
      data-hot={(hot && !down) || undefined}
      data-dim={dim || undefined}
      onPointerDown={(e) => {
        e.preventDefault();
        try {
          e.currentTarget.setPointerCapture(e.pointerId);
        } catch {
          // 指標已失效時略過
        }
        setDown(true);
        buzz();
        onHold?.(true);
        onPress?.();
      }}
      onPointerUp={up}
      onPointerCancel={up}
      onLostPointerCapture={up}
    >
      {icon}
      <span>{label}</span>
    </button>
  );
}

interface KeysProps {
  hud: Hud;
  onAction: () => void;
  onHorn: () => void;
  onPunch: () => void;
  onJob: () => void;
  onBrake: (on: boolean) => void;
  onShoot: (on: boolean) => void;
}

/** 右下角的動作鍵：上下車最大，其他繞在旁邊；走路和開車各一組（key 不同，換組時按住的會放開） */
export function CityKeys({ hud, onAction, onHorn, onPunch, onJob, onBrake, onShoot }: KeysProps) {
  if (!hud.inCar) {
    return (
      <div key="walk" className="city-keys">
        <Key at="main" tone={hud.canEnter ? "green" : "night"} label="上車" icon={<CarIcon size={42} />} onPress={onAction} hot={hud.canEnter} dim={!hud.canEnter} />
        <Key at="left" tone="blue" label="噴水" icon={<WaterIcon size={32} />} onHold={onShoot} />
        <Key at="top" tone="orange" label="出拳" icon={<FistIcon size={32} />} onPress={onPunch} />
      </div>
    );
  }
  const siren = hasSiren(hud.inCar);
  return (
    <div key="drive" className="city-keys">
      <Key at="main" tone="red" label="下車" icon={<ExitIcon size={38} />} onPress={onAction} />
      <Key at="left" tone="purple" label="甩尾" icon={<DriftIcon size={32} />} onHold={onBrake} />
      <Key at="top" tone={siren && hud.siren ? "red" : siren ? "night" : "yellow"} label={siren ? "鳴笛" : "喇叭"} icon={siren ? <SirenIcon size={32} /> : <HornIcon size={32} />} onPress={onHorn} />
      {hud.inCar === "taxi" && !hud.mission && <Key at="mid" tone="yellow" label="載客" icon={<TaxiIcon size={34} />} onPress={onJob} hot />}
      {hud.inCar === "firetruck" && <Key at="mid" tone="blue" label="噴水" icon={<WaterIcon size={32} />} onHold={onShoot} />}
    </div>
  );
}
